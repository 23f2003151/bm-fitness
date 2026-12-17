import Link from "next/link";
import { Logo } from "@/components/navigation/SiteNav";
import { products } from "@/data/products";

export function Footer() {
  return (
    <footer className="bg-white">
      <div className="mx-auto max-w-[1440px] px-5 pb-10 pt-20 md:px-10">
        <div className="grid gap-12 border-b border-line pb-16 md:grid-cols-12">
          <div className="md:col-span-5">
            <Logo />
            <p className="mt-6 max-w-[34ch] text-[14px] leading-relaxed text-mute">
              Precision-built strength equipment, shown in a private showroom by appointment.
            </p>
          </div>
          <nav aria-label="Equipment" className="md:col-span-3">
            <p className="label text-mute">Equipment</p>
            <ul className="mt-5 space-y-3">
              {products.map((p) => (
                <li key={p.slug}>
                  <Link href={`/equipment/${p.slug}`} className="link-underline text-[14px]">
                    {p.name}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <nav aria-label="Site" className="md:col-span-2">
            <p className="label text-mute">Site</p>
            <ul className="mt-5 space-y-3 text-[14px]">
              {[
                ["/#experience", "Experience"],
                ["/#technology", "Technology"],
                ["/#about", "About"],
                ["/#contact", "Contact"],
              ].map(([h, l]) => (
                <li key={h}>
                  <a href={h} className="link-underline">
                    {l}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <div className="md:col-span-2">
            <p className="label text-mute">Showroom</p>
            <p className="mt-5 text-[14px] leading-relaxed">By appointment</p>
            <a href="/#contact" className="link-underline mt-3 inline-block text-[14px] text-signal">
              Book a visit
            </a>
          </div>
        </div>
        <div className="flex flex-col gap-3 pt-8 text-[12px] text-mute md:flex-row md:items-center md:justify-between">
          <p>© {new Date().getFullYear()} BM Fitness. All rights reserved.</p>
          <p>Showroom imagery is pre-visualisation and AI-generated. Specifications marked as sample are illustrative.</p>
        </div>
      </div>
      <p aria-hidden className="display select-none overflow-hidden whitespace-nowrap px-3 pb-2 text-center text-[22vw] leading-[0.78] text-paper">
        BM Fitness
      </p>
    </footer>
  );
}
