"use client";
import Image from "next/image";
import { Reveal } from "@/components/ui/Reveal";
import { Button } from "@/components/ui/Button";
import { useScrollTo } from "@/components/SmoothScroll";

const principles = [
  {
    n: "01",
    title: "Precision",
    body: "A machine should move the same way on the last rep as on the first. We design every pivot, pulley and seat around that.",
  },
  {
    n: "02",
    title: "Restraint",
    body: "No screens shouting at you, no colour for its own sake. Matte black, honest steel, and one orange line where it helps.",
  },
  {
    n: "03",
    title: "Space",
    body: "Equipment needs room to be used well. Each station is built to stand on its own, not to be packed into rows.",
  },
];

export function AboutSection() {
  return (
    <section id="about" aria-labelledby="about-title" className="bg-char text-white">
      <div className="mx-auto max-w-[1440px] px-5 py-24 md:px-10 md:py-36">
        <Reveal>
          <p className="label flex items-center gap-2 text-white/55">
            <span className="size-1.5 rounded-full bg-signal" aria-hidden /> About BM Fitness
          </p>
        </Reveal>
        <h2 id="about-title" className="display mt-6 max-w-[16ch] text-[clamp(48px,6.4vw,104px)]">
          <Reveal as="span" lines={["We build for", "the rep,", "not the room."]} />
        </h2>
        <ol className="mt-20 grid border-t border-white/15 md:mt-28 md:grid-cols-3">
          {principles.map((p, i) => (
            <li key={p.n} className={`py-8 md:py-10 ${i ? "border-t border-white/15 md:border-l md:border-t-0 md:pl-8" : "md:pr-8"}`}>
              <Reveal delay={i * 0.08}>
                <span className="num font-mono text-[11px] text-signal">{p.n}</span>
                <h3 className="display mt-6 text-[40px]">{p.title}</h3>
                <p className="mt-4 max-w-[36ch] text-[15px] leading-relaxed text-white/65">{p.body}</p>
              </Reveal>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

const tech = [
  {
    k: "Frame",
    t: "Steel that stays put",
    b: "Sections are sized for load first and looks second, then finished in a matte black that doesn't show chalk or fingerprints.",
  },
  {
    k: "Motion",
    t: "Guided, never loose",
    b: "Pulleys, pivots and arms follow fixed, natural paths, so effort goes into the muscle you mean to train.",
  },
  {
    k: "Contact points",
    t: "Designed for the hand and back",
    b: "Grips, pads and decks are shaped and spaced for real bodies, and every one is drawn alongside the frame it sits on.",
  },
  {
    k: "Light",
    t: "One line of orange",
    b: "A single warm line on each machine marks where to look and where to hold. It's the only colour on the floor.",
  },
];

export function TechnologySection() {
  return (
    <section id="technology" aria-labelledby="tech-title" className="bg-white">
      <div className="mx-auto grid max-w-[1440px] gap-12 px-5 py-24 md:grid-cols-12 md:gap-8 md:px-10 md:py-36">
        <div className="md:col-span-5">
          <div className="md:sticky md:top-28">
            <Reveal>
              <p className="label flex items-center gap-2 text-mute">
                <span className="size-1.5 rounded-full bg-signal" aria-hidden /> Engineering <span className="text-line">·</span> Technology
              </p>
            </Reveal>
            <h2 id="tech-title" className="display mt-6 text-[clamp(48px,5.6vw,92px)]">
              <Reveal as="span" lines={["Engineered", "down to", "the grip."]} mutedFrom={1} />
            </h2>
          </div>
        </div>
        <ol className="md:col-span-7">
          {tech.map((x, i) => (
            <li key={x.k} className="grid gap-4 border-t border-line py-9 md:grid-cols-7 md:gap-6">
              <Reveal className="md:col-span-2" delay={i * 0.05}>
                <p className="label text-mute">
                  <span className="num text-signal">0{i + 1}</span> &nbsp;{x.k}
                </p>
              </Reveal>
              <Reveal className="md:col-span-5" delay={i * 0.05 + 0.08}>
                <h3 className="font-display text-[30px] font-bold uppercase leading-none">{x.t}</h3>
                <p className="mt-3 max-w-[50ch] text-[15px] leading-relaxed text-mute">{x.b}</p>
              </Reveal>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

export function VisitSection() {
  const scrollTo = useScrollTo();
  return (
    <section id="visit" aria-labelledby="visit-title" className="bg-paper px-2 pb-2 md:px-3 md:pb-3">
      <div className="relative overflow-hidden rounded-[10px]">
        <div className="relative aspect-[4/5] w-full md:aspect-[21/9]">
          <Image src="/posters/s01-entrance-d.webp" alt="The full BM Fitness showroom floor" fill sizes="100vw" className="object-cover max-md:hidden" />
          <Image src="/posters/s01-entrance-m.webp" alt="The full BM Fitness showroom floor" fill sizes="100vw" className="object-cover md:hidden" />
          <div className="absolute inset-0 bg-[linear-gradient(0deg,rgba(17,17,17,0.82)_0%,rgba(17,17,17,0.55)_45%,rgba(17,17,17,0)_80%)] md:bg-[linear-gradient(0deg,rgba(17,17,17,0.72)_0%,rgba(17,17,17,0.2)_45%,rgba(17,17,17,0)_70%)]" />
        </div>
        <div className="absolute inset-x-5 bottom-6 flex flex-col gap-6 text-white md:inset-x-10 md:bottom-10 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="label text-white/70">The showroom</p>
            <h2 id="visit-title" className="display mt-4 text-[clamp(56px,7vw,120px)]">
              Visit the floor.
            </h2>
          </div>
          <div className="max-w-[38ch]">
            <p className="text-[15px] leading-relaxed text-white/80">
              Everything on this page stands in one room. Book an hour, bring your training shoes, and try each station for
              yourself.
            </p>
            <Button variant="signal" className="mt-6" onClick={() => scrollTo("#contact", { offset: -24 })}>
              Book a showroom visit
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
