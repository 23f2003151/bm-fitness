// The three typefaces of the Foundry type system, self-hosted (SIL Open Font
// License 1.1; files and licences in app/fonts/, details in FONTS.md).
//
// next/font/local turns each file into an @font-face with size-adjusted
// fallback metrics (less layout shift while the font loads), a hashed URL that
// can be cached for good, and a CSS variable that the type tokens in
// app/globals.css read. These three files are the only fonts the site serves.
//
// None of them is preloaded. Measured on 22 Dec 2026: preloading all three
// pushed the opening poster (the page's largest paint) back by about 480 ms
// on a slow mobile connection, and preloading only Big Shoulders by about
// 230 ms. Without preloading, the browser asks for each font as soon as the
// stylesheet arrives, as it did with the v1.0.0 fonts. On desktop all three
// have arrived by about 320 ms, while the hero headline first shows at about
// 800 ms, so the fallback face never shows in a headline.
import localFont from "next/font/local";

/* headlines, chapters, section titles, equipment names, logo */
export const bigShoulders = localFont({
  src: "./fonts/big-shoulders-display/BigShouldersDisplay-Variable.woff2",
  variable: "--font-big-shoulders",
  weight: "100 900",
  display: "swap",
  preload: false,
});

/* body, navigation, buttons, equipment data (uses the width axis) */
export const archivo = localFont({
  src: "./fonts/archivo/Archivo-Variable.woff2",
  variable: "--font-archivo",
  weight: "100 900",
  declarations: [{ prop: "font-stretch", value: "62% 125%" }],
  display: "swap",
  preload: false,
});

/* small technical labels */
export const jetbrainsMono = localFont({
  src: "./fonts/jetbrains-mono/JetBrainsMono-Variable.woff2",
  variable: "--font-jetbrains",
  weight: "100 800",
  adjustFontFallback: false,
  fallback: ["ui-monospace", "monospace"],
  display: "swap",
  preload: false,
});

export const fontVariables = [bigShoulders, archivo, jetbrainsMono].map((f) => f.variable).join(" ");
