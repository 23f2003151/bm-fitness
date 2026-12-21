// Scroll-scrubbed film drawn on a canvas with WebCodecs.
//
// Why not <video>: a video element decodes a seek on its own schedule and paints
// the result a few frames later, so a fast scroll shows 20-40 new frames a second
// at irregular intervals. Here the page decides: the MP4 is fetched once, samples
// are sliced straight out of its bytes using a prebuilt index
// (scripts/mp4_index.py), and the GPU decoder is fed only the frames needed to
// reach the one the scroll asks for. The film has a keyframe every 8 frames and no
// B-frames, so any frame is at most 8 decodes away (about 6 ms on a laptop GPU),
// and scrolling forward continues from the last decoded frame instead of starting
// again. The decoded frame is drawn as soon as it arrives, at the canvas's device
// resolution with high-quality resampling.
//
// Download is progressive: frames become usable in film order as bytes arrive,
// and the page shows its chapter stills for any part not downloaded yet.

type Index = {
  codec: string;
  width: number;
  height: number;
  fps: number;
  description: string;
  /** [offset from the start of the mdat payload, size, keyframe] per frame */
  frames: [number, number, number][];
};

type Options = {
  canvas: HTMLCanvasElement;
  src: string;
  index: string;
  onProgress?: (loaded: number) => void;
  /** The first frame is on the canvas. */
  onReady?: () => void;
  /** Whether the frame the scroll asks for has been downloaded yet. */
  onCoverage?: (covered: boolean) => void;
  onError?: (reason: string) => void;
};

/** Focal point of the cover crop, 0..1 on each axis. */
export type Focus = { x: number; y: number };

const MAX_BACKING = 3840; // canvas pixels along the long edge
const STALL_MS = 160; // if a decoder holds frames back this long, flush it

export class CanvasFilm {
  static supported() {
    return typeof window !== "undefined" && "VideoDecoder" in window && "EncodedVideoChunk" in window;
  }

  private o: Options;
  private c: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private idx!: Index;
  private keyOf: Int32Array = new Int32Array(0);
  private fdur = 0;
  private buf = new Uint8Array(0);
  private received = 0;
  private base = -1;
  private available = 0;
  private dec: VideoDecoder | null = null;
  private config!: VideoDecoderConfig;
  private restarts = 0;
  private keyNeeded = true;
  private fed = -1;
  private want = 0;
  private shown = -1;
  private pending = -1;
  private stall = 0;
  private current: VideoFrame | null = null;
  private focus: Focus = { x: 0.5, y: 0.5 };
  private active = true;
  private ready = false;
  private covered = true;
  private destroyed = false;
  private abort = new AbortController();
  private ro: ResizeObserver;
  /** Debug snapshot for ?trace sessions. */
  get stats() {
    return {
      received: this.received,
      available: this.available,
      frames: this.idx?.frames.length,
      want: this.want,
      shown: this.shown,
      pending: this.pending,
      keyNeeded: this.keyNeeded,
      fed: this.fed,
      destroyed: this.destroyed,
      decoder: this.dec?.state,
      queue: this.dec?.decodeQueueSize,
    };
  }

  private trace = typeof location !== "undefined" && location.search.includes("trace");

  constructor(o: Options) {
    this.o = o;
    this.c = o.canvas;
    const ctx = this.c.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("no 2d context");
    this.ctx = ctx;
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(this.c);
    this.resize();
    if (this.trace) (window as unknown as { __bmFilm: CanvasFilm }).__bmFilm = this;
    this.load().catch((e) => this.fail(e instanceof Error ? e.message : "load failed"));
  }

  /** Film time in seconds the scroll is asking for. */
  seekTo(t: number) {
    if (!this.idx) {
      this.want = 0;
      return;
    }
    const f = Math.min(this.idx.frames.length - 1, Math.max(0, Math.round(t * this.idx.fps)));
    if (f === this.want) return;
    this.want = f;
    this.pump();
  }

  /** Pause decoding while the film is off screen. */
  setActive(active: boolean) {
    this.active = active;
    if (active) this.pump();
  }

