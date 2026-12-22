import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import { productBySlug, products, stillFor } from "@/data/products";
import { SiteNav } from "@/components/navigation/SiteNav";
import { SpecTable } from "@/components/products/SpecTable";
import { DetailVideo } from "@/components/products/DetailVideo";
import { Footer } from "@/components/sections/Footer";
import { ButtonLink } from "@/components/ui/Button";

export function generateStaticParams() {
  return products.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = productBySlug((await params).slug);
  return p ? { title: `${p.name} — BM Fitness`, description: p.short, openGraph: { images: [stillFor(p)] } } : {};
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const p = productBySlug((await params).slug);
  if (!p) notFound();
  const i = products.indexOf(p);
  const next = products[(i + 1) % products.length];

  return (
    <>
      <SiteNav home={false} />
      <main id="main" className="bg-night pt-14">
        <div data-float="pan" className="relative h-[72svh] min-h-[420px] overflow-hidden">
          <Image src={stillFor(p)} alt={`${p.name} in the BM Fitness showroom`} fill priority sizes="100vw" data-float-inner className="object-cover portrait:hidden" />
          <Image src={stillFor(p, true)} alt={`${p.name} in the BM Fitness showroom`} fill priority sizes="100vw" data-float-inner className="hidden object-cover portrait:block" />
          <div className="absolute inset-0 bg-[linear-gradient(0deg,rgba(11,11,10,1)_0%,rgba(11,11,10,0.5)_30%,rgba(11,11,10,0)_60%)]" />
        </div>
        <section className="mx-auto -mt-28 grid max-w-[1760px] gap-12 px-5 pb-20 md:grid-cols-12 md:gap-8 md:px-[var(--gutter)] md:pb-28">
          <div className="relative md:col-span-6">
            <Link href="/#equipment" className="label inline-flex items-center gap-2 text-stone hover:text-champagne pointer-coarse:-my-[7px] pointer-coarse:py-[7px]">
              <ArrowLeft className="size-3.5" /> All equipment
            </Link>
            <p className="label mt-10 text-champagne">
              {p.index} — {p.category}
            </p>
            <h1 data-magnetic="text" data-strength="10" className="display mt-4 [--fs:clamp(60px,8vw,132px)]">{p.name}</h1>
            <p className="mt-6 max-w-[48ch] text-[17px] leading-relaxed text-stone">{p.description}</p>
            <div className="mt-10">
              <SpecTable rows={p.highlights} />
              <p className="mt-4 text-[13px] text-ash">Ask us for specifications, finishes and pricing.</p>
            </div>
            <div className="mt-10 flex flex-wrap items-center gap-5">
              <ButtonLink href={`/?enquire=${p.slug}#contact`} variant="champagne">
                Enquire about this
              </ButtonLink>
              <Link href={`/equipment/${next.slug}`} className="link-underline text-[14px] font-medium">
                Next: {next.name}
              </Link>
            </div>
          </div>
          {p.detail && (
            <div className="relative md:col-span-6 md:pt-40">
              <div data-float="frame" className="relative aspect-[16/9] overflow-hidden bg-coal">
                <DetailVideo src={p.detail.video} poster={p.detail.poster} label={`${p.name} in use`} />
              </div>
              <p className="label mt-4 text-ash">From the showroom film</p>
            </div>
          )}
        </section>
      </main>
      <Footer />
    </>
  );
}
