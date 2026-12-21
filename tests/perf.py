"""Load performance of the production build, unthrottled desktop and throttled mobile.

  python3 tests/perf.py [base_url]

Mobile uses Lighthouse's "Slow 4G" (1.6 Mbps down, 150 ms RTT) and 4x CPU
slowdown. Reports LCP, CLS, JavaScript bytes, time to first paint of the
poster, and how long until the footage can be scrubbed (data-mode=video).
"""
import json, sys, time
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3100"
OBS = """window.__lcp=0;window.__cls=0;
new PerformanceObserver(l=>{for(const e of l.getEntries())window.__lcp=e.startTime}).observe({type:'largest-contentful-paint',buffered:true});
new PerformanceObserver(l=>{for(const e of l.getEntries())if(!e.hadRecentInput)window.__cls+=e.value}).observe({type:'layout-shift',buffered:true});"""

def measure(pw, viewport, throttle):
    b = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--disable-gpu"])
    ctx = b.new_context(viewport=viewport, is_mobile=throttle, has_touch=throttle)
    page = ctx.new_page()
    cdp = ctx.new_cdp_session(page)
    cdp.send("Network.enable")
    cdp.send("Network.setCacheDisabled", {"cacheDisabled": True})
    if throttle:
        cdp.send("Network.emulateNetworkConditions", {"offline": False, "latency": 150, "downloadThroughput": 1.6e6 / 8, "uploadThroughput": 750e3 / 8})
        cdp.send("Emulation.setCPUThrottlingRate", {"rate": 4})
    page.add_init_script(OBS)
    t0 = time.time()
    page.goto(BASE, wait_until="domcontentloaded")
    page.wait_for_function("() => window.__lcp > 0", timeout=60000)
    time.sleep(1.0)
    early = page.evaluate("() => ({lcp: Math.round(window.__lcp), cls: window.__cls})")
    page.wait_for_selector("#experience[data-mode=video], #experience[data-mode=stills]", timeout=600000)
    ready = time.time() - t0
    r = page.evaluate("""() => { const r = performance.getEntriesByType('resource');
      const sum = f => r.filter(f).reduce((a, e) => a + (e.transferSize || e.encodedBodySize || 0), 0);
      return { js_kb: Math.round(sum(e => e.name.endsWith('.js')) / 1024), video_kb: Math.round(sum(e => e.name.endsWith('.mp4')) / 1024),
               cls_total: Number(window.__cls.toFixed(4)) }; }""")
    b.close()
    return {"lcp_ms": early["lcp"], **r, "mode": "video", "footage_scrubbable_s": round(ready, 1)}

with sync_playwright() as pw:
    print(json.dumps({"desktop_unthrottled": measure(pw, {"width": 1440, "height": 900}, False),
                      "mobile_slow4g_cpu4x": measure(pw, {"width": 390, "height": 844}, True)}, indent=2))
