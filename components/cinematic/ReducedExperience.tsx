"use client";
import Image from "next/image";
import { chapters, MEDIA } from "@/data/cinematic";
import { productBySlug } from "@/data/products";
import { Button } from "@/components/ui/Button";
import { useOpenProduct } from "@/components/products/ProductDrawer";
import { useScrollTo } from "@/components/SmoothScroll";
import { switchFilm, useMotionChoice } from "@/hooks/useMedia";

/** Reduced motion: the same journey as still frames and text, nothing pinned or scrubbed. */
export function ReducedExperience() {
  const open = useOpenProduct();
  const scrollTo = useScrollTo();
  const choice = useMotionChoice();
  return (
    <section id="experience" aria-label="The BM Fitness showroom" className="bg-night">
      <div className="relative h-[100svh] min-h-[560px] overflow-hidden">
        <picture>
          <source media="(orientation: portrait)" srcSet={MEDIA.poster.portrait} />
          <img src={MEDIA.poster.landscape} alt="The BM Fitness showroom floor" className="absolute inset-0 h-full w-full object-cover" />
        </picture>
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_58%_60%_at_22%_70%,rgba(11,11,10,0.66)_0%,rgba(11,11,10,0.36)_45%,rgba(11,11,10,0)_76%)] portrait:bg-[linear-gradient(0deg,rgba(11,11,10,0.92)_0%,rgba(11,11,10,0.5)_45%,rgba(11,11,10,0.1)_80%)]" />
        <div className="absolute bottom-[14vh] left-[var(--gutter)] right-[var(--gutter)] max-w-[760px]">
          <p className="label text-stone">BM Fitness · Private strength showroom</p>
          <h1 className="display mt-5 [--fs:clamp(56px,8.8vw,164px)]">
            Strength.
            <br />
            <span className="text-champagne">Engineered.</span>
          </h1>
          <p className="mt-6 max-w-[38ch] text-[16px] leading-relaxed text-ivory/75">
            Precision-built equipment for the way you move, train and perform.
          </p>
          <Button variant="champagne" className="mt-8" onClick={() => scrollTo("#equipment")}>
            Explore the equipment
          </Button>
        </div>
        {/* why there is no film, and how to get it */}
        <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-center justify-between gap-3 border-t border-rule bg-night/70 px-[var(--gutter)] py-3 portrait:px-5">
          <p className="text-[13px] text-ivory/75">
            {choice === "off"
              ? "The showroom film is off. You are seeing still frames."
              : "Your device asks for reduced motion, so the showroom film is shown as still frames."}
          </p>
          <button
            role="switch"
            aria-checked="false"
            onClick={() => switchFilm(true)}
            className="label flex items-center gap-2 text-champagne hover:text-champagne-hi pointer-coarse:-my-[7px] pointer-coarse:py-[7px]"
          >
            <span className="relative inline-block h-3 w-5 rounded-full bg-ivory/25" aria-hidden>
              <span className="absolute left-0.5 top-0.5 size-2 rounded-full bg-ivory/80" />
            </span>
            Film
          </button>
        </div>
      </div>
      <ol className="mx-auto max-w-[1760px] px-5 py-10 md:px-[var(--gutter)]">
        {chapters
          .filter((c) => c.product)
          .map((c) => {
            const p = productBySlug(c.product!)!;
            return (
              <li key={c.id} className="grid gap-6 border-t border-rule py-12 md:grid-cols-12 md:items-center md:gap-10">
                <div className="relative aspect-[16/9] overflow-hidden md:col-span-8">
                  <Image
                    src={MEDIA.still(c.id)}
                    alt={`${p.name} in the BM Fitness showroom`}
                    fill
                    sizes="(min-width: 768px) 66vw, 100vw"
                    className="object-cover"
                  />
                </div>
                <div className="md:col-span-4">
                  <p className="label text-champagne">
                    {p.index} — {c.label}
                  </p>
                  <h2 className="display title mt-3 [--fs:52px]">{p.name}</h2>
                  <p className="mt-3 text-[15px] leading-relaxed text-stone">{p.short}</p>
                  <Button variant="outline" size="sm" className="mt-6" onClick={() => open(p.slug)}>
                    View details
                  </Button>
                </div>
              </li>
            );
          })}
      </ol>
    </section>
  );
}
