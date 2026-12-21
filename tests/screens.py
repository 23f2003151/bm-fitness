"""Browser QA for the scroll-scrubbed showroom.

  python3 tests/screens.py [base_url] [out_dir]

For desktop (1440x900), mobile (390x844) and reduced motion it records:
screenshots of every chapter and section, how far the video's displayed time
is from the scroll target after settling (forward, reverse and after a burst of
fast jumps), console errors, failed requests and horizontal overflow.
"""
import json
import os
import random
import sys
import time

from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3100"
OUT = sys.argv[2] if len(sys.argv) > 2 else "tests/screens"
DURATION = 50.0
SHOTS = [("01-hero", 0.0), ("02-cable-walk", 9.0), ("03-cable", 13.4), ("04-cardio", 21.6), ("05-squat", 30.2),
         ("06-pillar", 36.9), ("07-press", 41.6), ("08-finale", 48.6)]

# film time of the frame on screen: the canvas player reports it with ?trace
SHOWN = """() => { const el = document.getElementById('experience');
  return el.dataset.engine === 'canvas' ? (window.__bmPresented ? window.__bmPresented[1] : -1) : el.querySelector('video').currentTime; }"""

GEOM = """() => { const el = document.getElementById('experience');
  return { top: el.getBoundingClientRect().top + window.scrollY, range: el.offsetHeight - window.innerHeight }; }"""


def run(pw, name, viewport, mobile=False, reduced=False):
    os.makedirs(OUT, exist_ok=True)
    b = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--disable-gpu", "--autoplay-policy=no-user-gesture-required"])
    ctx = b.new_context(viewport=viewport, is_mobile=mobile, has_touch=mobile, reduced_motion="reduce" if reduced else "no-preference")
    page = ctx.new_page()
    errors, failed = [], []
    page.on("console", lambda m: errors.append(f"{m.type}: {m.text}") if m.type in ("error", "warning") else None)
    page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
    page.on("requestfailed", lambda r: failed.append(f"{r.url} {r.failure}"))
    t0 = time.time()
    page.goto(BASE + "/?trace", wait_until="domcontentloaded")
    res = {"viewport": viewport, "reduced_motion": reduced}
    shot = lambda key: page.screenshot(path=f"{OUT}/{name}-{key}.jpg", type="jpeg", quality=82)

    if not reduced:
        page.wait_for_selector("#experience[data-mode=video], #experience[data-mode=stills]", timeout=90000)
        res["mode"] = page.get_attribute("#experience", "data-mode")
        res["engine"] = page.get_attribute("#experience", "data-engine")
        res["footage_ready_s"] = round(time.time() - t0, 2)
        time.sleep(2.2)
        g = page.evaluate(GEOM)

        def go(t, settle=1.6):
            page.evaluate(f"window.scrollTo(0, {g['top']} + window.__bmTimeline.progressAt({t}) * {g['range']})")
            time.sleep(settle)
            return page.evaluate(SHOWN)

        errs = {}
        for key, t in SHOTS:
            cur = go(t)
            errs[key] = round(abs(cur - t), 3)
            shot(key)
        res["settle_error_s_forward"] = errs
        # reverse through the film
        res["settle_error_s_reverse"] = {str(t): round(abs(go(t) - t), 3) for t in (40.0, 27.0, 13.0, 3.0)}
        # a burst of fast jumps in both directions, then settle
        random.seed(4)
        for _ in range(14):
            page.evaluate(f"window.scrollTo(0, {g['top'] + random.random() * g['range']})")
            time.sleep(0.06)
        res["settle_error_s_after_burst"] = round(abs(go(22.0, 2.0) - 22.0), 3)
    else:
        time.sleep(1.5)
        shot("01-hero")
        page.evaluate("window.scrollBy(0, window.innerHeight * 1.2)")
        time.sleep(1.0)
        shot("02-first-station")
        res["video_elements"] = page.evaluate("() => document.querySelectorAll('#experience video').length")

    for sec in ["lab", "equipment", "about", "technology", "visit", "contact"]:
        page.evaluate(f"document.getElementById('{sec}').scrollIntoView()")
        time.sleep(1.3)
        shot(f"10-{sec}")
    page.evaluate("window.scrollTo(0, document.body.scrollHeight)")
    time.sleep(1.0)
    shot("20-footer")

    if not reduced:
        page.evaluate("document.getElementById('equipment').scrollIntoView()")
        time.sleep(0.8)
        page.get_by_role("button", name="View details").first.click()
        time.sleep(1.0)
        shot("30-drawer")
        page.keyboard.press("Escape")
        time.sleep(0.8)
        res["drawer_closes_on_escape"] = page.evaluate("() => !document.querySelector('dialog')?.open")
        page.evaluate("document.getElementById('contact').scrollIntoView()")
        time.sleep(0.8)
        page.get_by_role("button", name="Send inquiry").click()
        time.sleep(0.5)
        res["form_shows_errors"] = page.locator("text=Please enter your name.").count() > 0
        page.fill("input[name=name]", "Test Person")
        page.fill("input[name=email]", "test@example.com")
        page.fill("textarea[name=message]", "I would like to book a showroom visit next week.")
        page.get_by_role("button", name="Send inquiry").click()
        time.sleep(1.2)
        res["form_demo_mode_message"] = page.locator("text=Demo mode: nothing was sent").count() > 0
        shot("31-form")
        if mobile:
            page.evaluate("window.scrollTo(0,0)")
            time.sleep(0.6)
            page.get_by_role("button", name="Open menu").click()
            time.sleep(0.6)
            shot("40-menu")
            page.get_by_role("button", name="Close menu").click()

    res["horizontal_overflow_px"] = page.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
    res["console"] = errors[:20]
    res["failed_requests"] = [f for f in failed if "accounts.google" not in f][:20]
    b.close()
    return res


with sync_playwright() as pw:
    report = {
        "desktop": run(pw, "desktop", {"width": 1440, "height": 900}),
        "mobile": run(pw, "mobile", {"width": 390, "height": 844}, mobile=True),
        "reduced": run(pw, "reduced", {"width": 1440, "height": 900}, reduced=True),
    }
print(json.dumps(report, indent=2))
