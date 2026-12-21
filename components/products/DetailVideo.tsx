"use client";
import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { useReducedMotion } from "@/hooks/useMedia";

/**
 * A short, silent product clip. Nothing downloads until it scrolls into view;
 * it then loops muted, with a visible pause control. Reduced motion shows the
 * poster and leaves playback to the visitor.
 */
export function DetailVideo({ src, poster, label }: { src: string; poster: string; label: string }) {
  const v = useRef<HTMLVideoElement>(null);
  const reduced = useReducedMotion();
  const [playing, setPlaying] = useState(false);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const el = v.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting && !reduced && !paused) {
          el.preload = "auto";
          el.play().catch(() => {});
        } else el.pause();
      },
      { threshold: 0.35 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [reduced, paused]);

  const toggle = () => {
    const el = v.current;
    if (!el) return;
    if (el.paused) {
      setPaused(false);
      el.play().catch(() => {});
    } else {
      setPaused(true);
      el.pause();
    }
  };

  return (
    <div className="relative h-full w-full">
      <video
        ref={v}
        src={src}
        poster={poster}
        muted
        loop
        playsInline
        preload="none"
        aria-label={label}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        className="absolute inset-0 h-full w-full object-cover"
      />
      <button
        onClick={toggle}
        aria-label={playing ? "Pause video" : "Play video"}
        className="absolute bottom-4 left-4 grid size-10 place-items-center rounded-full bg-night/70 text-ivory backdrop-blur transition-colors hover:text-champagne"
      >
        {playing ? <Pause className="size-4" strokeWidth={1.75} /> : <Play className="size-4" strokeWidth={1.75} />}
      </button>
    </div>
  );
}
