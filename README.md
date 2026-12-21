# BM Fitness: cinematic showroom website

A scroll-controlled walk through the BM Fitness showroom. Scrolling moves the camera through 50 seconds of Google Flow footage, forward and backward; each machine's information appears while it is in frame. After the film come the stations, the equipment collection, About, Engineering, a showroom visit section, a working inquiry form and the footer.

Built with Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, GSAP ScrollTrigger and Lenis. No dependencies were added for the video work.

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
| `data/cinematic.ts` | Typed access to the timeline and media paths |
| `lib/videoScrubber.ts` | Video playback logic: download, eased seeking, seek-time measurement |
| `lib/experienceStore.ts` | Scroll orchestration state: time, chapter, mode; React re-renders only on chapter changes |
| `components/cinematic/CinematicExperience.tsx` | Pinned section, ScrollTrigger, choosing landscape or portrait footage |
| `components/cinematic/Overlays.tsx` | Hero, chapter panels, finale |
| `components/cinematic/Hud.tsx` | Chapter rail, jump markers, skip, loading note |
| `components/cinematic/StillsLayer.tsx` | Still-frame fallback |
| `components/cinematic/ReducedExperience.tsx` | Reduced-motion version |

- The section is 650 viewport heights of scroll plus one screen. ScrollTrigger maps that scroll to 0 to 50 seconds. Nothing autoplays.
- The footage is downloaded once as a blob, so every seek after that is local. A requestAnimationFrame loop eases toward the scroll target and sets `currentTime` only when the previous seek has finished and the change is at least one frame, so fast scrolling never queues seeks. The loop sleeps when the target is reached or the section is off screen.
- Until the footage has arrived, and on data-saver connections or devices whose median seek takes over 280 ms, the stage shows one still per chapter, cross-faded by scroll.
- Landscape screens get the full-bleed 16:9 film with text in the frame's negative space. Portrait screens get a 4:5 window that pans to keep the athlete and machine in view, with the text in the black space beneath it. Short screens hide the longer copy.
- Chapter markers on the rail and a Skip control are keyboard-accessible buttons. Reduced motion gets a static, poster-based version with no pinning and no video download.

## Media

`MEDIA.md` lists every source and output, the boundary checks, the pillar ghosting fix and the encode settings. Rebuild with `npm run media` (needs FFmpeg and Python 3 with OpenCV).

## Tests

```bash
npm run lint                                          # TypeScript
npm run build && npm run start                        # in one terminal
BASE_URL=http://localhost:3000 PW_CHANNEL=chrome npm run test:e2e
python3 tests/screens.py http://localhost:3000        # screenshots, seek accuracy, console
python3 tests/viewports.py http://localhost:3000      # 8 screen sizes
python3 tests/perf.py http://localhost:3000           # load metrics, throttled mobile
```

### Results on 21 Dec 2026 (production build)

- **Type check and build:** pass, no warnings.
- **End-to-end:** 12 of 12 passed on desktop (1440×900) and Pixel 7. Scroll drives the footage forward and back, chapter markers jump and open the product drawer, Skip moves past the film, the form validates and reports demo mode, reduced motion downloads no footage, no horizontal overflow.
- **Seek accuracy:** after settling, the displayed frame was within 0.04 s of the scroll target (under one frame at 24 fps) at all 8 chapters forward, 4 points in reverse, and after a burst of 14 random jumps, on desktop and mobile.
- **Screen sizes:** 375×667, 390×844, 844×390, 768×1024, 1024×768, 1280×720, 1440×900 and 1920×1080: video mode on all, no horizontal overflow, no page errors.
- **Console:** no errors or warnings; no failed requests.

| Metric | Desktop, no throttling | Mobile, Slow 4G + 4× CPU |
|---|---|---|
| Largest contentful paint | 0.34 s | 1.29 s |
| Layout shift (CLS) | 0.019 | 0 |
| JavaScript | 214 KB | 214 KB |
| Footage downloaded | 14.1 MB | 5.4 MB |
| Footage scrubbable after | 1.5 s (local server) | 31 s; stills are shown until then |

Scroll frame rate was not measured: the test machine has no GPU, so a number from it would not reflect a real laptop or phone. Check scrubbing by hand on an iPhone in Safari before launch.

## Deploy to Vercel

1. Import the GitHub repository in Vercel. The defaults (Next.js, `npm run build`) work as they are.
2. Add `INQUIRY_WEBHOOK_URL` and `NEXT_PUBLIC_SITE_URL` under Project Settings, Environment Variables.

`public/media/` is served with a one-year immutable cache header. Rename a file when its content changes.

## Known limitations

- On a slow connection the footage takes time to arrive (31 s for the portrait file on Slow 4G); visitors see chapter stills until then. A lighter portrait encode would shorten this at some cost to sharpness.
- Product copy describes only what the footage shows. There are no specifications, prices or feature claims until verified ones are supplied.
- No on-image hotspots: the camera is moving in every chapter, so a hotspot pinned to a machine would drift.
- The inquiry form needs a webhook to deliver messages.
