"""Measure load performance on a production build with throttling.

  python3 tests/perf.py [base_url]

Profiles: desktop (no throttling) and mobile (Lighthouse "Slow 4G": 1.6 Mbps
down, 750 kbps up, 150 ms RTT, 4x CPU slowdown). Reports LCP, CLS, time until
the first scene's frames are ready, bytes transferred before ready, and JS bytes.
"""
import json
import sys
import time

from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3100"

OBSERVE = """
window.__lcp = 0; window.__cls = 0;
new PerformanceObserver(l => { for (const e of l.getEntries()) window.__lcp = e.startTime; }).observe({type: 'largest-contentful-paint', buffered: true});
new PerformanceObserver(l => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({type: 'layout-shift', buffered: true});
"""


def measure(pw, name, viewport, throttle):
    b = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--disable-gpu"])
    ctx = b.new_context(viewport=viewport, is_mobile=throttle, has_touch=throttle)
    page = ctx.new_page()
    cdp = ctx.new_cdp_session(page)
    cdp.send("Network.enable")
    cdp.send("Network.setCacheDisabled", {"cacheDisabled": True})
    if throttle:
        cdp.send("Network.emulateNetworkConditions", {"offline": False, "latency": 150, "downloadThroughput": 1.6e6 / 8, "uploadThroughput": 750e3 / 8})
        cdp.send("Emulation.setCPUThrottlingRate", {"rate": 4})
    page.add_init_script(OBSERVE)
    t0 = time.time()
    page.goto(BASE, wait_until="domcontentloaded")
    page.wait_for_function("() => document.querySelector('[role=status]')?.textContent?.includes('Floor loaded')", timeout=120000)
    ready = time.time() - t0
    time.sleep(1.5)
    res = page.evaluate(
        """() => {
        const r = performance.getEntriesByType('resource');
        const sum = f => r.filter(f).reduce((a, e) => a + (e.transferSize || e.encodedBodySize || 0), 0);
        const nav = performance.getEntriesByType('navigation')[0];
        return {
          lcp_ms: Math.round(window.__lcp),
          cls: Number(window.__cls.toFixed(4)),
          ttfb_ms: Math.round(nav.responseStart),
          js_kb: Math.round(sum(e => e.name.endsWith('.js')) / 1024),
          frames_kb: Math.round(sum(e => e.name.includes('/sequences/')) / 1024),
          frames_requested: r.filter(e => e.name.includes('/sequences/')).length,
          total_kb: Math.round((sum(() => true) + (nav.transferSize || 0)) / 1024),
        };
    }"""
    )
    res["first_scene_ready_s"] = round(ready, 2)
    b.close()
    return res


with sync_playwright() as pw:
    out = {
        "desktop_unthrottled": measure(pw, "d", {"width": 1440, "height": 900}, False),
        "mobile_slow4g_cpu4x": measure(pw, "m", {"width": 390, "height": 844}, True),
    }
print(json.dumps(out, indent=2))
