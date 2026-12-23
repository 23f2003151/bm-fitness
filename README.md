# BM Fitness: cinematic showroom website

A scroll-controlled walk through the BM Fitness showroom. Scrolling moves the camera through 50 seconds of Google Flow footage, forward and backward; each machine's information appears while it is in frame. After the film come the stations, the equipment collection, About, Engineering, a showroom visit section, an enquiry form backed by PostgreSQL, and the footer.

**Status:** `v1.2.0-fullstack` (23 Dec 2026) is the current version: the approved desktop site, a phone and tablet check, and the enquiry backend on PostgreSQL. The demo database is a free Neon project (see `BACKEND.md`). Deployment has not started. `v1.1.0-desktop` (22 Dec 2026) is the same site without the backend, and `v1.0.0-desktop` (21 Dec 2026) has the earlier type.

## Features

- **Scroll-controlled showroom film.** 50 s of footage that follows the scroll exactly, in both directions, paced so the camera slows while each machine is held in frame. A chapter rail, a Film on/off switch and a skip link.
- **Chapter overlays.** Each station's name, a short description and what the film shows of it, with buttons to the product drawer and the inquiry form.
- **Equipment.** A station picker, the equipment collection, a product drawer and a page for each station.
- **Champagne Flow cursor trail.** A fine ivory and champagne ribbon of light behind the mouse pointer.
- **Pointer motion.** Headlines that lean toward the mouse, the film overlay's drift, floating product pictures and magnetic buttons.
- **Foundry typography.** Big Shoulders Display headlines, Archivo for reading and controls, JetBrains Mono for technical labels, all self-hosted.
- **Enquiry backend.** The form saves product enquiries and visit requests to PostgreSQL through Prisma. It has server-side validation, duplicate protection, rate limits, spam checks and an optional email to the team. It collects nothing until it is configured, and it says so on the page. See `BACKEND.md`.
- **Accessible fallbacks.** Reduced motion gets a still version; phones, tablets and browsers without WebCodecs get a `<video>` version of the film; slow connections get one still per chapter.

## Installation

You need Node.js 20 or newer and npm. Chrome or Edge is the reference browser.

```bash
git clone https://github.com/23f2003151/bm-fitness.git
cd bm-fitness
npm install                       # also generates the Prisma client
npm run dev                       # http://localhost:3000
```

With no `.env`, the site runs fully and the form says it isn't collecting enquiries. To save enquiries, set up PostgreSQL and a `.env` as described in `BACKEND.md` (Local setup): `npm run db:migrate`, `npm run db:seed`, `ENQUIRY_MODE=demo`.

Production build:

```bash
npm run build
npm run start                     # http://localhost:3000
```

The built media (`public/media/`) are in the repository, so nothing else is needed to run the site. Rebuilding them (`npm run media`) also needs FFmpeg and Python 3 with OpenCV; the tests need Python 3 with Playwright (see Tests).

### Settings

| Setting | Where | Effect |
|---|---|---|
| `ENQUIRY_MODE`, `DATABASE_URL` and the rest | environment (`.env`) | The enquiry backend: `off` (default), `demo` or `live`. `.env.example` and `BACKEND.md` list every variable |
| `NEXT_PUBLIC_SITE_URL` | environment | Public URL, for correct social previews |
| `NEXT_PUBLIC_PREMIUM_CURSOR=off` | environment, at build time | Removes the cursor trail |
| `NEXT_PUBLIC_POINTER_MOTION=off` | environment, at build time | Removes all pointer motion |
| `?cursor=off`, `?magnetic=off` | address bar | Turns the trail or the pointer motion off for one visit, to compare |
| `?trace` | address bar | Exposes timing hooks for the benchmarks and tests |
| `data/cursor.ts`, `data/motion.ts` | code | Every colour, distance, angle, duration and spring of the trail and the pointer motion |


## Architecture

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, GSAP ScrollTrigger and Lenis. The film player, the cursor trail and the pointer motion are written for this site with browser APIs only (WebCodecs, Canvas 2D, the Popover API, IntersectionObserver); none of them adds a dependency.

