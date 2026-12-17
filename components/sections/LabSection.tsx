"use client";
import { useState } from "react";
import { products } from "@/data/products";
import { Turntable } from "@/components/products/Turntable";
import { SpecTable } from "@/components/products/SpecTable";
import { Button } from "@/components/ui/Button";
import { useOpenProduct } from "@/components/products/ProductDrawer";
import { Reveal } from "@/components/ui/Reveal";

export function LabSection() {
  const [sel, setSel] = useState(0);
  const p = products[sel];
  const open = useOpenProduct();

  return (
    <section id="lab" aria-labelledby="lab-title" className="bg-white">
      <div className="mx-auto grid max-w-[1440px] gap-12 px-5 py-24 md:grid-cols-12 md:gap-8 md:px-10 md:py-36">
        <div className="md:col-span-5 md:pr-6">
          <Reveal>
            <p className="label flex items-center gap-2 text-mute">
              <span className="size-1.5 rounded-full bg-signal" aria-hidden /> The lab <span className="text-line">·</span> Drag to turn
            </p>
          </Reveal>
          <h2 id="lab-title" className="display mt-6 whitespace-nowrap text-[clamp(46px,4.9vw,84px)]">
            <Reveal as="span" lines={["Hardware you", "can feel before", "you lift it."]} mutedFrom={2} />
          </h2>
          <Reveal delay={0.15}>
            <p className="mt-8 max-w-[44ch] text-[16px] leading-relaxed text-mute">
              Every station on the floor is drawn, built and finished in-house. Turn each one over and look at it from every
              side before you ever touch it.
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
                onClick={() => setSel(i)}
                onKeyDown={(e) => {
                  if (e.key === "ArrowRight") setSel((sel + 1) % products.length);
                  if (e.key === "ArrowLeft") setSel((sel + products.length - 1) % products.length);
                }}
                tabIndex={i === sel ? 0 : -1}
                className={`h-9 rounded-full px-4 text-[13px] font-medium transition-colors duration-300 ${
                  i === sel ? "bg-ink text-white" : "text-ink/70 shadow-[inset_0_0_0_1px_var(--color-line)] hover:text-ink hover:shadow-[inset_0_0_0_1px_var(--color-ink)]"
                }`}
              >
                {q.name}
              </button>
            ))}
          </div>

          <div id="lab-panel" role="tabpanel" aria-labelledby={`lab-tab-${p.slug}`} className="mt-10" key={p.slug}>
            <div className="animate-[fadeUp_0.7s_var(--ease-out-expo)_both]">
              <p className="label text-mute">
                BM / {p.index} — {p.category}
              </p>
              <h3 className="display mt-3 text-[40px]">{p.name}</h3>
              <p className="mt-3 max-w-[48ch] text-[15px] leading-relaxed text-mute">{p.description}</p>
              <div className="mt-8">
                <SpecTable rows={p.sampleSpecs} sample />
              </div>
              <Button size="sm" className="mt-8" onClick={() => open(p.slug)}>
                Explore {p.name}
              </Button>
            </div>
          </div>
        </div>

        <div className="md:col-span-7 md:pt-2">
          <div className="md:sticky md:top-24">
            <Turntable station={p.station} name={p.name} />
          </div>
        </div>
      </div>
    </section>
  );
}
