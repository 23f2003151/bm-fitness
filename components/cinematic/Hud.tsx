"use client";
import { useEffect, useRef } from "react";
import { ArrowDown } from "lucide-react";
import { chapters, DURATION } from "@/data/cinematic";
import { experience, useExperience } from "@/lib/experienceStore";

/**
 * Chapter rail along the bottom: a progress line that follows the footage,
 * one marker per chapter (each jumps there), the current chapter, a skip
 * control and an honest loading note while the footage downloads.
 */
export function Hud({ jumpTo, onSkip }: { jumpTo: (i: number) => void; onSkip: () => void }) {
  const { chapter, started, mode, loaded } = useExperience();
  const fill = useRef<HTMLSpanElement>(null);

  useEffect(
    () =>
      experience.onFrame((t) => {
        if (fill.current) fill.current.style.transform = `scaleX(${t / DURATION})`;
      }),
    [],
  );

  const c = chapters[chapter];

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 px-[6vw] pb-6 portrait:px-5 portrait:pb-5">
      <div className="flex items-end justify-between gap-6">
        <p className="label flex items-center gap-3 text-ivory/80" aria-live="polite">
          <span className="num text-champagne">
            {String(chapter + 1).padStart(2, "0")}
            <span className="text-ash"> / {String(chapters.length).padStart(2, "0")}</span>
          </span>
          <span className="hidden sm:inline">{c.label}</span>
        </p>
        <div className="flex items-center gap-5">
          {mode === "loading" && (
            <span className="label num hidden text-ash md:inline" role="status">
              Loading footage {Math.round(loaded * 100)}%
            </span>
          )}
          <button onClick={onSkip} className="label pointer-events-auto flex items-center gap-2 text-ivory/80 transition-colors hover:text-champagne">
            Skip <ArrowDown className="size-3.5" strokeWidth={1.75} />
          </button>
        </div>
      </div>

      {/* rail */}
      <div className="pointer-events-auto relative mt-4 h-6">
        <span className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-rule-strong" aria-hidden />
        <span ref={fill} className="absolute inset-x-0 top-1/2 h-px origin-left -translate-y-1/2 bg-champagne" style={{ transform: "scaleX(0)" }} aria-hidden />
        <ol className="absolute inset-0">
          {chapters.map((ch, i) => (
            <li key={ch.id} className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ left: `${(ch.start / DURATION) * 100}%` }}>
              <button
                onClick={() => jumpTo(i)}
                aria-label={`Go to ${ch.label}`}
                aria-current={i === chapter ? "step" : undefined}
                className="group grid size-6 place-items-center"
              >
                <span
                  className={`block size-[7px] rotate-45 border transition-colors duration-300 ${
                    i <= chapter ? "border-champagne bg-champagne" : "border-ivory/50 bg-night group-hover:border-champagne"
                  }`}
                />
              </button>
            </li>
          ))}
        </ol>
      </div>

      {/* scroll invitation, gone once the walk begins */}
      <div
        className={`pointer-events-none absolute bottom-24 left-1/2 hidden -translate-x-1/2 flex-col items-center gap-3 transition-opacity duration-700 md:flex portrait:hidden short-landscape:hidden ${started ? "opacity-0" : "opacity-100"}`}
        aria-hidden
      >
        <span className="label text-[10px] text-ivory/60">Scroll to enter</span>
        <span className="relative h-10 w-px overflow-hidden bg-ivory/15">
          <span className="absolute inset-x-0 top-0 h-1/2 animate-[hint_2s_var(--ease-in-out-quart)_infinite] bg-champagne" />
        </span>
      </div>
    </div>
  );
}
