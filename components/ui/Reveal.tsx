"use client";
import { useEffect, useRef, useState, type ElementType, type ReactNode } from "react";

type Props = {
  children?: ReactNode;
  /** Render masked headline lines instead of a fading block. */
  lines?: string[];
  /** Lines from this index on are set in the secondary grey. */
  mutedFrom?: number;
  delay?: number;
  as?: ElementType;
  className?: string;
};

/** Reveals once when scrolled into view. Lines rise out of a mask, blocks fade up. */
export function Reveal({ children, lines, mutedFrom, delay = 0, as: Tag = "div", className = "" }: Props) {
  const ref = useRef<HTMLElement>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setInView(true);
          io.disconnect();
        }
      },
      { rootMargin: "0px 0px -12% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  if (lines) {
    return (
      <Tag ref={ref} className={className}>
        {lines.map((l, i) => (
          <span key={i} className="mask">
            <span
              className={`mask-line transition-transform duration-[1.1s] ease-[var(--ease-out-expo)] ${inView ? "translate-y-0" : "translate-y-(--mask-travel)"} ${
                mutedFrom !== undefined && i >= mutedFrom ? "text-ash" : ""
              }`}
              style={{ transitionDelay: `${delay + i * 0.08}s` }}
            >
              {l}
            </span>
          </span>
        ))}
      </Tag>
    );
  }

  return (
    <Tag
      ref={ref}
      className={`transition-[opacity,transform] duration-1000 ease-[var(--ease-out-expo)] ${inView ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0"} ${className}`}
      style={{ transitionDelay: `${delay}s` }}
    >
      {children}
    </Tag>
  );
}
