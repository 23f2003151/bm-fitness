"use client";
import Image from "next/image";
import { scenes } from "@/data/scenes";
import { productByStation } from "@/data/products";
import { Button } from "@/components/ui/Button";
import { useOpenProduct } from "@/components/products/ProductDrawer";
import { useScrollTo } from "@/components/SmoothScroll";

/** Reduced-motion version: the same story as still keyframes, no pinning or scrubbing. */
export function ReducedExperience() {
  const open = useOpenProduct();
  const scrollTo = useScrollTo();
  return (
    <section id="experience" aria-label="The BM Fitness showroom" className="px-2 pt-14 md:px-3">
      <div className="relative h-[calc(100svh-64px)] overflow-hidden rounded-[10px]">
        <Image src="/posters/s01-entrance-d.webp" alt="The BM Fitness showroom floor" fill priority sizes="100vw" className="object-cover" />
        <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(247,247,245,0.92)_0%,rgba(247,247,245,0.6)_40%,rgba(247,247,245,0)_65%)]" />
        <div className="absolute bottom-10 left-6 md:bottom-auto md:left-14 md:top-1/2 md:-translate-y-1/2">
          <h1 className="display text-[clamp(72px,11vw,180px)]">
            Strength.
            <br />
            Engineered<span className="text-signal">.</span>
          </h1>
          <p className="mt-6 max-w-[34ch] text-[16px] leading-relaxed text-ink/70">
            Precision-built equipment for the way you move, train and perform.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button variant="signal" onClick={() => scrollTo("#equipment")}>
              Explore equipment
            </Button>
          </div>
        </div>
      </div>
      <ol className="mx-auto max-w-[1400px] divide-y divide-line px-3 py-10 md:px-6">
        {scenes
          .filter((s) => s.kind === "station")
          .map((s) => {
            const p = productByStation(s.station!);
            return (
              <li key={s.id} className="grid gap-6 py-10 md:grid-cols-12 md:items-center md:gap-10">
                <div className="relative aspect-[16/9] overflow-hidden rounded-[8px] md:col-span-8">
                  <Image src={`/images/stations/${p.station}-d.webp`} alt={`${p.name} on the showroom floor`} fill sizes="(min-width: 768px) 66vw, 100vw" className="object-cover" />
                </div>
                <div className="md:col-span-4">
                  <p className="label text-mute">
                    BM / {p.index} — {p.category}
                  </p>
                  <h2 className="display mt-3 text-[52px]">{p.name}</h2>
                  <p className="mt-3 text-[15px] leading-relaxed text-mute">{p.short}</p>
                  <Button size="sm" className="mt-6" onClick={() => open(p.slug)}>
                    Explore product
                  </Button>
                </div>
              </li>
            );
          })}
      </ol>
    </section>
  );
}
