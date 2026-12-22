"""Checks for the Champagne Flow cursor trail in a headed desktop browser.

  xvfb-run -a -s "-screen 0 1920x1200x24" python3 tests/cursor_check.py [base_url] [out_dir]

Moves a real mouse (Playwright input, pointerType "mouse") along slow, fast,
circular and irregular paths and records, per check, whether the trail drew,
how many points it held, and screenshots. For the screenshots the trail's
lifetime is stretched through the ?trace debug hook so it can be captured;
the timing checks use the normal settings.

The trail's canvas sits in the browser's top layer, which Playwright leaves out
of clipped screenshots, so each shot is a full-viewport capture cropped after.
"""
import io
import json
import math
import os
import sys
import time

from PIL import Image
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3100"
OUT = sys.argv[2] if len(sys.argv) > 2 else "/tmp/cursor"
os.makedirs(OUT, exist_ok=True)
W, H = 1920, 1200

COUNT = "() => window.__bmCursor ? window.__bmCursor.engine.count : -1"
VISIBLE = "() => { const c = document.querySelector('canvas.champagne-flow'); return c ? getComputedStyle(c).visibility : 'none'; }"
# is every point of the trail inside the tile the canvas currently covers?
INSIDE = """() => { const e = window.__bmCursor.engine, c = document.querySelector('canvas.champagne-flow').getBoundingClientRect();
  let ok = true; for (let k = 0; k < e.count; k++) { const i = (e.head - e.count + k + e.cap) % e.cap;
  if (e.px[i] < c.left || e.px[i] > c.right || e.py[i] < c.top || e.py[i] > c.bottom) ok = false; }
  return { points: e.count, inside: ok, tile: [Math.round(c.left), Math.round(c.top), Math.round(c.width)] }; }"""


def snap(page, name, crop=None):
    img = Image.open(io.BytesIO(page.screenshot()))
    if crop:
        img = img.crop((int(crop["x"]), int(crop["y"]), int(crop["x"] + crop["width"]), int(crop["y"] + crop["height"])))
    img.save(f"{OUT}/{name}.png")


def path(page, pts, steps_per=6, pause=0.0):
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        page.mouse.move(x1, y1, steps=steps_per)
        if pause:
            time.sleep(pause)


def circle(cx, cy, r, n=48, turns=1.0):
    return [(cx + r * math.cos(2 * math.pi * turns * i / n), cy + r * math.sin(2 * math.pi * turns * i / n)) for i in range(n + 1)]


