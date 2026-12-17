"""Browser QA: screenshots of every scene and section at desktop and mobile
sizes, console errors, and a check that frames actually reach the canvas.

  python3 tests/screens.py [base_url] [out_dir]
"""
import json
import sys
import time

from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3100"
OUT = sys.argv[2] if len(sys.argv) > 2 else "tests/screens"

# scene arrival points as progress through the pinned section
SCENE_POINTS = {
    "01-hero": 0.0,
    "02a-travel-cable": None,  # filled from sceneStarts at runtime
}

JS_GEOM = """
() => {
  const el = document.getElementById('experience');
  const top = el.getBoundingClientRect().top + window.scrollY;
  return { top, range: el.offsetHeight - window.innerHeight };
}
"""


def run(pw, name, viewport, mobile=False):
    import os
    os.makedirs(OUT, exist_ok=True)
    browser = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--disable-gpu"])
    ctx = browser.new_context(viewport=viewport, device_scale_factor=1, is_mobile=mobile, has_touch=mobile)
    page = ctx.new_page()
    errors = []
    page.on("console", lambda m: errors.append(f"{m.type}: {m.text}") if m.type in ("error", "warning") else None)
    page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
    failed = []
    page.on("requestfailed", lambda r: failed.append(r.url))

    t0 = time.time()
    page.goto(BASE, wait_until="domcontentloaded")
    page.wait_for_function("() => document.querySelector('[role=status]')?.textContent?.includes('Floor loaded')", timeout=30000)
    ready_s = time.time() - t0
    time.sleep(1.6)
    shots = {}

    def shot(key):
        path = f"{OUT}/{name}-{key}.jpg"
        page.screenshot(path=path, type="jpeg", quality=82)
        frame = page.evaluate("() => document.querySelector('#experience canvas')?.dataset.frame || null")
        shots[key] = frame

    shot("01-hero")
    geom = page.evaluate(JS_GEOM)
    # scene starts and arrival points mirror data/scenes.ts
    weights = [1.4, 2.4, 2.2, 2.2, 2.2, 1.6]
    total = sum(weights)
    starts = [sum(weights[:i]) / total for i in range(len(weights))] + [1]
    points = {
        "02a-travel": starts[1] + (starts[2] - starts[1]) * 0.3,
        "02b-cable": starts[1] + (starts[2] - starts[1]) * 0.72,
        "03-treadmill": starts[2] + (starts[3] - starts[2]) * 0.72,
        "04-squat": starts[3] + (starts[4] - starts[3]) * 0.72,
        "05-chest": starts[4] + (starts[5] - starts[4]) * 0.72,
        "06-finale": starts[5] + (1 - starts[5]) * 0.8,
    }
    for key, p in points.items():
        page.evaluate(f"window.scrollTo(0, {geom['top'] + p * geom['range']})")
        time.sleep(1.8)
        shot(key)

    for sec in ["lab", "equipment", "about", "technology", "visit", "contact"]:
        page.evaluate(f"document.getElementById('{sec}').scrollIntoView()")
        time.sleep(1.4)
        shot(f"10-{sec}")
    page.evaluate("window.scrollTo(0, document.body.scrollHeight)")
    time.sleep(1.0)
    shot("20-footer")

    # interactions: drawer, form validation
    page.evaluate("document.getElementById('equipment').scrollIntoView()")
    time.sleep(0.8)
    page.get_by_role("button", name="Explore", exact=True).first.click()
    time.sleep(1.0)
    shot("30-drawer")
    page.keyboard.press("Escape")
    time.sleep(0.8)
    drawer_closed = page.evaluate("() => !document.querySelector('dialog')?.open")
    page.evaluate("document.getElementById('contact').scrollIntoView()")
    time.sleep(0.8)
    page.get_by_role("button", name="Send inquiry").click()
    time.sleep(0.6)
    shot("31-form-errors")
    page.fill("input[name=name]", "Test Person")
    page.fill("input[name=email]", "test@example.com")
    page.fill("textarea[name=message]", "I would like to book a showroom visit next week.")
    page.get_by_role("button", name="Send inquiry").click()
    time.sleep(1.2)
    demo_msg = page.locator("text=Demo mode: nothing was sent").count() > 0
    shot("32-form-demo")

    if mobile:
        page.evaluate("window.scrollTo(0,0)")
        time.sleep(0.6)
        page.get_by_role("button", name="Open menu").click()
        time.sleep(0.6)
        shot("40-menu")

    overflow = page.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
    result = {
        "viewport": viewport,
        "ready_seconds": round(ready_s, 2),
        "frames": shots,
        "drawer_closed_on_escape": drawer_closed,
        "demo_message_shown": demo_msg,
        "horizontal_overflow_px": overflow,
        "console": errors[:20],
        "failed_requests": failed[:20],
    }
    browser.close()
    return result


with sync_playwright() as pw:
    report = {
        "desktop": run(pw, "desktop", {"width": 1440, "height": 900}),
        "mobile": run(pw, "mobile", {"width": 390, "height": 844}, mobile=True),
    }
print(json.dumps(report, indent=2))
