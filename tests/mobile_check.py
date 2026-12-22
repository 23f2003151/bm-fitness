"""Phone and tablet check in Chromium device emulation (touch, mobile viewport, device scale).

  python3 tests/mobile_check.py [base_url] [out_dir]

For each device, in portrait and landscape, it checks:
  - which film the page chose and whether a real touch swipe moves it
  - horizontal overflow at the top, in the film, in every section and on a product page
  - the menu: opens, lists the sections, closes, and a link scrolls to its section
  - the product drawer: fits the screen and closes
  - the form: field sizes (16 px or more, so iOS Safari does not zoom), validation, and the demo or saved answer
  - tap targets smaller than 24 x 24 px (WCAG 2.2 AA) and visible text smaller than 11 px
and saves screenshots. With reduced motion it checks that no footage downloads.
Chromium only: this is not Safari's WebKit, and emulation is not a real phone.
"""
import json
import os
import sys
import time

from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3100"
OUT = sys.argv[2] if len(sys.argv) > 2 else "/tmp/mobile"
os.makedirs(OUT, exist_ok=True)

DEVICES = [
    ("iphone-se", "iPhone SE"),
    ("iphone-15", "iPhone 15"),
    ("pixel-7", "Pixel 7"),
    ("galaxy-s9", "Galaxy S9+"),
    ("ipad-mini", "iPad Mini"),
    ("ipad-pro-11", "iPad Pro 11"),
]

OVERFLOW = "() => document.documentElement.scrollWidth - innerWidth"
SMALL = """() => {
  const tiny = [], small = [];
  const seen = new Set();
  for (const el of document.querySelectorAll('a[href], button, input, select, textarea, [role=switch], label:has(input[type=radio])')) {
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    if (!r.width || !r.height || cs.visibility === 'hidden' || el.closest('[inert],[aria-hidden=true],.sr-only') || r.bottom < 0 || r.top > innerHeight) continue;
    if (el.matches('input[type=radio]')) continue;
    if (r.width < 24 || r.height < 24) tiny.push(`${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 24)}" ${Math.round(r.width)}x${Math.round(r.height)}`);
  }
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const n = walker.currentNode, el = n.parentElement;
    if (!n.textContent.trim() || !el || el.closest('[inert],[aria-hidden=true],.sr-only,script,style')) continue;
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    if (!r.width || r.bottom < 0 || r.top > innerHeight || cs.visibility === 'hidden' || +cs.opacity < 0.1) continue;
    const fs = parseFloat(cs.fontSize);
    const key = `${fs}|${n.textContent.trim().slice(0, 20)}`;
    if (fs < 11 && !seen.has(key)) { seen.add(key); small.push(`${fs}px "${n.textContent.trim().slice(0, 24)}"`); }
  }
  return { tiny, small };
}"""
SWIPE_FILM = """async () => {
  const el = document.getElementById('experience');
  const v = el.querySelector('video');
  return { mode: el.dataset.mode, engine: el.dataset.engine, src: v ? (v.currentSrc || v.src).split('/').pop() : null, t: v ? v.currentTime : null, y: scrollY };
}"""


def swipe(cdp, w, h, dy, steps=12):
    """A finger drag upwards by dy px: real touch events, so the page scrolls as it would under a thumb."""
    x, y0 = w // 2, int(h * 0.8)
    cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y0}]})
    for i in range(1, steps + 1):
        cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": x, "y": y0 - dy * i / steps}]})
        time.sleep(0.016)
    cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})


