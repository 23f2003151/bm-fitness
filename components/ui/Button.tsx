"use client";
import { ArrowUpRight } from "lucide-react";
import { forwardRef, useRef, type AnchorHTMLAttributes, type ButtonHTMLAttributes, type ReactNode } from "react";
import { useFinePointer } from "@/hooks/useMedia";

type Variant = "signal" | "ink" | "outline" | "light";
type Size = "sm" | "md";

const styles: Record<Variant, string> = {
  signal: "bg-signal text-white hover:bg-[#e84900]",
  ink: "bg-ink text-white hover:bg-char",
  outline: "border border-ink/80 text-ink hover:bg-ink hover:text-white",
  light: "bg-white text-ink shadow-[0_0_0_1px_var(--color-line)] hover:shadow-[0_0_0_1px_var(--color-ink)]",
};

export function buttonClass(variant: Variant = "ink", size: Size = "md", extra = "") {
  const pad = size === "sm" ? "h-9 px-4 text-[13px]" : "h-12 px-6 text-[14px]";
  return `group relative inline-flex select-none items-center justify-center gap-2 rounded-full font-medium tracking-[-0.005em] transition-[background-color,color,box-shadow,transform] duration-300 ease-[var(--ease-out-expo)] disabled:cursor-not-allowed disabled:opacity-50 ${pad} ${styles[variant]} ${extra}`;
}

/** Arrow that slides out and back in on hover. */
export function ArrowSwap() {
  return (
    <span className="relative inline-flex size-4 overflow-hidden" aria-hidden>
      <ArrowUpRight
        className="size-4 transition-transform duration-500 ease-[var(--ease-out-expo)] group-hover:-translate-y-4 group-hover:translate-x-4"
        strokeWidth={1.75}
      />
      <ArrowUpRight
        className="absolute inset-0 size-4 -translate-x-4 translate-y-4 transition-transform duration-500 ease-[var(--ease-out-expo)] group-hover:translate-x-0 group-hover:translate-y-0"
        strokeWidth={1.75}
      />
    </span>
  );
}

type Common = { variant?: Variant; size?: Size; icon?: ReactNode | false };

export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & Common & { magnetic?: boolean }>(
  function Button({ variant = "ink", icon, size = "md", magnetic, className = "", children, ...rest }, ref) {
    const fine = useFinePointer();
    const inner = useRef<HTMLSpanElement>(null);
    const move = (e: React.PointerEvent<HTMLButtonElement>) => {
      if (!magnetic || !fine || !inner.current) return;
      const r = e.currentTarget.getBoundingClientRect();
      const x = (e.clientX - r.left - r.width / 2) / r.width;
      const y = (e.clientY - r.top - r.height / 2) / r.height;
      e.currentTarget.style.transform = `translate(${x * 6}px, ${y * 6}px)`;
      inner.current.style.transform = `translate(${x * 4}px, ${y * 3}px)`;
    };
    const leave = (e: React.PointerEvent<HTMLButtonElement>) => {
      e.currentTarget.style.transform = "";
      if (inner.current) inner.current.style.transform = "";
    };
    return (
      <button ref={ref} onPointerMove={move} onPointerLeave={leave} className={buttonClass(variant, size, className)} {...rest}>
        <span ref={inner} className="inline-flex items-center gap-2 transition-transform duration-300 ease-[var(--ease-out-expo)]">
          {children}
          {icon !== false && (icon ?? <ArrowSwap />)}
        </span>
      </button>
    );
  },
);

export function ButtonLink({
  variant = "ink",
  size = "md",
  icon,
  className = "",
  children,
  ...rest
}: AnchorHTMLAttributes<HTMLAnchorElement> & Common) {
  return (
    <a className={buttonClass(variant, size, className)} {...rest}>
      {children}
      {icon !== false && (icon ?? <ArrowSwap />)}
    </a>
  );
}
