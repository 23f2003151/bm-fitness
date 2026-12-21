// Champagne Flow: a fine ribbon of light that trails the mouse pointer.
//
// Drawing happens on its own small transparent canvas, a square tile just large
// enough for the longest trail, which is moved (by transform only) to wherever
// the trail is. A full-viewport canvas would make the GPU composite a whole
// screen of transparent pixels over the film on every frame; at 1920×1200 the
// tile is about a fifth of that. It has pointer-events: none and lives in the browser's top
// layer (a manual popover), so it also shows over the product drawer, which is a
// modal <dialog>. The native pointer is never hidden.
//
// Cost control: pointer samples go into a fixed-size ring buffer of typed arrays;
// nothing is allocated per sample apart from the browser's coalesced-event list.
// A requestAnimationFrame loop runs only while there is something to draw and
// stops, hiding the canvas, as soon as the trail has faded. Each frame clears only
// the area drawn the frame before, and draws four filled shapes and two thin
// strokes, so it costs a fraction of a millisecond. No layout is read on pointer
// movement, and moving the tile is a transform, which needs no layout either.
//
// Shape: the samples are smoothed with quadratic curves through their midpoints,
// sampled into a centre line, and every layer is a filled outline whose width
// tapers from the head to nothing at the tail, so there are no seams or beads.
// Opacity fades along the trail with a gradient from head to tail.
import type { CursorConfig } from "@/data/cursor";

const INTERACTIVE = 'a[href], button, [role="button"], [role="switch"], [role="tab"], [role="link"], summary, label[for], [data-cursor="emphasis"]';
const EDITABLE =
  'input:not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="checkbox"]):not([type="radio"]), textarea, select, [contenteditable=""], [contenteditable="true"]';