| Folder | What is in it |
|---|---|
| `app/` | Pages (home, `/equipment/[slug]`), the enquiry API route (`app/api/inquiry/route.ts`), global styles and type tokens, the three font files (`app/fonts/`, loaded in `app/fonts.ts`), the layout that mounts the cursor trail and the pointer motion |
| `components/cinematic/` | The pinned film section, its overlays, the chapter rail and the still versions |
| `components/sections/`, `components/products/` | The sections after the film, the product drawer, spec tables, product videos |
| `components/effects/` | `PremiumCursor` and `PointerMotionField`, which start the trail and the motion on desktops only |
| `components/ui/` | Buttons (magnetic by default) and the scroll reveal |
| `data/` | The film timeline (`showroom.json`, `cinematic.ts`), product copy, and the trail and motion settings |
| `lib/` | `canvasFilm.ts` (WebCodecs player), `videoScrubber.ts` (`<video>` player), `experienceStore.ts` (scroll state), `champagneFlow.ts` (cursor trail), `pointerMotion.ts` (pointer motion); `enquiries/` (contract, validation, workflow, database store, email); `server/db.ts` (the Prisma client, server only) |
| `hooks/` | Media queries, reduced motion and the Film switch |
| `prisma/` | The database schema, migrations and demo seed |
| `scripts/` | The media build (master encode, frame index, pillar ghosting fix), the email retry job |
| `tests/` | Playwright tests, headed browser checks and the in-page benchmark |
| `media-source/` | The original Google Flow clips, never modified |
| `public/media/` | The films, posters and stills the site serves |

**How the moving parts stay out of each other's way.** Each one has its own job and its own animation loop, and each loop stops when it has nothing to do:

- The film draws on its own canvas from the scroll position.
- The scroll reveals and the film overlays move their own elements and fade them.
- The cursor trail draws on a small canvas in the browser's top layer that never takes input.
- The pointer motion moves only elements whose position nothing else animates, or adds its offset on top of the other animation through a separate CSS property, so it never overwrites a reveal. It never touches the film canvas.

### The film

| File | Role |
|---|---|
| `data/showroom.json` | The timeline: chapters, when each machine is held in frame, still times, the portrait crop path |
| `data/cinematic.ts` | Typed timeline, media paths and the scroll pacing curve (`timeAt`, `progressAt`) |
| `lib/canvasFilm.ts` | Desktop player: WebCodecs decodes the exact frame the scroll asks for and draws it on a canvas |
| `lib/videoScrubber.ts` | `<video>` player for phones, tablets and browsers without WebCodecs |
| `lib/experienceStore.ts` | Scroll state: time, chapter, hold phase, engine, mode; React re-renders only on chapter changes |
| `components/cinematic/CinematicExperience.tsx` | Pinned section, ScrollTrigger, choosing the engine and file |
| `components/cinematic/Overlays.tsx` | Hero, chapter panels, finale |
| `components/cinematic/Hud.tsx` | Chapter rail, film on/off switch, skip, scroll cue, loading note |
| `components/cinematic/StillsLayer.tsx` | Still-frame fallback |
| `components/cinematic/ReducedExperience.tsx` | Still version (reduced motion, or film switched off) |

**Desktop playback.** The film is one MP4 (H.264, no B-frames, a keyframe every 8 frames) plus a frame index made at build time (`scripts/mp4_index.py`). The page fetches the MP4 once and slices each frame's bytes out of it as they arrive, so the film is usable from the start of the download. On every scroll update the GPU decoder is fed only the frames needed to reach the requested one (at most 8; when scrolling forward it continues from the last decoded frame), and the frame is drawn at the screen's device resolution with high-quality resampling. A `<video>` element cannot do this: it decodes a seek on its own schedule and paints it a few frames later.