  setFocus(f: Focus) {
    if (f.x === this.focus.x && f.y === this.focus.y) return;
    this.focus = f;
    if (this.current) this.draw(this.current);
  }

  destroy() {
    this.destroyed = true;
    this.abort.abort();
    this.ro.disconnect();
    clearTimeout(this.stall);
    try {
      this.dec?.close();
    } catch {}
    this.current?.close();
    this.current = null;
  }

  // ------------------------------------------------------------------ loading
  private async load() {
    const idx = (await (await fetch(this.o.index, { signal: this.abort.signal })).json()) as Index;
    this.idx = idx;
    this.fdur = 1e6 / idx.fps;
    this.keyOf = new Int32Array(idx.frames.length);
    for (let i = 0, k = 0; i < idx.frames.length; i++) {
      if (idx.frames[i][2]) k = i;
      this.keyOf[i] = k;
    }
    this.config = {
      codec: idx.codec,
      codedWidth: idx.width,
      codedHeight: idx.height,
      description: Uint8Array.from(atob(idx.description), (ch) => ch.charCodeAt(0)),
      optimizeForLatency: true,
    };
    const support = await VideoDecoder.isConfigSupported(this.config);
    if (!support.supported) throw new Error(`codec ${idx.codec} not supported`);
    this.makeDecoder();

    // An interrupted earlier download can leave a truncated copy in the HTTP cache
    // that a later request is served from, so keep reading until every frame has
    // arrived: resume with a Range request, and accept a full response by skipping
    // the bytes already held.
    for (let attempt = 0; attempt < 3 && !this.destroyed; attempt++) {
      const resume = this.received > 0;
      const res = await fetch(this.o.src, {
        signal: this.abort.signal,
        cache: attempt ? "reload" : "default",
        headers: resume ? { Range: `bytes=${this.received}-` } : undefined,
      });
      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
      let skip = resume && res.status !== 206 ? this.received : 0;
      const length = Number(res.headers.get("content-length")) || 0;
      const total = res.status === 206 ? this.received + length : length;
      if (!this.buf.length) this.buf = new Uint8Array(total || 8 << 20);
      const reader = res.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done || this.destroyed) break;
        let chunk = value;
        if (skip) {
          const cut = Math.min(skip, chunk.length);
          skip -= cut;
          chunk = chunk.subarray(cut);
          if (!chunk.length) continue;
        }
        this.append(chunk);
        if (total) this.o.onProgress?.(Math.min(1, this.received / total));
      }
      if (this.available >= this.idx.frames.length) break;
    }
    if (!this.destroyed && this.available < this.idx.frames.length) throw new Error("film download incomplete");
    this.o.onProgress?.(1);
  }

  private append(chunk: Uint8Array) {
    if (this.received + chunk.length > this.buf.length) {
      const next = new Uint8Array(Math.max(this.buf.length * 2, this.received + chunk.length));
      next.set(this.buf.subarray(0, this.received));
      this.buf = next;
    }
    this.buf.set(chunk, this.received);
    this.received += chunk.length;
    if (this.base < 0) this.base = this.findMdat();
    if (this.base < 0) return;
    const fr = this.idx.frames;
    const before = this.available;
    while (this.available < fr.length && this.base + fr[this.available][0] + fr[this.available][1] <= this.received) this.available++;
    if (this.available > before) this.pump();
  }

  /** Start of the mdat payload, found by walking the top-level boxes received so far. */
  private findMdat() {
    const b = this.buf;
    let i = 0;
    while (i + 16 <= this.received) {
      let size = (b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3];
      size >>>= 0;
      const type = String.fromCharCode(b[i + 4], b[i + 5], b[i + 6], b[i + 7]);
      let head = 8;
      if (size === 1) {
        size = Number(new DataView(b.buffer, b.byteOffset + i + 8, 8).getBigUint64(0));
        head = 16;
      }
      if (type === "mdat") return i + head;
      if (size < 8) return -1;
      i += size;
    }
    return -1;
  }

  // ------------------------------------------------------------------ decoding
  private makeDecoder() {
    this.dec = new VideoDecoder({ output: this.onOutput, error: this.onDecodeError });
    this.dec.configure(this.config);
    this.keyNeeded = true;
    this.fed = -1;
    this.pending = -1;
  }

  private chunk(i: number) {
    const [off, size, key] = this.idx.frames[i];
    const start = this.base + off;
    return new EncodedVideoChunk({
      type: key ? "key" : "delta",
      timestamp: Math.round(i * this.fdur),
      duration: Math.round(this.fdur),
      data: this.buf.subarray(start, start + size),
    });
  }

  private pump() {
    if (this.destroyed || !this.active || !this.dec || this.pending >= 0) return;
    const f = this.want;
    if (f === this.shown) return this.setCovered(true);
    if (f >= this.available) return this.setCovered(this.shown >= 0 && Math.abs(this.shown - f) <= 1);
    const k = this.keyOf[f];
    // carry on from the last decoded frame when it sits in the same run up to f
    const from = !this.keyNeeded && this.fed >= k && this.fed < f ? this.fed + 1 : k;
    for (let i = from; i <= f; i++) this.dec.decode(this.chunk(i));
    this.fed = f;
    this.keyNeeded = false;
    this.pending = f;
    clearTimeout(this.stall);
    this.stall = window.setTimeout(() => {
      // some decoders keep the last frame until more input arrives
      if (this.pending < 0 || !this.dec) return;
      this.dec.flush().catch(() => {});
      this.keyNeeded = true;
    }, STALL_MS);
  }

  private onOutput = (frame: VideoFrame) => {
    const i = Math.round((frame.timestamp * this.idx.fps) / 1e6);
    if (this.destroyed || i !== this.pending) {
      frame.close();
      return;
    }
    clearTimeout(this.stall);
    this.pending = -1;
    this.draw(frame);
    this.current?.close();
    this.current = frame;
    this.shown = i;
    if (this.trace) (window as unknown as { __bmPresented: [number, number] }).__bmPresented = [performance.now(), i / this.idx.fps];
    if (!this.ready) {
      this.ready = true;
      this.o.onReady?.();
    }
    this.setCovered(true);
    if (this.want !== this.shown) this.pump();
  };

  private onDecodeError = (e: DOMException) => {
    if (this.destroyed) return;
    // one fresh decoder is worth a try (GPU process restarts, driver hiccups)
    if (this.restarts++ < 2) {
      this.makeDecoder();
      this.pump();
      return;
    }
    this.fail(`decode: ${e.message}`);
  };

  private fail(reason: string) {
    if (this.destroyed || reason.includes("abort")) return;
    this.destroyed = true;
    this.o.onError?.(reason);
  }

  private setCovered(c: boolean) {
    if (c === this.covered) return;
    this.covered = c;
    this.o.onCoverage?.(c);
  }

  // ------------------------------------------------------------------ drawing
  private resize() {
    const r = this.c.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    let w = Math.round(r.width * dpr);
    let h = Math.round(r.height * dpr);
    const s = Math.min(1, MAX_BACKING / Math.max(w, h, 1));
    w = Math.max(1, Math.round(w * s));
    h = Math.max(1, Math.round(h * s));
    if (w === this.c.width && h === this.c.height) return;
    this.c.width = w;
    this.c.height = h;
    if (this.current) this.draw(this.current);
  }

  /** Cover-fit the frame around the focal point, resampled at device resolution. */
  private draw(f: VideoFrame) {
    const cw = this.c.width,
      ch = this.c.height;
    const vw = f.displayWidth,
      vh = f.displayHeight;
    const scale = Math.max(cw / vw, ch / vh);
    const sw = cw / scale,
      sh = ch / scale;
    const sx = (vw - sw) * this.focus.x;
    const sy = (vh - sh) * this.focus.y;
    this.ctx.imageSmoothingEnabled = true;
    this.ctx.imageSmoothingQuality = "high";
    this.ctx.drawImage(f, sx, sy, sw, sh, 0, 0, cw, ch);
  }
}
