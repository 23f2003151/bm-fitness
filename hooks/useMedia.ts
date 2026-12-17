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

export const useReducedMotion = () => useMedia("(prefers-reduced-motion: reduce)");
/** Portrait stages get the 4:5 mobile frames. */
export const usePortrait = () => useMedia("(max-aspect-ratio: 1/1)");
export const useFinePointer = () => useMedia("(hover: hover) and (pointer: fine)");
