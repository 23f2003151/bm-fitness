// Scroll-scrubbed image-sequence renderer.
//
// One canvas, one set of frames per scene. Frames load in a coarse-to-fine
// order around the playhead (every 8th, then 4th, 2nd, 1st), so a fast scroll
// always has a nearby frame to show. Only the current scene and its neighbours
// are kept; the rest are evicted, which bounds memory. Rendering happens on
// requestAnimationFrame and only when the frame or the canvas size changed.

export type EngineScene = { id: string; frames: number; ext: string };

type Options = {
  canvas: HTMLCanvasElement;
  scenes: EngineScene[];
  variant: "d" | "m";
  basePath?: string;
  /** Max image elements kept alive. */
  maxFrames?: number;
  /** Called with 0..1 as the critical frames (scene 1 + start of scene 2) arrive. */
  onCriticalProgress?: (p: number) => void;
};

const STRIDES = [8, 4, 2, 1];
const PARALLEL = 6;

export class SequenceEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private scenes: EngineScene[];
  private variant: "d" | "m";
  private base: string;
  private maxFrames: number;
  private onCritical?: (p: number) => void;

  private images = new Map<string, HTMLImageElement>();
  private ready = new Set<string>();
  private inflight = new Set<string>();
  private queue: string[] = [];
  private lastUse = new Map<string, number>();
  private useTick = 0;

  private scene = 0;
  private local = 0;
  private drawn = "";
  private raf = 0;
  private destroyed = false;
  private criticalKeys: string[] = [];
  private ro?: ResizeObserver;
  private dirty = true;

  constructor(o: Options) {
    this.canvas = o.canvas;
    const ctx = o.canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("Canvas 2D is not available");
    this.ctx = ctx;
    this.scenes = o.scenes;
    this.variant = o.variant;
    this.base = o.basePath ?? "/sequences";
    this.maxFrames = o.maxFrames ?? (o.variant === "d" ? 320 : 220);
    this.onCritical = o.onCriticalProgress;

    // "Ready" means the hero can be scrubbed at a coarse step; the in-between
    // frames keep streaming in afterwards and the renderer uses the nearest one.
    const s0 = this.scenes[0];
    for (let i = 0; i < s0.frames; i += 4) this.criticalKeys.push(this.key(0, i));
    this.criticalKeys.push(this.key(0, s0.frames - 1));
    if (this.scenes[1]) this.criticalKeys.push(this.key(1, 0));

    this.resize();
    this.ro = new ResizeObserver(() => {
      this.resize();
      this.dirty = true;
    });
    this.ro.observe(this.canvas);
    this.plan();
    this.loop();
  }

  /** Point the playhead at a scene and its local progress (0..1). */
  set(scene: number, local: number) {
    const s = Math.max(0, Math.min(this.scenes.length - 1, scene));
    const l = Math.max(0, Math.min(1, local));
    if (s !== this.scene) {
      this.scene = s;
      this.plan();
    }
    if (l !== this.local) {
      this.local = l;
      this.dirty = true;
    }
  }

  destroy() {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    this.ro?.disconnect();
    for (const img of this.images.values()) img.src = "";
    this.images.clear();
    this.queue = [];
  }

  // ---------------------------------------------------------------- loading
  private key(scene: number, frame: number) {
    return `${scene}:${frame}`;
  }

  private url(scene: number, frame: number) {
    const s = this.scenes[scene];
    return `${this.base}/${s.id}/${this.variant}/${String(frame + 1).padStart(4, "0")}.${s.ext}`;
  }

  /** Rebuild the load queue around the current scene, nearest first. */
  private plan() {
    const order: string[] = [];
    const seen = new Set<string>();
    const add = (k: string) => {
      if (!seen.has(k)) {
        seen.add(k);
        order.push(k);
      }
    };
    const push = (scene: number, strides = STRIDES) => {
      const s = this.scenes[scene];
      if (!s) return;
      for (const stride of strides) {
        for (let f = 0; f < s.frames; f += stride) add(this.key(scene, f));
        add(this.key(scene, s.frames - 1));
      }
    };
    // coarse pass of the current scene and the first frame of each neighbour,
    // then fill in detail, nearest scene first
    push(this.scene, [8, 4]);
    if (this.scenes[this.scene + 1]) add(this.key(this.scene + 1, 0));
    if (this.scenes[this.scene - 1]) add(this.key(this.scene - 1, this.scenes[this.scene - 1].frames - 1));
    push(this.scene);
    push(this.scene + 1);
    push(this.scene - 1);
    // always keep scene 0 early in the queue until it has loaded once
    if (this.scene > 1) push(0);
    this.queue = order.filter((k) => !this.ready.has(k) && !this.inflight.has(k));
    this.evict();
    this.pump();
  }

  private pump() {
    while (!this.destroyed && this.inflight.size < PARALLEL && this.queue.length) {
      const k = this.queue.shift()!;
      if (this.ready.has(k) || this.inflight.has(k)) continue;
      const [scene, frame] = k.split(":").map(Number);
      this.inflight.add(k);
      const img = new Image();
      img.decoding = "async";
      img.src = this.url(scene, frame);
      this.images.set(k, img);
      img
        .decode()
        .then(() => {
          if (this.destroyed) return;
          this.ready.add(k);
          this.dirty = true;
          this.reportCritical();
        })
        .catch(() => {
          this.images.delete(k);
        })
        .finally(() => {
          this.inflight.delete(k);
          this.pump();
        });
    }
  }

  private reportCritical() {
    if (!this.onCritical) return;
    let n = 0;
    for (const k of this.criticalKeys) if (this.ready.has(k)) n++;
    this.onCritical(n / this.criticalKeys.length);
    if (n === this.criticalKeys.length) this.onCritical = undefined;
  }

  /** Drop frames from scenes far from the playhead when over budget. */
  private evict() {
    if (this.images.size <= this.maxFrames) return;
    const keep = new Set([this.scene - 1, this.scene, this.scene + 1]);
    const victims = [...this.images.keys()]
      .filter((k) => !keep.has(Number(k.split(":")[0])) && !this.inflight.has(k))
      .sort((a, b) => (this.lastUse.get(a) ?? 0) - (this.lastUse.get(b) ?? 0));
    for (const k of victims) {
      if (this.images.size <= this.maxFrames) break;
      const img = this.images.get(k);
      if (img) img.src = "";
      this.images.delete(k);
      this.ready.delete(k);
    }
  }

  // ---------------------------------------------------------------- drawing
  private resize() {
    const r = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(r.width * dpr));
    const h = Math.max(1, Math.round(r.height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
      this.drawn = "";
    }
  }

  /** Nearest decoded frame to `f` within the scene, searching outward. */
  private nearest(scene: number, f: number): number {
    const n = this.scenes[scene].frames;
    for (let d = 0; d < n; d++) {
      if (f - d >= 0 && this.ready.has(this.key(scene, f - d))) return f - d;
      if (f + d < n && this.ready.has(this.key(scene, f + d))) return f + d;
    }
    return -1;
  }

  private cover(img: HTMLImageElement, alpha = 1) {
    const { width: cw, height: ch } = this.canvas;
    const iw = img.naturalWidth;
    const ih = img.naturalHeight;
    if (!iw || !ih) return;
    const s = Math.max(cw / iw, ch / ih);
    const w = iw * s;
    const h = ih * s;
    this.ctx.globalAlpha = alpha;
    this.ctx.drawImage(img, (cw - w) / 2, (ch - h) / 2, w, h);
    this.ctx.globalAlpha = 1;
  }

  private loop = () => {
    this.raf = requestAnimationFrame(this.loop);
    if (!this.dirty) return;
    const s = this.scenes[this.scene];
    const pos = this.local * (s.frames - 1);
    const f0 = Math.floor(pos);
    const f1 = Math.min(s.frames - 1, f0 + 1);
    const frac = pos - f0;

    const a = this.nearest(this.scene, f0);
    if (a < 0) return; // nothing decoded yet; keep the poster visible
    const exactB = f1 !== f0 && a === f0 && this.ready.has(this.key(this.scene, f1));
    const sig = `${this.scene}:${a}:${exactB ? Math.round(frac * 16) : 0}:${this.canvas.width}x${this.canvas.height}`;
    this.dirty = false;
    if (sig === this.drawn) return;

    const imgA = this.images.get(this.key(this.scene, a));
    if (!imgA) return;
    this.cover(imgA);
    this.lastUse.set(this.key(this.scene, a), ++this.useTick);
    // blend toward the next frame so 20 fps footage scrubs smoothly
    if (exactB && frac > 0.06) {
      const imgB = this.images.get(this.key(this.scene, f1));
      if (imgB) this.cover(imgB, frac);
    }
    this.drawn = sig;
    this.canvas.dataset.frame = `${s.id}/${a + 1}`;
  };
}
