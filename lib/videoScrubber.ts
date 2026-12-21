// Scroll-scrubbed video playback.
//
// The video never plays. A requestAnimationFrame loop eases the displayed time
// toward the scroll target and assigns currentTime only when the browser has
// finished the previous seek and the change is at least one frame, so fast
// scrolling never queues a backlog of seeks. The footage is downloaded once as a
// blob, so every seek after that is local. Seek times are measured; if this
// device seeks too slowly, onSlow() lets the page switch to still frames.

type Options = {
  video: HTMLVideoElement;
  src: string;
  fps: number;
  onProgress?: (loaded: number) => void;
  onReady?: () => void;
  onError?: (reason: string) => void;
  onSlow?: () => void;
};

const SLOW_SEEK_MS = 280;

export class VideoScrubber {
  private v: HTMLVideoElement;
  private target = 0;
  private shown = 0;
  private raf = 0;
  private last = 0;
  private active = true;
  private ready = false;
  private destroyed = false;
  private seekStart = 0;
  private seekTimes: number[] = [];
  private url = "";
  private abort = new AbortController();
  private o: Options;

  constructor(o: Options) {
    this.o = o;
    this.v = o.video;
    this.v.muted = true;
    this.v.playsInline = true;
    this.v.preload = "auto";
    this.v.addEventListener("seeked", this.onSeeked);
    this.load();
  }

  /** Target time in seconds. */
  seekTo(t: number) {
    this.target = t;
    if (!this.raf && this.active && this.ready) this.raf = requestAnimationFrame(this.tick);
  }

  /** Pause the loop while the section is off screen. */
  setActive(active: boolean) {
    this.active = active;
    if (active && this.ready && !this.raf) this.raf = requestAnimationFrame(this.tick);
  }

  destroy() {
    this.destroyed = true;
    this.abort.abort();
    cancelAnimationFrame(this.raf);
    this.v.removeEventListener("seeked", this.onSeeked);
    this.v.removeAttribute("src");
    this.v.load();
    if (this.url) URL.revokeObjectURL(this.url);
  }

  // ------------------------------------------------------------- loading
  private async load() {
    try {
      const res = await fetch(this.o.src, { signal: this.abort.signal });
      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
      const total = Number(res.headers.get("content-length")) || 0;
      const reader = res.body.getReader();
      const parts: Uint8Array[] = [];
      let got = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        parts.push(value);
        got += value.length;
        if (total) this.o.onProgress?.(got / total);
      }
      if (this.destroyed) return;
      this.url = URL.createObjectURL(new Blob(parts as BlobPart[], { type: "video/mp4" }));
      const loaded = new Promise<void>((resolve, reject) => {
        this.v.addEventListener("loadeddata", () => resolve(), { once: true });
        this.v.addEventListener("error", () => reject(new Error("decode")), { once: true });
      });
      this.v.src = this.url;
      await loaded;
      // iOS only paints seeks after one muted play(); pause straight away
      this.v.play().then(() => this.v.pause()).catch(() => {});
      this.o.onProgress?.(1);
      this.ready = true;
      this.shown = this.target;
      this.v.currentTime = this.target;
      this.o.onReady?.();
      if (this.active) this.raf = requestAnimationFrame(this.tick);
    } catch (e) {
      if (!this.destroyed) this.o.onError?.(e instanceof Error ? e.message : "load failed");
    }
  }

  // ------------------------------------------------------------- playback
  private tick = (now: number) => {
    this.raf = 0;
    if (!this.active || this.destroyed) return;
    const dt = this.last ? Math.min(64, now - this.last) : 16;
    this.last = now;
    // frame-rate independent easing: about 90% of the way in 150 ms
    const k = 1 - Math.exp(-dt / 65);
    const gap = this.target - this.shown;
    this.shown = Math.abs(gap) < 0.5 / this.o.fps ? this.target : this.shown + gap * k;

    const frame = 1 / this.o.fps;
    if (!this.v.seeking && Math.abs(this.v.currentTime - this.shown) >= frame * 0.9) {
      this.seekStart = now;
      // land exactly on frame centres so the decoder never shows a half-step
      this.v.currentTime = Math.min(this.v.duration - frame, Math.round(this.shown / frame) * frame + frame * 0.5);
    }
    if (this.shown !== this.target || this.v.seeking) this.raf = requestAnimationFrame(this.tick);
    else this.last = 0;
  };

  private onSeeked = () => {
    if (!this.seekStart) return;
    this.seekTimes.push(performance.now() - this.seekStart);
    this.seekStart = 0;
    if (this.seekTimes.length === 12) {
      const sorted = [...this.seekTimes].sort((a, b) => a - b);
      if (sorted[6] > SLOW_SEEK_MS) this.o.onSlow?.();
    }
    // keep the loop going if the scroll moved on while we were seeking
    if (this.shown !== this.target && !this.raf && this.active) this.raf = requestAnimationFrame(this.tick);
  };
}
