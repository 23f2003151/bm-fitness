import type { Metadata, Viewport } from "next";
import "@fontsource/barlow-condensed/600.css";
import "@fontsource/barlow-condensed/700.css";
import "@fontsource/barlow-condensed/800.css";
import "@fontsource-variable/inter/index.css";
import "@fontsource/ibm-plex-mono/500.css";
import "./globals.css";
import { SmoothScroll } from "@/components/SmoothScroll";
import { ProductDrawerProvider } from "@/components/products/ProductDrawer";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: "BM Fitness — Strength. Engineered.",
  description: "Precision-built strength equipment for the way you move, train and perform. Walk the BM Fitness showroom floor.",
  openGraph: {
    title: "BM Fitness — Strength. Engineered.",
    description: "Walk the BM Fitness showroom floor, station by station.",
    images: ["/posters/s01-entrance-d.webp"],
  },
};

export const viewport: Viewport = {
  themeColor: "#f7f7f5",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preload" as="image" href="/posters/s01-entrance-d.webp" media="(min-aspect-ratio: 1/1)" />
        <link rel="preload" as="image" href="/posters/s01-entrance-m.webp" media="(max-aspect-ratio: 1/1)" />
      </head>
      <body>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-white"
        >
          Skip to content
        </a>
        <SmoothScroll>
          <ProductDrawerProvider>{children}</ProductDrawerProvider>
        </SmoothScroll>
      </body>
    </html>
  );
}
