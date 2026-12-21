"""Screen-record a walk through the showroom film in a headed browser.

  xvfb-run -a -s "-screen 0 1440x900x24" python3 tests/record_walkthrough.py http://localhost:3100 out.mp4

Chrome runs full screen on the virtual display and ffmpeg records the display
itself (x11grab), so the recording shows what was actually painted, not a
re-render. The script scrolls with small wheel steps at a steady pace, as a
slow trackpad swipe does, pauses briefly at each station, reverses through one chapter,
then opens a product drawer.

On a machine without a GPU the film decodes in software, so frame updates are
less frequent than on a laptop with hardware decoding.
"""
import os
import subprocess
import sys
import time

from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3100"
OUT = sys.argv[2] if len(sys.argv) > 2 else "walkthrough.mp4"
W, H = 1440, 900
RAW = OUT + ".raw.mkv"

with sync_playwright() as pw:
    b = pw.chromium.launch(
        executable_path="/usr/bin/google-chrome",
        headless=False,
        args=["--kiosk", f"--window-size={W},{H}", "--window-position=0,0", "--hide-scrollbars", "--autoplay-policy=no-user-gesture-required"],
    )
    ctx = b.new_context(no_viewport=True)
    page = ctx.new_page()
    page.goto(BASE, wait_until="domcontentloaded")
    page.wait_for_function("document.getElementById('experience')?.dataset.mode === 'video'", timeout=90000)
    page.mouse.move(W * 0.62, H * 0.5)
    time.sleep(2.5)

    # the browser's own toolbar sits above the page; record the page area only
    top = H - page.evaluate("innerHeight")
    rec = subprocess.Popen(
        ["ffmpeg", "-v", "error", "-y", "-f", "x11grab", "-framerate", "30", "-video_size", f"{W}x{H}", "-i", os.environ.get("DISPLAY", ":99"),
         "-vf", f"crop={W}:{H - top}:0:{top}", "-c:v", "libx264", "-preset", "ultrafast", "-qp", "10", RAW],
        stdin=subprocess.PIPE,
    )
    time.sleep(2.8)  # the hero entrance

    # the walk runs inside the page so wheel steps keep an exact pace: a few pixels
    # per animation frame, like a slow trackpad swipe, with a pause at each station
    page.evaluate(
        """async () => {
          const el = document.getElementById('experience');
          const yAt = (t) => el.getBoundingClientRect().top + scrollY + window.__bmTimeline.progressAt(t) * (el.offsetHeight - innerHeight);
          const frame = () => new Promise((r) => requestAnimationFrame(r));
          const wait = (ms) => new Promise((r) => setTimeout(r, ms));
          const wheel = (dy) => window.dispatchEvent(new WheelEvent('wheel', { deltaY: dy, bubbles: true, cancelable: true, clientX: innerWidth * 0.62, clientY: innerHeight / 2 }));
          async function to(t, step) {
            const y = yAt(t);
            const dir = Math.sign(y - scrollY);
            while ((y - scrollY) * dir > step * 6) { wheel(step * dir); await frame(); }
            await wait(500);
          }
          for (const [t, dwell] of [[13.0, 1500], [21.8, 1500], [30.0, 1500], [41.2, 1500], [48.6, 2200]]) { await to(t, 2.6); await wait(dwell); }
          await to(39.6, 4);
          await wait(900);
          await to(49.6, 4);
          await wait(800);
        }"""
    )
    # past the film to the equipment, then open a drawer
    page.evaluate("document.getElementById('equipment').scrollIntoView()")
    time.sleep(2.4)
    page.get_by_role("button", name="View details").first.click()
    time.sleep(2.4)
    page.keyboard.press("Escape")
    time.sleep(1.2)

    rec.communicate(b"q")
    b.close()

subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", RAW, "-c:v", "libx264", "-preset", "slow", "-crf", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart", OUT], check=True)
os.remove(RAW)
print(OUT, os.path.getsize(OUT) // 1024, "KB")
