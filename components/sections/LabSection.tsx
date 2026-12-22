"use client";
import Image from "next/image";
import { useState } from "react";
import { products, stillFor } from "@/data/products";
import { SpecTable } from "@/components/products/SpecTable";
import { DetailVideo } from "@/components/products/DetailVideo";
import { Button } from "@/components/ui/Button";
import { useOpenProduct } from "@/components/products/ProductDrawer";
import { Reveal } from "@/components/ui/Reveal";

/** Editorial product view right after the film: choose a station, see it on the floor. */
export function LabSection() {
  const [sel, setSel] = useState(0);
  const p = products[sel];
  const open = useOpenProduct();

  return (
    <section id="lab" aria-labelledby="lab-title" className="border-t border-rule bg-night">
      <div className="mx-auto grid max-w-[1760px] gap-14 px-5 py-24 md:grid-cols-12 md:gap-10 md:px-[var(--gutter)] md:py-36">
        <div className="md:col-span-5">
          <Reveal>
            <p className="label flex items-center gap-3 text-champagne">
              <span className="h-px w-6 bg-champagne/60" aria-hidden /> The stations
            </p>
          </Reveal>
          <h2 id="lab-title" data-magnetic="text" data-strength="10" className="display mt-6 [--fs:clamp(46px,5vw,88px)]">
            <Reveal as="span" lines={["Hardware you", "can feel before", "you lift it."]} mutedFrom={2} />
          </h2>
          <Reveal delay={0.15}>
            <p data-magnetic="text" data-strength="4" className="mt-8 max-w-[44ch] text-[16px] leading-relaxed text-stone">
              Every station in the film stands on the showroom floor. Choose one to see where it sits and what it is for.
            </p>
          </Reveal>

          <div role="tablist" aria-label="Choose a station" className="mt-10 flex flex-wrap gap-2">
            {products.map((q, i) => (
              <button
                key={q.slug}
                role="tab"
                id={`lab-tab-${q.slug}`}
                aria-selected={i === sel}
                aria-controls="lab-panel"
                tabIndex={i === sel ? 0 : -1}
                onClick={() => setSel(i)}
                onKeyDown={(e) => {
                  if (e.key === "ArrowRight") setSel((sel + 1) % products.length);
                  if (e.key === "ArrowLeft") setSel((sel + products.length - 1) % products.length);
                }}
                className={`h-9 rounded-full px-4 text-[13px] font-medium transition-[color,box-shadow,background-color] duration-300 ${
                  i === sel
                    ? "bg-ivory text-night"
                    : "text-ivory/70 shadow-[inset_0_0_0_1px_var(--color-rule-strong)] hover:text-ivory hover:shadow-[inset_0_0_0_1px_var(--color-champagne)]"
                }`}
              >
                {q.name}
              </button>
            ))}
          </div>

          <div id="lab-panel" role="tabpanel" aria-labelledby={`lab-tab-${p.slug}`} className="mt-10" key={p.slug}>
            <div className="animate-[fadeUp_0.7s_var(--ease-out-expo)_both]">
              <p className="label text-ash">
                {p.index} — {p.category}
              </p>
              <h3 data-magnetic="text" data-strength="7" className="display title mt-3 [--fs:44px]">{p.name}</h3>
              <p className="mt-3 max-w-[48ch] text-[15px] leading-relaxed text-stone">{p.description}</p>
              <div className="mt-8">
                <SpecTable rows={p.highlights} />
              </div>
              <Button size="sm" className="mt-8" onClick={() => open(p.slug)}>
                Details and enquiry
              </Button>
            </div>
          </div>
        </div>

        <div className="md:col-span-7">
          <div className="md:sticky md:top-24">
            <figure>
              <div data-float="frame" className="relative aspect-[16/10] overflow-hidden bg-coal">
                {products.map((q, i) => (
                  <div key={q.slug} data-float-inner className={`absolute inset-0 transition-opacity duration-700 ${i === sel ? "opacity-100" : "opacity-0"}`} aria-hidden={i !== sel}>
                    {q.detail && i === sel ? (
                      <DetailVideo src={q.detail.video} poster={q.detail.poster} label={`${q.name} in use`} />
                    ) : (
                      <Image src={stillFor(q)} alt={`${q.name} on the BM Fitness floor`} fill sizes="(min-width: 768px) 58vw, 100vw" className="object-cover" />
                    )}
                  </div>
                ))}
              </div>
              <figcaption className="label mt-4 flex justify-between text-ash">
                <span>From the showroom film</span>
                <span className="num">
                  {p.index} / {String(products.length).padStart(2, "0")}
                </span>
              </figcaption>
            </figure>
          </div>
        </div>
      </div>
    </section>
  );
}
