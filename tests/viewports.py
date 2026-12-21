"""Hero, a station and the finale at every target size, plus overflow checks.

  python3 tests/viewports.py [base_url] [out_dir]
"""
import json, sys, time
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3100"
OUT = sys.argv[2] if len(sys.argv) > 2 else "tests/screens"
SIZES = [(375, 667, True), (390, 844, True), (844, 390, True), (768, 1024, True), (1024, 768, False), (1280, 720, False), (1440, 900, False), (1920, 1080, False)]
GEOM = "() => { const el = document.getElementById('experience'); return { top: el.getBoundingClientRect().top + window.scrollY, range: el.offsetHeight - window.innerHeight }; }"
out = {}
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--disable-gpu"])
    for w, h, touch in SIZES:
        ctx = b.new_context(viewport={"width": w, "height": h}, is_mobile=touch and w < 900, has_touch=touch)
        p = ctx.new_page()
        errs = []
        p.on("pageerror", lambda e: errs.append(str(e)))
        p.goto(BASE, wait_until="domcontentloaded")
        p.wait_for_selector("#experience[data-mode=video], #experience[data-mode=stills]", timeout=90000)
        time.sleep(2.0)
        g = p.evaluate(GEOM)
        for key, t in (("hero", 0), ("station", 13.4), ("finale", 48.6)):
            p.evaluate(f"window.scrollTo(0, {g['top'] + t / 50 * g['range']})")
            time.sleep(1.6)
            p.screenshot(path=f"{OUT}/vp-{w}x{h}-{key}.jpg", type="jpeg", quality=80)
        # does any visible overlay text spill outside the stage or under the rail?
        clash = p.evaluate("""() => {
          const rail = document.querySelector('#experience ol')?.getBoundingClientRect();
          const items = [...document.querySelectorAll('#experience article, #experience h2, #experience h1')]
            .filter(e => getComputedStyle(e).opacity !== '0' && e.closest('[inert]') === null);
          return items.map(e => e.getBoundingClientRect()).filter(r => r.width && rail && r.bottom > rail.top - 4).length;
        }""")
        out[f"{w}x{h}"] = {"mode": p.get_attribute("#experience", "data-mode"), "overflow_x": p.evaluate("() => document.documentElement.scrollWidth - innerWidth"), "text_under_rail_at_finale": clash, "errors": errs}
        ctx.close()
    b.close()
print(json.dumps(out, indent=1))
