"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Menu, X } from "lucide-react";
import { useScrollLock, useScrollTo } from "@/components/SmoothScroll";
import { ButtonLink } from "@/components/ui/Button";

export const NAV = [
  { id: "equipment", label: "Equipment" },
  { id: "experience", label: "Experience" },
  { id: "technology", label: "Technology" },
  { id: "about", label: "About" },
] as const;

// which nav item lights up while each section is centred
const SECTION_TO_NAV: Record<string, string | undefined> = {
  experience: "experience",
  lab: "equipment",
  equipment: "equipment",
  about: "about",
  technology: "technology",
  visit: undefined,
  contact: undefined,
};

export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <span className="grid h-[22px] w-[26px] place-items-center rounded-[2px] bg-champagne font-display text-[13px] font-bold leading-none text-night">
        BM
      </span>
      <span className="font-display text-[15px] font-semibold uppercase tracking-[0.22em] text-ivory">Fitness</span>
    </span>
  );
}

export function SiteNav({ home = true }: { home?: boolean }) {
  const [active, setActive] = useState<string>("experience");
  const [open, setOpen] = useState(false);
  const [solid, setSolid] = useState(!home);
  const scrollTo = useScrollTo();
  const lock = useScrollLock();
  const menuBtn = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!home) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(SECTION_TO_NAV[e.target.id] ?? "");
      },
      { rootMargin: "-45% 0px -50% 0px" },
    );
    for (const id of Object.keys(SECTION_TO_NAV)) {
      const el = document.getElementById(id);
      if (el) io.observe(el);
    }
    // transparent while over the film, solid once the film has scrolled away
    const film = document.getElementById("experience");
    const onScroll = () => setSolid(!film || film.getBoundingClientRect().bottom < 64);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      io.disconnect();
      window.removeEventListener("scroll", onScroll);
    };
  }, [home]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const wasOpen = useRef(false);
  useEffect(() => {
    if (open === wasOpen.current) return;
    wasOpen.current = open;
    lock(open);
    if (!open) menuBtn.current?.focus({ preventScroll: true });
  }, [open, lock]);

  const go = (id: string) => (e: React.MouseEvent) => {
    if (!home) return;
    e.preventDefault();
    setOpen(false);
    scrollTo(`#${id}`, { offset: id === "experience" ? 0 : -64 });
  };

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-[background-color,box-shadow] duration-500 ${
        solid ? "bg-night/90 shadow-[0_1px_0_var(--color-rule)] backdrop-blur-md" : "bg-transparent"
      }`}
    >
      <nav className="mx-auto flex h-14 items-center justify-between px-4 md:h-16 md:px-[var(--gutter)]" aria-label="Main">
        <Link href="/" aria-label="BM Fitness home" onClick={go("experience")}>
          <Logo />
        </Link>
        <ul className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-9 md:flex">
          {NAV.map((n) => (
            <li key={n.id}>
              <a
                href={home ? `#${n.id}` : `/#${n.id}`}
                onClick={go(n.id)}
                aria-current={active === n.id ? "true" : undefined}
                className="group relative inline-flex items-center gap-2 py-2 font-display text-[14px] font-medium uppercase tracking-[0.14em] text-ivory/75 transition-colors duration-300 hover:text-ivory aria-[current]:text-ivory"
              >
                <span
                  className={`size-1.5 rotate-45 bg-champagne transition-[opacity,transform] duration-500 ${
                    active === n.id ? "scale-100 opacity-100" : "scale-0 opacity-0"
                  }`}
                  aria-hidden
                />
                {n.label}
              </a>
            </li>
          ))}
        </ul>
        <div className="flex items-center gap-2">
          <span className="hidden md:block">
            <ButtonLink href={home ? "#contact" : "/#contact"} onClick={go("contact")} variant="champagne" size="sm">
              Book a visit
            </ButtonLink>
          </span>
          <button
            ref={menuBtn}
            onClick={() => setOpen(true)}
            className="grid size-10 place-items-center rounded-full md:hidden"
            aria-label="Open menu"
            aria-expanded={open}
            aria-controls="mobile-menu"
          >
            <Menu className="size-5" strokeWidth={1.75} />
          </button>
        </div>
      </nav>

      <div
        id="mobile-menu"
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
        hidden={!open}
        className="fixed inset-0 z-50 flex flex-col bg-night md:hidden"
      >
        <div className="flex h-14 items-center justify-between px-4">
          <Logo />
          <button onClick={() => setOpen(false)} className="grid size-10 place-items-center rounded-full" aria-label="Close menu" autoFocus>
            <X className="size-5" strokeWidth={1.75} />
          </button>
        </div>
        <ul className="flex flex-1 flex-col justify-center gap-1 px-5">
          {[...NAV, { id: "contact", label: "Contact" }].map((n, i) => (
            <li key={n.id} className="border-b border-rule">
              <a href={home ? `#${n.id}` : `/#${n.id}`} onClick={go(n.id)} className="flex items-baseline justify-between py-4">
                <span className="display text-[52px]">{n.label}</span>
                <span className="label text-ash">0{i + 1}</span>
              </a>
            </li>
          ))}
        </ul>
        <div className="px-5 pb-8">
          <ButtonLink href={home ? "#contact" : "/#contact"} onClick={go("contact")} variant="champagne" className="w-full">
            Book a showroom visit
          </ButtonLink>
        </div>
      </div>
    </header>
  );
}