res = {}
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path="/usr/bin/google-chrome", headless=False)
    ctx = b.new_context(viewport={"width": W, "height": H})
    page = ctx.new_page()
    errors = []
    page.on("console", lambda m: errors.append(m.text) if m.type in ("error", "warning") else None)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(BASE + "/?trace" + os.environ.get("BM_QS", ""), wait_until="domcontentloaded")
    page.wait_for_function("document.getElementById('experience')?.dataset.mode === 'video'", timeout=90000)
    page.wait_for_timeout(1500)
    res["canvas_present"] = page.evaluate("() => !!document.querySelector('canvas.champagne-flow')")
    res["canvas_in_top_layer"] = page.evaluate("() => document.querySelector('canvas.champagne-flow')?.matches(':popover-open') ?? false")
    res["canvas_pointer_events"] = page.evaluate("() => getComputedStyle(document.querySelector('canvas.champagne-flow')).pointerEvents")
    res["idle_visibility"] = page.evaluate(VISIBLE)

    # 1. timing with the normal settings: draws while moving, fades and stops after
    page.mouse.move(400, 600)
    path(page, circle(800, 600, 260, 36))
    res["points_while_moving"] = page.evaluate(COUNT)
    res["visibility_while_moving"] = page.evaluate(VISIBLE)
    t0 = time.time()
    while page.evaluate(COUNT) > 0 and time.time() - t0 < 3:
        time.sleep(0.02)
    res["faded_after_stop_ms"] = round((time.time() - t0) * 1000)
    page.wait_for_timeout(150)
    res["visibility_after_fade"] = page.evaluate(VISIBLE)

    # 2. screenshots with a stretched lifetime
    page.evaluate("() => { const c = window.__bmCursor.config; c.__life = { ...c.lifetime }; c.lifetime.min = 2600; c.lifetime.max = 2600; }")

    def shot(name, pts, steps=5, crop=None):
        page.mouse.move(*pts[0])
        page.wait_for_timeout(2800)  # previous trail gone
        path(page, pts, steps)
        page.wait_for_timeout(40)
        res[f"inside_tile_{name}"] = page.evaluate(INSIDE)
        snap(page, name, crop)

    # hero: a loop over the bright windows and the dark floor
    shot("hero-loop", circle(520, 640, 230, 40, 1.15), 4, {"x": 120, "y": 260, "width": 900, "height": 760})
    # irregular, fast flick
    shot("hero-flick", [(300, 900), (520, 760), (760, 900), (980, 640), (1240, 760), (1500, 520)], 3, {"x": 200, "y": 420, "width": 1400, "height": 580})
    # slow, gentle drift
    shot("hero-slow", [(700 + i * 6, 480 + 40 * math.sin(i / 6)) for i in range(60)], 2, {"x": 560, "y": 330, "width": 560, "height": 300})

    # over a button: emphasis, then a click ripple
    btn = page.get_by_role("button", name="Explore the equipment").first.bounding_box()
    bx, by = btn["x"] + btn["width"] * 0.7, btn["y"] + btn["height"] / 2
    page.mouse.move(bx - 260, by - 120)
    page.wait_for_timeout(2800)
    path(page, [(bx - 260, by - 120), (bx - 120, by - 20), (bx, by)], 6)
    page.wait_for_timeout(160)
    res["emphasis_over_button"] = page.evaluate("() => +window.__bmCursor.engine.emphasis.toFixed(2)")
    snap(page, "button-hover", {"x": bx - 330, "y": by - 180, "width": 440, "height": 260})
    page.evaluate("() => { const c = window.__bmCursor.config; c.ripple.__d = c.ripple.duration; c.ripple.duration = 3000; }")
    page.mouse.move(W - 420, 300)  # off the button so the click does nothing
    page.wait_for_timeout(2800)
    page.mouse.down()
    page.mouse.up()
    page.wait_for_timeout(260)
    snap(page, "click-ripple", {"x": W - 480, "y": 240, "width": 120, "height": 120})
    page.evaluate("() => { const c = window.__bmCursor.config; c.ripple.duration = c.ripple.__d; }")

    # a station chapter, while scrolling with the wheel at the same time
    page.evaluate("() => { const el = document.getElementById('experience'); scrollTo(0, el.getBoundingClientRect().top + scrollY + window.__bmTimeline.progressAt(13.2) * (el.offsetHeight - innerHeight)); }")
    page.wait_for_timeout(2600)
    page.mouse.move(1100, 500)
    for i, (x, y) in enumerate(circle(1200, 600, 200, 30, 1.0)):
        page.mouse.move(x, y, steps=3)
        if i % 3 == 0:
            page.mouse.wheel(0, 40)
    page.wait_for_timeout(60)
    res["inside_tile_chapter"] = page.evaluate(INSIDE)
    snap(page, "chapter-scrolling")

    # product drawer: the trail must show above the modal dialog
    page.evaluate("document.getElementById('equipment').scrollIntoView()")
    page.wait_for_timeout(1200)
    page.get_by_role("button", name="View details").first.click()
    page.wait_for_timeout(1200)
    res["drawer_open"] = page.evaluate("() => !!document.querySelector('dialog[open]')")
    res["canvas_above_drawer"] = page.evaluate(
        "() => { const c = document.querySelector('canvas.champagne-flow'); return c.matches(':popover-open'); }"
    )
    shot("drawer", circle(W - 330, 760, 140, 36, 1.1), 4, {"x": W - 640, "y": 520, "width": 640, "height": 500})
    page.keyboard.press("Escape")
    page.wait_for_timeout(800)

    # form fields: no trail over inputs, and none while typing
    page.evaluate("document.getElementById('contact').scrollIntoView()")
    page.wait_for_timeout(1200)
    page.evaluate("() => { const c = window.__bmCursor.config; c.lifetime = { ...c.__life }; }")
    box = page.locator("input[name=name]").bounding_box()
    page.mouse.move(box["x"] - 120, box["y"] - 80)
    page.wait_for_timeout(700)
    page.mouse.move(box["x"] + 20, box["y"] + box["height"] / 2, steps=8)
    page.wait_for_timeout(600)
    path(page, [(box["x"] + 20, box["y"] + 18), (box["x"] + box["width"] - 20, box["y"] + 18), (box["x"] + 40, box["y"] + 18)], 10)
    res["points_while_over_input"] = page.evaluate(COUNT)
    page.mouse.click(box["x"] + 40, box["y"] + box["height"] / 2)
    page.keyboard.type("Test Person")
    page.mouse.move(box["x"] + 200, box["y"] - 160, steps=10)  # out of the field, within the typing pause
    res["points_right_after_typing"] = page.evaluate(COUNT)

    # text selection: dragging across copy pauses the trail
    page.evaluate("document.getElementById('about').scrollIntoView()")
    page.wait_for_timeout(2500)
    para = page.locator("#about p").last.bounding_box()
    page.mouse.move(para["x"] + 4, para["y"] + 8)
    page.wait_for_timeout(600)
    page.mouse.down()
    page.mouse.move(para["x"] + para["width"] - 10, para["y"] + para["height"] - 8, steps=12)
    res["points_while_selecting_text"] = page.evaluate(COUNT)
    page.mouse.up()
    res["text_selected"] = page.evaluate("() => (getSelection() || '').toString().length")

    # resize: the trail still draws, inside its tile, at the new size
    page.set_viewport_size({"width": 1440, "height": 900})
    page.wait_for_timeout(500)
    res["canvas_after_resize"] = page.evaluate("() => { const c = document.querySelector('canvas.champagne-flow'); return [c.width, c.height, c.style.width, innerWidth, innerHeight, devicePixelRatio]; }")
    page.mouse.move(400, 400)
    path(page, circle(1100, 700, 160, 20), 3)
    res["points_after_resize"] = page.evaluate(COUNT)
    res["inside_tile_after_resize"] = page.evaluate(INSIDE)

    # the trail never takes clicks: the element under the pointer is the page's own
    res["element_under_pointer"] = page.evaluate("() => document.elementFromPoint(600, 450)?.tagName")
    res["draw_stats"] = page.evaluate("() => window.__bmCursorStats()")
    res["console"] = errors[:10]
    ctx.close()

    # reduced motion and touch: no trail at all
    for name, opts in (("reduced_motion", {"reduced_motion": "reduce"}), ("touch_phone", {"is_mobile": True, "has_touch": True, "viewport": {"width": 390, "height": 844}})):
        c2 = b.new_context(**({"viewport": {"width": W, "height": H}} | opts))
        p2 = c2.new_page()
        p2.goto(BASE + "/?" + os.environ.get("BM_QS", "").lstrip("&"), wait_until="domcontentloaded")
        p2.wait_for_timeout(2500)
        res[f"{name}_canvas_present"] = p2.evaluate("() => !!document.querySelector('canvas.champagne-flow')")
        c2.close()
    b.close()

print(json.dumps(res, indent=1))
