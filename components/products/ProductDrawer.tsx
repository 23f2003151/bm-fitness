"use client";
import Image from "next/image";
import Link from "next/link";
import { X } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { productBySlug, stillFor, type Product } from "@/data/products";
import { useScrollLock, useScrollTo } from "@/components/SmoothScroll";
import { Button } from "@/components/ui/Button";
import { SpecTable } from "@/components/products/SpecTable";
import { DetailVideo } from "@/components/products/DetailVideo";

const Ctx = createContext<(slug: string) => void>(() => {});
export const useOpenProduct = () => useContext(Ctx);

/** Ask the inquiry form to preselect a product. */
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
        className="m-0 h-full max-h-none w-full max-w-none bg-transparent p-0 text-ivory backdrop:bg-transparent"
      >
        <div
          className={`fixed inset-0 bg-night/70 transition-opacity duration-500 ${shown ? "opacity-100" : "opacity-0"}`}
          onClick={close}
          aria-hidden
        />
        {product && (
          <aside
            className={`fixed inset-x-0 bottom-0 max-h-[92svh] overflow-y-auto bg-coal shadow-[0_0_0_1px_var(--color-rule)] transition-transform duration-700 ease-[var(--ease-out-expo)] md:inset-y-0 md:left-auto md:right-0 md:max-h-none md:w-[560px] xl:w-[620px] ${
              shown ? "translate-x-0 translate-y-0" : "translate-y-full md:translate-x-full md:translate-y-0"
            }`}
          >
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-rule bg-coal/95 px-6 py-4 backdrop-blur">
              <span className="label text-stone">
                {product.index} <span className="text-ash">/</span> {product.category}
              </span>
              <button
                onClick={close}
                className="grid size-9 place-items-center rounded-full shadow-[inset_0_0_0_1px_var(--color-rule-strong)] transition-colors hover:text-champagne"
                aria-label="Close product details"
              >
                <X className="size-4" strokeWidth={1.75} />
              </button>
            </div>
            {/* the picture settles from a slight zoom and the text follows, once the panel has arrived */}
            <div data-float="frame" className="relative aspect-[16/9] w-full overflow-hidden bg-graphite">
              <div
                className={`absolute inset-0 transition-transform duration-[1400ms] ease-[var(--ease-out-expo)] ${shown ? "scale-100" : "scale-[1.08]"}`}
              >
                {product.detail ? (
                  <DetailVideo src={product.detail.video} poster={product.detail.poster} label={`${product.name} in use`} />
                ) : (
                  <Image
                    src={stillFor(product)}
                    alt={`${product.name} in the BM Fitness showroom`}
                    fill
                    sizes="(min-width: 1280px) 620px, (min-width: 768px) 560px, 100vw"
                    className="object-cover"
                  />
                )}
              </div>
            </div>
            <div
              className={`space-y-8 px-6 pb-10 pt-8 transition-[opacity,transform] duration-700 ease-[var(--ease-out-expo)] md:px-8 ${shown ? "translate-y-0 opacity-100 delay-200" : "translate-y-4 opacity-0"}`}
            >
              <div>
                <h2 id="drawer-title" data-magnetic="text" data-strength="8" className="display title [--fs:56px] [--lh:0.9]">
                  {product.name}
                </h2>
                <p className="mt-4 max-w-[46ch] text-[15px] leading-relaxed text-stone">{product.description}</p>
              </div>
              <SpecTable rows={product.highlights} />
              <p className="text-[13px] leading-relaxed text-ash">Ask us for specifications, finishes and pricing.</p>
              <div className="flex flex-wrap items-center gap-5">
                <Button variant="champagne" onClick={enquire}>
                  Enquire about this
                </Button>
                <Link href={`/equipment/${product.slug}`} className="link-underline text-[14px] font-medium" onClick={() => lock(false)}>
                  Product page
                </Link>
              </div>
            </div>
          </aside>
        )}
      </dialog>
    </Ctx.Provider>
  );
}
