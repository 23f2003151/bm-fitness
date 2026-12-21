# BM Fitness: cinematic showroom website

A scroll-controlled walk through the BM Fitness showroom. Scrolling moves the camera through 50 seconds of Google Flow footage, forward and backward; each machine's information appears while it is in frame. After the film come the stations, the equipment collection, About, Engineering, a showroom visit section, a working inquiry form and the footer.

Built with Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, GSAP ScrollTrigger and Lenis. The desktop film player uses the browser's WebCodecs API; no dependencies were added for it.

## Run it

```bash
npm install
npm run dev            # http://localhost:3000
npm run build && npm run start
```

Node 20 or newer.

### Inquiry form

Without configuration the form validates and then says plainly that nothing was sent ("Demo mode"). To receive inquiries, set a webhook that accepts JSON (Zapier, Make, Formspree, a CRM):

```bash
INQUIRY_WEBHOOK_URL=https://hooks.example.com/... npm run start
```

Set `NEXT_PUBLIC_SITE_URL` to the public URL for correct social previews.

## How the film works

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

## Champagne Flow cursor trail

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

## Pointer motion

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
- It never overwrites another animation's transform. Text and buttons move through the separate CSS `translate` property, which the browser adds on top of the scroll reveals' and film overlays' `transform`. Only picture frames that nothing else transforms get a `transform` of their own. The film canvas is never touched.
- Elements are only measured while on screen, all measurements are read before anything is written, hidden chapter panels and anything behind an open drawer stay still.

- A moving headline gets its own GPU layer while it moves (and loses it at rest), so moving it never repaints the type; once settled it sits on whole device pixels.
- Cost on the owner's laptop (1920 × 1200, Chromium, integrated Radeon): the engine takes 0.2 ms a frame, 0.6 ms at the 95th percentile, while the film scrolls under a moving mouse. In six alternating benchmark pairs the film showed a median of 50.4 new frames a second with every effect on and 51.1 with only the cursor trail; scrolling the equipment section with the pointer over the pictures held 59.6–60.2 frames a second either way.

`tests/motion_check.py` checks all of this in a headed browser.

## Media

`MEDIA.md` lists every source and output, the boundary checks, the pillar ghosting fix and the encode settings. Rebuild with `npm run media` (needs FFmpeg and Python 3 with OpenCV).

## Tests

```bash
npm run lint                                          # TypeScript
npm run build && npm run start                        # in one terminal
npx playwright install chromium                       # once, or use PW_CHANNEL=msedge / chrome
BASE_URL=http://localhost:3000 PW_CHANNEL=msedge npm run test:e2e
python3 tests/screens.py http://localhost:3000        # screenshots, frame accuracy, console
python3 tests/viewports.py http://localhost:3000      # 11 screen sizes, clipped headlines
python3 tests/perf.py http://localhost:3000           # load metrics, throttled mobile
```

`tests/bench_inpage.js` measures how the film follows the wheel in a real browser: open `http://localhost:3000/?trace`, paste the file into the console, and it reports frames shown per second, how far the frame on screen trails the scroll, and wheel-to-footage delay. Set `window.__bmBenchPointer = true` first to sweep a fast mouse path at the same time. `tests/run_bench.py` runs it in headed Chrome. `tests/record_walkthrough.py` screen-records a walk through the film.

### Results on 21 Dec 2026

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

## Deploy to Vercel

1. Import the GitHub repository in Vercel. The defaults (Next.js, `npm run build`) work as they are.
2. Add `INQUIRY_WEBHOOK_URL` and `NEXT_PUBLIC_SITE_URL` under Project Settings, Environment Variables.

`public/media/` is served with a one-year immutable cache header. Rename a file when its content changes.

## Known limitations

- The source footage is 1280×720 at about 3 Mbps. On a 1920×1200 screen it is enlarged 1.67 times; better resampling and a cleaner encode help, but they cannot add detail the clips do not have. Sharper footage needs higher-resolution source clips.
- The desktop film is 33 MB. That is fine locally; on a slow connection the film arrives in order from the start and later chapters show stills until their part has downloaded.
- On a phone over Slow 4G the portrait file takes about 31 s to arrive; visitors see chapter stills until then.
- Product copy describes only what the footage shows. There are no specifications, prices or feature claims until verified ones are supplied.
- No on-image hotspots: the camera is moving in every chapter, so a hotspot pinned to a machine would drift.
- The inquiry form needs a webhook to deliver messages.
