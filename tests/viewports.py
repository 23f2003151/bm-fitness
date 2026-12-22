"""Hero, a station and the finale at every target size, plus overflow checks.

  python3 tests/viewports.py [base_url] [out_dir]
"""
import json, os, sys, time
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3100"
OUT = sys.argv[2] if len(sys.argv) > 2 else "tests/screens"
# desktop targets first (1536x864 is a 1920x1200 laptop at 125% scaling, inside the browser window)
SIZES = [(1366, 768, False), (1440, 900, False), (1536, 864, False), (1920, 1080, False), (1920, 1200, False),
         (1280, 720, False), (1024, 768, False), (375, 667, True), (390, 844, True), (844, 390, True), (768, 1024, True)]
GEOM = "() => { const el = document.getElementById('experience'); return { top: el.getBoundingClientRect().top + window.scrollY, range: el.offsetHeight - window.innerHeight }; }"
out = {}
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--disable-gpu"])
    for w, h, touch in SIZES:
        ctx = b.new_context(viewport={"width": w, "height": h}, is_mobile=touch and w < 900, has_touch=touch)
        p = ctx.new_page()
        errs = []
        p.on("pageerror", lambda e: errs.append(str(e)))
        p.goto(BASE + "/?trace" + os.environ.get("BM_QS", ""), wait_until="domcontentloaded")
        p.wait_for_selector("#experience[data-mode=video], #experience[data-mode=stills]", timeout=90000)
        time.sleep(2.0)
        g = p.evaluate(GEOM)
        off_screen = 0
        for key, t in (("hero", 0), ("cable", 13.4), ("cardio", 22.0), ("squat", 30.4), ("press", 41.6), ("finale", 48.6)):
            p.evaluate(f"window.scrollTo(0, {g['top']} + window.__bmTimeline.progressAt({t}) * {g['range']})")
            time.sleep(1.8)
            p.screenshot(path=f"{OUT}/vp-{w}x{h}-{key}.jpg", type="jpeg", quality=80)
            # visible headline text cut off at either side of the screen?
            off_screen += p.evaluate("""() => [...document.querySelectorAll('#experience h1, #experience h2')]
              .filter(e => e.closest('[inert]') === null && getComputedStyle(e).visibility !== 'hidden')
              .flatMap(e => [...e.querySelectorAll('.mask-line')].map(l => l.getBoundingClientRect()))
              .filter(r => r.width && (r.left < 0 || r.right > innerWidth)).length""")
        # does any visible overlay text spill outside the stage or under the rail?
        clash = p.evaluate("""() => {
          const rail = document.querySelector('#experience ol')?.getBoundingClientRect();
          const items = [...document.querySelectorAll('#experience article, #experience h2, #experience h1')]
            .filter(e => getComputedStyle(e).opacity !== '0' && e.closest('[inert]') === null);
          return items.map(e => e.getBoundingClientRect()).filter(r => r.width && rail && r.bottom > rail.top - 4).length;
        }""")
        out[f"{w}x{h}"] = {"mode": p.get_attribute("#experience", "data-mode"), "engine": p.get_attribute("#experience", "data-engine"), "headline_lines_off_screen": off_screen, "overflow_x": p.evaluate("() => document.documentElement.scrollWidth - innerWidth"), "text_under_rail_at_finale": clash, "errors": errs}
        ctx.close()
    b.close()
print(json.dumps(out, indent=1))
