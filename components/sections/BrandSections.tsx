"use client";
import { MEDIA } from "@/data/cinematic";
import { Reveal } from "@/components/ui/Reveal";
import { Button } from "@/components/ui/Button";
import { useScrollTo } from "@/components/SmoothScroll";

const principles = [
  {
    n: "01",
    title: "Precision",
    body: "A machine should move the same way on the last rep as on the first. That is the standard every station is chosen against.",
  },
  {
    n: "02",
    title: "Restraint",
    body: "Matte black, timber, glass and light. No screens shouting, no colour for its own sake, nothing on the floor that does not earn its place.",
  },
  {
    n: "03",
    title: "Space",
    body: "Equipment needs room to be used well. Each station stands on its own, with the floor around it left clear.",
  },
];

export function AboutSection() {
  return (
    <section id="about" aria-labelledby="about-title" className="border-t border-rule bg-night">
      <div className="mx-auto max-w-[1760px] px-5 py-24 md:px-[var(--gutter)] md:py-36">
        <Reveal>
          <p className="label flex items-center gap-3 text-champagne">
            <span className="h-px w-6 bg-champagne/60" aria-hidden /> About BM Fitness
          </p>
        </Reveal>
        <h2 id="about-title" data-magnetic="text" data-strength="10" className="display mt-6 max-w-[16ch] text-[clamp(48px,6.4vw,104px)]">
          <Reveal as="span" lines={["We build for", "the rep,", "not the room."]} mutedFrom={2} />
        </h2>
        <ol className="mt-20 grid border-t border-rule md:mt-28 md:grid-cols-3">
          {principles.map((p, i) => (
            <li key={p.n} className={`py-8 md:py-10 ${i ? "border-t border-rule md:border-l md:border-t-0 md:pl-8" : "md:pr-8"}`}>
              <Reveal delay={i * 0.08}>
                <span className="num font-mono text-[11px] text-champagne">{p.n}</span>
                <h3 data-magnetic="text" data-strength="6" className="display mt-6 text-[40px]">{p.title}</h3>
                <p className="mt-4 max-w-[36ch] text-[15px] leading-relaxed text-stone">{p.body}</p>
              </Reveal>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

// What each zone of the floor is for, as seen in the showroom film. No claims
// about specifications or technology that have not been verified.
const zones = [
  { k: "Cable", t: "Pull, row and press", b: "Adjustable pulleys on weight-stack columns, for standing work in every direction." },
  { k: "Cardio", t: "Run with the view", b: "Treadmills set along the window line, so steady work and intervals happen in daylight." },
  { k: "Strength", t: "Barbell work, kept tidy", b: "An open rack with its plates stored on the frame, in front of the timber wall." },
  { k: "Press", t: "Seated and supported", b: "A seated press with a back pad and its own weight stack, for controlled upper-body work." },
];

export function TechnologySection() {
  return (
    <section id="technology" aria-labelledby="tech-title" className="bg-coal">
      <div className="mx-auto grid max-w-[1760px] gap-12 px-5 py-24 md:grid-cols-12 md:gap-8 md:px-[var(--gutter)] md:py-36">
        <div className="md:col-span-5">
          <div className="md:sticky md:top-28">
            <Reveal>
              <p className="label flex items-center gap-3 text-champagne">
                <span className="h-px w-6 bg-champagne/60" aria-hidden /> Engineering · The floor
              </p>
            </Reveal>
            <h2 id="tech-title" data-magnetic="text" data-strength="10" className="display mt-6 text-[clamp(48px,5.6vw,92px)]">
              <Reveal as="span" lines={["Engineered for", "every kind", "of effort."]} mutedFrom={1} />
            </h2>
          </div>
        </div>
        <ol className="md:col-span-7">
          {zones.map((x, i) => (
            <li key={x.k} className="grid gap-4 border-t border-rule py-9 md:grid-cols-7 md:gap-6">
              <Reveal className="md:col-span-2" delay={i * 0.05}>
                <p className="label text-ash">
                  <span className="num text-champagne">0{i + 1}</span> &nbsp;{x.k}
                </p>
              </Reveal>
              <Reveal className="md:col-span-5" delay={i * 0.05 + 0.08}>
                <h3 data-magnetic="text" data-strength="5" className="font-display text-[30px] font-medium uppercase leading-none tracking-[0.01em]">{x.t}</h3>
                <p className="mt-3 max-w-[50ch] text-[15px] leading-relaxed text-stone">{x.b}</p>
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
    <section id="visit" aria-labelledby="visit-title" className="relative bg-night">
      <div data-float="pan" className="relative h-[88svh] min-h-[520px] w-full overflow-hidden">
        <picture>
          <source media="(orientation: portrait)" srcSet={MEDIA.finale.portrait} />
          <img src={MEDIA.finale.landscape} alt="The full BM Fitness showroom floor" loading="lazy" decoding="async" data-float-inner className="absolute inset-0 h-full w-full object-cover" />
        </picture>
        <div className="absolute inset-0 bg-[linear-gradient(0deg,rgba(11,11,10,0.92)_0%,rgba(11,11,10,0.45)_42%,rgba(11,11,10,0.1)_75%)]" />
        <div className="absolute inset-x-5 bottom-10 flex flex-col gap-8 md:inset-x-10 md:bottom-14 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="label text-champagne">The showroom</p>
            <h2 id="visit-title" data-magnetic="text" data-strength="10" className="display mt-4 text-[clamp(56px,7vw,124px)]">
              Visit the floor.
            </h2>
          </div>
          <div className="max-w-[38ch]">
            <p className="text-[15px] leading-relaxed text-ivory/80">
              Book an hour, bring your training shoes, and try each station for yourself. Visits are private and by appointment.
            </p>
            <Button
              variant="champagne"
              className="mt-6"
              onClick={() => {
                window.dispatchEvent(new CustomEvent("bm:reason", { detail: "Showroom visit" }));
                scrollTo("#contact", { offset: -24 });
              }}
            >
              Book a showroom visit
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