**Pacing.** Scroll does not map to film time linearly. While a machine is held in frame and its copy is showing, the camera moves at 0.68 of its travelling speed per pixel scrolled, eased over 0.7 s, so the copy has time and the camera never lurches. The section is about 660 viewport heights of scroll. Lenis smooths the wheel (lerp 0.13) and there is no second layer of easing on the film.

**Fallbacks.** Phones held upright get the 4:5 portrait cut and phones or tablets held sideways get a lighter 14 MB film, both through `<video>`, as before. If WebCodecs is missing or fails on a desktop, the same desktop film plays through `<video>`. Data-saver connections and devices whose video seeks are too slow get one still per chapter. If an earlier visit left a cut-off copy of the film in the browser cache, the player resumes the download with a Range request instead of stopping.

**Motion.** Reduced motion (Windows: Settings > Accessibility > Visual effects > Animation effects) gets the still version, with a note explaining why and a Film switch to play it anyway. On desktop the rail has the same switch to turn the film off. The choice is remembered in the browser.

### Champagne Flow cursor trail

A fine ribbon of light follows the mouse on desktops: an ivory core, a soft champagne glow and a muted gold edge, tapering and fading over about a quarter to half a second (longer when the mouse moves fast). It brightens slightly over links and buttons, and a small ring marks a click. The native pointer is unchanged.

| File | Role |
|---|---|
| `data/cursor.ts` | Every setting: colours, widths, opacities, lifetime, taper, strands, hover boost, ripple, buffer size, DPR cap |
| `lib/champagneFlow.ts` | Drawing and input handling, no React |
| `components/effects/PremiumCursor.tsx` | Mounts it once in `app/layout.tsx`, only where it should run |

- Runs only with a mouse or trackpad that can hover. It is off on touch devices, with reduced motion, and when the film is switched off.
- To switch it off: set `enabled: false` in `data/cursor.ts`, or set `NEXT_PUBLIC_PREMIUM_CURSOR=off` before building. Add `?cursor=off` to the address to compare without it for one visit. Nothing else depends on it.
- It draws on its own transparent canvas with `pointer-events: none`, in the browser's top layer (a manual popover), so it also shows over the product drawer. It never takes clicks, scrolling, selection or dragging.
- It pauses over form fields, for 1.2 s after typing in one, and while the mouse button is held to select text or drag. It clears when the pointer leaves the window or the window loses focus.
- Cost: samples go into a fixed 48-point buffer; the animation loop runs only while the trail is visible and stops, hiding the canvas, once it has faded. On the owner's laptop one frame of drawing takes 0.2 to 0.3 ms (0.4 to 0.6 ms at the 95th percentile).

`tests/cursor_check.py` checks the behaviour in a headed browser, and `tests/cursor_look.py` captures the trail mid-gesture for tuning.

### Pointer motion

On desktops the page answers the mouse in four quiet ways. All of them run from one shared mouse listener and one animation loop (`lib/pointerMotion.ts`), which stops as soon as everything has settled, so nothing animates while the mouse is still.

| Effect | Marked with | What moves |
|---|---|---|
| Magnetic type | `data-magnetic="text"` (+ `data-strength`, px) | Headlines lean up to 6–10 px toward the pointer when it is over them or within 170 px, supporting copy up to 4 px, then spring back |
| Overlay drift | `.depth` | The film's overlay copy drifts up to 7 × 4 px against the pointer, so it reads as a layer in front of the footage |
| Magnetic buttons | `data-magnetic="button"` (every `Button` and `ButtonLink`; `magnetic={false}` opts out) | The pill moves up to 4 px and the label up to 7 px toward the pointer; the button's original footprint stays clickable |
| Floating pictures | `data-float="frame"` / `"pan"`, `data-float-inner` | Product pictures move up to 6 px, tilt up to 2° and lift to 1.018 while the picture inside drifts the other way; full-width pictures only drift inside their frame |

