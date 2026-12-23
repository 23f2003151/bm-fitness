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
      <span className="grid h-[22px] w-[26px] place-items-center rounded-[2px] bg-champagne type-mark text-[13px] leading-none text-night">
        BM
      </span>
      <span className="type-logo text-ivory">Fitness</span>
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
    // the menu only exists below 1024 px: close it (and its scroll lock) if the window grows past that
    const wide = window.matchMedia("(min-width: 1024px)");
    const onWide = () => wide.matches && setOpen(false);
    wide.addEventListener("change", onWide);
    return () => {
      window.removeEventListener("keydown", onKey);
      wide.removeEventListener("change", onWide);
    };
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
    // the open menu holds a scroll lock, and a locked page ignores the jump
    if (open) lock(false);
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
        <ul className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-9 lg:flex">
          {NAV.map((n) => (
            <li key={n.id}>
              <a
                href={home ? `#${n.id}` : `/#${n.id}`}
                onClick={go(n.id)}
                aria-current={active === n.id ? "true" : undefined}
                className="group relative inline-flex items-center gap-2 py-2 type-nav text-ivory/75 transition-colors duration-300 hover:text-ivory aria-[current]:text-ivory"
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
          <span className="hidden lg:block">
            <ButtonLink href={home ? "#contact" : "/#contact"} onClick={go("contact")} variant="champagne" size="sm">
              Book a visit
            </ButtonLink>
          </span>
          <button
            ref={menuBtn}
            onClick={() => setOpen(true)}
            className="grid size-10 place-items-center rounded-full lg:hidden"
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
        className="fixed inset-0 z-50 flex flex-col bg-night lg:hidden"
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
                <span className="display [--fs:52px]">{n.label}</span>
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
