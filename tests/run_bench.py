"""Run tests/bench_inpage.js in headed Chrome (use xvfb-run on a machine without a display).

  xvfb-run -a python3 tests/run_bench.py http://localhost:3100 1440x900 [label]
"""
import json
import sys

from playwright.sync_api import sync_playwright

base = sys.argv[1]
w, h = (int(x) for x in sys.argv[2].split("x"))
label = sys.argv[3] if len(sys.argv) > 3 else "run"
js = open("tests/bench_inpage.js").read()
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path="/usr/bin/google-chrome", headless=False, args=["--autoplay-policy=no-user-gesture-required"])
    page = b.new_page(viewport={"width": w, "height": h})
    errors = []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.goto(base + ("&" if "?" in base else "?") + "trace", wait_until="domcontentloaded")
    page.wait_for_function("document.getElementById('experience')?.dataset.mode === 'video'", timeout=90000)
    page.wait_for_timeout(1500)
    res = page.evaluate(js)
    res["label"] = label
    res["console_errors"] = errors
    print(json.dumps(res, indent=1))
    json.dump(res, open(f"/tmp/bench-{label}.json", "w"), indent=1)
    b.close()