- Every distance, angle and spring is in `data/motion.ts`.
- To switch it all off: set `enabled: false` there, or set `NEXT_PUBLIC_POINTER_MOTION=off` before building. Add `?magnetic=off` to the address to compare without it for one visit.
- Off on touch devices, with reduced motion and with the film switched off. Mobile layouts are unchanged.
- It never overwrites another animation. Text and buttons move through the CSS `translate` property, and only on elements whose own animation does not use it: a reveal that moves a parent, or animates `transform`, simply adds to it. Only picture frames that nothing else transforms get a `transform` of their own. The film canvas is never touched.
- Elements are only measured while on screen, all measurements are read before anything is written, hidden chapter panels and anything behind an open drawer stay still.
- A moving headline gets its own GPU layer while it moves (and loses it at rest), so moving it never repaints the type; once settled it sits on whole device pixels.
- Cost on the owner's laptop (1920 × 1200, Chromium, integrated Radeon): the engine takes 0.2 ms a frame, 0.6 ms at the 95th percentile, while the film scrolls under a moving mouse. In six alternating benchmark pairs the film showed a median of 50.4 new frames a second with every effect on and 51.1 with only the cursor trail; scrolling the equipment section with the pointer over the pictures held 59.6–60.2 frames a second either way.

`tests/motion_check.py` checks all of this in a headed browser.

### Typography

The Foundry type system, approved on 22 Dec 2026:

| Typeface | Used for |
| --- | --- |
| Big Shoulders Display | Hero headline, film chapters, section headings, station and product names, numerals, logo |
| Archivo | Body copy, navigation, buttons, forms, equipment data (in its narrow 75 % width) |
| JetBrains Mono | Small technical labels: chapter numbers, eyebrows, spec labels, the film controls |

All three are SIL Open Font License 1.1 and are served from the site itself (`app/fonts/`, one folder per family with its licence). `FONTS.md` lists the files, sizes and copyright holders.

- **Tokens.** Every text role reads its family, weight, width, tracking, leading and size scale from the type tokens at the top of `app/globals.css`, through the classes `.display` (headlines), `.display.title` (station and product names), `.type-data`, `.type-nav`, `.type-logo`, `.type-mark`, `.type-button` and `.label`. Each element keeps its own size as `--fs` (or `--btn-fs` for buttons), and the tokens scale it. No component names a typeface.
- **Loading.** `next/font/local` turns each file into an `@font-face` with `font-display: swap`, size-adjusted fallback metrics and a hashed URL that can be cached for a year. The three files come to 162 KB, and a visitor downloads nothing else.
- **No preloading.** Preloading the fonts pushed the opening poster back by about 0.5 s on a slow mobile connection. Without it, fonts start downloading as soon as the stylesheet arrives. On desktop they have arrived well before the hero headline first shows.

`tests/type_check.py` captures 15 scenes (the six chapters at fixed film times, every section, the drawer and a product page) and checks that every headline, data line, nav link and logo stays inside its box and the viewport.

## Media and watermarks

`MEDIA.md` lists every source and output, the boundary checks, the pillar ghosting fix, the encode settings and the watermark audit. Rebuild with `npm run media` (needs FFmpeg and Python 3 with OpenCV).

The original Google Flow clips in `media-source/` are never modified; every file in `public/media/` is made from them. Google's visible marks (a four-pointed sparkle and, in three clips, a small "Veo" wordmark) are burned into the footage and are left exactly as Flow made them. No component or stylesheet adds or hides them.

## Tests

```bash
npm run lint                                          # TypeScript
npm run build && npm run start                        # in one terminal
npx playwright install chromium                       # once, or use PW_CHANNEL=msedge / chrome
BASE_URL=http://localhost:3000 PW_CHANNEL=msedge npm run test:e2e
python3 tests/screens.py http://localhost:3000        # screenshots, frame accuracy, console
python3 tests/viewports.py http://localhost:3000      # 11 screen sizes, clipped headlines
python3 tests/perf.py http://localhost:3000           # load metrics, throttled mobile
python3 tests/cursor_check.py http://localhost:3000   # cursor trail behaviour (headed browser)
python3 tests/motion_check.py http://localhost:3000   # pointer motion behaviour (headed browser)
python3 tests/type_check.py http://localhost:3000     # 15 scenes, type clipping and overflow (headed browser)
python3 tests/mobile_check.py http://localhost:3000   # 6 phones and tablets, both orientations, touch
npm run test:api                                      # backend: validation, PostgreSQL, HTTP contract (see BACKEND.md)
```

