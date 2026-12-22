// Self-hosted typefaces for the typography preview (all SIL Open Font License 1.1;
// files and licences in app/fonts/, details in FONTS.md).
//
// next/font/local turns each file into an @font-face with size-adjusted fallback
// metrics (less layout shift while the font loads) and a CSS variable. None of
// them is preloaded: a browser only downloads a face when text on the page uses
// it, so a visitor only ever fetches the direction that is switched on. The
// original direction's fonts (Barlow Condensed, Inter, IBM Plex Mono) still come
// from @fontsource in app/layout.tsx.
import localFont from "next/font/local";

/* A · Gallery */
export const monaSans = localFont({
  display: "swap",
  preload: false,
  src: "./fonts/mona-sans/MonaSans-Variable.woff2",
  variable: "--font-mona",
  weight: "200 900",
  declarations: [{ prop: "font-stretch", value: "75% 125%" }],
});
export const martianMono = localFont({
  display: "swap",
  preload: false,
  src: "./fonts/martian-mono/MartianMono-Variable.woff2",
  variable: "--font-martian",
  weight: "100 800",
  adjustFontFallback: false,
  fallback: ["ui-monospace", "monospace"],
});

/* B · Cinema */
export const instrumentSerif = localFont({
  display: "swap",
  preload: false,
  src: [
    { path: "./fonts/instrument-serif/InstrumentSerif-Regular.woff2", weight: "400", style: "normal" },
    { path: "./fonts/instrument-serif/InstrumentSerif-Italic.woff2", weight: "400", style: "italic" },
  ],
  variable: "--font-instrument-serif",
  adjustFontFallback: "Times New Roman",
});
export const instrumentSans = localFont({
  display: "swap",
  preload: false,
  src: "./fonts/instrument-sans/InstrumentSans-Variable.woff2",
  variable: "--font-instrument-sans",
  weight: "400 700",
  declarations: [{ prop: "font-stretch", value: "75% 100%" }],
});
export const fragmentMono = localFont({
  display: "swap",
  preload: false,
  src: "./fonts/fragment-mono/FragmentMono-Regular.woff2",
  variable: "--font-fragment",
  weight: "400",
  adjustFontFallback: false,
  fallback: ["ui-monospace", "monospace"],
});

/* C · Foundry */
export const bigShoulders = localFont({
  display: "swap",
  preload: false,
  src: "./fonts/big-shoulders-display/BigShouldersDisplay-Variable.woff2",
  variable: "--font-big-shoulders",
  weight: "100 900",
});
export const archivo = localFont({
  display: "swap",
  preload: false,
  src: "./fonts/archivo/Archivo-Variable.woff2",
  variable: "--font-archivo",
  weight: "100 900",
  declarations: [{ prop: "font-stretch", value: "62% 125%" }],
});
export const jetbrainsMono = localFont({
  display: "swap",
  preload: false,
  src: "./fonts/jetbrains-mono/JetBrainsMono-Variable.woff2",
  variable: "--font-jetbrains",
  weight: "100 800",
  adjustFontFallback: false,
  fallback: ["ui-monospace", "monospace"],
});

export const previewFontVariables = [monaSans, martianMono, instrumentSerif, instrumentSans, fragmentMono, bigShoulders, archivo, jetbrainsMono]
  .map((f) => f.variable)
  .join(" ");
