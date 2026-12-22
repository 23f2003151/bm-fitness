# Fonts and licences

The site uses three typefaces, the Foundry type system (approved 22 Dec 2026). They are the only fonts it serves. All three may be bundled in a public repository and served from our own domain.

| Font | File | Size | Axes | Copyright | Used for |
| --- | --- | --- | --- | --- | --- |
| Big Shoulders Display | `app/fonts/big-shoulders-display/BigShouldersDisplay-Variable.woff2` | 35 KB | weight 100–900 | 2019 The Big Shoulders Project Authors (github.com/xotypeco/big_shoulders) | Headlines, film chapters, section headings, station and product names, numerals, logo |
| Archivo | `app/fonts/archivo/Archivo-Variable.woff2` | 88 KB | width 62–125, weight 100–900 | 2020 The Archivo Project Authors (github.com/Omnibus-Type/Archivo) | Body copy, navigation, buttons, forms, equipment data |
| JetBrains Mono | `app/fonts/jetbrains-mono/JetBrainsMono-Variable.woff2` | 39 KB | weight 100–800 | 2020 The JetBrains Mono Project Authors (github.com/JetBrains/JetBrainsMono) | Small technical labels |

Each file is the Latin subset published by [Fontsource](https://fontsource.org) (version 5.3.1), copied without changes. It covers every character the site uses, including `©`, `·`, `×` and `—`. Each folder holds the font's `OFL.txt`.

## Licence

All three use the **SIL Open Font License 1.1**. It allows use on a commercial website, and it allows the font files to be bundled, served and kept in a public repository, as long as:

- the licence travels with the files (each folder has its `OFL.txt`);
- the font files are not sold on their own;
- a changed version of a font does not use a Reserved Font Name.

We use the files unchanged. If we ever subset or edit one ourselves, check its `OFL.txt` for a Reserved Font Name before naming the changed file.

The `OFL.txt` that Fontsource ships with Big Shoulders Display has only "Google Inc." as its copyright line. The copyright holder named in the font's own repository is given in the table above.

## How they load

`app/fonts.ts` loads the three files with `next/font/local`. Next.js gives each one an `@font-face` with `font-display: swap`, a fallback face whose metrics are adjusted to match (so text barely moves when the font arrives), and a hashed file name that can be cached for good. The type tokens in `app/globals.css` read the CSS variables `--font-big-shoulders`, `--font-archivo` and `--font-jetbrains`.

They are not preloaded. On a slow mobile connection, preloading pushed the opening poster back by about 0.5 s. Without it, the browser asks for each font as soon as the stylesheet arrives. On desktop they have arrived well before the hero headline first shows.

## History

- **v1.0.0-desktop (21 Dec 2026)** used Barlow Condensed, Inter and IBM Plex Mono, all SIL OFL 1.1, from npm `@fontsource` packages. Those packages were removed in v1.1.0.
- **Typography review (22 Dec 2026).** Three directions were compared on a preview branch: Gallery (Mona Sans, Martian Mono), Cinema (Instrument Serif, Instrument Sans, Fragment Mono) and Foundry. All were SIL OFL 1.1. Foundry was approved, and the other files were removed.
- **Fonts left out.** Fontshare fonts (for example Satoshi, General Sans, Clash Display) are free for websites, but their licence does not allow the files to be shared, so they cannot sit in a public repository. Commercial fonts (for example Söhne, GT America, Neue Haas) need a paid web licence.