`tests/bench_inpage.js` measures how the film follows the wheel in a real browser: open `http://localhost:3000/?trace`, paste the file into the console, and it reports frames shown per second, how far the frame on screen trails the scroll, and wheel-to-footage delay. Set `window.__bmBenchPointer = true` first to sweep a fast mouse path at the same time. `tests/run_bench.py` runs it in headed Chrome. `tests/record_walkthrough.py` screen-records a walk through the film.

### Verification for v1.2.0-fullstack (23 Dec 2026)

In the cloud workspace (production builds, Chrome), unless it says otherwise:

- **Migration against the schema:** checked with Prisma's own schema engine, the version the Prisma 7.10.1 CLI uses, on empty PostgreSQL 16 databases used only for the check.
  - `migrate deploy` applied the one migration, and the migrated database matches `schema.prisma`.
  - Replaying the migrations folder on a shadow database also matches the schema (exit code 0).
  - `migrate dev` would neither reset the database nor write a new migration.
  - The SQL Prisma writes for the schema is identical, line for line, to the hand-written file up to its CHECK block.
  - As a control, one column length was changed in a copy of the schema, and every check caught it. Details are in `BACKEND.md` (Migrations).
- **Neon, on the owner's Windows laptop:** the migration applied over the direct connection, the smoke tests passed, and an enquiry sent through the form on localhost was saved in Neon under the reference the page showed.
- **Builds:** the type check passes and `npm audit` finds no vulnerabilities. The production build passes in the default mode (`off`) and in `demo`. Neither build's browser code contains a database driver, connection string or host.
- **Off mode:** the page says nothing is collected, and a valid enquiry gets 503 `enquiries_disabled`. Browser tests: 40 pass. 4 are skipped by design: the real-submission test needs a demo build, and two desktop-only film tests don't run on the phone profile.
- **Demo mode:** the site used a pooled connection through PgBouncer 1.22 in transaction mode, as Neon's pooler does, to a database whose time zone is not UTC.
  - `npm run enquiries:smoke -- --http`: all 21 checks pass, both directly and through `POST /api/inquiry`, and the run deletes what it created.
  - The full Playwright suite (API, desktop and phone): 77 pass, and the same 2 desktop-only tests are skipped on the phone profile.
- **Phones and tablets (Chromium emulation):** iPhone SE, iPhone 15, Pixel 7, Galaxy S9+, iPad Mini and iPad Pro 11, upright and sideways, with real touch swipes. No page scrolls sideways on any of them. Four real problems were fixed:
  - Menu links did nothing while the menu was open.
  - The full navigation overlapped itself on tablets from 768 to 1023 px wide. It now starts at 1024 px.
  - A few touch targets were under 24 px.
  - Form text under 16 px would make iPhones zoom in on focus.
- **Design:** at 1920 × 1200, the 15 scenes of `tests/type_check.py` match v1.1.0-desktop. The only differences are the new note above the form and a slightly shorter scrollbar thumb, because the page is a little taller. The motion, cursor trail and screen-size checks are unchanged. JavaScript went from 225 KB to 227 KB.
- **Repository:** no commit contains a `.env` file, connection string, password, Neon host, bundle file or personal data. The only email addresses are `example.com` placeholders. `.gitignore` also covers `*.bundle` and the folders used to move work between machines.

### Verification for v1.1.0-desktop (22 Dec 2026)

In the cloud test browser (headed Chrome, no GPU, production build), with `v1.0.0-desktop` built alongside for comparison:

