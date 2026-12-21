// Pointer motion: one shared mouse listener and one animation loop drive every
// pointer-responsive effect on the site.
//
//   data-magnetic="text"    a headline or block of copy leans toward the pointer
//   data-magnetic="button"  a call to action: pill and label are drawn to the pointer
//   data-float="frame"      a framed product picture moves, tilts and lifts
//   data-float="pan"        a full-width picture drifts inside its frame
//   .depth                  the film's overlay copy drifts slightly against the pointer
//
// How it stays out of the way of everything else:
// - It never writes `transform` on an element that something else animates. Text
//   and buttons use the separate CSS `translate` property, which the browser adds
//   on top of any `transform` from the scroll reveals and the film overlays.
//   Framed pictures get a `transform` of their own, but only frames that nothing
//   else transforms are marked. The film canvas is never touched.
// - Elements are only measured while they are on screen (IntersectionObserver),
//   all measurements are read before anything is written, and only within the
//   animation frame.
// - The loop runs only while the pointer moves, the page scrolls under it, or an
//   element is still settling. It stops once everything is at rest, so nothing
//   animates while the mouse is still.
import type { MotionConfig } from "@/data/motion";

type Kind = "text" | "button" | "frame" | "pan" | "depth";

type Item = {
  el: HTMLElement;
  kind: Kind;
  strength: number;
  inner: HTMLElement[];
  content: HTMLElement | null;
  visible: boolean;
  // three spring channels: a, b (direction, -1..1) and c (presence, 0..1)
  a: number;
  b: number;
  c: number;
  va: number;
  vb: number;
  vc: number;
  ta: number;
  tb: number;
  tc: number;
  rest: boolean;
  /** has its own compositor layer while it moves (will-change), so moving it never repaints the text */
  layer: boolean;
  // last measured box (viewport px), the scroll position and time it was measured at
  lx: number;
  ly: number;
  lw: number;
  lh: number;
  ls: number;
  lt: number;
};

const SELECTOR = "[data-magnetic], [data-float], .depth";

function smooth(e0: number, e1: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}
const clamp1 = (x: number) => (x < -1 ? -1 : x > 1 ? 1 : x);
const r2 = (x: number) => Math.round(x * 100) / 100;

export class PointerMotion {
  private cfg: MotionConfig;
  private items = new Map<Element, Item>();
  private io: IntersectionObserver;
  private mo: MutationObserver;
  private raf = 0;
  private rescanRaf = 0;
  private last = 0;
  private dirty = false;
  private px = 0;
  private py = 0;
  private dpr = 1;
  private has = false;
  private destroyed = false;

  private trace = typeof location !== "undefined" && location.search.includes("trace");
  private times = new Float32Array(600);
  private n = 0;

