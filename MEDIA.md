# BM Fitness: media manifest

All footage was generated with Google Flow (Veo). Flow's visible watermark is left in place in every frame.

## Sources (`media-source/showroom/`, never modified)

| File | Duration | Frames | Format | Used for |
|---|---|---|---|---|
| 01-02-showroom-cable-trainer.mp4 | 16.04 s | 384 | 1280×720, 24 fps, H.264 High, AAC | Master, 0 to 16 s |
| 03-04-cardio-strength.mp4 | 18.03 s | 432 | same | Master, 16 to 34 s |
| 05-06-strength-press-finale.mp4 | 16.04 s | 384 | same | Master, 34 to 50 s |
| chest-press-demo.mp4 | 20.03 s | 480 | same | Product detail clip only |

## How the master is made (`npm run media`)

1. **Clip boundaries.** The last frame of each clip and the first frame of the next differ about as much as two neighbouring frames inside a clip (mean luminance difference 3.2 and 3.4 against 2.2 to 4.0). They are joined with hard cuts, no fades.
2. **Pillar ghosting.** In the third clip, frames 74 to 86 (3.08 s to 3.58 s, master 37.1 s to 37.6 s) show the squat and press scenes double-exposed beside the pillar. `scripts/fix_pillar_ghost.py` passes a second, nearer dark column across the frame from right to left: its leading edge enters just before the ghost and its trailing edge reveals the clean press shot just after, then it slides into the real pillar. Its colour is sampled from the real pillar in each frame; its edges are feathered. 27 frames are touched; Flow's watermark is composited back on top.
3. **The chest press demo is not in the master.** It opens on its own pillar wipe and seated athlete, which matches neither the end of the squat scene nor the finale, so it is used as the optional product clip for the Precision Chest Press.
4. **Encoding for scrubbing.** H.264 High, 24 fps, keyframe every 8 frames (0.33 s), no scene-cut keyframes, at most two B-frames, `+faststart`, no audio, BT.709 tags.

## Outputs (`public/media/showroom/`)

| File | Size | Notes |
|---|---|---|
| showroom-1280.mp4 | 14.1 MB | Landscape master, 1280×720, 50.0 s, 1,200 frames, CRF 23 |
| showroom-portrait.mp4 | 5.4 MB | 576×720 (4:5) crop that pans to follow the athlete and machine (`portraitFocus` in `data/showroom.json`), CRF 25 |
| chest-press-detail.mp4 | 2.0 MB | 9.5 s from the chest press demo, CRF 24, loads only when scrolled into view |
| poster-opening.webp / -portrait / .jpg | 98 / 42 / 133 KB | First frame, shown immediately |
| poster-finale.webp / -portrait | 57 / 23 KB | Last frame, used in the Visit section |
| stills/<chapter>.webp and -portrait | 16 to 83 KB each | One frame per chapter, for the stills fallback and product images |

Quality against the near-lossless intermediate: SSIM 0.988 for the landscape master.

## Timeline (`data/showroom.json`)

| Chapter | Master time | Product information shows |
|---|---|---|
| The floor (entrance) | 0 to 7.6 s | Hero copy until about 3.6 s |
| Cable training | 7.6 to 18.0 s | 10.0 to 16.8 s |
| Cardio | 18.0 to 25.0 s | 19.6 to 24.3 s |
| Strength (squat) | 25.0 to 35.4 s | 26.2 to 34.8 s |
| Through the floor (pillar) | 35.4 to 38.2 s | Nothing, the frame stays clear |
| Press | 38.2 to 45.5 s | 38.8 to 44.8 s |
| The showroom (finale) | 45.5 to 50.0 s | 46.6 s to the end |

## Rebuilding

Needs FFmpeg and Python 3 with `opencv-python-headless` and `numpy`. Run `npm run media`; it overwrites only its own outputs and keeps an intermediate in `.media-work/` (git-ignored).
