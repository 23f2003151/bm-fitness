// State for the cinematic journey. Scroll writes the target time here; every
// frame listener (film, progress rail, hero exit) reads it without React. React
// components only subscribe to the coarse state, which changes a few times per
// chapter, so scrolling never re-renders the tree.
import { useSyncExternalStore } from "react";
import { chapterAt, chapters, DURATION, progressAt, timeAt } from "@/data/cinematic";

export type Mode = "loading" | "video" | "stills";
/** canvas: WebCodecs player; video: <video> seeking; stills: still frames only. */
export type Engine = "canvas" | "video" | "stills";

export type Coarse = {
  chapter: number;
  /** True while the chapter's machine is held in frame. */
  holding: boolean;
  /** Where the film is relative to the current chapter's hold. */
  phase: "before" | "hold" | "after";
  started: boolean;
  mode: Mode;
  engine: Engine;
  /** False while the scroll asks for footage that has not downloaded yet. */
  covered: boolean;
  /** 0..1 download progress of the footage. */
  loaded: number;
};

type FrameListener = (time: number, chapter: number, progress: number) => void;

const initial: Coarse = { chapter: 0, holding: false, phase: "before", started: false, mode: "loading", engine: "canvas", covered: true, loaded: 0 };
let coarse: Coarse = initial;
let time = 0;
let progress = 0;
const coarseListeners = new Set<() => void>();
const frameListeners = new Set<FrameListener>();

function patch(next: Partial<Coarse>) {
  const merged = { ...coarse, ...next };
  if ((Object.keys(merged) as (keyof Coarse)[]).every((k) => merged[k] === coarse[k])) return;
  coarse = merged;
  coarseListeners.forEach((l) => l());
}

export const experience = {
  /** progress: 0..1 through the pinned section */
  setProgress(p: number) {
    progress = Math.min(1, Math.max(0, p));
    time = timeAt(progress);
    const i = chapterAt(time);
    const h = chapters[i].hold;
    const phase = !h || time < h[0] ? "before" : time > h[1] ? "after" : "hold";
    patch({ chapter: i, holding: phase === "hold", phase, started: time > 0.35 });
    frameListeners.forEach((l) => l(time, i, progress));
  },
  setMode(mode: Mode) {
    patch({ mode });
  },
  setEngine(engine: Engine) {
    patch({ engine });
  },
  setCovered(covered: boolean) {
    patch({ covered });
  },
  setLoaded(loaded: number) {
    patch({ loaded: Math.round(loaded * 100) / 100 });
  },
  get time() {
    return time;
  },
  onFrame(l: FrameListener) {
    frameListeners.add(l);
    l(time, chapterAt(time), progress);
    return () => {
      frameListeners.delete(l);
    };
  },
  subscribe(l: () => void) {
    coarseListeners.add(l);
    return () => {
      coarseListeners.delete(l);
    };
  },
};

export function useExperience(): Coarse {
  return useSyncExternalStore(
    experience.subscribe,
    () => coarse,
    () => initial,
  );
}

// tests and benchmarks read the pacing curve from the page
if (typeof window !== "undefined") {
  (window as unknown as { __bmTimeline: unknown }).__bmTimeline = { timeAt, progressAt, duration: DURATION };
}
