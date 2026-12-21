"use client";
import { useEffect, useRef, type CSSProperties } from "react";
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

// ------------------------------------------------------------------ hero
export function HeroOverlay({ onSkip }: { onSkip: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const scrim = useRef<HTMLDivElement>(null);
  const scrollTo = useScrollTo();

  // the copy lifts away as the camera starts to move
  useEffect(
    () =>
      experience.onFrame((t) => {
        const k = smooth(0.4, 3.6, t);
        if (root.current) {
          root.current.style.opacity = String(1 - k);
          root.current.style.transform = `translate3d(0, ${-k * 40}px, 0)`;
          root.current.style.visibility = k >= 1 ? "hidden" : "visible";
        }
        if (scrim.current) scrim.current.style.opacity = String(1 - smooth(0.4, 5, t));
      }),
    [],
  );

  return (
    <>
      <div
        ref={scrim}
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgba(11,11,10,0.78)_0%,rgba(11,11,10,0.45)_34%,rgba(11,11,10,0)_62%)] portrait:hidden"
      />
      <div className={`absolute inset-0 ${TEXT_ZONE} portrait:absolute`}>
        <div
          ref={root}
          className="hero-in absolute bottom-[max(16vh,8rem)] left-[6vw] max-w-[720px] will-change-transform portrait:inset-x-5 portrait:bottom-auto portrait:top-6"
        >
          <p data-fade style={i(0)} className="label flex items-center gap-3 text-stone short-landscape:hidden">
            <span className="h-px w-6 bg-champagne" aria-hidden />
            <span className="portrait:hidden">BM Fitness · </span>Private strength showroom
          </p>
          <h1 className="display mt-6 text-[clamp(56px,8.8vw,164px)] text-ivory portrait:mt-3 portrait:text-[clamp(44px,12vw,72px)] short-landscape:mt-0 short-landscape:text-[min(15vh,64px)]">
            <span className="mask">
              <span className="mask-line" style={i(0)}>
                Strength.
              </span>
            </span>
            <span className="mask">
              <span className="mask-line text-champagne" style={i(1)}>
                Engineered.
              </span>
            </span>
          </h1>
          <p data-fade style={i(1)} className="mt-6 max-w-[38ch] text-[15px] leading-relaxed text-ivory/75 md:text-[17px] portrait:mt-3 portrait:text-[14px] short-portrait:hidden short-landscape:hidden">
            Precision-built equipment for the way you move, train and perform.
          </p>
          <div data-fade style={i(2)} className="mt-8 flex flex-wrap items-center gap-5 portrait:mt-5 short-landscape:mt-4">
            <Button variant="champagne" magnetic onClick={() => scrollTo("#equipment", { offset: -56 })}>
              Explore the equipment
            </Button>
            <button onClick={onSkip} className="link-underline text-[13px] font-medium text-ivory/80 hover:text-ivory portrait:hidden">
              Skip the walkthrough
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

// ------------------------------------------------------------------ chapters
export function ChapterPanels() {
  const { chapter, holding } = useExperience();
  const open = useOpenProduct();
  const scrollTo = useScrollTo();

  return (
    <>
      {chapters.map((c, k) => {
        const p = c.product ? productBySlug(c.product) : undefined;
        if (!p) return null;
        const on = chapter === k && holding;
        const right = c.side === "right";
        return (
          <div key={c.id} aria-hidden={!on} inert={!on} className={`pointer-events-none absolute inset-0 ${TEXT_ZONE}`}>
            {/* side scrim for the negative space the panel sits in */}
            <div
              aria-hidden
              className={`absolute inset-y-0 w-[58%] transition-opacity duration-700 portrait:hidden ${right ? "right-0 bg-gradient-to-l" : "left-0 bg-gradient-to-r"} from-night/80 via-night/35 to-transparent ${on ? "opacity-100" : "opacity-0"}`}
            />
            <article
              className={`absolute bottom-[max(15vh,8rem)] w-[min(440px,36vw)] portrait:inset-x-5 portrait:bottom-auto portrait:top-6 portrait:w-auto ${right ? "right-[6vw]" : "left-[6vw]"} ${on ? "pointer-events-auto" : ""}`}
            >
              <p
                className={`label flex items-center gap-3 text-champagne transition-[opacity,transform] duration-700 ease-[var(--ease-out-expo)] ${on ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0"}`}
              >
                <span className="num">{p.index}</span>
                <span className="h-px w-6 bg-champagne/60" aria-hidden />
                {c.label}
              </p>
              <h2 className="display mt-4 text-[clamp(42px,4.6vw,86px)] text-ivory portrait:mt-3 portrait:text-[clamp(34px,10vw,52px)] short-landscape:mt-2 short-landscape:text-[min(10vh,40px)]">
                {p.name.split(" ").length > 2 ? (
                  <>
                    <Line on={on} n={0}>
                      {p.name.split(" ").slice(0, -1).join(" ")}
                    </Line>
                    <Line on={on} n={1}>
                      {p.name.split(" ").slice(-1)}
                    </Line>
                  </>
                ) : (
                  <Line on={on} n={0}>
                    {p.name}
                  </Line>
                )}
              </h2>
              <div
                className={`transition-[opacity,transform] duration-700 ease-[var(--ease-out-expo)] ${on ? "translate-y-0 opacity-100 delay-200" : "translate-y-3 opacity-0"}`}
              >
                <p className="mt-5 max-w-[40ch] text-[15px] leading-relaxed text-ivory/75 portrait:mt-3 portrait:text-[14px] short-portrait:hidden short-landscape:hidden">{p.short}</p>
                <dl className="mt-6 grid grid-cols-3 border-t border-rule portrait:hidden short-landscape:hidden">
                  {p.highlights.map((h, n) => (
                    <div key={h.label} className={`pt-3 ${n ? "border-l border-rule pl-3" : "pr-3"}`}>
                      <dt className="label text-[10px] text-ash">{h.label}</dt>
                      <dd className="mt-1.5 font-display text-[15px] font-medium uppercase leading-tight tracking-[0.02em] text-ivory">{h.value}</dd>
                    </div>
                  ))}
                </dl>
                <div className="mt-6 flex items-center gap-5 portrait:mt-4 short-landscape:mt-3">
                  <Button variant="outline" size="sm" onClick={() => open(p.slug)}>
                    View details
                  </Button>
                  <button
                    className="link-underline text-[13px] font-medium text-ivory/80 hover:text-ivory"
                    onClick={() => {
                      enquireAbout(p.slug);
                      scrollTo("#contact", { offset: -24 });
                    }}
                  >
                    Enquire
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

function Line({ on, n, children }: { on: boolean; n: number; children: React.ReactNode }) {
  return (
    <span className="mask">
      <span
        className={`mask-line transition-transform ease-[var(--ease-out-expo)] ${on ? "translate-y-0 duration-[1100ms]" : "translate-y-[108%] duration-500"}`}
        style={{ transitionDelay: on ? `${0.08 + n * 0.09}s` : "0s" }}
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
      <div
        aria-hidden
        className={`absolute inset-0 bg-[linear-gradient(90deg,rgba(11,11,10,0.82)_0%,rgba(11,11,10,0.4)_40%,rgba(11,11,10,0)_66%)] transition-opacity duration-1000 portrait:hidden ${on ? "opacity-100" : "opacity-0"}`}
      />
      <div className={`absolute bottom-[max(16vh,8rem)] left-[6vw] max-w-[760px] portrait:inset-x-5 portrait:bottom-auto portrait:top-6 ${on ? "pointer-events-auto" : ""}`}>
        <p className={`label flex items-center gap-3 text-champagne transition-opacity duration-700 ${on ? "opacity-100" : "opacity-0"}`}>
          <span className="h-px w-6 bg-champagne/60" aria-hidden />
          The BM Fitness showroom
        </p>
        <h2 className="display mt-5 text-[clamp(48px,6.6vw,124px)] text-ivory portrait:mt-3 portrait:text-[clamp(34px,10vw,52px)] short-landscape:mt-2 short-landscape:text-[min(11vh,48px)]">
          <Line on={on} n={0}>
            Precision you
          </Line>
          <Line on={on} n={1}>
            can walk through.
          </Line>
        </h2>
        <div className={`transition-[opacity,transform] duration-700 ease-[var(--ease-out-expo)] ${on ? "translate-y-0 opacity-100 delay-300" : "translate-y-3 opacity-0"}`}>
          <p className="mt-6 max-w-[42ch] text-[15px] leading-relaxed text-ivory/75 portrait:mt-3 portrait:text-[14px] short-portrait:hidden short-landscape:hidden">
            Every station in this film stands on one floor. Visit by appointment and try them for yourself.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-5 portrait:mt-5 short-landscape:mt-4">
            <Button
              variant="champagne"
              onClick={() => {
                window.dispatchEvent(new CustomEvent("bm:reason", { detail: "Showroom visit" }));
                scrollTo("#contact", { offset: -24 });
              }}
            >
              Request a consultation
            </Button>
            <button
              onClick={() => scrollTo("#equipment", { offset: -56 })}
              className="link-underline text-[13px] font-medium text-ivory/80 hover:text-ivory portrait:hidden"
            >
              Explore the equipment
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
