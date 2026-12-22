"""Typography check: screenshots of every scene and a clipping and wrapping audit.

  xvfb-run -a -s "-screen 0 1920x1200x24" python3 tests/type_check.py [base_url] [out_dir] [width] [height]

Opens the same scenes each run, at the same film times and scroll positions:
the six film chapters, the page sections, an open product drawer and a product
page. It waits for the fonts and reveals, saves a screenshot of each and checks
every visible headline, data line, nav link and logo: each line must sit inside
its own box and inside the viewport. Results go to report.json, with the line
count of every headline, so a later run can be compared line for line.
"""
import json
import os
import sys

from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3100"
OUT = sys.argv[2] if len(sys.argv) > 2 else "/tmp/typecheck"
W = int(sys.argv[3]) if len(sys.argv) > 3 else 1920
H = int(sys.argv[4]) if len(sys.argv) > 4 else 1200
os.makedirs(OUT, exist_ok=True)

# film scenes at fixed film times (seconds), then page sections by element
FILM = [("01-hero", 0.0), ("02-cable", 13.2), ("03-cardio", 22.6), ("04-squat", 30.5), ("05-press", 41.8), ("06-finale", 48.5)]
SECTIONS = [
    ("07-stations", "#lab", 0),
    ("08-collection", "#equipment", 0),
    ("09-collection-item", "#equipment [data-float=frame]", -140),
    ("10-engineering", "#technology", 0),
    ("11-visit", "#visit", 0),
    ("12-contact", "#contact", 0),
]

# every visible headline: does each line fit its heading and the viewport, and how many lines does it have?
AUDIT = """() => {
  const out = [];
  for (const h of document.querySelectorAll('.display, .type-data, .type-nav, .type-logo')) {
    const r = h.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight || r.width === 0 || getComputedStyle(h).opacity === '0') continue;
    if (h.closest('[inert]')) continue;
    const range = document.createRange(); range.selectNodeContents(h);
    const rects = [...range.getClientRects()].filter(x => x.width > 1);
    const tops = new Set(rects.map(x => Math.round(x.top / 4)));
    const tr = range.getBoundingClientRect();
    out.push({ text: h.textContent.trim().slice(0, 40), cls: h.className.toString().split(' ').filter(c => /display|title|type-/.test(c)).join('.'),
      lines: tops.size, overflowRight: Math.round(tr.right - Math.max(r.right, 0)), outsideViewport: tr.right > innerWidth + 1 || tr.left < -1,
      textW: Math.round(tr.width), boxW: Math.round(r.width) });
  }
  return out;
}"""


def settle(page, ms=1400):
    page.wait_for_timeout(ms)
    page.evaluate("document.fonts.ready")
    page.wait_for_timeout(200)


audit, errors, failed_fonts = {}, [], []
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path="/usr/bin/google-chrome", headless=False)
    ctx = b.new_context(viewport={"width": W, "height": H})
    page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("requestfailed", lambda r: failed_fonts.append(r.url) if r.url.endswith(".woff2") else None)
    page.goto(f"{BASE}/?trace", wait_until="domcontentloaded")
    page.wait_for_function("document.getElementById('experience')?.dataset.mode === 'video'", timeout=90000)
    page.mouse.move(W - 5, 5)  # keep the pointer out of the way so nothing leans
    settle(page, 3200)
    for name, at in FILM:
        page.evaluate(
            "(t) => { const el = document.getElementById('experience'); scrollTo(0, el.getBoundingClientRect().top + scrollY + window.__bmTimeline.progressAt(t) * (el.offsetHeight - innerHeight)); }",
            at,
        )
        settle(page, 2600)
        page.screenshot(path=f"{OUT}/{name}.png")
        audit[name] = page.evaluate(AUDIT)
    for name, sel, off in SECTIONS:
        page.evaluate("([s, o]) => { const e = document.querySelector(s); scrollTo(0, scrollY + e.getBoundingClientRect().top + o); }", [sel, off])
        settle(page, 2200)
        page.screenshot(path=f"{OUT}/{name}.png")
        audit[name] = page.evaluate(AUDIT)
    page.evaluate("document.getElementById('equipment').scrollIntoView()")
    settle(page, 1200)
    page.get_by_role("button", name="View details").first.click()
    settle(page, 1600)
    page.screenshot(path=f"{OUT}/13-drawer.png")
    audit["13-drawer"] = page.evaluate(AUDIT)
    page.keyboard.press("Escape")
    page.goto(f"{BASE}/equipment/smart-squat-rack", wait_until="domcontentloaded")
    settle(page, 2600)
    page.screenshot(path=f"{OUT}/14-product-page.png")
    audit["14-product-page"] = page.evaluate(AUDIT)
    page.evaluate("scrollTo(0, innerHeight * 0.8)")
    settle(page, 1800)
    page.screenshot(path=f"{OUT}/15-product-detail.png")
    audit["15-product-detail"] = page.evaluate(AUDIT)
    faces = page.evaluate("[...document.fonts].map(f => [f.family.replace(/['\"]/g, ''), f.status])")
    ctx.close()
    b.close()

overflow = [{"scene": sc, **it} for sc, items in audit.items() for it in items if it["outsideViewport"] or it["overflowRight"] > 2]
report = {"viewport": f"{W}x{H}", "overflow": overflow, "page_errors": errors, "failed_font_requests": failed_fonts, "font_faces": faces, "headlines": audit}
json.dump(report, open(f"{OUT}/report.json", "w"), indent=1)
print(json.dumps({"viewport": report["viewport"], "overflow": len(overflow), "page_errors": len(errors), "failed_font_requests": len(failed_fonts), "font_faces": faces}))
