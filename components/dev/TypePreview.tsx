"use client";
import { useEffect, useState } from "react";

/**
 * TEMPORARY, for the typography review only: switches html[data-type] between
 * the original type system and the three proposed directions (app/globals.css),
 * without reloading, so the same frame of the film can be compared. The choice
 * also follows ?type=original|gallery|cinema|foundry and lasts for the tab.
 * Remove this file, its use in app/layout.tsx and the inline script there once a
 * direction is chosen.
 */
const OPTIONS = [
  { id: "original", name: "Original" },
  { id: "gallery", name: "A · Gallery" },
  { id: "cinema", name: "B · Cinema" },
  { id: "foundry", name: "C · Foundry" },
] as const;

export function TypePreview() {
  const [current, setCurrent] = useState<string>("original");
  useEffect(() => setCurrent(document.documentElement.dataset.type ?? "original"), []);

  const pick = (id: string) => {
    const html = document.documentElement;
    if (id === "original") delete html.dataset.type;
    else html.dataset.type = id;
    try {
      sessionStorage.setItem("bm:type", id);
    } catch {}
    const url = new URL(location.href);
    url.searchParams.set("type", id);
    history.replaceState(history.state, "", url);
    setCurrent(id);
    // new metrics: let the scroll and reveal measurements catch up once the faces have loaded
    document.fonts.ready.then(() => window.dispatchEvent(new Event("resize")));
  };

  return (
    <div
      data-type-preview
      role="group"
      aria-label="Typography preview"
      className="fixed left-1/2 top-[76px] z-40 flex -translate-x-1/2 items-center gap-1 rounded-full bg-night/80 p-1 font-[system-ui] text-[12px] shadow-[inset_0_0_0_1px_rgba(239,232,220,0.2)] backdrop-blur-md max-md:hidden"
    >
      <span className="px-2 text-ivory/50">Type</span>
      {OPTIONS.map((o) => (
        <button
          key={o.id}
          type="button"
          onClick={() => pick(o.id)}
          aria-pressed={current === o.id}
          className={`rounded-full px-3 py-1.5 transition-colors ${current === o.id ? "bg-champagne text-night" : "text-ivory/80 hover:text-ivory"}`}
        >
          {o.name}
        </button>
      ))}
    </div>
  );
}
