// A tiny store for the cinematic experience. Continuous values (progress) go
// to `onFrame` listeners that write straight to the DOM; React components only
// subscribe to the coarse state below, so scrolling never re-renders the tree.
import { useSyncExternalStore } from "react";
import { locate, scenes, sceneTravel } from "@/data/scenes";

export type Coarse = {
  scene: number;
  /** "travel": moving to the station; "arrived": at the station. */
  phase: "travel" | "arrived";
  /** True once the experience has been scrolled past its start. */
  started: boolean;
  ready: boolean;
};

type FrameListener = (progress: number, scene: number, local: number) => void;

let coarse: Coarse = { scene: 0, phase: "travel", started: false, ready: false };
let progress = 0;
const coarseListeners = new Set<() => void>();
const frameListeners = new Set<FrameListener>();

function emitCoarse(next: Coarse) {
  if (
    next.scene === coarse.scene &&
    next.phase === coarse.phase &&
    next.started === coarse.started &&
    next.ready === coarse.ready
  )
    return;
  coarse = next;
  coarseListeners.forEach((l) => l());
}

export const experience = {
  setProgress(p: number) {
    progress = p;
    const { index, local } = locate(p);
    const s = scenes[index];
    const travel = sceneTravel(s);
    // arrive a touch after the camera stops, leave a touch before the next move
    const arrived = s.kind === "station" ? local >= travel + 0.03 && local <= 0.985 : local > 0.5;
    emitCoarse({ ...coarse, scene: index, phase: arrived ? "arrived" : "travel", started: p > 0.008 });
    frameListeners.forEach((l) => l(p, index, local));
  },
  setReady(ready: boolean) {
    emitCoarse({ ...coarse, ready });
  },
  get progress() {
    return progress;
  },
  get coarse() {
    return coarse;
  },
  onFrame(l: FrameListener) {
    frameListeners.add(l);
    l(progress, coarse.scene, locate(progress).local);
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

const serverCoarse: Coarse = { scene: 0, phase: "travel", started: false, ready: false };

export function useExperience(): Coarse {
  return useSyncExternalStore(experience.subscribe, () => coarse, () => serverCoarse);
}
