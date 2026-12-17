"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SequenceEngine } from "@/lib/sequenceEngine";
import { experience, useExperience } from "@/lib/experienceStore";
import { sceneMeta, scenes, sceneStarts, sceneTravel, totalWeight } from "@/data/scenes";
import { useReducedMotion } from "@/hooks/useMedia";
import { useScrollTo } from "@/components/SmoothScroll";
import { HeroOverlay, FinaleOverlay, StationCards } from "./Overlays";
import { Hud, Loader } from "./Hud";
import { ReducedExperience } from "./ReducedExperience";

gsap.registerPlugin(ScrollTrigger);

/** Viewport heights of scroll per unit of scene weight. */
const VH_PER_WEIGHT = 88;
const SCROLL_VH = Math.round(totalWeight * VH_PER_WEIGHT);
const PORTRAIT = "(max-aspect-ratio: 1/1)";

export function CinematicExperience() {
  const reduced = useReducedMotion();
  if (reduced) return <ReducedExperience />;
  return <Pinned />;
}

function Pinned() {
  const section = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [loaded, setLoaded] = useState(0);
  const { ready } = useExperience();
  const scrollTo = useScrollTo();

  // scroll position -> progress
  useEffect(() => {
    const el = section.current;
    if (!el) return;
    const st = ScrollTrigger.create({
      trigger: el,
      start: "top top",
      end: "bottom bottom",
      onUpdate: (self) => experience.setProgress(self.progress),
      onRefresh: (self) => experience.setProgress(self.progress),
    });
    return () => st.kill();
  }, []);

  // progress -> frames; rebuilt when the stage flips between landscape and portrait
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const mq = window.matchMedia(PORTRAIT);
    let engine: SequenceEngine | null = null;
    let off: (() => void) | null = null;
    const build = () => {
      off?.();
      engine?.destroy();
      const variant = mq.matches ? "m" : "d";
      experience.setReady(false);
      engine = new SequenceEngine({
        canvas: c,
        variant,
        scenes: scenes.map((s) => {
          const m = sceneMeta(s.id);
          return { id: s.id, frames: m.frames[variant], ext: m.ext };
        }),
        onCriticalProgress: (p) => {
          setLoaded(p);
          if (p >= 1) experience.setReady(true);
        },
      });
      const e = engine;
      off = experience.onFrame((_, scene, local) => e.set(scene, local));
    };
    build();
    mq.addEventListener("change", build);
    return () => {
      mq.removeEventListener("change", build);
      off?.();
      engine?.destroy();
    };
  }, []);

  /** Scroll to the moment the camera arrives at a scene. */
  const jumpTo = useCallback(
    (index: number) => {
      const el = section.current;
      if (!el) return;
      const i = Math.max(0, Math.min(scenes.length - 1, index));
      const s = scenes[i];
      const a = sceneStarts[i];
      const b = sceneStarts[i + 1];
      const at = s.kind === "station" ? sceneTravel(s) + 0.08 : i === 0 ? 0 : 0.62;
      const p = a + (b - a) * at;
      const top = el.getBoundingClientRect().top + window.scrollY;
      const range = el.offsetHeight - window.innerHeight;
      scrollTo(top + p * range);
    },
    [scrollTo],
  );

  return (
    <section
      id="experience"
      ref={section}
      aria-label="Walk through the BM Fitness showroom"
      className="relative"
      style={{ height: `calc(${SCROLL_VH}svh + 100svh)` }}
    >
      <div className="sticky top-0 h-[100svh] w-full">
        <div className="absolute inset-x-2 bottom-2 top-14 overflow-hidden rounded-[10px] bg-[#e4e6e2] md:inset-x-3 md:bottom-3">
          <picture>
            <source media={PORTRAIT} srcSet="/posters/s01-entrance-m.webp" />
            <img
              src="/posters/s01-entrance-d.webp"
              alt=""
              fetchPriority="high"
              decoding="async"
              className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ${ready ? "opacity-0" : "opacity-100"}`}
            />
          </picture>
          <canvas ref={canvas} className="absolute inset-0 h-full w-full" aria-hidden />
          <HeroOverlay onExplore={() => jumpTo(1)} />
          <StationCards />
          <FinaleOverlay />
          <Hud jumpTo={jumpTo} />
          <Loader progress={loaded} done={ready} />
        </div>
      </div>
    </section>
  );
}
