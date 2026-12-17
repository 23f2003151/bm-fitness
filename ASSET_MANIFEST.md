# BM Fitness: asset manifest

Status key: `previs` = code-rendered greybox frames in the site now. `pending` = waiting for Higgsfield credits. `final` = generated, checked and in `public/`.

## Budget (live Higgsfield quotes, 17 Dec 2026)

| Item | Model | Quote |
|---|---|---|
| 4 stills | Nano Banana 3 (`auto`, use case `places`) | 3 credits |
| 4 clips, 5 s, 480p draft | Seedance 2.5 (`auto`, omni reference) | 60 credits |
| 4 clips, 5 s, 720p | Seedance 2.5 | 140 credits |
| 4 clips, 5 s, 1080p | Seedance 2.5 | 320 credits |

Plan: about 40 stills (about 30 credits), 9 clips drafted at 480p (about 150 credits), the 9 approved drafts finalised at 1080p (about 770 credits). Total about 950 credits, inside one month of Plus (1,000). Any redo beyond one 480p draft per clip needs approval first.

## Stills

| ID | Purpose | Refs | Status |
|---|---|---|---|
| K0 | Master wide, hero and finale | none | pending |
| K1 | Cable trainer station, empty | K0 | pending |
| K2 | Curved treadmill station, empty | K0 | pending |
| K3 | Squat rack station, empty | K0 | pending |
| K4 | Chest press station, empty | K0 | pending |
| C1 | Athlete character sheet (front, side, back) | none | pending |
| P1 to P4 | Isolated product renders on #F7F7F5 | K1 to K4 | pending |

### K0 prompt

Ultra-photorealistic premium private fitness showroom, long rectangular hall about 12 m wide and 36 m deep, camera at 1.6 m eye height looking straight down the length of the room with a 26 mm lens, floor-to-ceiling glass along the entire left wall in equal bays with slim black mullions, young green trees and a landscaped garden outside, soft overcast daylight from the left, white ceiling with six parallel recessed linear LED strips running toward the back, off-white flush right wall, recessed back bay with two frosted glass doors lit from inside, light grey polished concrete floor with soft reflections. Four matte black machines spaced along the hall: a twin-pulley cable trainer near the glass in the foreground left, a curved-deck manual treadmill in the middle, a four-post squat rack on a black rubber platform near the glass, a plate-loaded chest press near the back right. Accurate contact shadows, global illumination, restrained contrast, architectural photography, 16:9. No people, no text, no logos, no signage, no clutter, no neon, no fisheye, no duplicated machines.

### K1 to K4 prompt pattern

Same room, same light and same machines as the reference image. Camera at 1.6 m eye height, 26 mm lens, now standing about 3 m from the {station}, framed {left|right} third, the rest of the hall visible behind it with the glass wall on the left. Keep every window bay, light strip and machine exactly as in the reference. No people, no text, no logos.

### C1 prompt

Character reference sheet of one fictional athletic woman, about 27, naturally toned athletic build, dark brown hair in a high ponytail, black sports top, charcoal-grey fitted leggings, off-white training shoes, no jewellery, no brand marks, calm focused expression. Three full-body views side by side: front, left side, back. Plain light grey studio background, even soft light, photorealistic, anatomically accurate hands and feet.

## Clips (Seedance 2.5, omni reference, 16:9, no audio)

Shared motion direction, appended to every clip prompt: smooth physically plausible dolly at walking pace, stable horizon, verticals stay vertical, consistent daylight, real parallax between machines and the glass wall, no camera shake, no zoom, no morphing walls, no changing furniture, no flicker.

| ID | Scene | Start frame | End frame | Refs | Length | Action | Status |
|---|---|---|---|---|---|---|---|
| V1 | 01 Entrance to cable | K0 | K1 | none | 5 s | Slow forward dolly from the entrance toward the cable trainer | pending |
| V2 | 02 Cable demo | K1 | none | C1 | 6 s | The athlete walks in from frame left, takes both handles, does two slow standing cable chest flies; camera holds | pending |
| V3 | Cable to treadmill | last frame of V2 | K2 | none | 5 s | Camera turns right and dollies to the treadmill | pending |
| V4 | 03 Treadmill demo | K2 | none | C1 | 6 s | The athlete steps onto the curved deck and runs at an easy pace; camera tracks slowly alongside | pending |
| V5 | Treadmill to squat | last frame of V4 | K3 | none | 5 s | Camera pans left toward the glass and dollies to the squat rack | pending |
| V6 | 04 Squat demo | K3 | none | C1 | 6 s | The athlete unracks the bar and does two controlled back squats to parallel | pending |
| V7 | Squat to chest press | last frame of V6 | K4 | none | 5 s | Camera crosses the hall to the chest press | pending |
| V8 | 05 Chest press demo | K4 | none | C1 | 6 s | The athlete sits, grips, and does two slow presses | pending |
| V9 | 06 Return | last frame of V8 | K0 | none | 5 s | Camera pulls back down the hall to the master wide | pending |

## Frames shipped to the site

| Folder | Source | Desktop | Mobile |
|---|---|---|---|
| `public/sequences/<scene>/d/` | V1 to V9 | 1600 px wide WebP, 20 fps, quality 72 | n/a |
| `public/sequences/<scene>/m/` | V1 to V9 | n/a | 900 x 1125 (4:5) WebP crop, 15 fps, quality 70 |
| `public/posters/` | First frame of each scene | 1600 px WebP | 900 px WebP |

After the final clips are downloaded into `assets/clips/`, build each scene from its clips (travel clip first, demo clip second):

```
npm run frames -- s01-entrance assets/clips/V1.mp4@0-1.5
npm run frames -- s02-cable     assets/clips/V1.mp4@1.5-5 assets/clips/V2.mp4
npm run frames -- s03-treadmill assets/clips/V3.mp4 assets/clips/V4.mp4 --focus 0.35
npm run frames -- s04-squat     assets/clips/V5.mp4 assets/clips/V6.mp4 --focus 0.6
npm run frames -- s05-chest     assets/clips/V7.mp4 assets/clips/V8.mp4 --focus 0.35
npm run frames -- s06-return    assets/clips/V9.mp4
```

The script writes both frame folders, the posters, the frame counts and the measured travel share into `data/sequences.json`. When every scene has real footage the "Previs" badge disappears by itself.

## Current state

Every scene uses `previs` frames rendered by `scripts/make_placeholders.py`. They show the camera path, the station positions and the overlay timing, but they are not the final look. They are labelled "Previs" on screen.
