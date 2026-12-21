// State for the cinematic journey. Scroll writes the target time here; every
// frame listener (video, progress line, hero exit) reads it without React. React
// components only subscribe to the coarse state, which changes a few times per
// chapter, so scrolling never re-renders the tree.
import { useSyncExternalStore } from "react";
import { chapterAt, chapters, DURATION } from "@/data/cinematic";

export type Mode = "loading" | "video" | "stills";

export type Coarse = {
  chapter: number;
  /** True while the chapter's machine is held in frame. */
  holding: boolean;
  started: boolean;
  mode: Mode;
  /** 0..1 download progress of the footage. */
  loaded: number;
};

type FrameListener = (time: number, chapter: number) => void;

const initial: Coarse = { chapter: 0, holding: false, started: false, mode: "loading", loaded: 0 };
let coarse: Coarse = initial;
let time = 0;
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
  setProgress(progress: number) {
    time = Math.min(DURATION, Math.max(0, progress * DURATION));
    const i = chapterAt(time);
    const h = chapters[i].hold;
    patch({ chapter: i, holding: !!h && time >= h[0] && time <= h[1], started: time > 0.35 });
    frameListeners.forEach((l) => l(time, i));
  },
  setMode(mode: Mode) {
    patch({ mode });
  },
  setLoaded(loaded: number) {
    patch({ loaded: Math.round(loaded * 100) / 100 });
  },
  get time() {
    return time;
  },
  onFrame(l: FrameListener) {
    frameListeners.add(l);
    l(time, chapterAt(time));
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
  return useSyncExternalStore(experience.subscribe, () => coarse, () => initial);
}
