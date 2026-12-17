import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import { productBySlug, products } from "@/data/products";
import { SiteNav } from "@/components/navigation/SiteNav";
import { SpecTable } from "@/components/products/SpecTable";
import { Turntable } from "@/components/products/Turntable";
import { Footer } from "@/components/sections/Footer";
import { ButtonLink } from "@/components/ui/Button";

export function generateStaticParams() {
  return products.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = productBySlug((await params).slug);
  return p ? { title: `${p.name} — BM Fitness`, description: p.short } : {};
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const p = productBySlug((await params).slug);
  if (!p) notFound();
  const i = products.indexOf(p);
  const next = products[(i + 1) % products.length];

  return (
    <>
      <SiteNav home={false} />
      <main id="main" className="pt-14">
        <div className="px-2 md:px-3">
          <div className="relative aspect-[4/5] overflow-hidden rounded-[10px] md:aspect-[21/9]">
            <Image src={`/images/stations/${p.station}-d.webp`} alt={`${p.name} in the BM Fitness showroom`} fill priority sizes="100vw" className="object-cover max-md:hidden" />
            <Image src={`/images/stations/${p.station}-m.webp`} alt={`${p.name} in the BM Fitness showroom`} fill priority sizes="100vw" className="object-cover md:hidden" />
          </div>
        </div>
        <section className="mx-auto grid max-w-[1440px] gap-12 px-5 py-16 md:grid-cols-12 md:gap-8 md:px-10 md:py-24">
          <div className="md:col-span-6">
            <Link href="/#equipment" className="label inline-flex items-center gap-2 text-mute hover:text-ink">
              <ArrowLeft className="size-3.5" /> All equipment
            </Link>
            <p className="label mt-10 text-mute">
              Station {p.index} — {p.category}
            </p>
            <h1 className="display mt-4 text-[clamp(64px,8vw,132px)]">{p.name}</h1>
            <p className="mt-6 max-w-[48ch] text-[17px] leading-relaxed text-mute">{p.description}</p>
            <div className="mt-10 space-y-8">
              <SpecTable rows={p.highlights} />
              <SpecTable rows={p.sampleSpecs} sample />
            </div>
            <div className="mt-10 flex flex-wrap items-center gap-5">
              <ButtonLink href={`/?enquire=${p.slug}#contact`} variant="signal">
                Enquire about this
              </ButtonLink>
              <Link href={`/equipment/${next.slug}`} className="link-underline text-[14px] font-medium">
                Next: {next.name}
              </Link>
            </div>
          </div>
          <div className="md:col-span-6">
            <div className="md:sticky md:top-24">
              <Turntable station={p.station} name={p.name} />
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
