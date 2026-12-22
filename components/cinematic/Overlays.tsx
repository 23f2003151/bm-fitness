"use client";
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { chapters } from "@/data/cinematic";
import { productBySlug } from "@/data/products";
import { experience, useExperience } from "@/lib/experienceStore";
import { Button } from "@/components/ui/Button";
import { enquireAbout, useOpenProduct } from "@/components/products/ProductDrawer";
import { useScrollTo } from "@/components/SmoothScroll";

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const i = (n: number) => ({ "--i": n }) as CSSProperties;

/** In portrait the copy sits in the black space under the 4:5 footage window. */
const TEXT_ZONE = "portrait:top-[calc(56px+var(--box-h))] portrait:bottom-20 portrait:inset-x-0";

/**
 * A soft pool of shade behind a block of copy, so the text reads without
 * dimming the rest of the frame. Landscape only; portrait copy sits on black.
 */
function Shade({ on, at = "left", className = "" }: { on: boolean; at?: "left" | "right"; className?: string }) {
  const pos = at === "left" ? "28% 62%" : "72% 62%";
  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute transition-opacity duration-700 portrait:hidden ${on ? "opacity-100" : "opacity-0"} ${className}`}
      style={{
        background: `radial-gradient(ellipse 62% 58% at ${pos}, rgba(11,11,10,0.62) 0%, rgba(11,11,10,0.34) 42%, rgba(11,11,10,0) 74%)`,
      }}
    />
  );
}

function bookVisit(scrollTo: ReturnType<typeof useScrollTo>) {
  window.dispatchEvent(new CustomEvent("bm:reason", { detail: "Showroom visit" }));
  scrollTo("#contact", { offset: -24 });
}

// ------------------------------------------------------------------ hero
export function HeroOverlay() {
  const root = useRef<HTMLDivElement>(null);
  const shade = useRef<HTMLDivElement>(null);
  const scrollTo = useScrollTo();

  // the copy lifts away as the camera starts to move
  useEffect(
    () =>
      experience.onFrame((t) => {
        const k = smooth(0.3, 3.2, t);
        if (root.current) {
          root.current.style.opacity = String(1 - k);
          root.current.style.transform = `translate3d(0, ${-k * 48}px, 0)`;
          root.current.style.visibility = k >= 1 ? "hidden" : "visible";
        }
        if (shade.current) shade.current.style.opacity = String(1 - smooth(0.3, 4.2, t));
      }),
    [],
  );

  return (
    <>
      <div ref={shade} aria-hidden className="pointer-events-none absolute inset-0 portrait:hidden">
        <div
          className="absolute inset-0"
          style={{ background: "radial-gradient(ellipse 52% 66% at 20% 64%, rgba(11,11,10,0.66) 0%, rgba(11,11,10,0.38) 46%, rgba(11,11,10,0) 78%)" }}
        />
      </div>
      <div className={`absolute inset-0 ${TEXT_ZONE} portrait:absolute`}>
        <div
          ref={root}
          className="hero-in absolute bottom-[max(15vh,8.5rem)] left-[var(--gutter)] will-change-transform portrait:inset-x-5 portrait:bottom-auto portrait:top-6 short-landscape:bottom-[6.5rem]"
        >
          <div className="depth">
            <p data-fade style={i(0)} className="label legible flex items-center gap-3 text-ivory/90 short-landscape:hidden">
              <span className="h-px w-8 bg-champagne" aria-hidden />
              Private strength showroom
            </p>
            <h1 data-magnetic="text" data-strength="10" className="display mt-5 [--fs:clamp(64px,9.4vw,184px)] [--lh:0.86] text-ivory portrait:mt-3 portrait:[--fs:clamp(44px,12vw,72px)] short-landscape:mt-0 short-landscape:[--fs:min(15vh,64px)]">
              <span className="mask">
                <span className="mask-line" style={i(0)}>
                  Strength.
                </span>
              </span>
              <span className="mask">
                <span className="mask-line type-accent text-champagne" style={i(1)}>
                  Engineered.
                </span>
              </span>
            </h1>
            {/* hairline under the headline, drawn left to right on arrival */}
            <span data-rule className="mt-7 block h-px w-full origin-left bg-ivory/35 portrait:hidden short-landscape:hidden" aria-hidden />
            <p
              data-fade
              data-magnetic="text" data-strength="4"
              style={i(1)}
              className="legible mt-6 max-w-[36ch] text-[16px] leading-[1.55] text-ivory/85 xl:text-[17px] portrait:mt-3 portrait:text-[14px] short-portrait:hidden short-landscape:hidden"
            >
              Precision-built equipment for the way you move, train and perform.
            </p>
            <div data-fade style={i(2)} className="mt-7 flex items-center gap-3 portrait:mt-5 short-landscape:mt-4">
              <Button variant="champagne" magnetic onClick={() => scrollTo("#equipment", { offset: -64 })}>
                Explore the equipment
              </Button>
              <Button variant="overlay" icon={false} onClick={() => bookVisit(scrollTo)} className="portrait:hidden">
                Book a visit
              </Button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

// ------------------------------------------------------------------ chapters
export function ChapterPanels() {
  const { chapter, holding, phase } = useExperience();
  const open = useOpenProduct();
  const scrollTo = useScrollTo();

  return (
    <>
      {chapters.map((c, k) => {
        const p = c.product ? productBySlug(c.product) : undefined;
        if (!p) return null;
        const on = chapter === k && holding;
        // lines leave upwards once the camera has moved past, and wait below before it arrives
        const passed = chapter > k || (chapter === k && phase === "after");
        const right = c.side === "right";
        const words = p.name.split(" ");
        const title = words.length > 1 ? [words.slice(0, -1).join(" "), words[words.length - 1]] : [p.name];
        return (
          <div key={c.id} aria-hidden={!on} inert={!on} className={`pointer-events-none absolute inset-0 ${TEXT_ZONE}`}>
            <Shade on={on} at={right ? "right" : "left"} className="inset-0" />
            <article
              className={`depth absolute bottom-[max(15vh,8.5rem)] w-[min(500px,38vw)] portrait:inset-x-5 portrait:bottom-auto portrait:top-6 portrait:w-auto short-landscape:bottom-[6.5rem] ${right ? "right-[var(--gutter)]" : "left-[var(--gutter)]"} ${on ? "pointer-events-auto" : ""}`}
            >
              <p
                className={`label legible flex items-center gap-3 text-champagne-hi transition-[opacity,transform] duration-700 ease-[var(--ease-out-expo)] ${on ? "translate-y-0 opacity-100" : passed ? "-translate-y-2 opacity-0" : "translate-y-2 opacity-0"}`}
              >
                <span className="num">{p.index}</span>
                <span className="h-px w-8 bg-champagne/60" aria-hidden />
                {c.label}
              </p>
              <h2
                data-magnetic="text" data-strength="9"
                className={`display mt-4 [--fs:clamp(44px,4.4vw,88px)] [--lh:0.88] text-ivory transition-opacity ${on ? "opacity-100 duration-200" : "opacity-0 delay-500 duration-200"} portrait:mt-3 portrait:[--fs:clamp(34px,10vw,52px)] short-landscape:mt-2 short-landscape:[--fs:min(10vh,40px)]`}
              >
                {title.map((line, n) => (
                  <Line key={n} on={on} passed={passed} n={n}>
                    {line}
                  </Line>
                ))}
              </h2>
              <div
                className={`transition-[opacity,transform] ease-[var(--ease-out-expo)] ${on ? "translate-y-0 opacity-100 delay-200 duration-[900ms]" : passed ? "-translate-y-3 opacity-0 duration-500" : "translate-y-3 opacity-0 duration-500"}`}
              >
                <p data-magnetic="text" data-strength="4" className="legible mt-5 max-w-[38ch] text-[15px] leading-[1.6] text-ivory/85 xl:text-[16px] portrait:mt-3 portrait:text-[14px] short-portrait:hidden short-landscape:hidden">
                  {p.short}
                </p>
                <dl className="mt-6 grid grid-cols-3 border-t border-ivory/20 portrait:hidden short-landscape:hidden">
                  {p.highlights.map((h, n) => (
                    <div key={h.label} className={`pt-3 ${n ? "border-l border-ivory/20 pl-4" : "pr-4"}`}>
                      <dt className="label text-[10px] text-ivory/50">{h.label}</dt>
                      <dd className="mt-1.5 type-data [--fs:16px] [--tr:0.03em] leading-tight text-ivory">{h.value}</dd>
                    </div>
                  ))}
                </dl>
                <div className="mt-6 flex items-center gap-3 portrait:mt-4 short-landscape:mt-3">
                  <Button variant="overlay" size="sm" onClick={() => open(p.slug)}>
                    View details
                  </Button>
                  <button
                    className="link-underline ml-2 text-[13px] font-medium text-ivory/85 hover:text-ivory"
                    onClick={() => {
                      enquireAbout(p.slug);
                      scrollTo("#contact", { offset: -24 });
                    }}
                  >
                    Enquire about this station
                  </button>
                </div>
              </div>
            </article>
          </div>
        );
      })}
    </>
  );
}

function Line({ on, passed, n, accent, children }: { on: boolean; passed: boolean; n: number; accent?: boolean; children: ReactNode }) {
  return (
    <span className="mask">
      <span
        className={`mask-line transition-transform ease-[var(--ease-out-expo)] ${accent ? "type-accent" : ""} ${on ? "translate-y-0 duration-[1100ms]" : passed ? "-translate-y-(--mask-travel) duration-[600ms]" : "translate-y-(--mask-travel) duration-[600ms]"}`}
        style={{ transitionDelay: on ? `${0.06 + n * 0.09}s` : `${n * 0.04}s` }}
      >
        {children}
      </span>
    </span>
  );
}

// ------------------------------------------------------------------ finale
export function FinaleOverlay() {
  const { chapter, holding } = useExperience();
  const scrollTo = useScrollTo();
  const on = chapters[chapter].id === "finale" && holding;
  return (
    <div aria-hidden={!on} inert={!on} className={`pointer-events-none absolute inset-0 ${TEXT_ZONE}`}>
      <Shade on={on} at="left" className="inset-0" />
      <div
        className={`depth absolute bottom-[max(15vh,8.5rem)] left-[var(--gutter)] portrait:inset-x-5 portrait:bottom-auto portrait:top-6 short-landscape:bottom-[6.5rem] ${on ? "pointer-events-auto" : ""}`}
      >
        <p className={`label legible flex items-center gap-3 text-champagne-hi transition-opacity duration-700 ${on ? "opacity-100" : "opacity-0"}`}>
          <span className="h-px w-8 bg-champagne/60" aria-hidden />
          The BM Fitness showroom
        </p>
        <h2
          data-magnetic="text" data-strength="10"
          className={`display mt-5 [--fs:clamp(52px,6.2vw,124px)] [--lh:0.88] text-ivory transition-opacity ${on ? "opacity-100 duration-200" : "opacity-0 delay-500 duration-200"} portrait:mt-3 portrait:[--fs:clamp(34px,10vw,52px)] short-landscape:mt-2 short-landscape:[--fs:min(11vh,48px)]`}
        >
          <Line on={on} passed={false} n={0}>
            Precision you
          </Line>
          <Line on={on} passed={false} n={1} accent>
            can walk through.
          </Line>
        </h2>
        <div
          className={`transition-[opacity,transform] ease-[var(--ease-out-expo)] ${on ? "translate-y-0 opacity-100 delay-300 duration-[900ms]" : "translate-y-3 opacity-0 duration-500"}`}
        >
          <p data-magnetic="text" data-strength="4" className="legible mt-6 max-w-[40ch] text-[16px] leading-[1.55] text-ivory/85 xl:text-[17px] portrait:mt-3 portrait:text-[14px] short-portrait:hidden short-landscape:hidden">
            Every station in this film stands on one floor. Visit by appointment and try them for yourself.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3 portrait:mt-5 short-landscape:mt-4">
            <Button variant="champagne" onClick={() => bookVisit(scrollTo)}>
              Request a consultation
            </Button>
            <Button variant="overlay" icon={false} onClick={() => scrollTo("#equipment", { offset: -64 })} className="portrait:hidden">
              Explore the equipment
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
