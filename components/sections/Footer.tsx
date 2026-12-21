import Link from "next/link";
import { Logo } from "@/components/navigation/SiteNav";
import { products } from "@/data/products";

export function Footer() {
  return (
    <footer className="border-t border-rule bg-night">
      <div className="mx-auto max-w-[1760px] px-5 pb-10 pt-20 md:px-[var(--gutter)]">
        <div className="grid gap-12 border-b border-rule pb-16 md:grid-cols-12">
          <div className="md:col-span-5">
            <Logo />
            <p className="mt-6 max-w-[34ch] text-[14px] leading-relaxed text-stone">
              Precision-built strength equipment, shown in a private showroom by appointment.
            </p>
          </div>
          <nav aria-label="Equipment" className="md:col-span-3">
            <p className="label text-ash">Equipment</p>
            <ul className="mt-5 space-y-3">
              {products.map((p) => (
                <li key={p.slug}>
                  <Link href={`/equipment/${p.slug}`} className="link-underline text-[14px] text-ivory/85 hover:text-ivory">
                    {p.name}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <nav aria-label="Site" className="md:col-span-2">
            <p className="label text-ash">Site</p>
            <ul className="mt-5 space-y-3 text-[14px]">
              {[
                ["/#experience", "Experience"],
                ["/#technology", "Technology"],
                ["/#about", "About"],
                ["/#contact", "Contact"],
              ].map(([h, l]) => (
                <li key={h}>
                  <a href={h} className="link-underline text-ivory/85 hover:text-ivory">
                    {l}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <div className="md:col-span-2">
            <p className="label text-ash">Showroom</p>
            <p className="mt-5 text-[14px] leading-relaxed text-ivory/85">By appointment</p>
            <a href="/#contact" className="link-underline mt-3 inline-block text-[14px] text-champagne">
              Book a visit
            </a>
          </div>
        </div>
        <div className="flex flex-col gap-3 pt-8 text-[12px] text-ash md:flex-row md:items-center md:justify-between">
          <p>© {new Date().getFullYear()} BM Fitness. All rights reserved.</p>
          <p>The showroom film and product imagery are AI-generated with Google Flow.</p>
        </div>
      </div>
      <p aria-hidden data-magnetic="text" data-strength="6" className="display select-none overflow-hidden whitespace-nowrap px-3 pb-2 text-center text-[22vw] leading-[0.8] text-coal">
        BM Fitness
      </p>
    </footer>
  );
}
