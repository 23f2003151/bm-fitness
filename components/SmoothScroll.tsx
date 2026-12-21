"use client";
import Lenis from "lenis";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, type ReactNode } from "react";
import { useReducedMotion } from "@/hooks/useMedia";

gsap.registerPlugin(ScrollTrigger);

type ScrollTo = (target: number | string | HTMLElement, opts?: { offset?: number; immediate?: boolean }) => void;
type Api = { scrollTo: ScrollTo; lock: (locked: boolean) => void };
const Ctx = createContext<Api>({ scrollTo: () => {}, lock: () => {} });
export const useScrollTo = () => useContext(Ctx).scrollTo;
export const useScrollLock = () => useContext(Ctx).lock;

/**
 * Lenis smooth scrolling driven by the GSAP ticker so ScrollTrigger stays in sync.
 * lerp 0.13 eases each wheel step over about a third of a second: enough glide to
 * feel like a camera move, little enough that the film answers the wheel at once
 * (0.085 trailed the wheel by 200-400 ms on a laptop).
 */
export function SmoothScroll({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion();
  const lenis = useRef<Lenis | null>(null);

  useEffect(() => {
    if (reduced) return;
    const l = new Lenis({ lerp: 0.13, smoothWheel: true, wheelMultiplier: 1, touchMultiplier: 1.4 });
    lenis.current = l;
    l.on("scroll", ScrollTrigger.update);
    const tick = (t: number) => l.raf(t * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    return () => {
      gsap.ticker.remove(tick);
      l.destroy();
      lenis.current = null;
    };
  }, [reduced]);

  const scrollTo = useCallback<ScrollTo>(
    (target, opts = {}) => {
      const offset = opts.offset ?? 0;
      if (lenis.current) {
        lenis.current.scrollTo(target as never, {
          offset,
          immediate: opts.immediate || reduced,
          duration: 1.6,
          easing: (t: number) => 1 - Math.pow(1 - t, 4),
        });
        return;
      }
      const y =
        typeof target === "number"
          ? target
          : (typeof target === "string" ? document.querySelector<HTMLElement>(target) : target)?.getBoundingClientRect()
              .top ?? 0;
      const top = typeof target === "number" ? y + offset : window.scrollY + y + offset;
      window.scrollTo({ top, behavior: reduced || opts.immediate ? "auto" : "smooth" });
    },
    [reduced],
  );

  const lock = useCallback((locked: boolean) => {
    if (lenis.current) {
      if (locked) lenis.current.stop();
      else lenis.current.start();
    }
    document.documentElement.style.overflow = locked ? "hidden" : "";
  }, []);

  const api = useMemo(() => ({ scrollTo, lock }), [scrollTo, lock]);
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}
