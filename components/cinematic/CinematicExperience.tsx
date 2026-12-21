"use client";
import { useCallback, useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { arrivalTime, chapters, DURATION, FPS, MEDIA, VH_PER_SECOND } from "@/data/cinematic";
import { experience, useExperience } from "@/lib/experienceStore";
import { VideoScrubber } from "@/lib/videoScrubber";
import { useReducedMotion } from "@/hooks/useMedia";
import { useScrollTo } from "@/components/SmoothScroll";
import { StillsLayer } from "./StillsLayer";
import { ChapterPanels, FinaleOverlay, HeroOverlay } from "./Overlays";
import { Hud } from "./Hud";
import { ReducedExperience } from "./ReducedExperience";

gsap.registerPlugin(ScrollTrigger);

const PORTRAIT = "(orientation: portrait)";
const SCROLL_VH = Math.round(DURATION * VH_PER_SECOND);

export function CinematicExperience() {
  const reduced = useReducedMotion();
  if (reduced) return <ReducedExperience />;
  return <Journey />;
}

function Journey() {
  const section = useRef<HTMLElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const { mode } = useExperience();
  const scrollTo = useScrollTo();

  // scroll -> time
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

  // time -> video; rebuilt when the screen turns between portrait and landscape
  useEffect(() => {
    const v = video.current;
    const el = section.current;
    // during hydration this renders once before the reduced-motion switch; never start the download then
    if (!v || !el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const mq = window.matchMedia(PORTRAIT);
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    let scrubber: VideoScrubber | null = null;
    let off: (() => void) | null = null;

    const io = new IntersectionObserver(([e]) => scrubber?.setActive(e.isIntersecting));
    io.observe(el);

    const build = () => {
      off?.();
      scrubber?.destroy();
      scrubber = null;
      if (conn?.saveData) {
        experience.setMode("stills");
        return;
      }
      experience.setMode("loading");
      experience.setLoaded(0);
      const s = new VideoScrubber({
        video: v,
        src: mq.matches ? MEDIA.portrait : MEDIA.landscape,
        fps: FPS,
        onProgress: (p) => experience.setLoaded(p),
        onReady: () => experience.setMode("video"),
        onError: () => experience.setMode("stills"),
        onSlow: () => experience.setMode("stills"),
      });
      scrubber = s;
      off = experience.onFrame((t) => s.seekTo(t));
    };
    build();
    mq.addEventListener("change", build);
    return () => {
      mq.removeEventListener("change", build);
      io.disconnect();
      off?.();
      scrubber?.destroy();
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
      scrollTo(top + (arrivalTime(c) / DURATION) * range);
    },
    [scrollTo],
  );

  const skip = useCallback(() => scrollTo("#lab", { offset: -56 }), [scrollTo]);

  return (
    <section
      id="experience"
      ref={section}
      aria-label="Walk through the BM Fitness showroom"
      data-mode={mode}
      className="relative bg-night"
      style={{ height: `calc(${SCROLL_VH}svh + 100svh)` }}
    >
      <div className="sticky top-0 h-[100svh] w-full overflow-hidden [--box-h:min(115vw,calc(100svh-56px-23rem))] short-portrait:[--box-h:min(115vw,calc(100svh-56px-19rem))]">
        {/* footage: full bleed in landscape, a 4:5 window under the nav in portrait */}
        <div className="absolute inset-0 overflow-hidden bg-coal portrait:inset-x-0 portrait:bottom-auto portrait:top-14 portrait:h-[var(--box-h)]">
          <picture>
            <source media={PORTRAIT} srcSet={MEDIA.poster.portrait} />
            <img src={MEDIA.poster.landscape} alt="" fetchPriority="high" decoding="async" className="absolute inset-0 h-full w-full object-cover portrait:object-[50%_38%]" />
          </picture>
          <StillsLayer visible={mode !== "video"} />
          <video
            ref={video}
            muted
            playsInline
            preload="none"
            disablePictureInPicture
            aria-hidden
            tabIndex={-1}
            className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-500 portrait:object-[50%_38%] ${mode === "video" ? "opacity-100" : "opacity-0"}`}
          />
          {/* readability: top for the nav, bottom for the rail; sides are handled per chapter */}
          <div className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-night/75 to-transparent portrait:h-20" aria-hidden />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-night/85 via-night/30 to-transparent portrait:h-24" aria-hidden />
        </div>

        <HeroOverlay onSkip={skip} />
        <ChapterPanels />
        <FinaleOverlay />
        <Hud jumpTo={jumpTo} onSkip={skip} />
      </div>
    </section>
  );
}
