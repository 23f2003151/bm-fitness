import type { Metadata, Viewport } from "next";
import "@fontsource/barlow-condensed/500.css";
import "@fontsource/barlow-condensed/600.css";
import "@fontsource-variable/inter/index.css";
import "@fontsource/ibm-plex-mono/500.css";
import "./globals.css";
import { SmoothScroll } from "@/components/SmoothScroll";
import { ProductDrawerProvider } from "@/components/products/ProductDrawer";
import { PremiumCursor } from "@/components/effects/PremiumCursor";
import { PointerMotionField } from "@/components/effects/PointerMotionField";
import { TypePreview } from "@/components/dev/TypePreview";
import { previewFontVariables } from "./fonts";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: "BM Fitness — Strength. Engineered.",
  description: "Precision-built strength equipment for the way you move, train and perform. Walk the BM Fitness showroom floor.",
  openGraph: {
    title: "BM Fitness — Strength. Engineered.",
    description: "Walk the BM Fitness showroom floor, station by station.",
    images: ["/media/showroom/poster-opening.jpg"],
  },
};

export const viewport: Viewport = {
  themeColor: "#0b0b0a",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={previewFontVariables} suppressHydrationWarning>
      <head>
        {/* apply the visitor's film on/off choice before first paint */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var m=localStorage.getItem("bm:motion");if(m==="on"||m==="off")document.documentElement.dataset.motion=m}catch(e){}`,
          }}
        />
        {/* TEMPORARY typography review: ?type=gallery|cinema|foundry|original picks a type system for this tab (see components/dev/TypePreview.tsx) */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var q=new URLSearchParams(location.search).get("type"),k=["gallery","cinema","foundry","original"],t=k.indexOf(q)>-1?q:sessionStorage.getItem("bm:type");if(k.indexOf(q)>-1)sessionStorage.setItem("bm:type",q);if(t&&t!=="original")document.documentElement.dataset.type=t}catch(e){}`,
          }}
        />
      </head>
      <body>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-full focus:bg-ivory focus:px-4 focus:py-2 focus:text-night"
        >
          Skip to content
        </a>
        <SmoothScroll>
          <ProductDrawerProvider>{children}</ProductDrawerProvider>
        </SmoothScroll>
        <PremiumCursor />
        <PointerMotionField />
        <TypePreview />
      </body>
    </html>
  );
}
