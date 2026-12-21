"use client";
import { ArrowUpRight } from "lucide-react";
import { forwardRef, type AnchorHTMLAttributes, type ButtonHTMLAttributes, type ReactNode } from "react";

type Variant = "champagne" | "ivory" | "outline" | "overlay" | "ghost";
type Size = "sm" | "md";

const styles: Record<Variant, string> = {
  champagne: "bg-champagne text-night hover:bg-champagne-hi",
  ivory: "bg-ivory text-night hover:bg-white",
  outline: "text-ivory shadow-[inset_0_0_0_1px_var(--color-rule-strong)] hover:shadow-[inset_0_0_0_1px_var(--color-champagne)] hover:text-champagne-hi",
  // secondary action over footage: a quiet dark fill keeps it readable on bright frames (no blur)
  overlay: "bg-night/45 text-ivory shadow-[inset_0_0_0_1px_rgba(239,232,220,0.38)] hover:bg-night/65 hover:text-champagne-hi hover:shadow-[inset_0_0_0_1px_var(--color-champagne)]",
  ghost: "text-ivory hover:text-champagne-hi",
};

export function buttonClass(variant: Variant = "outline", size: Size = "md", extra = "") {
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

type Common = {
  variant?: Variant;
  size?: Size;
  icon?: ReactNode | false;
  /** Drawn toward the pointer on desktops (lib/pointerMotion.ts). On by default; the clickable area never moves. */
  magnetic?: boolean;
};

/** Label and arrow; the pointer-motion engine moves this a little further than the pill. */
function Content({ children, icon }: { children: ReactNode; icon: ReactNode | false | undefined }) {
  return (
    <span data-magnetic-content className="inline-flex items-center gap-2">
      {children}
      {icon !== false && (icon ?? <ArrowSwap />)}
    </span>
  );
}

const magnet = (on: boolean | undefined, variant: Variant) => (on !== false && variant !== "ghost" ? "button" : undefined);

export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & Common>(function Button(
  { variant = "outline", icon, size = "md", magnetic, className = "", children, ...rest },
  ref,
) {
  return (
    <button ref={ref} data-magnetic={magnet(magnetic, variant)} className={buttonClass(variant, size, className)} {...rest}>
      <Content icon={icon}>{children}</Content>
    </button>
  );
});

export function ButtonLink({
  variant = "outline",
  size = "md",
  icon,
  magnetic,
  className = "",
  children,
  ...rest
}: AnchorHTMLAttributes<HTMLAnchorElement> & Common) {
  return (
    <a data-magnetic={magnet(magnetic, variant)} className={buttonClass(variant, size, className)} {...rest}>
      <Content icon={icon}>{children}</Content>
    </a>
  );
}
