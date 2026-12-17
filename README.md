# BM Fitness: cinematic showroom website

A scroll-driven walk through one showroom room, station by station, followed by a white product lab, the equipment collection, brand sections and a working inquiry form.

Built with Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, GSAP ScrollTrigger and Lenis. The cinematic part is a canvas image-sequence renderer, not an autoplay video.

## Current state (17 Dec 2026)

| Part | State |
|---|---|
| Site, scroll engine, sections, product drawer, product pages, inquiry form | Done and tested |
| Cinematic frames | **Previs.** Greybox frames rendered from a 3D model of the room by `scripts/make_placeholders.py`. They fix the camera path, station positions and overlay timing |
| Higgsfield footage | **Pending.** The Higgsfield account had 0 credits. The shot list, prompts and budget are in `ASSET_MANIFEST.md`; the frame pipeline is ready (`npm run frames`) |
| Product turntables | Previs renders of the same models, scrubbed by drag. Labelled "Previs model" |
| Product copy and sample specs | Draft copy for BM Fitness to review. Every number is labelled "Sample data" |

A "Previs · final footage pending" badge shows on the stage until every scene has real footage.

## Run it

```bash
npm install
npm run dev            # http://localhost:3000
npm run build && npm run start
```

Node 20 or newer. FFmpeg is only needed to process new footage.

### Inquiry form

Without configuration the form validates and then says plainly that nothing was sent ("Demo mode"). To receive inquiries, set a webhook that accepts JSON (Zapier, Make, Formspree, your CRM):

```bash
INQUIRY_WEBHOOK_URL=https://hooks.example.com/... npm run start
```

Set `NEXT_PUBLIC_SITE_URL` to the public URL for correct social previews.

## Deploy to Vercel

1. Push this folder to a GitHub repository.
2. Import the repository in Vercel. The defaults (Next.js, `npm run build`) work as they are.
3. Add `INQUIRY_WEBHOOK_URL` and `NEXT_PUBLIC_SITE_URL` under Project Settings, Environment Variables.

Frame sequences are served from `public/` with a one-year immutable cache header (`next.config.ts`). Rename a sequence folder when its frames change.

## How the cinematic engine works

| File | Role |
|---|---|
| `data/scenes.ts` | Six scenes, their scroll weight, travel share and card side |
| `data/sequences.json` | Frame counts per scene and variant, written by the scripts |
| `lib/sequenceEngine.ts` | Loads, caches and draws frames on one canvas |
| `lib/experienceStore.ts` | Scroll progress to scene and phase; React only re-renders on scene or phase change |
| `components/cinematic/*` | Pinned stage, hero, station cards, finale, HUD, loader, reduced-motion version |

- The section is `totalWeight × 88svh` tall with a sticky stage. ScrollTrigger maps its scroll to 0..1, and `locate()` turns that into a scene and local progress.
- Frames load coarse to fine around the playhead (every 8th, 4th, 2nd, then every frame) for the current scene and its neighbours. The renderer shows the nearest decoded frame, so fast scrolls never go blank.
- Adjacent frames are blended by the fractional position, so 20 fps footage scrubs smoothly.
- Memory is bounded: at most 320 desktop or 220 mobile frames are kept, and scenes far from the playhead are evicted first.
- Portrait screens load a separate 4:5 set (`/m`); the engine rebuilds itself if the orientation flips.
- "Ready" means the hero can be scrubbed coarsely. The loader shows that real count, not a timer.
- `prefers-reduced-motion` gets a static version with the same keyframes and product content, and no smooth scrolling.

## Adding the Higgsfield footage

1. Generate the stills and clips in `ASSET_MANIFEST.md` (K0 first, then K1 to K4 with K0 as reference, then the character sheet, then 480p drafts, then 1080p finals of approved drafts).
2. Save the final MP4s to `assets/clips/`.
3. Run the `npm run frames` commands listed in the manifest. They write the frames, posters, frame counts and measured travel share.
4. Replace `public/images/stations/*` and `public/turntables/*` with the generated product images or orbit frames, then change the "Previs model" label in `components/products/Turntable.tsx`.

## Tests

```bash
npm run build && npm run start          # in one terminal
BASE_URL=http://localhost:3000 PW_CHANNEL=chrome npm run test:e2e
python3 tests/screens.py http://localhost:3000   # screenshots of every scene and section
python3 tests/perf.py http://localhost:3000      # load metrics with throttling
```

### Results on 17 Dec 2026 (production build, previs frames)

End-to-end: 8 of 8 passed (desktop 1440×900 and Pixel 7): frames follow scroll, drawer opens and closes with Escape, form validates and reports demo mode, no horizontal overflow. Screenshot pass: 0 console errors, 0 failed requests at both sizes.

| Metric | Desktop, no throttling | Mobile, Slow 4G + 4× CPU |
|---|---|---|
| LCP | 0.24 s | 0.85 s |
| CLS | 0 | 0.0001 |
| JavaScript | 215 KB | 215 KB |
| First scene scrubbable | 0.9 s | 5.7 s |

Previs frames are small (about 10 to 20 KB each). Real footage frames will be roughly 40 to 90 KB, so expect the "first scene scrubbable" time to grow; re-run `tests/perf.py` after adding footage. Scroll frame rate was not measured: the test machine has no GPU, so any number from it would not reflect a real laptop or phone.

## Project layout

```
app/                 layout, home page, equipment/[slug] pages, api/inquiry
components/          navigation, cinematic, products, sections, ui
data/                products.ts, scenes.ts, sequences.json
hooks/useMedia.ts    reduced motion, portrait, fine pointer
lib/                 sequenceEngine, experienceStore, inquiry validation
public/              sequences, posters, turntables, images/stations
scripts/             make_placeholders.py (previs), extract-frames.mjs (footage)
tests/               Playwright spec, screenshot and performance scripts
ENVIRONMENT_BIBLE.md the one room every shot must match
ASSET_MANIFEST.md    shot list, prompts, budget, status
```

## Known limitations

- No photoreal footage yet, so the experience reads as previs. This is the single biggest gap against the reference reel.
- Product specifications are illustrative until real ones are supplied.
- No 3D mesh viewer: the turntable scrubs rendered frames and says so. A React Three Fiber viewer makes sense once real product models exist.
- The inquiry form needs a webhook to deliver messages.
