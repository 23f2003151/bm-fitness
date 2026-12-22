"""Checks for the pointer-motion effects in a headed desktop browser.

  xvfb-run -a -s "-screen 0 1920x1200x24" python3 tests/motion_check.py [base_url]

Moves a real mouse (Playwright input) near headlines, buttons and pictures and
reads back what lib/pointerMotion.ts wrote: that elements move toward the
pointer by the configured amounts, return to rest when it leaves, stop
animating when it is still, that a magnetic button's original area stays
clickable, that the scroll reveals and the drawer still work, and that nothing
moves with reduced motion or on a touch phone.
"""
import json, os
import sys

from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3100"
W, H = 1920, 1200

TRANSLATE = "(sel) => { const e = document.querySelector(sel); return e ? e.style.translate || '' : null; }"
STATS = "() => window.__bmMotion.stats()"


def px(t):
    """'4.2px -1px' -> (4.2, -1.0); '' -> (0, 0)."""
    if not t:
        return (0.0, 0.0)
    parts = [float(v.replace("px", "")) for v in t.split()]
    return (parts[0], parts[1] if len(parts) > 1 else 0.0)


def rect(page, sel):
    return page.evaluate("(s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }", sel)


res = {}
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path="/usr/bin/google-chrome", headless=False)
    ctx = b.new_context(viewport={"width": W, "height": H})
    page = ctx.new_page()
    errors = []
    page.on("console", lambda m: errors.append(m.text) if m.type in ("error", "warning") else None)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(BASE + "/?trace" + os.environ.get("BM_QS", ""), wait_until="domcontentloaded")
    page.wait_for_function("document.getElementById('experience')?.dataset.mode === 'video' && !!window.__bmMotion", timeout=90000)
    page.wait_for_timeout(2600)
    res["registered"] = page.evaluate(STATS)

    # 1. hero headline leans toward the pointer, the drift layer moves against it
    x, y, w, h = rect(page, "h1[data-magnetic]")
    page.mouse.move(x + 40, y + h / 2, steps=12)
    page.wait_for_timeout(900)
    res["hero_h1_left_end"] = px(page.evaluate(TRANSLATE, "h1[data-magnetic]"))
    res["hero_depth_layer"] = px(page.evaluate(TRANSLATE, ".depth"))
    page.mouse.move(x + w - 40, y + h / 2, steps=20)
    page.wait_for_timeout(900)
    res["hero_h1_right_end"] = px(page.evaluate(TRANSLATE, "h1[data-magnetic]"))

    # 2. away from it, it returns to rest, and the loop stops while the mouse is still
    page.mouse.move(W - 120, 140, steps=20)
    page.wait_for_timeout(1800)
    res["hero_h1_after_leaving"] = page.evaluate(TRANSLATE, "h1[data-magnetic]")
    f0 = page.evaluate(STATS)["frames"]
    page.wait_for_timeout(1500)
    f1 = page.evaluate(STATS)
    res["frames_while_mouse_still"] = f1["frames"] - f0
    res["moving_while_mouse_still"] = f1["moving"]

    # 3. magnetic button: pill and label move, the original area stays clickable
    sel = "#experience [data-magnetic=button]"
    bx, by, bw, bh = rect(page, sel)
    # points inside the button's own footprint, where it would be without the magnet:
    # along its middle and across its straight section (the rounded ends leave the corners out)
    HITS = """(s) => { const btn = document.querySelector(s); const r = btn.getBoundingClientRect();
        const mx = parseFloat(btn.style.getPropertyValue('--mag-x')) || 0, my = parseFloat(btn.style.getPropertyValue('--mag-y')) || 0;
        const x = r.left - mx, y = r.top - my, w = r.width, h = r.height; let ok = 0, n = 0;
        for (const fx of [0.04, 0.2, 0.35, 0.5, 0.65, 0.8, 0.96]) { n++; const el = document.elementFromPoint(x + w * fx, y + h * 0.5); if (el && btn.contains(el)) ok++; }
        for (const fx of [0.3, 0.5, 0.7]) for (const fy of [0.08, 0.92]) { n++; const el = document.elementFromPoint(x + w * fx, y + h * fy); if (el && btn.contains(el)) ok++; }
        return ok + '/' + n; }"""
    res["button_footprint_clickable_at_rest"] = page.evaluate(HITS, sel)
    page.mouse.move(bx + bw + 30, by + bh / 2, steps=10)
    page.wait_for_timeout(700)
    mag = page.evaluate("(s) => { const e = document.querySelector(s); return [e.style.getPropertyValue('--mag-x'), e.style.getPropertyValue('--mag-y'), e.querySelector('[data-magnetic-content]').style.translate]; }", sel)
    res["button_pill_and_label"] = mag
    res["button_footprint_clickable_with_pill_moved"] = page.evaluate(HITS, sel)
    page.mouse.move(W - 120, 140, steps=10)
    page.wait_for_timeout(1200)
    res["button_after_leaving"] = page.evaluate("(s) => document.querySelector(s).getAttribute('style')", sel)

    # 4. a chapter heading in the film
    page.evaluate("() => { const el = document.getElementById('experience'); scrollTo(0, el.getBoundingClientRect().top + scrollY + window.__bmTimeline.progressAt(13.2) * (el.offsetHeight - innerHeight)); }")
    page.wait_for_timeout(2600)
    hx, hy, hw, hh = page.evaluate("() => { const e = [...document.querySelectorAll('article h2[data-magnetic]')].find(e => !e.closest('[inert]')); const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }")
    page.mouse.move(hx + hw - 10, hy - 30, steps=12)
    page.wait_for_timeout(900)
    res["chapter_heading"] = px(page.evaluate("() => [...document.querySelectorAll('article h2[data-magnetic]')].find(e => !e.closest('[inert]')).style.translate"))
    res["hidden_chapters_untouched"] = page.evaluate("() => [...document.querySelectorAll('[inert] [data-magnetic]')].every(e => !e.style.translate)")

    # 5. equipment picture: float, tilt, lift; picture inside drifts the other way
    page.mouse.move(W - 120, 140, steps=5)
    page.evaluate("document.getElementById('equipment').scrollIntoView()")
    page.wait_for_timeout(1500)
    page.evaluate("() => { const f = document.querySelector('#equipment [data-float=frame]'); scrollTo(0, scrollY + f.getBoundingClientRect().top - 160); }")
    page.wait_for_timeout(2200)
    fx, fy, fw, fh = rect(page, "#equipment [data-float=frame]")
    page.mouse.move(fx + fw * 0.85, fy + fh * 0.2, steps=14)
    page.wait_for_timeout(1200)
    res["frame_transform"] = page.evaluate("() => document.querySelector('#equipment [data-float=frame]').style.transform")
    res["frame_inner"] = page.evaluate("() => { const i = document.querySelector('#equipment [data-float-inner]'); return [i.style.translate, i.style.scale, i.style.transform.slice(0, 60)]; }")
    page.mouse.move(fx + fw * 0.5, fy + fh + 260, steps=14)
    page.wait_for_timeout(1600)
    res["frame_after_leaving"] = page.evaluate("() => document.querySelector('#equipment [data-float=frame]').style.transform")

    # 6. scroll reveals still run on magnetic headlines
    res["reveal_lines_shown"] = page.evaluate("() => [...document.querySelectorAll('#equipment-title .mask-line')].map(e => getComputedStyle(e).translate)")

    # 7. drawer: picture floats inside it, the page behind stays still
    page.get_by_role("button", name="View details").first.click()
    page.wait_for_timeout(1500)
    dx, dy, dw, dh = rect(page, "dialog[open] [data-float=frame]")
    page.mouse.move(dx + dw * 0.2, dy + dh * 0.7, steps=12)
    page.wait_for_timeout(1200)
    res["drawer_picture"] = page.evaluate("() => document.querySelector('dialog[open] [data-float=frame]').style.transform.slice(0, 80)")
    res["page_behind_drawer_still"] = page.evaluate("() => [...document.querySelectorAll('main [data-magnetic=text]')].every(e => !e.closest('dialog') ? !e.style.translate : true)")
    page.keyboard.press("Escape")
    page.wait_for_timeout(900)

    # 8. the form still takes typing and the buttons still click
    page.evaluate("document.getElementById('contact').scrollIntoView()")
    page.wait_for_timeout(1500)
    page.locator("input[name=name]").click()
    page.keyboard.type("Test Person")
    res["typed_value"] = page.locator("input[name=name]").input_value()

    res["engine_cost"] = page.evaluate(STATS)
    res["console"] = errors[:10]
    ctx.close()

    # reduced motion and a touch phone: nothing moves, no inline styles
    for name, opts in (("reduced_motion", {"reduced_motion": "reduce"}), ("touch_phone", {"is_mobile": True, "has_touch": True, "viewport": {"width": 390, "height": 844}})):
        c2 = b.new_context(**({"viewport": {"width": W, "height": H}} | opts))
        p2 = c2.new_page()
        p2.goto(BASE + "/?trace" + os.environ.get("BM_QS", ""), wait_until="domcontentloaded")
        p2.wait_for_timeout(3000)
        p2.mouse.move(200, 300)
        p2.mouse.move(700, 500, steps=10)
        p2.wait_for_timeout(600)
        res[f"{name}_engine"] = p2.evaluate("() => !!window.__bmMotion")
        res[f"{name}_inline_motion"] = p2.evaluate("() => [...document.querySelectorAll('[data-magnetic], [data-float], .depth')].some(e => e.style.translate || e.style.transform || e.style.getPropertyValue('--mag-x'))")
        c2.close()
    b.close()

print(json.dumps(res, indent=1))