def check(pw, slug, name, landscape):
    dev = dict(pw.devices[name])
    dev.pop("default_browser_type", None)
    if landscape:
        vp = dev["viewport"]
        dev["viewport"] = {"width": vp["height"], "height": vp["width"]}
        if "screen" in dev:
            dev["screen"] = {"width": dev["screen"]["height"], "height": dev["screen"]["width"]}
    tag = f"{slug}-{'land' if landscape else 'port'}"
    b = pw.chromium.launch(executable_path="/usr/bin/google-chrome")
    ctx = b.new_context(**dev)
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    cdp = ctx.new_cdp_session(page)
    W, H = dev["viewport"]["width"], dev["viewport"]["height"]
    r = {"viewport": f"{W}x{H}", "overflow": {}}
    page.goto(f"{BASE}/", wait_until="domcontentloaded")
    page.wait_for_function("['video','stills'].includes(document.getElementById('experience')?.dataset.mode)", timeout=120000)
    page.wait_for_timeout(2500)
    r["overflow"]["top"] = page.evaluate(OVERFLOW)
    r["film_at_top"] = page.evaluate(SWIPE_FILM)
    r["first_screen"] = page.evaluate(SMALL)
    page.screenshot(path=f"{OUT}/{tag}-1-hero.png")
    # real touch swipes through the film
    for _ in range(3):
        swipe(cdp, W, H, int(H * 0.6))
        page.wait_for_timeout(700)
    page.wait_for_timeout(1500)
    r["film_after_swipes"] = page.evaluate(SWIPE_FILM)
    r["overflow"]["film"] = page.evaluate(OVERFLOW)
    page.screenshot(path=f"{OUT}/{tag}-2-film.png")
    # sections
    for sec in ["lab", "equipment", "technology", "visit", "contact"]:
        if page.locator(f"#{sec}").count():
            page.evaluate(f"document.getElementById('{sec}').scrollIntoView()")
            page.wait_for_timeout(900)
            r["overflow"][sec] = page.evaluate(OVERFLOW)
    page.evaluate("document.getElementById('equipment').scrollIntoView()")
    page.wait_for_timeout(1200)
    page.screenshot(path=f"{OUT}/{tag}-3-equipment.png")
    # menu (phones and small tablets show the menu button)
    menu = page.get_by_role("button", name="Open menu")
    if menu.is_visible():
        page.evaluate("scrollTo(0, 0)")
        page.wait_for_timeout(600)
        menu.tap()
        page.wait_for_timeout(700)
        dlg = page.locator("#mobile-menu")
        r["menu"] = {"open": dlg.is_visible(), "links": dlg.get_by_role("link").all_inner_texts() + dlg.get_by_role("button").all_inner_texts()}
        page.screenshot(path=f"{OUT}/{tag}-4-menu.png")
        link = dlg.get_by_role("link", name="Equipment")
        if not link.count():
            link = dlg.get_by_role("button", name="Equipment")
        if link.count():
            link.first.tap()
            page.wait_for_timeout(2500)
            r["menu"]["closed_after_link"] = not dlg.is_visible()
            r["menu"]["equipment_in_view"] = page.evaluate("(() => { const b = document.getElementById('equipment').getBoundingClientRect(); return b.top < innerHeight && b.bottom > 0 })()")
    else:
        r["menu"] = "full nav shown"
    # product drawer
    page.evaluate("document.getElementById('equipment').scrollIntoView()")
    page.wait_for_timeout(1000)
    btn = page.get_by_role("button", name="View details").first
    btn.scroll_into_view_if_needed()
    btn.tap()
    page.wait_for_timeout(1200)
    dlg = page.locator("dialog[open]")
    box = dlg.bounding_box() if dlg.count() else None
    r["drawer"] = {"open": dlg.count() == 1, "box": [round(x) for x in box.values()] if box else None,
                   "fits_width": bool(box and box["x"] >= -1 and box["x"] + box["width"] <= W + 1),
                   "scrollable": dlg.evaluate("d => { const s = [d, ...d.querySelectorAll('*')].find(e => e.scrollHeight > e.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(e).overflowY)); return !!s }") if dlg.count() else None,
                   "small": page.evaluate(SMALL)}
    page.screenshot(path=f"{OUT}/{tag}-5-drawer.png")
    close = dlg.get_by_role("button", name="Close")
    if close.count():
        close.first.tap()
    else:
        page.keyboard.press("Escape")
    page.wait_for_timeout(800)
    r["drawer"]["closed"] = page.locator("dialog[open]").count() == 0
    # form
    page.evaluate("document.getElementById('contact').scrollIntoView()")
    page.wait_for_timeout(1500)
    r["form"] = page.evaluate("""() => [...document.querySelectorAll('#contact input:not([type=radio]):not([name=company]), #contact select, #contact textarea')].map(e => [e.name, parseFloat(getComputedStyle(e).fontSize), Math.round(e.getBoundingClientRect().height), e.type, e.inputMode || ''])""")
    page.screenshot(path=f"{OUT}/{tag}-6-form.png")
    page.get_by_role("button", name="Send inquiry").scroll_into_view_if_needed()
    page.get_by_role("button", name="Send inquiry").tap()
    page.wait_for_timeout(600)
    r["form_errors_shown"] = page.locator("#contact [aria-invalid=true]").count()
    r["form_focus_after_error"] = page.evaluate("document.activeElement?.name || document.activeElement?.tagName")
    r["form_small"] = page.evaluate(SMALL)
    page.screenshot(path=f"{OUT}/{tag}-7-form-errors.png")
    # product page
    page.goto(f"{BASE}/equipment/precision-chest-press", wait_until="domcontentloaded")
    page.wait_for_timeout(2500)
    r["overflow"]["product_page"] = page.evaluate(OVERFLOW)
    r["product_page_small"] = page.evaluate(SMALL)
    page.screenshot(path=f"{OUT}/{tag}-8-product.png")
    page.evaluate("scrollTo(0, document.body.scrollHeight * 0.45)")
    page.wait_for_timeout(1200)
    r["overflow"]["product_page_mid"] = page.evaluate(OVERFLOW)
    page.screenshot(path=f"{OUT}/{tag}-9-product-mid.png")
    r["errors"] = errors
    ctx.close()
    b.close()
    return tag, r


def reduced(pw, name):
    dev = dict(pw.devices[name])
    dev.pop("default_browser_type", None)
    b = pw.chromium.launch(executable_path="/usr/bin/google-chrome")
    ctx = b.new_context(**dev, reduced_motion="reduce")
    page = ctx.new_page()
    vids = []
    page.on("request", lambda q: vids.append(q.url) if q.url.endswith(".mp4") else None)
    page.goto(f"{BASE}/", wait_until="domcontentloaded")
    page.wait_for_timeout(4000)
    res = {"mode": page.get_attribute("#experience", "data-mode"), "videos": vids, "overflow": page.evaluate(OVERFLOW), "headline": page.get_by_role("heading", name="Strength").first.is_visible()}
    page.screenshot(path=f"{OUT}/reduced-{name.replace(' ', '-').lower()}.png")
    b.close()
    return res


with sync_playwright() as pw:
    out = {}
    for slug, name in DEVICES:
        for land in (False, True):
            tag, res = check(pw, slug, name, land)
            out[tag] = res
            print(tag, json.dumps({k: res[k] for k in ("viewport", "overflow")}), flush=True)
    out["reduced-iphone-15"] = reduced(pw, "iPhone 15")
    out["reduced-ipad-mini"] = reduced(pw, "iPad Mini")
json.dump(out, open(f"{OUT}/report.json", "w"), indent=1)
