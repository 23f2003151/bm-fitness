"use client";
import { useEffect, useRef } from "react";
import { CURSOR } from "@/data/cursor";
import { ChampagneFlow } from "@/lib/champagneFlow";
import { useFinePointer, useReducedMotion } from "@/hooks/useMedia";

/**
 * Champagne Flow: a fine ribbon of light that trails the mouse pointer.
 * Desktops only (a mouse or trackpad with hover), never with reduced motion or
 * with the film switched off, and never when CURSOR.enabled is false (data/cursor.ts,
 * or NEXT_PUBLIC_PREMIUM_CURSOR=off). Adding ?cursor=off to the address turns it off
 * for that visit. The native pointer stays; the canvas cannot receive any input.
 */
export function PremiumCursor() {
  const fine = useFinePointer();
  const reduced = useReducedMotion();
  if (!CURSOR.enabled || !fine || reduced) return null;
  return <Trail />;
}

function Trail() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    // ?cursor=off turns the trail off for one visit, to compare with and without it
    if (!c || new URLSearchParams(location.search).get("cursor") === "off") return;
    let flow: ChampagneFlow | null = null;
    const on = () => {
      try {
        flow ??= new ChampagneFlow(c, CURSOR);
      } catch {
        // no 2D canvas: the site works the same without the trail
      }
    };
    const off = () => {
      flow?.destroy();
      flow = null;
    };
    on();
    // ?trace: lets a benchmark switch the trail on and off within one visit
    if (location.search.includes("trace"))
      (window as unknown as { __bmCursorSwitch: (v: boolean) => void }).__bmCursorSwitch = (v) => (v ? on() : off());
    return off;
  }, []);
  // popover="manual" lets the canvas join the top layer, above the product drawer's modal dialog
  return <canvas ref={ref} aria-hidden popover="manual" className="champagne-flow" />;
}
