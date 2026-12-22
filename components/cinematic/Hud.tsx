"use client";
import { useEffect, useRef } from "react";
import { ArrowDown } from "lucide-react";
import { chapters, progressAt } from "@/data/cinematic";
import { experience, useExperience } from "@/lib/experienceStore";
import { switchFilm } from "@/hooks/useMedia";

// each chapter's share of the scroll, so the rail moves at the same pace as the page
const SEGMENTS = chapters.map((c) => ({ a: progressAt(c.start), b: progressAt(c.end) }));

/**
 * Along the bottom: the current chapter, a rail with one segment per chapter
 * (each fills as the camera passes through it, and each jumps there), a scroll
 * cue until the walk begins, a film on/off switch and a skip control.
 */
export function Hud({ jumpTo, onSkip }: { jumpTo: (i: number) => void; onSkip: () => void }) {
  const { chapter, started, mode, loaded, covered } = useExperience();
  const fills = useRef<(HTMLSpanElement | null)[]>([]);

  useEffect(
    () =>
      experience.onFrame((_t, _c, p) => {
        SEGMENTS.forEach((s, i) => {
          const el = fills.current[i];
          if (el) el.style.transform = `scaleX(${Math.min(1, Math.max(0, (p - s.a) / (s.b - s.a)))})`;
        });
      }),
    [],
  );

  const c = chapters[chapter];
  const loadingNote = mode === "loading" || !covered;

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 px-[var(--gutter)] pb-6 portrait:px-5 portrait:pb-5">
      <div className="flex items-end justify-between gap-6">
        <p className="label legible flex items-center gap-3 text-ivory/85" aria-live="polite">
          <span className="num text-champagne">
            {String(chapter + 1).padStart(2, "0")}
            <span className="text-ivory/40"> / {String(chapters.length).padStart(2, "0")}</span>
          </span>
          <span className="hidden transition-opacity duration-500 sm:inline" key={c.id}>
            {c.label}
          </span>
        </p>
        <div className="legible pointer-events-auto flex items-center gap-6">
          {loadingNote && (
            <span className="label num hidden text-ivory/50 md:inline" role="status">
              Loading film {Math.round(loaded * 100)}%
            </span>
          )}
          {/* scroll cue, gone once the walk begins */}
          <span
            className={`label hidden items-center gap-3 text-ivory/70 transition-opacity duration-700 md:flex portrait:hidden short-landscape:hidden ${started ? "opacity-0" : "opacity-100"}`}
            aria-hidden
          >
            Scroll to walk the floor
            <span className="relative block h-px w-10 overflow-hidden bg-ivory/20">
              <span className="absolute inset-y-0 left-0 w-1/2 animate-[hintX_2.2s_var(--ease-in-out-quart)_infinite] bg-champagne" />
            </span>
          </span>
          {/* turning the film off shows the showroom as still pictures */}
          <button
            role="switch"
            aria-checked="true"
            onClick={() => switchFilm(false)}
            className="label hidden items-center gap-2 text-ivory/70 transition-colors hover:text-champagne md:flex pointer-coarse:-my-[7px] pointer-coarse:py-[7px]"
          >
            <span className="relative inline-block h-3 w-5 rounded-full bg-champagne/80" aria-hidden>
              <span className="absolute right-0.5 top-0.5 size-2 rounded-full bg-night" />
            </span>
            Film
          </button>
          <button onClick={onSkip} className="label flex items-center gap-2 text-ivory/80 transition-colors hover:text-champagne pointer-coarse:-my-[7px] pointer-coarse:py-[7px]">
            Skip film <ArrowDown className="size-3.5" strokeWidth={1.75} />
          </button>
        </div>
      </div>

      {/* rail: one segment per chapter */}
      <ol className="pointer-events-auto mt-4 flex h-6 items-center gap-1.5" aria-label="Chapters">
        {chapters.map((ch, i) => {
          const s = SEGMENTS[i];
          const current = i === chapter;
          return (
            <li key={ch.id} className="relative h-full" style={{ flexGrow: s.b - s.a, flexBasis: 0 }}>
              <button
                onClick={() => jumpTo(i)}
                aria-label={`Go to ${ch.label}`}
                aria-current={current ? "step" : undefined}
                className="group absolute inset-0 flex items-center"
              >
                <span
                  className={`relative block h-px w-full transition-[height,background-color] duration-300 ${current ? "bg-ivory/30" : "bg-ivory/20 group-hover:bg-ivory/40"} group-hover:h-[3px]`}
                >
                  <span
                    ref={(el) => {
                      fills.current[i] = el;
                    }}
                    className={`absolute inset-0 origin-left ${current ? "bg-champagne" : "bg-ivory/70"}`}
                    style={{ transform: "scaleX(0)" }}
                  />
                </span>
                {/* name on hover */}
                <span className="label pointer-events-none absolute bottom-full left-0 mb-1 whitespace-nowrap text-[10px] text-ivory/80 opacity-0 transition-[opacity,transform] duration-300 group-hover:-translate-y-0.5 group-hover:opacity-100 portrait:hidden">
                  {String(i + 1).padStart(2, "0")} {ch.label}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
