"use client";
import { useEffect, useRef } from "react";
import { ArrowRight, ChevronDown, ChevronUp } from "lucide-react";
import { experience, useExperience } from "@/lib/experienceStore";
import { scenes, sequenceSource } from "@/data/scenes";
import { productByStation } from "@/data/products";

const pad = (n: number) => String(n).padStart(2, "0");

export function Hud({ jumpTo }: { jumpTo: (i: number) => void }) {
  const { scene, phase, started, ready } = useExperience();
  const fills = useRef<(HTMLSpanElement | null)[]>([]);

  // segment fills follow scroll every frame without re-rendering
  useEffect(
    () =>
      experience.onFrame((_, idx, local) => {
        fills.current.forEach((el, i) => {
          if (el) el.style.transform = `scaleX(${i < idx ? 1 : i === idx ? local : 0})`;
        });
      }),
    [],
  );

  // where the camera is heading next
  const next = (() => {
    const s = scenes[scene];
    if (phase !== "travel") return null;
    if (s.kind === "hero") return { i: 1, name: productByStation(scenes[1].station!).name };
    if (s.kind === "station") return { i: scene, name: productByStation(s.station!).name };
    return { i: scene, name: "Back to the floor" };
  })();

  const label = scenes[scene].station ? productByStation(scenes[scene].station!).name : scenes[scene].label;

  return (
    <div className={`pointer-events-none absolute inset-0 z-20 transition-opacity duration-700 ${ready ? "opacity-100" : "opacity-0"}`}>
      {/* next station */}
      <div className="pointer-events-none absolute inset-x-0 top-4 z-20 flex justify-center md:top-5">
        <button
          onClick={() => next && jumpTo(next.i)}
          tabIndex={next && started ? 0 : -1}
          aria-hidden={!(next && started)}
          className={`pointer-events-auto flex items-center gap-3 rounded-full bg-white/95 py-2 pl-4 pr-3 shadow-[0_0_0_1px_rgba(17,17,17,0.06)] transition-[opacity,transform] duration-500 ease-[var(--ease-out-expo)] ${
            next && started ? "translate-y-0 opacity-100" : "pointer-events-none -translate-y-2 opacity-0"
          }`}
        >
          <span className="label text-[10px] text-mute">Next station</span>
          <span className="font-display text-[14px] font-bold uppercase tracking-[0.02em] text-ink">{next?.name}</span>
          <ArrowRight className="size-3.5 text-signal" strokeWidth={2} />
        </button>
      </div>

      {/* previs notice */}
      {sequenceSource !== "higgsfield" && (
        <p className="label absolute right-4 top-4 z-20 hidden items-center gap-2 rounded-full bg-ink/80 px-3 py-1.5 text-[10px] text-white md:flex">
          <span className="size-1.5 rounded-full bg-signal" aria-hidden />
          Previs · final footage pending
        </p>
      )}

      {/* scene rail */}
      <div className="pointer-events-auto absolute bottom-3 left-3 z-20 flex items-center gap-3 rounded-full bg-white/95 py-2 pl-3 pr-4 shadow-[0_0_0_1px_rgba(17,17,17,0.06)] md:bottom-5 md:left-5">
        <span className="num font-mono text-[11px] font-medium text-ink" aria-live="polite">
          {pad(scene + 1)} <span className="text-mute">/ {pad(scenes.length)}</span>
        </span>
        <span className="hidden font-display text-[13px] font-bold uppercase tracking-[0.03em] text-ink sm:inline">{label}</span>
        <span className="flex items-center gap-1" aria-hidden>
          {scenes.map((s, i) => (
            <span key={s.id} className="relative h-[3px] w-4 overflow-hidden rounded-full bg-ink/12 md:w-6">
              <span
                ref={(el) => {
                  fills.current[i] = el;
                }}
                className="absolute inset-0 origin-left bg-signal"
                style={{ transform: "scaleX(0)" }}
              />
            </span>
          ))}
        </span>
      </div>

      {/* previous / next */}
      <div className="pointer-events-auto absolute bottom-3 right-3 z-20 flex gap-1.5 md:bottom-5 md:right-5">
        {[
          { dir: -1, Icon: ChevronUp, label: "Previous station" },
          { dir: 1, Icon: ChevronDown, label: "Next station" },
        ].map(({ dir, Icon, label: l }) => {
          const target = scene + dir;
          const disabled = target < 0 || target >= scenes.length;
          return (
            <button
              key={dir}
              onClick={() => jumpTo(target)}
              disabled={disabled}
              aria-label={l}
              className="grid size-10 place-items-center rounded-full bg-white/95 text-ink shadow-[0_0_0_1px_rgba(17,17,17,0.06)] transition-[background-color,color,opacity] duration-300 hover:bg-ink hover:text-white disabled:pointer-events-none disabled:opacity-40"
            >
              <Icon className="size-4" strokeWidth={1.75} />
            </button>
          );
        })}
      </div>

      {/* scroll hint */}
      <div
        className={`pointer-events-none absolute bottom-5 left-1/2 z-10 hidden -translate-x-1/2 flex-col items-center gap-3 transition-opacity duration-500 md:flex ${
          started ? "opacity-0" : "opacity-100"
        }`}
        aria-hidden
      >
        <span className="label text-[10px] text-ink/60">Scroll to walk the floor</span>
        <span className="relative h-10 w-px overflow-hidden bg-ink/15">
          <span className="absolute inset-x-0 top-0 h-1/2 animate-[hint_1.8s_var(--ease-in-out-quart)_infinite] bg-ink" />
        </span>
      </div>
    </div>
  );
}

export function Loader({ progress, done }: { progress: number; done: boolean }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`absolute inset-x-0 bottom-0 z-30 flex items-end justify-between gap-6 px-5 pb-5 transition-opacity duration-700 md:px-8 md:pb-7 ${
        done ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
    >
      <span className="label text-ink/70">{done ? "Floor loaded" : "Loading the floor"}</span>
      <span className="relative mb-1 h-px flex-1 bg-ink/15">
        <span className="absolute inset-0 origin-left bg-ink transition-transform duration-300" style={{ transform: `scaleX(${progress})` }} />
      </span>
      <span className="num font-mono text-[11px] text-ink/70">{Math.round(progress * 100)}%</span>
    </div>
  );
}
