"use client";
import { useSyncExternalStore } from "react";

function subscribeTo(query: string) {
  return (cb: () => void) => {
    const mq = window.matchMedia(query);
    mq.addEventListener("change", cb);
    return () => mq.removeEventListener("change", cb);
  };
}

/** Media query as state. `serverValue` is used for SSR and the first paint. */
export function useMedia(query: string, serverValue = false) {
  return useSyncExternalStore(
    subscribeTo(query),
    () => window.matchMedia(query).matches,
    () => serverValue,
  );
}

// ------------------------------------------------------------------ motion
//
// The film follows the system's reduced-motion setting unless the visitor chooses
// otherwise on the page ("Film on" / "Film off"). The choice is kept for this
// browser and mirrored on <html data-motion> so CSS can follow it too.

export type MotionChoice = "on" | "off" | null;
const KEY = "bm:motion";
const REDUCE = "(prefers-reduced-motion: reduce)";
const motionListeners = new Set<() => void>();
let choice: MotionChoice | undefined;

function readChoice(): MotionChoice {
  if (choice !== undefined) return choice;
  try {
    const v = localStorage.getItem(KEY);
    choice = v === "on" || v === "off" ? v : null;
  } catch {
    choice = null;
  }
  return choice;
}

/**
 * Switch the film on or off. The page swaps the pinned film for the still version
 * (or back), which changes the page height, so the visitor is brought back to the
 * top of the showroom section instead of landing somewhere further down.
 */
export function switchFilm(on: boolean) {
  setMotionChoice(on ? "on" : "off");
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const el = document.getElementById("experience");
      if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY, behavior: "auto" });
    }),
  );
}

export function setMotionChoice(next: MotionChoice) {
  choice = next;
  try {
    if (next) localStorage.setItem(KEY, next);
    else localStorage.removeItem(KEY);
  } catch {}
  if (next) document.documentElement.dataset.motion = next;
  else delete document.documentElement.dataset.motion;
  motionListeners.forEach((l) => l());
}

export function useMotionChoice(): MotionChoice {
  return useSyncExternalStore(
    (cb) => {
      motionListeners.add(cb);
      return () => motionListeners.delete(cb);
    },
    readChoice,
    () => null,
  );
}

/** True when motion should be reduced: the visitor turned the film off, or the system asks and they have not turned it on. */
export function motionReduced() {
  const c = readChoice();
  return c === "off" || (c !== "on" && window.matchMedia(REDUCE).matches);
}

export const useSystemReducedMotion = () => useMedia(REDUCE);
export function useReducedMotion() {
  const system = useSystemReducedMotion();
  const c = useMotionChoice();
  return c === "off" || (c !== "on" && system);
}
/** Portrait stages get the 4:5 mobile frames. */
export const usePortrait = () => useMedia("(max-aspect-ratio: 1/1)");
export const useFinePointer = () => useMedia("(hover: hover) and (pointer: fine)");