- **Build:** the type check and production build pass. The build emits three font files and no others.
- **Same as the approved preview:** at 1366 × 768, 1440 × 900, 1920 × 1080 and 1920 × 1200, all 15 scenes of `tests/type_check.py` match the approved Foundry preview pixel for pixel. The only exception is anti-aliasing on a few pixels of one 1 px rule, at most 0.003 % of a screen.
- **Type:** no headline, data line, nav link or logo runs outside its box or the screen in any scene at those four sizes. "Precision Chest Press" sets on two lines, and its longer line is 447 px wide in a 500 px column at 1920 wide (in v1.0.0 it ran 15 px past the column).
- **Screen sizes:** no horizontal overflow and no headline off screen at any of 11 sizes from 375 × 667 to 1920 × 1200.
- **Fonts:** every font loads, with no failed requests or console errors.
  - Home, a product page and the reduced-motion version each download the same three files (162 KB; v1.0.0 downloaded four files, 105 KB).
  - Layout shift on load is 0.002–0.007, against 0.004–0.007 for v1.0.0.
- **Readability:** text contrast against the brightest footage behind each of 106 text elements was measured in the six chapters, against v1.0.0. The median change is 0, and the faintest text is the same dimmed 10–11 px labels in both versions, because colours and scrims are unchanged. Single elements move up or down a little as their box covers a different patch of footage.
- **End-to-end tests:** 14 of 16 pass, and the other 2 are desktop-only tests skipped on the phone profile.
- **Animation:**
  - **Pointer motion:** the hero headline leans 7 px and chapter headings 6 px toward the mouse and return to rest, and nothing moves while the mouse is still. All 13 button footprint points stay clickable, reveals complete, and the engine takes 0.5 ms a frame at the 95th percentile.
  - **Cursor trail:** it is present, in the top layer, above the drawer, paused over form fields and absent with reduced motion and on touch.
- **Speed (alternating runs against v1.0.0):**
  - **Scroll benchmark:** the same frames shown per second and the same lag.
  - **Largest paint:** 0.27 s against 0.25 s on desktop, and 1.14 s against 1.12 s on Slow 4G with 4× CPU throttling.
  - **Film:** scrubbable after 1.5 s against 1.4 s.

### Verification for v1.0.0-desktop (21 Dec 2026)

In the cloud test browser (headed Chrome at 1920 × 1200, no GPU, production build):

- **Build:** the type check and production build pass.
- **End-to-end tests:** 14 of 16 pass, and the other 2 are desktop-only tests skipped on the phone profile.
- **Film accuracy:** after settling, the frame on screen is within one film frame (0.017 s) of the scroll target at every chapter, going forward and in reverse, and after a burst of jumps.
- **Screen sizes:** no horizontal overflow and no headline off screen at any of 11 sizes from 375 × 667 to 1920 × 1200.
- **Errors:** no console errors and no failed requests.
- **Cursor trail (`tests/cursor_check.py`):** it sits in the top layer and above the product drawer, and fades about 0.3 s after the mouse stops. It is paused over form fields, while typing and while selecting text, and is absent with reduced motion and on a touch phone.
- **Pointer motion (`tests/motion_check.py`):**
  - The hero headline leans 7–8 px toward the mouse and chapter headings 6 px, and both return to rest. Nothing animates while the mouse is still.
  - Magnetic buttons keep all 13 sampled points of their original footprint clickable.
  - Pictures float and tilt about 1.4°, also inside the drawer, while the page behind stays still.
  - The scroll reveals and the form still work, and the motion is absent with reduced motion and on a touch phone.

On the owner's laptop, with fast mouse movement while scrolling the film, the film showed a median of 50.4 new frames a second with every effect on and 51.1 with only the cursor trail (six alternating pairs), with the frame on screen one display frame (17 ms) behind the scroll.

### Results on 21 Dec 2026 (film player)

On the owner's laptop (Claude desktop browser pane, Chromium 156, AMD Radeon through Direct3D 11, 1.25 display scaling, 60 Hz, `next dev`), median of six gestures (trackpad swipe, wheel notches, fast fling, each down and up):

