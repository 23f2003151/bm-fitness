"use client";
import { useEffect, useRef } from "react";
import { experience, useExperience } from "@/lib/experienceStore";
import { scenes } from "@/data/scenes";
import { productByStation } from "@/data/products";
import { Button } from "@/components/ui/Button";
import { useOpenProduct, enquireAbout } from "@/components/products/ProductDrawer";
import { useScrollTo } from "@/components/SmoothScroll";

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// ------------------------------------------------------------------ hero
export function HeroOverlay({ onExplore }: { onExplore: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const scrim = useRef<HTMLDivElement>(null);
  const scrollTo = useScrollTo();

  // scroll-linked exit: the copy lifts and fades as the camera starts to move
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    return experience.onFrame((_, scene, local) => {
      const t = scene === 0 ? smooth(0.18, 0.8, local) : 1;
      el.style.opacity = String(1 - t);
      el.style.transform = `translate3d(0, ${-t * 48}px, 0)`;
      el.style.visibility = t >= 1 ? "hidden" : "visible";
      if (scrim.current) scrim.current.style.opacity = String(1 - smooth(0.1, 0.9, scene === 0 ? local : 1));
    });
  }, []);

  return (
    <>
      <div
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgba(247,247,245,0.92)_0%,rgba(247,247,245,0.72)_32%,rgba(247,247,245,0)_62%)] max-md:bg-[linear-gradient(0deg,rgba(247,247,245,0.95)_0%,rgba(247,247,245,0.75)_40%,rgba(247,247,245,0)_70%)]"
        ref={scrim}
        aria-hidden
      />
      <div
        ref={root}
        className={`absolute inset-x-5 bottom-24 will-change-transform md:inset-x-auto md:bottom-16 md:left-12 lg:bottom-20 lg:left-16`}
      >
        <div className="hero-in">
          <p data-fade style={{ "--i": 0 } as React.CSSProperties} className="label mb-6 flex items-center gap-2.5 text-ink/70">
            <span className="size-1.5 rounded-full bg-signal" aria-hidden />
            BM Fitness <span className="text-ink/30">—</span> Private strength showroom
          </p>
          <h1 className="display text-[clamp(68px,8.4vw,152px)] text-ink">
            <span className="mask">
              <span className="mask-line" style={{ "--i": 0 } as React.CSSProperties}>
                Strength.
              </span>
            </span>
            <span className="mask">
              <span className="mask-line" style={{ "--i": 1 } as React.CSSProperties}>
                Engineered<span className="text-signal">.</span>
              </span>
            </span>
          </h1>
          <p data-fade style={{ "--i": 2 } as React.CSSProperties} className="mt-6 max-w-[34ch] text-[15px] leading-relaxed text-ink/70 md:text-[17px]">
            Precision-built equipment for the way you move, train and perform.
          </p>
          <div data-fade style={{ "--i": 3 } as React.CSSProperties} className="mt-8 flex flex-wrap items-center gap-3">
            <Button variant="signal" magnetic onClick={() => scrollTo("#equipment", { offset: -56 })}>
              Explore equipment
            </Button>
            <Button variant="light" icon={false} onClick={onExplore}>
              Discover the experience
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}

// ------------------------------------------------------------------ stations
export function StationCards() {
  const { scene, phase } = useExperience();
  const open = useOpenProduct();
  const scrollTo = useScrollTo();

  return (
    <>
      {scenes.map((s, i) => {
        if (s.kind !== "station" || !s.station) return null;
        const p = productByStation(s.station);
        const visible = scene === i && phase === "arrived";
        const side = s.card === "right" ? "md:right-8 lg:right-12" : "md:left-8 lg:left-12";
        const from = s.card === "right" ? "md:translate-x-6" : "md:-translate-x-6";
        return (
          <article
            key={s.id}
            aria-hidden={!visible}
            inert={!visible}
            className={`absolute inset-x-3 bottom-[72px] z-10 transition-[opacity,transform] duration-700 ease-[var(--ease-out-expo)] md:inset-x-auto md:bottom-auto md:top-1/2 md:w-[352px] ${side} ${
              visible ? "translate-y-0 opacity-100 md:-translate-y-1/2 md:translate-x-0" : `pointer-events-none translate-y-4 opacity-0 md:-translate-y-1/2 ${from}`
            }`}
          >
            <div className="rounded-[8px] bg-white/[0.97] p-5 shadow-[0_0_0_1px_rgba(17,17,17,0.06),0_30px_60px_-32px_rgba(17,17,17,0.45)] md:p-6">
              <p className="label flex items-center gap-2 text-mute">
                <span className="size-1.5 bg-signal" aria-hidden />
                BM / {p.index} <span className="text-line">—</span> {p.category}
              </p>
              <h2 className="display mt-3 text-[34px] text-ink md:mt-4 md:text-[46px]">{p.name}</h2>
              <p className="mt-3 text-[13.5px] leading-relaxed text-mute max-md:line-clamp-2 md:text-[14px]">{p.short}</p>
              <dl className="mt-5 hidden grid-cols-3 border-t border-line md:grid">
                {p.highlights.map((h, k) => (
                  <div key={h.label} className={`pt-3 ${k ? "border-l border-line pl-3" : "pr-3"}`}>
                    <dt className="label text-[10px] text-mute">{h.label}</dt>
                    <dd className="mt-1.5 font-display text-[15px] font-bold uppercase leading-tight text-ink">{h.value}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-5 flex items-center gap-4">
                <Button size="sm" onClick={() => open(p.slug)}>
                  Explore product
                </Button>
                <button
                  className="link-underline text-[13px] font-medium text-ink"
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
        );
      })}
    </>
  );
}

// ------------------------------------------------------------------ finale
export function FinaleOverlay() {
  const { scene, phase } = useExperience();
  const scrollTo = useScrollTo();
  const visible = scene === scenes.length - 1 && phase === "arrived";
  return (
    <div
      aria-hidden={!visible}
      inert={!visible}
      className={`absolute inset-0 grid place-items-center px-5 transition-opacity duration-700 ${visible ? "opacity-100" : "pointer-events-none opacity-0"}`}
    >
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(247,247,245,0.9)_0%,rgba(247,247,245,0.55)_38%,rgba(247,247,245,0)_70%)]"
        aria-hidden
      />
      <div
        className={`relative text-center transition-transform duration-1000 ease-[var(--ease-out-expo)] ${visible ? "translate-y-0" : "translate-y-6"}`}
      >
        <p className="label mb-6 text-ink/60">One room · Four stations · No rows</p>
        <h2 className="display text-[clamp(64px,10vw,168px)] text-ink">
          One floor.
          <br />
          Every rep<span className="text-signal">.</span>
        </h2>
        <p className="mx-auto mt-6 max-w-[42ch] text-[15px] leading-relaxed text-ink/70">
          Walk it in person. Showroom visits are private and by appointment.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button variant="signal" onClick={() => scrollTo("#contact", { offset: -24 })}>
            Book a showroom visit
          </Button>
          <Button variant="light" icon={false} onClick={() => scrollTo("#lab", { offset: -56 })}>
            See the hardware
          </Button>
        </div>
      </div>
    </div>
  );
}
