# Fonts and licences

Every font the site can load is listed here. All of them may be bundled in a public repository and served from our own domain.

## In use in the approved desktop version

These come from npm packages and are listed in `package.json`.

| Font | Package | Licence | Used for |
| --- | --- | --- | --- |
| Barlow Condensed 500, 600 | `@fontsource/barlow-condensed` | SIL OFL 1.1 | Headlines, nav, logo, data |
| Inter (variable) | `@fontsource-variable/inter` | SIL OFL 1.1 | Body text, buttons, forms |
| IBM Plex Mono 500 | `@fontsource/ibm-plex-mono` | SIL OFL 1.1 | Small labels |

## Typography preview (temporary, branch `typography-refinement`)

These files sit in `app/fonts/`, one folder per family, each with its own `OFL.txt`. They are loaded through `next/font/local` (see `app/fonts.ts`) with `preload: false`. So a browser downloads a file only when the chosen direction puts text in it. When one direction is approved, the other folders are deleted.

Each file is the Latin subset published by [Fontsource](https://fontsource.org) (version 5.3.1), copied without changes.

| Font | File | Size | Axes | Copyright | Direction |
| --- | --- | --- | --- | --- | --- |
| Mona Sans | `mona-sans/MonaSans-Variable.woff2` | 96 KB | width 75–125, weight 200–900 | 2022 The Mona Sans Project Authors (github.com/github/mona-sans) | A · Gallery |
| Martian Mono | `martian-mono/MartianMono-Variable.woff2` | 23 KB | weight 100–800 | 2020 The Martian Mono Project Authors (github.com/evilmartians/mono) | A · Gallery |
| Instrument Serif | `instrument-serif/InstrumentSerif-Regular.woff2`, `-Italic.woff2` | 21 KB + 22 KB | none | 2022 The Instrument Serif Project Authors (github.com/Instrument/instrument-serif) | B · Cinema |
| Instrument Sans | `instrument-sans/InstrumentSans-Variable.woff2` | 56 KB | width 75–100, weight 400–700 | 2022 The Instrument Sans Project Authors (github.com/Instrument/instrument-sans) | B · Cinema |
| Fragment Mono | `fragment-mono/FragmentMono-Regular.woff2` | 25 KB | none | 2022 The Fragment Mono Project Authors (github.com/weiweihuanghuang/fragment-mono) | B · Cinema |
| Big Shoulders Display | `big-shoulders-display/BigShouldersDisplay-Variable.woff2` | 35 KB | weight 100–900 | 2019 The Big Shoulders Project Authors (github.com/xotypeco/big_shoulders) | C · Foundry |
| Archivo | `archivo/Archivo-Variable.woff2` | 88 KB | width 62–125, weight 100–900 | 2020 The Archivo Project Authors (github.com/Omnibus-Type/Archivo) | C · Foundry |
| JetBrains Mono | `jetbrains-mono/JetBrainsMono-Variable.woff2` | 39 KB | weight 100–800 | 2020 The JetBrains Mono Project Authors (github.com/JetBrains/JetBrainsMono) | C · Foundry |

All eight families use the **SIL Open Font License 1.1**. It allows use on a commercial website, and it allows the font files to be bundled, served and kept in a public repository, as long as:

- the licence travels with the files (each folder has its `OFL.txt`);
- the font files are not sold on their own;
- a changed version of a font does not use a Reserved Font Name.

**Mona Sans** reserves the name "Mona". We use the file exactly as published and do not rename or alter it, so nothing more is needed. If we ever subset or edit it ourselves, the changed file must be given a name without "Mona".

The `OFL.txt` that Fontsource ships with Big Shoulders Display has only "Google Inc." as its copyright line. The copyright holder named in the font's own repository is given in the table above.

## Fonts considered and left out

- **Fontshare fonts** (for example Satoshi, General Sans, Clash Display, Cabinet Grotesk). They are free to use on a website, but the Fontshare licence does not allow the font files to be shared further. Keeping them in a public GitHub repository would do that, so they were not used.
- **Commercial fonts** (for example Söhne, GT America, Neue Haas). They need a paid web licence and cannot sit in a public repository.
