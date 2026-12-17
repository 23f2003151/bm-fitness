"use client";
import Image from "next/image";
import Link from "next/link";
import { X } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { productBySlug, type Product } from "@/data/products";
import { useScrollLock, useScrollTo } from "@/components/SmoothScroll";
import { Button } from "@/components/ui/Button";
import { SpecTable } from "@/components/products/SpecTable";

const Ctx = createContext<(slug: string) => void>(() => {});
export const useOpenProduct = () => useContext(Ctx);

/** Ask the inquiry form to preselect a product, then take the visitor there. */
export function enquireAbout(slug: string) {
  window.dispatchEvent(new CustomEvent("bm:enquire", { detail: slug }));
}

export function ProductDrawerProvider({ children }: { children: ReactNode }) {
  const [product, setProduct] = useState<Product | null>(null);
  const [shown, setShown] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const lock = useScrollLock();
  const scrollTo = useScrollTo();

  const open = useCallback(
    (slug: string) => {
      const p = productBySlug(slug);
      if (!p) return;
      opener.current = document.activeElement as HTMLElement;
      setProduct(p);
      lock(true);
      dialog.current?.showModal();
      requestAnimationFrame(() => setShown(true));
    },
    [lock],
  );

  const close = useCallback(() => {
    setShown(false);
    window.setTimeout(() => {
      dialog.current?.close();
      lock(false);
      opener.current?.focus?.({ preventScroll: true });
    }, 380);
  }, [lock]);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    const onCancel = (e: Event) => {
      e.preventDefault();
      close();
    };
    d.addEventListener("cancel", onCancel);
    return () => d.removeEventListener("cancel", onCancel);
  }, [close]);

  const enquire = () => {
    if (!product) return;
    const slug = product.slug;
    close();
    window.setTimeout(() => {
      enquireAbout(slug);
      scrollTo("#contact", { offset: -24 });
    }, 420);
  };

  return (
    <Ctx.Provider value={open}>
      {children}
      <dialog
        ref={dialog}
        aria-labelledby="drawer-title"
        onClick={(e) => e.target === dialog.current && close()}
        className="m-0 h-full max-h-none w-full max-w-none bg-transparent p-0 backdrop:bg-transparent"
      >
        <div
          className={`fixed inset-0 bg-ink/30 transition-opacity duration-500 ${shown ? "opacity-100" : "opacity-0"}`}
          onClick={close}
          aria-hidden
        />
        {product && (
          <aside
            className={`fixed inset-x-0 bottom-0 max-h-[92svh] overflow-y-auto rounded-t-[14px] bg-white transition-transform duration-500 ease-[var(--ease-out-expo)] md:inset-y-0 md:left-auto md:right-0 md:max-h-none md:w-[540px] md:rounded-none ${
              shown ? "translate-x-0 translate-y-0" : "translate-y-full md:translate-x-full md:translate-y-0"
            }`}
          >
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-white/95 px-6 py-4 backdrop-blur">
              <span className="label text-mute">
                Station {product.index} <span className="text-line">/</span> {product.category}
              </span>
              <button
                onClick={close}
                className="grid size-9 place-items-center rounded-full border border-line transition-colors hover:border-ink"
                aria-label="Close product details"
              >
                <X className="size-4" strokeWidth={1.75} />
              </button>
            </div>
            <div className="relative aspect-[16/10] w-full bg-paper">
              <Image
                src={`/images/stations/${product.station}-d.webp`}
                alt={`${product.name} on the BM Fitness floor`}
                fill
                sizes="(min-width: 768px) 540px, 100vw"
                className="object-cover"
              />
            </div>
            <div className="space-y-8 px-6 pb-10 pt-7">
              <div>
                <h2 id="drawer-title" className="display text-[56px] text-ink">
                  {product.name}
                </h2>
                <p className="mt-4 max-w-[44ch] text-[15px] leading-relaxed text-mute">{product.description}</p>
              </div>
              <SpecTable rows={product.highlights} />
              <SpecTable rows={product.sampleSpecs} sample />
              <ul className="flex flex-wrap gap-2">
                {product.tags.map((t) => (
                  <li key={t} className="label rounded-full border border-line px-3 py-1.5 text-mute">
                    {t}
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap items-center gap-4 pt-2">
                <Button variant="signal" onClick={enquire}>
                  Enquire about this
                </Button>
                <Link href={`/equipment/${product.slug}`} className="link-underline text-[14px] font-medium" onClick={() => lock(false)}>
                  Full product page
                </Link>
              </div>
            </div>
          </aside>
        )}
      </dialog>
    </Ctx.Provider>
  );
}