type Ripple = { x: number; y: number; t: number; size: number };

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export class ChampagneFlow {
  private c: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private cfg: CursorConfig;

  // ring buffer of pointer samples
  private cap: number;
  private px: Float32Array;
  private py: Float32Array;
  private born: Float64Array;
  private dies: Float64Array;
  private head = 0;
  private count = 0;

  // scratch for the smoothed centre line (2 samples per point)
  private cx: Float32Array;
  private cy: Float32Array;
  private ca: Float32Array;
  private nx: Float32Array;
  private ny: Float32Array;
  private len: Float32Array;

  private speed = 0;
  private lastX = 0;
  private lastY = 0;
  private lastT = 0;

  private emphasis = 0;
  private emphasisTarget = 0;
  private overEditable = false;
  private typingUntil = 0;
  private down = false;
  private downX = 0;
  private downY = 0;
  private downOnControl = false;
  private dragging = false;

  private ripples: Ripple[] = [];
  private raf = 0;
  private frameT = 0;
  private dpr = 1;
  // the tile: its size and where it sits in the viewport (CSS px)
  private tile = 0;
  private ox = -1e5;
  private oy = -1e5;
  private pad = 0;
  // area drawn last frame (viewport CSS px), cleared before the next
  private dx0 = 0;
  private dy0 = 0;
  private dx1 = 0;
  private dy1 = 0;
  private visible = false;
  private destroyed = false;
  private mo: MutationObserver | null = null;

  private colors: { core: [number, number, number]; glow: [number, number, number]; edge: [number, number, number] };

  // debug numbers for ?trace sessions
  private trace = typeof location !== "undefined" && location.search.includes("trace");
  private drawTimes = new Float32Array(600);
  private drawN = 0;
  /** ?trace only: hold the trail exactly as it is at this moment, for screenshots. */
  private frozenAt = 0;

  constructor(canvas: HTMLCanvasElement, cfg: CursorConfig) {
    this.c = canvas;
    this.cfg = cfg;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no 2d context");
    this.ctx = ctx;
    this.cap = cfg.maxPoints;
    this.px = new Float32Array(this.cap);
    this.py = new Float32Array(this.cap);
    this.born = new Float64Array(this.cap);
    this.dies = new Float64Array(this.cap);
    const m = this.cap * 2;
    this.cx = new Float32Array(m);
    this.cy = new Float32Array(m);
    this.ca = new Float32Array(m);
    this.nx = new Float32Array(m);
    this.ny = new Float32Array(m);
    this.len = new Float32Array(m);
    this.colors = { core: rgb(cfg.colors.core), glow: rgb(cfg.colors.glow), edge: rgb(cfg.colors.edge) };

    this.resize();
    this.c.style.visibility = "hidden";
    this.toTop();

    window.addEventListener("pointermove", this.onMove, { passive: true });
    window.addEventListener("pointerdown", this.onDown, { passive: true });
    window.addEventListener("pointerup", this.onUp, { passive: true });
    window.addEventListener("pointercancel", this.onUp, { passive: true });
    document.addEventListener("pointerover", this.onOver, { passive: true });
    document.addEventListener("pointerout", this.onOut, { passive: true });
    window.addEventListener("keydown", this.onKey, { passive: true });
    window.addEventListener("resize", this.onResize, { passive: true });
    window.addEventListener("blur", this.clear);
    document.addEventListener("visibilitychange", this.onVisibility);

    // stay above modal dialogs (the product drawer) by re-entering the top layer when one opens
    this.mo = new MutationObserver(() => this.toTop());
    this.mo.observe(document.body, { subtree: true, attributes: true, attributeFilter: ["open"] });

    if (this.trace) {
      const w = window as unknown as { __bmCursor: unknown; __bmCursorStats: () => unknown };
      w.__bmCursor = {
        config: cfg,
        engine: this,
        freeze: () => (this.frozenAt = performance.now()),
        unfreeze: () => {
          this.frozenAt = 0;
          this.start();
        },
      };
      w.__bmCursorStats = () => this.stats();
    }
  }

  destroy() {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener("pointermove", this.onMove);
    window.removeEventListener("pointerdown", this.onDown);
    window.removeEventListener("pointerup", this.onUp);
    window.removeEventListener("pointercancel", this.onUp);
    document.removeEventListener("pointerover", this.onOver);
    document.removeEventListener("pointerout", this.onOut);
    window.removeEventListener("keydown", this.onKey);
    window.removeEventListener("resize", this.onResize);
    window.removeEventListener("blur", this.clear);
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.mo?.disconnect();
    try {
      if (this.c.matches(":popover-open")) this.c.hidePopover();
    } catch {}
  }

  // ------------------------------------------------------------------ input
  private suppressed(now: number) {
    return this.overEditable || this.dragging || now < this.typingUntil;
  }

  private onMove = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    const now = performance.now();
    if (this.down && !this.dragging && !this.downOnControl && Math.hypot(e.clientX - this.downX, e.clientY - this.downY) > 6) {
      // selecting text or dragging something: get out of the way until the button is released
      this.dragging = true;
    }
    if (this.suppressed(now)) {
      this.lastT = 0;
      return;
    }
    const list = typeof e.getCoalescedEvents === "function" ? e.getCoalescedEvents() : null;
    if (list && list.length > 1) for (const ev of list) this.add(ev.clientX, ev.clientY, now);
    else this.add(e.clientX, e.clientY, now);
    this.start();
  };

  private add(x: number, y: number, now: number) {
    const cfg = this.cfg;
    if (this.lastT) {
      const d = Math.hypot(x - this.lastX, y - this.lastY);
      const dt = Math.max(1, now - this.lastT);
      this.speed = this.speed * 0.75 + (d / dt) * 0.25;
    } else this.speed = 0;
    this.lastX = x;
    this.lastY = y;
    this.lastT = now;

    const k = Math.min(1, this.speed / cfg.speedForMaxLife);
    const life = cfg.lifetime.min + (cfg.lifetime.max - cfg.lifetime.min) * k;
    if (this.count > 0) {
      const last = (this.head - 1 + this.cap) % this.cap;
      // too close to the last sample: move the head instead of adding a point
      if (Math.hypot(x - this.px[last], y - this.py[last]) < cfg.minSpacing) {
        this.px[last] = x;
        this.py[last] = y;
        this.born[last] = now;
        this.dies[last] = Math.max(this.dies[last], now + life);
        return;
      }
      // the trail always fades from its tail: a point never outlives the one after it
      const prevDies = this.dies[last];
      this.write(x, y, now, Math.max(now + life, prevDies + 1));
    } else this.write(x, y, now, now + life);
  }

  private write(x: number, y: number, born: number, dies: number) {
    this.px[this.head] = x;
    this.py[this.head] = y;
    this.born[this.head] = born;
    this.dies[this.head] = dies;
    this.head = (this.head + 1) % this.cap;
    if (this.count < this.cap) this.count++;
  }

  private onDown = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    const t = e.target instanceof Element ? e.target : null;
    this.down = true;
    this.downX = e.clientX;
    this.downY = e.clientY;
    this.downOnControl = !!t?.closest(INTERACTIVE);
    if (!this.cfg.ripple.enabled || this.overEditable || t?.closest(EDITABLE)) return;
    if (this.ripples.length >= 4) this.ripples.shift();
    this.ripples.push({ x: e.clientX, y: e.clientY, t: performance.now(), size: this.downOnControl ? 1.25 : 1 });
    this.start();
  };

  private onUp = () => {
    this.down = false;
    this.dragging = false;
  };

  private onOver = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    const t = e.target instanceof Element ? e.target : null;
    this.overEditable = !!t?.closest(EDITABLE);
    this.emphasisTarget = !this.overEditable && t?.closest(INTERACTIVE) ? 1 : 0;
  };

  private onOut = (e: PointerEvent) => {
    // relatedTarget is null when the pointer leaves the window
    if (!e.relatedTarget) this.clear();
  };

  private onKey = () => {
    const a = document.activeElement;
    if (a && a.matches(EDITABLE)) this.typingUntil = performance.now() + this.cfg.typingPauseMs;
  };

  private onResize = () => {
    this.resize();
    this.clear();
  };

  private onVisibility = () => {
    if (document.hidden) this.clear();
  };

  /** Drop the whole trail now: the window lost focus or the pointer left it. */
  clear = () => {
    this.count = 0;
    this.ripples.length = 0;
    this.lastT = 0;
    this.wipe();
    this.stop();
  };

  // ------------------------------------------------------------------ canvas
  private resize() {
    const cfg = this.cfg;
    this.dpr = Math.min(cfg.dprCap, window.devicePixelRatio || 1);
    // widest the trail can get to either side of its centre line, hover emphasis included
    this.pad = (cfg.edgeWidth * 1.25 * (1 + cfg.hoverBoost)) / 2 + cfg.strands.spread + 6;
    const px = Math.ceil((cfg.maxLength + 2 * this.pad + 64) * this.dpr);
    this.c.width = px;
    this.c.height = px;
    this.tile = px / this.dpr;
    this.c.style.width = this.c.style.height = `${this.tile}px`;
    this.ox = this.oy = -1e5;
    this.dx1 = this.dy1 = 0;
    this.place(0, 0, 0, 0, 0, 0);
  }

  /**
   * Keep the area x0..x1, y0..y1 (viewport CSS px) inside the tile. The tile only
   * moves when that area no longer fits; when it is wider than the tile, the head
   * (hx, hy) wins.
   */
  private place(x0: number, y0: number, x1: number, y1: number, hx: number, hy: number) {
    const t = this.tile;
    if (x0 >= this.ox && y0 >= this.oy && x1 <= this.ox + t && y1 <= this.oy + t) return;
    const mx = x1 - x0 > t ? hx : (x0 + x1) / 2;
    const my = y1 - y0 > t ? hy : (y0 + y1) / 2;
    // on whole device pixels, so the tile is never resampled
    const d = this.dpr;
    this.ox = Math.round((mx - t / 2) * d) / d;
    this.oy = Math.round((my - t / 2) * d) / d;
    this.c.style.transform = `translate3d(${this.ox}px,${this.oy}px,0)`;
    this.ctx.setTransform(d, 0, 0, d, -this.ox * d, -this.oy * d);
  }

  /** Put the canvas in the top layer, above anything already there (such as an open dialog). */
  private toTop() {
    const c = this.c as HTMLCanvasElement & { showPopover?: () => void; hidePopover?: () => void };
    if (typeof c.showPopover !== "function") return;
    try {
      if (c.matches(":popover-open")) c.hidePopover?.();
      c.showPopover();
    } catch {}
  }

  private start() {
    if (this.raf || this.destroyed) return;
    if (!this.visible) {
      this.c.style.visibility = "visible";
      this.visible = true;
    }
    this.frameT = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  private stop() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    if (this.visible) {
      this.c.style.visibility = "hidden";
      this.visible = false;
    }
  }

  private wipe() {
    if (this.dx1 > this.dx0 && this.dy1 > this.dy0) this.ctx.clearRect(this.dx0, this.dy0, this.dx1 - this.dx0, this.dy1 - this.dy0);
    this.dx0 = this.dy0 = this.dx1 = this.dy1 = 0;
  }

  // ------------------------------------------------------------------ drawing
  private frame = (frameNow: number) => {
    this.raf = 0;
    if (this.destroyed) return;
    const now = this.frozenAt || frameNow;
    const t0 = this.trace ? performance.now() : 0;
    // the frame timestamp can be a little older than the moment start() ran
    const dt = Math.max(0, Math.min(64, now - this.frameT));
    this.frameT = now;
    this.emphasis += (this.emphasisTarget - this.emphasis) * Math.min(1, dt / 110);

    // expire from the tail
    while (this.count > 0) {
      const tail = (this.head - this.count + this.cap) % this.cap;
      if (this.dies[tail] > now) break;
      this.count--;
    }
    // never longer than maxLength, however fast the pointer moved
    if (this.count > 2) {
      let total = 0;
      for (let k = this.count - 1; k > 0; k--) {
        const i = (this.head - this.count + k + this.cap) % this.cap;
        const j = (i - 1 + this.cap) % this.cap;
        total += Math.hypot(this.px[i] - this.px[j], this.py[i] - this.py[j]);
        if (total > this.cfg.maxLength) {
          this.count -= k;
          break;
        }
      }
    }
    while (this.ripples.length && now - this.ripples[0].t >= this.cfg.ripple.duration) this.ripples.shift();

    // clear last frame's marks while the tile is still where they were drawn
    this.wipe();
    const m = this.count >= 2 ? this.build(now) : 0;
    this.fit(m);
    if (m) this.drawTrail(m, now);
    for (const r of this.ripples) this.drawRipple(r, now);

    if (this.trace) {
      this.drawTimes[this.drawN % this.drawTimes.length] = performance.now() - t0;
      this.drawN++;
    }
    // keep going while any point or ripple is alive (a single point draws nothing yet)
    if (this.frozenAt) return;
    if (this.count > 0 || this.ripples.length) this.raf = requestAnimationFrame(this.frame);
    else this.stop();
  };

  private grow(x: number, y: number, r: number) {
    if (this.dx1 === 0 && this.dy1 === 0) {
      this.dx0 = x - r;
      this.dy0 = y - r;
      this.dx1 = x + r;
      this.dy1 = y + r;
      return;
    }
    if (x - r < this.dx0) this.dx0 = x - r;
    if (y - r < this.dy0) this.dy0 = y - r;
    if (x + r > this.dx1) this.dx1 = x + r;
    if (y + r > this.dy1) this.dy1 = y + r;
  }

  /** Smooth the samples into a centre line with normals and running length; returns its sample count. */
  private build(now: number) {
    const n = this.count;
    const start = (this.head - n + this.cap) % this.cap;
    const at = (k: number) => (start + k) % this.cap;
    const age = (k: number) => {
      const i = at(k);
      return Math.max(0, Math.min(1, (this.dies[i] - now) / Math.max(1, this.dies[i] - this.born[i])));
    };

    // centre line: quadratic curves through the midpoints of the samples
    const { cx, cy, ca } = this;
    let m = 0;
    const push = (x: number, y: number, a: number) => {
      cx[m] = x;
      cy[m] = y;
      ca[m] = a;
      m++;
    };
    push(this.px[at(0)], this.py[at(0)], age(0));
    for (let k = 1; k < n - 1; k++) {
      const i0 = at(k - 1),
        i1 = at(k),
        i2 = at(k + 1);
      const ax = (this.px[i0] + this.px[i1]) / 2,
        ay = (this.py[i0] + this.py[i1]) / 2;
      const bx = (this.px[i1] + this.px[i2]) / 2,
        by = (this.py[i1] + this.py[i2]) / 2;
      const a0 = (age(k - 1) + age(k)) / 2,
        a1 = (age(k) + age(k + 1)) / 2;
      // s = 0.5 and s = 1 along the curve
      push(0.25 * ax + 0.5 * this.px[i1] + 0.25 * bx, 0.25 * ay + 0.5 * this.py[i1] + 0.25 * by, (a0 + a1) / 2);
      push(bx, by, a1);
    }
    push(this.px[at(n - 1)], this.py[at(n - 1)], age(n - 1));

    // normals and running length from the tail
    const { nx, ny, len } = this;
    len[0] = 0;
    for (let j = 0; j < m; j++) {
      const j0 = j > 0 ? j - 1 : j,
        j1 = j < m - 1 ? j + 1 : j;
      let tx = cx[j1] - cx[j0],
        ty = cy[j1] - cy[j0];
      const l = Math.hypot(tx, ty);
      if (l > 1e-4) {
        tx /= l;
        ty /= l;
        nx[j] = -ty;
        ny[j] = tx;
      } else if (j > 0) {
        nx[j] = nx[j - 1];
        ny[j] = ny[j - 1];
      } else {
        nx[j] = 0;
        ny[j] = 1;
      }
      if (j > 0) len[j] = len[j - 1] + Math.hypot(cx[j] - cx[j - 1], cy[j] - cy[j - 1]);
    }
    return m;
  }

  /** Move the tile, if it has to, so the trail and any ripples fit in it. */
  private fit(m: number) {
    let x0 = Infinity,
      y0 = Infinity,
      x1 = -Infinity,
      y1 = -Infinity,
      hx = 0,
      hy = 0;
    const { cx, cy } = this;
    for (let j = 0; j < m; j++) {
      if (cx[j] < x0) x0 = cx[j];
      if (cx[j] > x1) x1 = cx[j];
      if (cy[j] < y0) y0 = cy[j];
      if (cy[j] > y1) y1 = cy[j];
    }
    const p = this.pad;
    x0 -= p;
    y0 -= p;
    x1 += p;
    y1 += p;
    if (m) {
      hx = cx[m - 1];
      hy = cy[m - 1];
    }
    for (const r of this.ripples) {
      const rr = this.cfg.ripple.to * r.size + 4;
      // a ripple left far behind a fast-moving trail may be cut off; the trail comes first
      if (m && Math.max(Math.abs(r.x - hx), Math.abs(r.y - hy)) > this.tile / 2 - rr) continue;
      if (r.x - rr < x0) x0 = r.x - rr;
      if (r.x + rr > x1) x1 = r.x + rr;
      if (r.y - rr < y0) y0 = r.y - rr;
      if (r.y + rr > y1) y1 = r.y + rr;
      if (!m) {
        hx = r.x;
        hy = r.y;
      }
    }
    if (x1 > x0) this.place(x0, y0, x1, y1, hx, hy);
  }

  private drawTrail(m: number, now: number) {
    const cfg = this.cfg;
    const { cx, cy, ca, nx, ny, len } = this;
    const e = this.emphasis;
    const boost = 1 + cfg.hoverBoost * e;
    const hx = cx[m - 1],
      hy = cy[m - 1],
      tx = cx[0],
      ty = cy[0];
    const ctx = this.ctx;

    // dirty area for next frame's clear
    const pad = (cfg.edgeWidth * 1.25 * boost) / 2 + cfg.strands.spread + 4;
    for (let j = 0; j < m; j++) this.grow(cx[j], cy[j], pad);

    const fade = (rgbv: [number, number, number]) => {
      if (Math.hypot(hx - tx, hy - ty) < 2) return `rgb(${rgbv[0]},${rgbv[1]},${rgbv[2]})`;
      const g = ctx.createLinearGradient(hx, hy, tx, ty);
      g.addColorStop(0, `rgba(${rgbv[0]},${rgbv[1]},${rgbv[2]},1)`);
      g.addColorStop(1, `rgba(${rgbv[0]},${rgbv[1]},${rgbv[2]},${cfg.tailAlpha})`);
      return g;
    };

    // outer edge and glow
    ctx.globalCompositeOperation = "source-over";
    this.ribbon(m, (cfg.edgeWidth / 2) * (1 + 0.25 * e), fade(this.colors.edge), cfg.edgeAlpha * boost);
    const glow = fade(this.colors.glow);
    this.ribbon(m, (cfg.glowWidth / 2) * (1 + 0.15 * e), glow, cfg.glowAlpha * boost);
    this.ribbon(m, cfg.glowWidth * 0.22, glow, cfg.glowAlpha * 1.3 * boost);

    // fine strands that drift away from the core toward the tail
    const core = fade(this.colors.core);
    const s = cfg.strands;
    if (s.count > 0) {
      ctx.lineWidth = s.width;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = core;
      ctx.globalAlpha = Math.min(1, s.alpha * (1 + 0.5 * cfg.hoverBoost * e));
      for (let q = 0; q < s.count; q++) {
        const phase = q * Math.PI + now * 0.0024 * (q ? -1 : 1);
        ctx.beginPath();
        for (let j = 0; j < m; j++) {
          const drift = s.spread * Math.pow(1 - ca[j], 1.2) * Math.sin(phase + len[j] * 0.05 * s.wave);
          const x = cx[j] + nx[j] * drift,
            y = cy[j] + ny[j] * drift;
          if (j) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
        }
        ctx.stroke();
      }
    }

    // luminous core
    this.ribbon(m, (cfg.coreWidth / 2) * (1 + 0.35 * e), core, Math.min(1, cfg.coreAlpha));
    ctx.globalAlpha = 1;
  }

  /** Fill a tapered outline around the centre line, with a round head. */
  private ribbon(m: number, half: number, style: string | CanvasGradient, alpha: number) {
    const { cx, cy, ca, nx, ny, ctx } = this;
    const taper = this.cfg.taper;
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.fillStyle = style;
    ctx.beginPath();
    for (let j = 0; j < m; j++) {
      const w = half * Math.pow(ca[j], taper);
      const x = cx[j] + nx[j] * w,
        y = cy[j] + ny[j] * w;
      if (j) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    }
    const hw = half * Math.pow(ca[m - 1], taper);
    const ang = Math.atan2(ny[m - 1], nx[m - 1]);
    ctx.arc(cx[m - 1], cy[m - 1], Math.max(0.01, hw), ang, ang + Math.PI, true);
    for (let j = m - 1; j >= 0; j--) {
      const w = half * Math.pow(ca[j], taper);
      ctx.lineTo(cx[j] - nx[j] * w, cy[j] - ny[j] * w);
    }
    ctx.closePath();
    ctx.fill();
  }

  private drawRipple(r: Ripple, now: number) {
    const cfg = this.cfg.ripple;
    const k = Math.min(1, (now - r.t) / cfg.duration);
    const ease = 1 - Math.pow(1 - k, 3);
    const radius = (cfg.from + (cfg.to - cfg.from) * ease) * r.size;
    const [cr, cg, cb] = this.colors.glow;
    const ctx = this.ctx;
    ctx.globalAlpha = cfg.alpha * Math.pow(1 - k, 1.5);
    ctx.strokeStyle = `rgb(${cr},${cg},${cb})`;
    ctx.lineWidth = cfg.width;
    ctx.beginPath();
    ctx.arc(r.x, r.y, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    this.grow(r.x, r.y, radius + 3);
  }

  private stats() {
    const n = Math.min(this.drawN, this.drawTimes.length);
    const xs = Array.from(this.drawTimes.subarray(0, n)).sort((a, b) => a - b);
    const q = (p: number) => (xs.length ? +xs[Math.min(xs.length - 1, Math.floor(p * xs.length))].toFixed(3) : null);
    return { frames_drawn: this.drawN, draw_ms_p50: q(0.5), draw_ms_p95: q(0.95), draw_ms_max: q(0.999) };
  }
}