  constructor(cfg: MotionConfig) {
    this.cfg = cfg;
    this.io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const it = this.items.get(e.target);
          if (it) it.visible = e.isIntersecting;
        }
        this.wake();
      },
      { rootMargin: "120px" },
    );
    this.mo = new MutationObserver(() => this.scheduleRescan());
    this.mo.observe(document.body, { childList: true, subtree: true });
    this.rescan();

    window.addEventListener("pointermove", this.onMove, { passive: true });
    document.addEventListener("pointerout", this.onOut, { passive: true });
    window.addEventListener("scroll", this.onScroll, { passive: true });
    window.addEventListener("resize", this.onScroll, { passive: true });
    window.addEventListener("blur", this.onLeave);

    if (this.trace) {
      (window as unknown as { __bmMotion: unknown }).__bmMotion = { engine: this, config: cfg, stats: () => this.stats() };
    }
  }

  destroy() {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    cancelAnimationFrame(this.rescanRaf);
    this.io.disconnect();
    this.mo.disconnect();
    window.removeEventListener("pointermove", this.onMove);
    document.removeEventListener("pointerout", this.onOut);
    window.removeEventListener("scroll", this.onScroll);
    window.removeEventListener("resize", this.onScroll);
    window.removeEventListener("blur", this.onLeave);
    for (const it of this.items.values()) this.clearStyles(it);
    this.items.clear();
  }

  // ------------------------------------------------------------------ registry
  private scheduleRescan() {
    if (this.rescanRaf || this.destroyed) return;
    this.rescanRaf = requestAnimationFrame(() => {
      this.rescanRaf = 0;
      this.rescan();
    });
  }

  /** Pick up elements React has added and forget the ones it has removed. */
  private rescan() {
    for (const el of this.items.keys()) {
      if (!el.isConnected) {
        this.io.unobserve(el);
        this.items.delete(el);
      }
    }
    document.querySelectorAll<HTMLElement>(SELECTOR).forEach((el) => {
      if (this.items.has(el)) return;
      const kind = this.kindOf(el);
      if (!kind) return;
      const s = parseFloat(el.dataset.strength || "");
      const it: Item = {
        el,
        kind,
        strength: Number.isFinite(s) ? s : this.cfg.text.strength,
        inner: kind === "frame" || kind === "pan" ? Array.from(el.querySelectorAll<HTMLElement>("[data-float-inner]")) : [],
        content: kind === "button" ? el.querySelector<HTMLElement>("[data-magnetic-content]") : null,
        visible: false,
        a: 0,
        b: 0,
        c: 0,
        va: 0,
        vb: 0,
        vc: 0,
        ta: 0,
        tb: 0,
        tc: 0,
        rest: true,
        layer: false,
        lx: 0,
        ly: 0,
        lw: 0,
        lh: 0,
        ls: 0,
        lt: -1e9,
      };
      this.items.set(el, it);
      this.io.observe(el);
    });
    // inner pictures can be swapped by React without the frame changing
    for (const it of this.items.values()) {
      if (it.kind === "frame" || it.kind === "pan") it.inner = Array.from(it.el.querySelectorAll<HTMLElement>("[data-float-inner]"));
    }
  }

  private kindOf(el: HTMLElement): Kind | null {
    const m = el.dataset.magnetic;
    if (m === "text" || m === "button") return m;
    const f = el.dataset.float;
    if (f === "frame" || f === "pan") return f;
    if (el.classList.contains("depth")) return "depth";
    return null;
  }

  // ------------------------------------------------------------------ input
  private onMove = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    this.px = e.clientX;
    this.py = e.clientY;
    this.has = true;
    this.wake();
  };

  private onOut = (e: PointerEvent) => {
    if (!e.relatedTarget) this.onLeave();
  };

  private onLeave = () => {
    this.has = false;
    this.wake();
  };

  private onScroll = () => {
    // the page moving under a still pointer changes what the pointer is near
    if (this.has) this.wake();
  };

  private wake() {
    this.dirty = true;
    if (this.raf || this.destroyed) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  // ------------------------------------------------------------------ loop
  private frame = (now: number) => {
    this.raf = 0;
    if (this.destroyed) return;
    const t0 = this.trace ? performance.now() : 0;
    const dt = Math.max(0, Math.min(0.05, (now - this.last) / 1000));
    this.last = now;

    if (this.dirty) {
      this.dirty = false;
      this.dpr = window.devicePixelRatio || 1;
      this.targets();
    }
    let moving = false;
    for (const it of this.items.values()) {
      if (it.rest) continue;
      this.step(it, dt);
      this.write(it);
      if (!it.rest) moving = true;
    }

    if (this.trace) this.times[this.n++ % this.times.length] = performance.now() - t0;
    if (moving || this.dirty) this.raf = requestAnimationFrame(this.frame);
  };

  /** Where each element should be for the current pointer position. Reads only, no writes. */
  private targets() {
    const cfg = this.cfg;
    const vw = window.innerWidth,
      vh = window.innerHeight;
    let modal: Element | null = null;
    try {
      modal = document.querySelector("dialog:modal");
    } catch {
      modal = document.querySelector("dialog[open]");
    }
    const px = this.px,
      py = this.py;
    const sy = window.scrollY,
      now = performance.now();

    for (const it of this.items.values()) {
      let ta = 0,
        tb = 0,
        tc = 0;
      const live = this.has && it.visible && !it.el.closest("[inert]") && (!modal || modal.contains(it.el));
      if (live && it.kind === "depth") {
        ta = clamp1((px / vw) * 2 - 1);
        tb = clamp1((py / vh) * 2 - 1);
      } else if (live && !(it.kind === "button" && (it.el as HTMLButtonElement).disabled) && this.near(it, sy, now)) {
        const r = it.el.getBoundingClientRect();
        it.lx = r.left;
        it.ly = r.top;
        it.lw = r.width;
        it.lh = r.height;
        it.ls = sy;
        it.lt = now;
        if (r.width > 0 && r.height > 0) {
          // undo this element's own offset so it never chases itself
          const [ox, oy] = this.offset(it);
          const cx = r.left + r.width / 2 - ox,
            cy = r.top + r.height / 2 - oy;
          const hw = r.width / 2,
            hh = r.height / 2;
          const radius = it.kind === "text" ? cfg.text.radius : it.kind === "button" ? cfg.button.radius : cfg.image.radius;
          const dx = px - cx,
            dy = py - cy;
          const ex = Math.max(0, Math.abs(dx) - hw),
            ey = Math.max(0, Math.abs(dy) - hh);
          const f = 1 - smooth(0, radius, Math.hypot(ex, ey));
          if (f > 0) {
            const reach = it.kind === "text" ? radius * 0.5 : it.kind === "button" ? radius * 0.35 : 0;
            ta = clamp1(dx / (hw + reach)) * f;
            tb = clamp1(dy / (hh + reach)) * f;
            tc = f;
          }
        }
      }
      if (ta !== it.ta || tb !== it.tb || tc !== it.tc) {
        it.ta = ta;
        it.tb = tb;
        it.tc = tc;
        it.rest = false;
      }
    }
  }

  /**
   * Could the pointer be within reach of this element? Answered from its last
   * measured box, so elements far from the pointer are not measured at all. The
   * box is shifted by the scroll since then and widened by that distance plus a
   * margin (elements in sticky parts of the page do not move with the scroll), and
   * a box older than 600 ms is always measured again.
   */
  private near(it: Item, sy: number, now: number) {
    if (now - it.lt > 600 || it.ta || it.tb || it.tc) return true;
    const ds = sy - it.ls;
    const pad = this.cfg.text.radius + Math.abs(ds) + 120;
    const top = it.ly - ds;
    return (
      this.px > it.lx - pad && this.px < it.lx + it.lw + pad && this.py > Math.min(top, it.ly) - pad && this.py < Math.max(top, it.ly) + it.lh + pad
    );
  }

  /** The element's own current offset in px, as last written. */
  private offset(it: Item): [number, number] {
    const cfg = this.cfg;
    if (it.kind === "text") return [it.a * it.strength, it.b * it.strength * cfg.text.vertical];
    if (it.kind === "button") return [it.a * cfg.button.pill, it.b * cfg.button.pill];
    if (it.kind === "frame") return [it.a * cfg.image.move, it.b * cfg.image.move];
    return [0, 0];
  }

  private spring(it: Item) {
    const c = this.cfg;
    if (it.kind === "text") return c.text;
    if (it.kind === "button") return c.button;
    if (it.kind === "depth") return c.depth;
    return c.image;
  }

  private step(it: Item, dt: number) {
    const { stiffness: k, damping: d } = this.spring(it);
    // small fixed steps keep the spring stable at any frame rate
    let left = dt;
    while (left > 1e-6) {
      const h = Math.min(left, 1 / 240);
      left -= h;
      it.va += (k * (it.ta - it.a) - d * it.va) * h;
      it.vb += (k * (it.tb - it.b) - d * it.vb) * h;
      it.vc += (k * (it.tc - it.c) - d * it.vc) * h;
      it.a += it.va * h;
      it.b += it.vb * h;
      it.c += it.vc * h;
    }
    const eps = 0.0015,
      veps = 0.01;
    if (
      Math.abs(it.ta - it.a) < eps &&
      Math.abs(it.tb - it.b) < eps &&
      Math.abs(it.tc - it.c) < eps &&
      Math.abs(it.va) < veps &&
      Math.abs(it.vb) < veps &&
      Math.abs(it.vc) < veps
    ) {
      it.a = it.ta;
      it.b = it.tb;
      it.c = it.tc;
      it.va = it.vb = it.vc = 0;
      it.rest = true;
    }
  }

  // ------------------------------------------------------------------ output
  private write(it: Item) {
    const cfg = this.cfg;
    const zero = it.rest && it.ta === 0 && it.tb === 0 && it.tc === 0;
    if (zero) {
      this.clearStyles(it);
      return;
    }
    const s = it.el.style;
    switch (it.kind) {
      case "text": {
        if (!it.layer) {
          s.willChange = "translate";
          it.layer = true;
        }
        // once settled, sit on whole device pixels so the type stays crisp
        const k = it.rest ? this.dpr : 100;
        const x = Math.round(it.a * it.strength * k) / k,
          y = Math.round(it.b * it.strength * cfg.text.vertical * k) / k;
        s.translate = `${x}px ${y}px`;
        break;
      }
      case "depth": {
        s.translate = `${r2(-it.a * cfg.depth.x)}px ${r2(-it.b * cfg.depth.y)}px`;
        break;
      }
      case "button": {
        const b = cfg.button;
        s.setProperty("--mag-x", `${r2(it.a * b.pill)}px`);
        s.setProperty("--mag-y", `${r2(it.b * b.pill)}px`);
        if (it.content) it.content.style.translate = `${r2(it.a * (b.content - b.pill))}px ${r2(it.b * (b.content - b.pill))}px`;
        break;
      }
      case "frame": {
        const m = cfg.image;
        s.transform =
          `perspective(${m.perspective}px) translate3d(${r2(it.a * m.move)}px, ${r2(it.b * m.move)}px, 0) ` +
          `rotateX(${r2(-it.b * m.tilt)}deg) rotateY(${r2(it.a * m.tilt)}deg) scale(${(1 + (m.scale - 1) * it.c).toFixed(4)})`;
        for (const el of it.inner) {
          el.style.translate = `${r2(-it.a * m.inner)}px ${r2(-it.b * m.inner)}px`;
          el.style.scale = (1 + (m.innerScale - 1) * it.c).toFixed(4);
        }
        break;
      }
      case "pan": {
        const m = cfg.image;
        for (const el of it.inner) {
          el.style.translate = `${r2(-it.a * m.pan)}px ${r2(-it.b * m.pan)}px`;
          el.style.scale = (1 + (m.panScale - 1) * it.c).toFixed(4);
        }
        break;
      }
    }
  }

  private clearStyles(it: Item) {
    const s = it.el.style;
    if (it.layer) {
      s.willChange = "";
      it.layer = false;
    }
    if (it.kind === "text" || it.kind === "depth") s.translate = "";
    else if (it.kind === "button") {
      s.removeProperty("--mag-x");
      s.removeProperty("--mag-y");
      if (it.content) it.content.style.translate = "";
    } else {
      if (it.kind === "frame") s.transform = "";
      for (const el of it.inner) {
        el.style.translate = "";
        el.style.scale = "";
      }
    }
  }

  private stats() {
    const n = Math.min(this.n, this.times.length);
    const xs = Array.from(this.times.subarray(0, n)).sort((a, b) => a - b);
    const q = (p: number) => (xs.length ? +xs[Math.min(xs.length - 1, Math.floor(p * xs.length))].toFixed(3) : null);
    let visible = 0,
      moving = 0;
    for (const it of this.items.values()) {
      if (it.visible) visible++;
      if (!it.rest) moving++;
    }
    return { items: this.items.size, visible, moving, frames: this.n, frame_ms_p50: q(0.5), frame_ms_p95: q(0.95), frame_ms_max: q(0.999) };
  }
}
