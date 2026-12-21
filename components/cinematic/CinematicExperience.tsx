"use client";
import { useCallback, useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { arrivalTime, chapters, FPS, MEDIA, progressAt, SCROLL_VH } from "@/data/cinematic";
import { experience, useExperience } from "@/lib/experienceStore";
import { CanvasFilm } from "@/lib/canvasFilm";
import { VideoScrubber } from "@/lib/videoScrubber";
import { motionReduced, useReducedMotion } from "@/hooks/useMedia";
import { useScrollTo } from "@/components/SmoothScroll";
import { StillsLayer } from "./StillsLayer";
import { ChapterPanels, FinaleOverlay, HeroOverlay } from "./Overlays";
import { Hud } from "./Hud";
import { ReducedExperience } from "./ReducedExperience";

gsap.registerPlugin(ScrollTrigger);

const PORTRAIT = "(orientation: portrait)";
/** Desktops and laptops (a mouse or trackpad as the main pointer) get the canvas player and the full-quality film, at any window size. */
const DESKTOP = "(hover: hover) and (pointer: fine)";

export function CinematicExperience() {
  const reduced = useReducedMotion();
  if (reduced) return <ReducedExperience />;
  return <Journey />;
}

/**
 * The pinned showroom walk. Scroll position becomes film time (with slower pacing
 * while a machine is held in frame, see data/cinematic.ts), and film time drives
 * one of three engines, best first:
 *
 *   canvas  WebCodecs decodes the exact frame and draws it (desktops and laptops)
 *   video   a <video> element seeks to it (phones and tablets, and browsers without WebCodecs)
 *   stills  one still per chapter (Save-Data, or if both of the above fail)
 */
function Journey() {
  const section = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const { mode, engine, covered } = useExperience();
  const scrollTo = useScrollTo();

  // scroll -> progress
  useEffect(() => {
    const el = section.current;
    if (!el) return;
    const st = ScrollTrigger.create({
      trigger: el,
      start: "top top",
      end: "bottom bottom",
      onUpdate: (s) => experience.setProgress(s.progress),
      onRefresh: (s) => experience.setProgress(s.progress),
    });
    return () => st.kill();
  }, []);

  // film time -> pixels; rebuilt when the screen turns between portrait and landscape
  useEffect(() => {
    const el = section.current;
    const cv = canvas.current;
    const v = video.current;
    // during hydration this renders once before the reduced-motion switch; never start a download then
    if (!el || !cv || !v || motionReduced()) return;
    const mq = window.matchMedia(PORTRAIT);
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    const forceVideo = new URLSearchParams(location.search).get("engine") === "video";
    let film: CanvasFilm | null = null;
    let scrubber: VideoScrubber | null = null;
    let off: (() => void) | null = null;
    let visible = true;

    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      film?.setActive(visible);
      scrubber?.setActive(visible);
    });
    io.observe(el);

    const teardown = () => {
      off?.();
      off = null;
      film?.destroy();
      film = null;
      scrubber?.destroy();
      scrubber = null;
    };

    const startVideo = (src: string) => {
      teardown();
      experience.setEngine("video");
      experience.setMode("loading");
      experience.setCovered(true);
      const s = new VideoScrubber({
        video: v,
        src,
        fps: FPS,
        onProgress: (p) => experience.setLoaded(p),
        onReady: () => experience.setMode("video"),
        onError: () => stills(),
        onSlow: () => stills(),
      });
      s.setActive(visible);
      scrubber = s;
      off = experience.onFrame((t) => s.seekTo(t));
    };

    const stills = () => {
      teardown();
      experience.setEngine("stills");
      experience.setMode("stills");
    };

    const build = () => {
      teardown();
      experience.setLoaded(0);
      if (conn?.saveData) return stills();
      // phones and tablets keep the lighter files: the portrait cut, or the CRF 23 film held sideways
      if (mq.matches) return startVideo(MEDIA.portrait);
      if (!window.matchMedia(DESKTOP).matches) return startVideo(MEDIA.landscapeLight);
      if (forceVideo || !CanvasFilm.supported()) return startVideo(MEDIA.desktop);
      experience.setEngine("canvas");
      experience.setMode("loading");
      try {
        const f = new CanvasFilm({
          canvas: cv,
          src: MEDIA.desktop,
          index: MEDIA.desktopIndex,
          onProgress: (p) => experience.setLoaded(p),
          onReady: () => experience.setMode("video"),
          onCoverage: (c) => experience.setCovered(c),
          // no WebCodecs support for this file here: the same film through <video>
          onError: () => startVideo(MEDIA.desktop),
        });
        f.setActive(visible);
        film = f;
        off = experience.onFrame((t) => f.seekTo(t));
      } catch {
        startVideo(MEDIA.desktop);
      }
    };

    build();
    mq.addEventListener("change", build);
    return () => {
      mq.removeEventListener("change", build);
      io.disconnect();
      teardown();
    };
  }, []);

  /** Scroll to the moment the camera reaches a chapter's subject. */
  const jumpTo = useCallback(
    (index: number) => {
      const el = section.current;
      if (!el) return;
      const c = chapters[Math.max(0, Math.min(chapters.length - 1, index))];
      const top = el.getBoundingClientRect().top + window.scrollY;
      const range = el.offsetHeight - window.innerHeight;
      scrollTo(top + progressAt(arrivalTime(c)) * range);
    },
    [scrollTo],
  );

  const skip = useCallback(() => scrollTo("#lab", { offset: -64 }), [scrollTo]);

  // copy drifts a few pixels against the pointer, so it reads as a layer in front of the film
  const stage = useRef<HTMLDivElement>(null);
  const onPointerMove = useCallback((e: React.PointerEvent) => {
    const el = stage.current;
    if (!el || e.pointerType !== "mouse") return;
    el.style.setProperty("--px", ((e.clientX / window.innerWidth) * 2 - 1).toFixed(3));
    el.style.setProperty("--py", ((e.clientY / window.innerHeight) * 2 - 1).toFixed(3));
  }, []);
  const showFilm = mode === "video" && covered;

  return (
    <section
      id="experience"
      ref={section}
      aria-label="Walk through the BM Fitness showroom"
      data-mode={mode}
      data-engine={engine}
      className="relative bg-night"
      style={{ height: `calc(${SCROLL_VH}svh + 100svh)` }}
    >
      <div
        ref={stage}
        onPointerMove={onPointerMove}
        className="sticky top-0 h-[100svh] w-full overflow-hidden [--box-h:min(115vw,calc(100svh-56px-23rem))] short-portrait:[--box-h:min(115vw,calc(100svh-56px-19rem))]"
      >
        {/* footage: full bleed in landscape, a 4:5 window under the nav in portrait */}
        <div className="absolute inset-0 overflow-hidden bg-coal portrait:inset-x-0 portrait:bottom-auto portrait:top-14 portrait:h-[var(--box-h)]">
          <picture>
            <source media={PORTRAIT} srcSet={MEDIA.poster.portrait} />
            <img
              src={MEDIA.poster.landscape}
              alt=""
              fetchPriority="high"
              decoding="async"
              className="absolute inset-0 h-full w-full object-cover portrait:object-[50%_38%]"
            />
          </picture>
          <StillsLayer visible={!showFilm} />
          <canvas
            ref={canvas}
            aria-hidden
            className={`absolute inset-0 h-full w-full transition-opacity duration-300 ${engine === "canvas" && showFilm ? "opacity-100" : "opacity-0"}`}
          />
          <video
            ref={video}
            muted
            playsInline
            preload="none"
            disablePictureInPicture
            aria-hidden
            tabIndex={-1}
            className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-500 portrait:object-[50%_38%] ${engine === "video" && showFilm ? "opacity-100" : "opacity-0"}`}
          />
          {/* readability, kept local: a soft band for the nav and one for the chapter rail */}
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-night/55 to-transparent portrait:h-20 portrait:from-night/75"
            aria-hidden
          />
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-night/70 via-night/25 to-transparent portrait:h-24 portrait:from-night/85"
            aria-hidden
          />
        </div>

        <HeroOverlay />
        <ChapterPanels />
        <FinaleOverlay />
        <Hud jumpTo={jumpTo} onSkip={skip} />
      </div>
    </section>
  );
}
