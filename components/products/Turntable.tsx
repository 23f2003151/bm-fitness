"use client";
import { useEffect, useRef, useState } from "react";
import type { StationKey } from "@/data/products";
import { useReducedMotion } from "@/hooks/useMedia";

const FRAMES = 48;

/**
 * Drag-to-turn product viewer. It scrubs a 48-frame orbit rendered from the
 * product model; it is not a live 3D mesh and is labelled as such.
 */
export function Turntable({ station, name }: { station: StationKey; name: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const frames = useRef<HTMLImageElement[]>([]);
  const angle = useRef(0); // in frames, fractional
  const [loaded, setLoaded] = useState(false);
  const [frameNow, setFrameNow] = useState(0);
  const reduced = useReducedMotion();
  const drag = useRef<{ x: number; a: number } | null>(null);
  const visible = useRef(false);
  const idle = useRef(0);

  useEffect(() => {
    setLoaded(false);
    let alive = true;
    const imgs = Array.from({ length: FRAMES }, (_, i) => {
      const img = new Image();
      img.decoding = "async";
      img.src = `/turntables/${station}/${String(i + 1).padStart(4, "0")}.webp`;
      return img;
    });
    frames.current = imgs;
    Promise.all(imgs.slice(0, 1).map((i) => i.decode()))
      .then(() => alive && setLoaded(true))
      .catch(() => {});
    imgs.slice(1).forEach((i) => i.decode().catch(() => {}));
    return () => {
      alive = false;
    };
  }, [station]);

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const io = new IntersectionObserver(([e]) => (visible.current = e.isIntersecting));
    io.observe(c);
    let raf = 0;
    let last = -1;
    let lastT = performance.now();
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(64, t - lastT);
      lastT = t;
      if (!drag.current && !reduced && visible.current && t > idle.current) angle.current += dt * 0.006;
      const n = ((Math.round(angle.current) % FRAMES) + FRAMES) % FRAMES;
      const img = frames.current[n];
      if (n === last || !img?.complete || !img.naturalWidth) return;
      const r = c.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.round(r.width * dpr);
      const h = Math.round(r.height * dpr);
      if (c.width !== w || c.height !== h) {
        c.width = w;
        c.height = h;
      }
      const s = Math.max(w / img.naturalWidth, h / img.naturalHeight);
      ctx.drawImage(img, (w - img.naturalWidth * s) / 2, (h - img.naturalHeight * s) / 2, img.naturalWidth * s, img.naturalHeight * s);
      last = n;
      setFrameNow(n);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
    };
  }, [reduced, station]);

  const nudge = (d: number) => {
    angle.current += d;
    idle.current = performance.now() + 4000;
  };

  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={`Turn the ${name}`}
      aria-valuemin={0}
      aria-valuemax={359}
      aria-valuenow={Math.round((frameNow / FRAMES) * 360)}
      aria-valuetext={`${Math.round((frameNow / FRAMES) * 360)} degrees`}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") nudge(2);
        if (e.key === "ArrowLeft") nudge(-2);
      }}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { x: e.clientX, a: angle.current };
      }}
      onPointerMove={(e) => {
        if (!drag.current) return;
        angle.current = drag.current.a - (e.clientX - drag.current.x) / 9;
      }}
      onPointerUp={() => {
        drag.current = null;
        idle.current = performance.now() + 4000;
      }}
      className="relative aspect-square w-full cursor-grab touch-pan-y select-none overflow-hidden rounded-[8px] bg-[#f1f0ed] active:cursor-grabbing"
    >
      <canvas ref={canvas} className={`absolute inset-0 h-full w-full transition-opacity duration-500 ${loaded ? "opacity-100" : "opacity-0"}`} aria-hidden />
      {/* registration marks */}
      {["left-4 top-4 border-l border-t", "right-4 top-4 border-r border-t", "bottom-4 left-4 border-b border-l", "bottom-4 right-4 border-b border-r"].map((c) => (
        <span key={c} className={`absolute size-4 border-signal ${c}`} aria-hidden />
      ))}
      <span className="label absolute bottom-5 left-1/2 -translate-x-1/2 rounded-full bg-white/90 px-3 py-1.5 text-[10px] text-mute">
        Drag to turn · Previs model
      </span>
      <span className="num label absolute right-6 top-5 text-[10px] text-mute">{String(Math.round((frameNow / FRAMES) * 360)).padStart(3, "0")}°</span>
    </div>
  );
}
