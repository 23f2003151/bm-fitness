"""Typography comparison captures (temporary, for the typography review).

  xvfb-run -a -s "-screen 0 1920x1200x24" python3 tests/type_compare.py [base_url] [out_dir] [width] [height]

For each type system (original and the three directions) it opens the same
scenes at the same film times and scroll positions, hides the preview switcher,
waits for the faces to load and for reveals to finish, and saves a screenshot.
Then it builds one sheet per scene with the four systems side by side.

It also checks every headline for clipping and unintended wrapping: each
masked line must sit inside its heading's box and inside the viewport, and
headlines must keep the line count they have in the original.
"""
import json
import os
import sys

from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3100"
OUT = sys.argv[2] if len(sys.argv) > 2 else "/tmp/typecmp"
W = int(sys.argv[3]) if len(sys.argv) > 3 else 1920
H = int(sys.argv[4]) if len(sys.argv) > 4 else 1200
TYPES = os.environ.get("TYPES", "original,gallery,cinema,foundry").split(",")
NAMES = {"original": "Original", "gallery": "A · Gallery", "cinema": "B · Cinema", "foundry": "C · Foundry"}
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


audits = {}
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path="/usr/bin/google-chrome", headless=False)
    for t in TYPES:
        ctx = b.new_context(viewport={"width": W, "height": H})
        page = ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(f"{BASE}/?trace&type={t}", wait_until="domcontentloaded")
        page.wait_for_function("document.getElementById('experience')?.dataset.mode === 'video'", timeout=90000)
        page.add_style_tag(content="[data-type-preview]{display:none!important}")
        page.mouse.move(W - 5, 5)  # keep the pointer out of the way so nothing leans
        settle(page, 3200)
        audits[t] = {}
        for name, at in FILM:
            page.evaluate(
                "(t) => { const el = document.getElementById('experience'); scrollTo(0, el.getBoundingClientRect().top + scrollY + window.__bmTimeline.progressAt(t) * (el.offsetHeight - innerHeight)); }",
                at,
            )
            settle(page, 2600)
            page.screenshot(path=f"{OUT}/{name}-{t}.png")
            audits[t][name] = page.evaluate(AUDIT)
        for name, sel, off in SECTIONS:
            page.evaluate("([s, o]) => { const e = document.querySelector(s); scrollTo(0, scrollY + e.getBoundingClientRect().top + o); }", [sel, off])
            settle(page, 2200)
            page.screenshot(path=f"{OUT}/{name}-{t}.png")
            audits[t][name] = page.evaluate(AUDIT)
        # product drawer
        page.evaluate("document.getElementById('equipment').scrollIntoView()")
        settle(page, 1200)
        page.get_by_role("button", name="View details").first.click()
        settle(page, 1600)
        page.screenshot(path=f"{OUT}/13-drawer-{t}.png")
        audits[t]["13-drawer"] = page.evaluate(AUDIT)
        page.keyboard.press("Escape")
        # product page
        page.goto(f"{BASE}/equipment/smart-squat-rack?type={t}", wait_until="domcontentloaded")
        page.add_style_tag(content="[data-type-preview]{display:none!important}")
        settle(page, 2600)
        page.screenshot(path=f"{OUT}/14-product-page-{t}.png")
        audits[t]["14-product-page"] = page.evaluate(AUDIT)
        page.evaluate("scrollTo(0, innerHeight * 0.8)")
        settle(page, 1800)
        page.screenshot(path=f"{OUT}/15-product-detail-{t}.png")
        audits[t]["15-product-detail"] = page.evaluate(AUDIT)
        audits[t]["_errors"] = errors
        ctx.close()
    b.close()

# sheets: the four systems side by side for each scene
if len(TYPES) < 4:
    sys.exit(0)
try:
    font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 22)
except OSError:
    font = ImageFont.load_default()
scenes = sorted({f.rsplit("-", 1)[0] for f in os.listdir(OUT) if f.endswith(".png") and f.rsplit("-", 1)[1][:-4] in TYPES})
for sc in scenes:
    tw, th = W // 2, H // 2
    sheet = Image.new("RGB", (tw * 2 + 12, th * 2 + 12), (40, 40, 38))
    for i, t in enumerate(TYPES):
        im = Image.open(f"{OUT}/{sc}-{t}.png").convert("RGB").resize((tw, th), Image.LANCZOS)
        d = ImageDraw.Draw(im)
        d.rectangle([0, th - 38, 210, th], fill=(255, 216, 74))
        d.text((10, th - 33), NAMES[t], fill=(0, 0, 0), font=font)
        sheet.paste(im, ((i % 2) * (tw + 12), (i // 2) * (th + 12)))
    sheet.save(f"{OUT}/sheet-{sc}.jpg", quality=86)

# clipping and wrapping report against the original
report = {"overflow": [], "line_changes": [], "errors": {t: audits[t].pop("_errors") for t in TYPES}}
for t in TYPES:
    for sc, items in audits[t].items():
        for it in items:
            if it["outsideViewport"] or it["overflowRight"] > 2:
                report["overflow"].append({"type": t, "scene": sc, **it})
for t in TYPES[1:]:
    for sc, items in audits[t].items():
        base = {(i["text"], i["cls"]): i["lines"] for i in audits["original"].get(sc, [])}
        for it in items:
            k = (it["text"], it["cls"])
            if k in base and base[k] != it["lines"]:
                report["line_changes"].append({"type": t, "scene": sc, "text": it["text"], "original": base[k], "now": it["lines"]})
json.dump(report, open(f"{OUT}/report.json", "w"), indent=1)
print(json.dumps({"overflow": len(report["overflow"]), "line_changes": len(report["line_changes"]), "errors": report["errors"]}))
