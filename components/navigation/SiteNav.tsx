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
      <span className="grid h-[22px] w-[26px] place-items-center rounded-[3px] bg-signal font-display text-[13px] font-extrabold leading-none text-white">
        BM
      </span>
      <span className="font-display text-[15px] font-bold uppercase tracking-[0.16em] text-ink">Fitness</span>
    </span>
  );
}

export function SiteNav({ home = true }: { home?: boolean }) {
  const [active, setActive] = useState<string>("experience");
  const [open, setOpen] = useState(false);
  const [solid, setSolid] = useState(false);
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
    const onScroll = () => setSolid(window.scrollY > 40);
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
    scrollTo(`#${id}`, { offset: id === "experience" ? 0 : -56 });
  };

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-[background-color,box-shadow] duration-500 ${
        solid ? "bg-paper/90 shadow-[0_1px_0_var(--color-line)] backdrop-blur-md" : "bg-paper"
      }`}
    >
      <nav className="mx-auto flex h-14 items-center justify-between px-4 md:px-5" aria-label="Main">
        <Link href="/" aria-label="BM Fitness home" onClick={go("experience")}>
          <Logo />
        </Link>
        <ul className="hidden items-center gap-8 md:flex">
          {NAV.map((n) => (
            <li key={n.id}>
              <a
                href={home ? `#${n.id}` : `/#${n.id}`}
                onClick={go(n.id)}
                aria-current={active === n.id ? "true" : undefined}
                className="group relative inline-flex items-center gap-2 py-2 text-[13px] font-medium text-ink/70 transition-colors hover:text-ink aria-[current]:text-ink"
              >
                <span
                  className={`size-1.5 rounded-full bg-signal transition-[opacity,transform] duration-500 ${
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
            <ButtonLink href={home ? "#contact" : "/#contact"} onClick={go("contact")} variant="signal" size="sm">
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
        className="fixed inset-0 z-50 flex flex-col bg-paper md:hidden"
      >
        <div className="flex h-14 items-center justify-between px-4">
          <Logo />
          <button onClick={() => setOpen(false)} className="grid size-10 place-items-center rounded-full" aria-label="Close menu" autoFocus>
            <X className="size-5" strokeWidth={1.75} />
          </button>
        </div>
        <ul className="flex flex-1 flex-col justify-center gap-1 px-5">
          {[...NAV, { id: "contact", label: "Contact" }].map((n, i) => (
            <li key={n.id} className="border-b border-line">
              <a href={home ? `#${n.id}` : `/#${n.id}`} onClick={go(n.id)} className="flex items-baseline justify-between py-4">
                <span className="display text-[52px]">{n.label}</span>
                <span className="label text-mute">0{i + 1}</span>
              </a>
            </li>
          ))}
        </ul>
        <div className="px-5 pb-8">
          <ButtonLink href={home ? "#contact" : "/#contact"} onClick={go("contact")} variant="signal" className="w-full">
            Book a showroom visit
          </ButtonLink>
        </div>
      </div>
    </header>
  );
}
