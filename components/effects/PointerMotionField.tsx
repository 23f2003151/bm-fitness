"use client";
import { useEffect } from "react";
import { MOTION } from "@/data/motion";
import { PointerMotion } from "@/lib/pointerMotion";
import { useFinePointer, useReducedMotion } from "@/hooks/useMedia";

/**
 * Starts the shared pointer-motion engine (lib/pointerMotion.ts): magnetic
 * headlines, floating product pictures, magnetic buttons and the film overlay's
 * drift. Desktops only (a mouse or trackpad with hover), never with reduced motion
 * or with the film switched off, and never when MOTION.enabled is false
 * (data/motion.ts, or NEXT_PUBLIC_POINTER_MOTION=off). ?magnetic=off turns it off
 * for one visit. It renders nothing.
 */
export function PointerMotionField() {
  const fine = useFinePointer();
  const reduced = useReducedMotion();
  const on = MOTION.enabled && fine && !reduced;
  useEffect(() => {
    if (!on || new URLSearchParams(location.search).get("magnetic") === "off") return;
    let engine: PointerMotion | null = new PointerMotion(MOTION);
    // ?trace: lets a benchmark switch the effects on and off within one visit
    if (location.search.includes("trace"))
      (window as unknown as { __bmMotionSwitch: (v: boolean) => void }).__bmMotionSwitch = (v) => {
        if (v) engine ??= new PointerMotion(MOTION);
        else {
          engine?.destroy();
          engine = null;
        }
      };
    return () => {
      engine?.destroy();
      engine = null;
    };
  }, [on]);
  return null;
}
