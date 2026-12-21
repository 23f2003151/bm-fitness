"use client";
import Image from "next/image";
import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { products, stillFor } from "@/data/products";
import { Button } from "@/components/ui/Button";
import { Reveal } from "@/components/ui/Reveal";
import { enquireAbout, useOpenProduct } from "@/components/products/ProductDrawer";
import { useScrollTo } from "@/components/SmoothScroll";
import { useReducedMotion } from "@/hooks/useMedia";

gsap.registerPlugin(ScrollTrigger);

export function CollectionSection() {
  const root = useRef<HTMLElement>(null);
  const open = useOpenProduct();
  const scrollTo = useScrollTo();
  const reduced = useReducedMotion();

  // each frame opens upward and settles from a slight zoom as it enters
  useEffect(() => {
    if (reduced || !root.current) return;
    const ctx = gsap.context(() => {
      gsap.utils.toArray<HTMLElement>("[data-frame]").forEach((el) => {
        const img = el.querySelector("img");
        gsap.fromTo(el, { clipPath: "inset(14% 0% 0% 0%)" }, { clipPath: "inset(0% 0% 0% 0%)", ease: "none", scrollTrigger: { trigger: el, start: "top 92%", end: "top 45%", scrub: true } });
        if (img) gsap.fromTo(img, { scale: 1.1 }, { scale: 1, ease: "none", scrollTrigger: { trigger: el, start: "top bottom", end: "bottom top", scrub: true } });
      });
    }, root);
    return () => ctx.revert();
  }, [reduced]);

  return (
    <section id="equipment" ref={root} aria-labelledby="equipment-title" className="bg-coal">
      <div className="mx-auto max-w-[1760px] px-5 py-24 md:px-[var(--gutter)] md:py-36">
        <div className="grid gap-8 md:grid-cols-12">
          <div className="md:col-span-8">
            <Reveal>
              <p className="label flex items-center gap-3 text-champagne">
                <span className="h-px w-6 bg-champagne/60" aria-hidden /> Equipment · 04 stations
              </p>
            </Reveal>
            <h2 id="equipment-title" data-magnetic="text" data-strength="10" className="display mt-6 text-[clamp(48px,6vw,112px)] leading-[0.88]">
              <Reveal as="span" lines={["Four stations.", "Room around each."]} mutedFrom={1} />
            </h2>
          </div>
          <Reveal className="self-end md:col-span-4" delay={0.2}>
            <p data-magnetic="text" data-strength="4" className="max-w-[38ch] text-[16px] leading-relaxed text-stone">
              Every station from the film, shown where it stands on the showroom floor. Open one for what the film shows of it, or ask us about it directly.
            </p>
          </Reveal>
        </div>

        <ol className="mt-20 space-y-24 md:mt-28 md:space-y-36">
          {products.map((p, i) => {
            const flip = i % 2 === 1;
            return (
              <li key={p.slug} className="grid items-end gap-8 md:grid-cols-12 md:gap-10">
                <button
                  data-frame
                  data-float="frame"
                  onClick={() => open(p.slug)}
                  aria-label={`View the ${p.name}`}
                  className={`group relative block aspect-[16/10] w-full overflow-hidden bg-graphite md:col-span-8 ${flip ? "md:order-2" : ""}`}
                >
                  <Image
                    src={stillFor(p)}
                    alt={`${p.name} in the BM Fitness showroom`}
                    fill
                    sizes="(min-width: 768px) 66vw, 100vw"
                    data-float-inner
                    className="object-cover transition-[filter] duration-700 group-hover:brightness-110"
                  />
                  <span className="pointer-events-none absolute inset-0 shadow-[inset_0_0_0_1px_var(--color-rule)] transition-shadow duration-500 group-hover:shadow-[inset_0_0_0_1px_var(--color-champagne)]" aria-hidden />
                </button>
                <div className={`md:col-span-4 ${flip ? "md:order-1" : ""}`}>
                  <Reveal>
                    <p className="num font-display text-[96px] font-medium leading-none text-champagne/25 md:text-[132px]">{p.index}</p>
                    <p className="label mt-2 text-ash">{p.category}</p>
                    <h3 data-magnetic="text" data-strength="8" className="display mt-3 text-[48px] md:text-[60px]">{p.name}</h3>
                    <p className="mt-4 max-w-[40ch] text-[15px] leading-relaxed text-stone">{p.short}</p>
                    <ul className="mt-6 divide-y divide-rule border-y border-rule">
                      {p.highlights.map((h) => (
                        <li key={h.label} className="flex items-baseline justify-between gap-6 py-3">
                          <span className="label text-ash">{h.label}</span>
                          <span className="text-right font-display text-[17px] font-medium uppercase tracking-[0.02em]">{h.value}</span>
                        </li>
                      ))}
                    </ul>
                    <div className="mt-7 flex flex-wrap items-center gap-5">
                      <Button size="sm" onClick={() => open(p.slug)}>
                        View details
                      </Button>
                      <button
                        className="link-underline text-[13px] font-medium text-ivory/80 hover:text-ivory"
                        onClick={() => {
                          enquireAbout(p.slug);
                          scrollTo("#contact", { offset: -24 });
                        }}
                      >
                        Enquire about the {p.name}
                      </button>
                    </div>
                  </Reveal>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
