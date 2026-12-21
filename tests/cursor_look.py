"""Capture the Champagne Flow trail exactly as it looks mid-gesture, for tuning.

  xvfb-run -a -s "-screen 0 1920x1200x24" python3 tests/cursor_look.py [base_url] [out_png] [section]

Each gesture is played inside the page as pointer events at 120 Hz (like a real
mouse), and the trail is frozen through the ?trace hook the moment the gesture
ends, then screenshotted at 1:1. section is "hero" (default) or a chapter time.
"""
import json
import sys

import cv2
import numpy as np
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3100"
OUT = sys.argv[2] if len(sys.argv) > 2 else "/tmp/cursor/look.png"
SECTION = sys.argv[3] if len(sys.argv) > 3 else "hero"

PLAY = """async ({ pts, ms, emphasis }) => {
  const f = window.__bmCursor;
  f.unfreeze();
  f.engine.clear();
  f.engine.emphasisTarget = emphasis; f.engine.emphasis = emphasis;
  const send = (x, y) => document.body.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: x, clientY: y, pointerType: 'mouse', pointerId: 1, isPrimary: true }));
  const step = ms / (pts.length - 1);
  const t0 = performance.now();
  for (let i = 0; i < pts.length; i++) {
    while (performance.now() - t0 < i * step) await new Promise(r => setTimeout(r, 1));
    send(pts[i][0], pts[i][1]);
  }
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  f.freeze();
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  return f.engine.count;
}"""


def bezier(p0, p1, p2, p3, n):
    out = []
    for i in range(n + 1):
        t = i / n
        a, b, c, d = (1 - t) ** 3, 3 * (1 - t) ** 2 * t, 3 * (1 - t) * t * t, t ** 3
        out.append((a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]))
    return out


import math

GESTURES = [
    # name, points, duration ms, crop (x, y, w, h), emphasis
    ("fast arc over the windows", bezier((120, 980), (160, 420), (520, 260), (900, 420), 40), 260, (60, 220, 900, 820), 0),
    ("s-curve over the floor", bezier((820, 1080), (1100, 760), (1300, 1120), (1700, 820), 46), 380, (760, 700, 1000, 460), 0),
    ("loop", [(1320 + 130 * math.cos(2 * math.pi * i / 60 * 1.1), 520 + 110 * math.sin(2 * math.pi * i / 60 * 1.1)) for i in range(61)], 620, (1120, 330, 420, 400), 0),
    ("slow drift", [(560 + 6 * i, 640 + 26 * math.sin(i / 7)) for i in range(70)], 1100, (520, 520, 520, 240), 0),
    ("over a button", bezier((300, 1000), (380, 900), (430, 860), (470, 850), 24), 300, (180, 760, 420, 300), 1),
]

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path="/usr/bin/google-chrome", headless=False)
    page = b.new_page(viewport={"width": 1920, "height": 1200})
    page.goto(BASE + "/?trace", wait_until="domcontentloaded")
    page.wait_for_function("document.getElementById('experience')?.dataset.mode === 'video' && !!window.__bmCursor", timeout=90000)
    page.wait_for_timeout(2500)
    if SECTION != "hero":
        page.evaluate(f"() => {{ const el = document.getElementById('experience'); scrollTo(0, el.getBoundingClientRect().top + scrollY + window.__bmTimeline.progressAt({float(SECTION)}) * (el.offsetHeight - innerHeight)); }}")
        page.wait_for_timeout(2500)
    tiles = []
    for name, pts, ms, crop, emph in GESTURES:
        n = page.evaluate(PLAY, {"pts": pts, "ms": ms, "emphasis": emph})
        x, y, w, h = crop
        # full-viewport capture, cropped here: clipped captures leave out the top layer the trail is drawn in
        page.screenshot(path="/tmp/cursor/_t.png")
        im = cv2.imread("/tmp/cursor/_t.png")[y : y + h, x : x + w].copy()
        cv2.imwrite(OUT.replace(".png", f"-{len(tiles)}.png"), im)
        cv2.putText(im, f"{name} ({ms} ms, {n} pts)", (10, 24), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (230, 236, 240), 1, cv2.LINE_AA)
        tiles.append(im)
    page.evaluate("() => window.__bmCursor.unfreeze()")
    b.close()

H = 420
row = [cv2.resize(t, (int(t.shape[1] * H / t.shape[0]), H)) for t in tiles]
top = np.hstack(row[:2])
bot = np.hstack(row[2:])
w = max(top.shape[1], bot.shape[1])
pad = lambda im: cv2.copyMakeBorder(im, 0, 6, 0, w - im.shape[1], cv2.BORDER_CONSTANT, value=(12, 12, 12))
cv2.imwrite(OUT, np.vstack([pad(top), pad(bot)]))
print(OUT)