| | Before (`<video>` seeking) | After (canvas player) |
|---|---|---|
| New footage frames shown per second while scrolling | 35 (15 to 41) | 55 (35 to 58) at 1440×900; 54 to 57 at 1920×1200 |
| Frame on screen trails the scroll by | 92 ms (83 to 150) | 17 ms, one display frame |
| Wheel to footage, half the gesture covered | 292 ms (246 to 338) | 139 ms (99 to 271) |
| Last wheel input to exact final frame | 0.72 to 1.13 s | 0.43 to 0.78 s |
| Longest gap between animation frames (p95) | 17 ms | 17 ms |

WebCodecs on that laptop decodes the 720p film at 455 frames per second and reaches any frame in 6 ms (median, 10 ms p95).

In the cloud test browser (headed Chrome, no GPU, production build): type check and build pass; 14 of 16 end-to-end tests pass and 2 are skipped by design on the phone profile; after settling, the frame on screen is within 0.017 s of the scroll target at every chapter forward, in reverse and after a burst of jumps; no horizontal overflow and no headline line off screen at 1366×768, 1440×900, 1536×864, 1920×1080, 1920×1200, 1280×720, 1024×768, 375×667, 390×844, 844×390 and 768×1024; no console errors or failed requests.

| Metric | Desktop, no throttling | Mobile, Slow 4G + 4× CPU |
|---|---|---|
| Largest contentful paint | 0.22 s | 1.16 s |
| Layout shift (CLS) | 0.016 | 0 |
| JavaScript | 218 KB | 218 KB |
| Film downloaded | 33.3 MB | 5.4 MB |

## Deploying (not done yet)

This version has not been deployed. When it is, on Vercel:

1. Import the GitHub repository. The defaults work as they are: `npm run build` also generates the Prisma client.
2. Under Project Settings, Environment Variables, add `NEXT_PUBLIC_SITE_URL` and the enquiry settings for the chosen mode (`BACKEND.md`, Modes).
3. With a database, run `npm run db:migrate` against it once, and again after each new migration.

`public/media/` is served with a one-year immutable cache header. Rename a file when its content changes.

## Known limitations

- **Desktop first.** The film and layouts were designed for desktop. Phones and tablets get the portrait and landscape `<video>` film. v1.2.0 checked them in Chromium emulation and fixed real problems, but they have not been optimised further or tried on real devices. The cursor trail and the pointer motion only run with a mouse or trackpad, by design.
- **Browsers.** Tested in Chromium: Chrome, Edge and the Claude desktop browser. Firefox and Safari have not been tested. Without WebCodecs the desktop film falls back to `<video>`, which seeks more slowly, and without the Popover API the cursor trail cannot show above the product drawer.
- **Visible watermarks.** Google Flow's sparkle and "Veo" marks show in the footage, posters, stills and product pictures. There is no watermark-free version of these files; Flow's watermark switch only affects new generations and, for accounts in India, needs Google AI Ultra (see `MEDIA.md`).
- **Resolution.** The source footage is 1280×720 at about 3 Mbps. On a 1920×1200 screen it is enlarged 1.67 times; better resampling and a cleaner encode help, but they cannot add detail the clips do not have. Sharper footage needs higher-resolution source clips.
- **File size.** The desktop film is 33 MB. That is fine locally; on a slow connection the film arrives in order from the start and later chapters show stills until their part has downloaded.
- **Slow phones.** On a phone over Slow 4G the portrait file takes about 31 s to arrive; visitors see chapter stills until then.
- **Product copy.** It describes only what the footage shows. There are no specifications, prices or feature claims until verified ones are supplied.
- **Hotspots.** There are none on the images: the camera is moving in every chapter, so a hotspot pinned to a machine would drift.
- **Enquiries.** Nothing is collected until a database is configured. There is no admin screen yet; enquiries are read with Prisma Studio or SQL. `BACKEND.md` lists the backend's limitations.
- **Performance figures.** They come from simulated mouse and wheel input on one laptop, and vary by about ±5 frames a second between sessions; compare runs from the same session.
