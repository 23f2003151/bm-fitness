"use client";
import Image from "next/image";
import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { products } from "@/data/products";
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

  // images unmask upward and settle from a slight zoom as each row enters
  useEffect(() => {
    if (reduced || !root.current) return;
    const ctx = gsap.context(() => {
      gsap.utils.toArray<HTMLElement>("[data-frame]").forEach((el) => {
        const img = el.querySelector("img");
        gsap.fromTo(
          el,
          { clipPath: "inset(18% 0% 0% 0%)" },
          { clipPath: "inset(0% 0% 0% 0%)", ease: "none", scrollTrigger: { trigger: el, start: "top 92%", end: "top 40%", scrub: true } },
        );
        if (img)
          gsap.fromTo(img, { scale: 1.12 }, { scale: 1, ease: "none", scrollTrigger: { trigger: el, start: "top bottom", end: "bottom top", scrub: true } });
      });
    }, root);
    return () => ctx.revert();
  }, [reduced]);

  return (
    <section id="equipment" ref={root} aria-labelledby="equipment-title" className="bg-paper">
      <div className="mx-auto max-w-[1440px] px-5 py-24 md:px-10 md:py-36">
        <div className="grid gap-8 md:grid-cols-12">
          <div className="md:col-span-8">
            <Reveal>
              <p className="label flex items-center gap-2 text-mute">
                <span className="size-1.5 rounded-full bg-signal" aria-hidden /> Equipment <span className="text-line">·</span> 04 stations
              </p>
            </Reveal>
            <h2 id="equipment-title" className="display mt-6 text-[clamp(52px,7vw,112px)]">
              <Reveal as="span" lines={["No treadmill rows.", "Just strength, redefined."]} mutedFrom={1} />
            </h2>
          </div>
          <Reveal className="self-end md:col-span-4" delay={0.2}>
            <p className="max-w-[38ch] text-[16px] leading-relaxed text-mute">
              Four stations, each with room around it. Nothing is lined up in rows, and nothing on the floor is there to fill
              space.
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
                  onClick={() => open(p.slug)}
                  aria-label={`Explore the ${p.name}`}
                  className={`group relative block aspect-[16/10] w-full overflow-hidden rounded-[8px] bg-[#e4e6e2] md:col-span-8 ${flip ? "md:order-2" : ""}`}
                >
                  <Image
                    src={`/images/stations/${p.station}-d.webp`}
                    alt={`${p.name} in the BM Fitness showroom`}
                    fill
                    sizes="(min-width: 768px) 66vw, 100vw"
                    className="object-cover transition-[filter] duration-700 group-hover:brightness-[1.03]"
                  />
                  <span className="label absolute left-4 top-4 rounded-full bg-white/90 px-3 py-1.5 text-[10px] text-ink">Station {p.index}</span>
                </button>
                <div className={`md:col-span-4 ${flip ? "md:order-1" : ""}`}>
                  <Reveal>
                    <p className="num font-display text-[88px] font-extrabold leading-none text-line md:text-[120px]">{p.index}</p>
                    <p className="label mt-2 text-mute">{p.category}</p>
                    <h3 className="display mt-3 text-[48px] md:text-[60px]">{p.name}</h3>
                    <p className="mt-4 max-w-[40ch] text-[15px] leading-relaxed text-mute">{p.short}</p>
                    <ul className="mt-6 divide-y divide-line border-y border-line">
                      {p.highlights.map((h) => (
                        <li key={h.label} className="flex items-baseline justify-between gap-6 py-3">
                          <span className="label text-mute">{h.label}</span>
                          <span className="text-right font-display text-[17px] font-bold uppercase text-ink">{h.value}</span>
                        </li>
                      ))}
                    </ul>
                    <div className="mt-7 flex items-center gap-5">
                      <Button size="sm" onClick={() => open(p.slug)}>
                        Explore
                      </Button>
                      <button
                        className="link-underline text-[13px] font-medium"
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
