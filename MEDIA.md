# BM Fitness: media manifest

All footage was generated with Google Flow (Veo). Flow's visible watermark is left in place in every frame.

## Visible watermarks (audit, 21 Dec 2026)

Two marks are burned into the footage by Google: a four-pointed sparkle at about x 1159, y 600 of the 1280 × 720 frame, and a small "Veo" wordmark in the bottom-right corner. Both sit at the same place in every frame whatever the camera does, and each source clip's Content Credentials (C2PA) record two "Added visible watermark" steps by Google. No component, stylesheet or overlay on the site draws either mark.

| Asset | Sparkle | "Veo" |
|---|---|---|
| `media-source/showroom/01-02…`, `03-04…`, `05-06…` (Flow originals) | every frame | every frame |
| `media-source/showroom/chest-press-demo.mp4` (Flow original) | every frame | no |
| `showroom-desktop.mp4`, `showroom-1280.mp4` | every frame | every frame |
| `chest-press-detail.mp4`, `chest-press-detail.webp` | yes | no |
| `poster-opening.*`, `poster-finale.webp`, all seven landscape stills | yes | yes |
| `showroom-portrait.mp4` | only 37 s to 44 s, where the crop reaches the sparkle | no |
| `stills/press-portrait.webp` | yes | no |
| the other six portrait stills, both portrait posters | no (cropped out) | no |

There is no watermark-free version of these files. Flow's "Visible watermarking" switch, added in August 2026, only affects new generations. Google's help pages say accounts in India get the switch only with Google AI Ultra; otherwise the mark is applied automatically. The marks are left exactly as Flow made them.

## Sources (`media-source/showroom/`, never modified)

| File | Duration | Frames | Format | Used for |
|---|---|---|---|---|
| 01-02-showroom-cable-trainer.mp4 | 16.04 s | 384 | 1280×720, 24 fps, H.264 High, AAC | Master, 0 to 16 s |
| 03-04-cardio-strength.mp4 | 18.03 s | 432 | same | Master, 16 to 34 s |
| 05-06-strength-press-finale.mp4 | 16.04 s | 384 | same | Master, 34 to 50 s |
| chest-press-demo.mp4 | 20.03 s | 480 | same | Product detail clip only |

## How the master is made (`npm run media`)

1. **Clip boundaries.** The last frame of each clip and the first frame of the next differ about as much as two neighbouring frames inside a clip (mean luminance difference 3.2 and 3.4 against 2.2 to 4.0). They are joined with hard cuts, no fades.
2. **Pillar ghosting.** In the third clip, frames 74 to 86 (3.08 s to 3.58 s, master 37.1 s to 37.6 s) show the squat and press scenes double-exposed beside the pillar. `scripts/fix_pillar_ghost.py` passes a second, nearer dark column across the frame from right to left: its leading edge enters just before the ghost and its trailing edge reveals the clean press shot just after, then it slides into the real pillar. Its colour is sampled from the real pillar in each frame; its edges are feathered. Flow's watermark is composited back on top. Only the 27 touched frames (68 to 94) are written, as lossless PNGs, and spliced into the decoded clip; every other frame is bit-identical to the source decode.
3. **One lossy generation.** The joined film is kept as a lossless master (x264 qp 0) and every output is encoded from it once. The earlier pipeline re-encoded clip 3 through an RGB round trip at CRF 10 (43 dB against the source) before the final CRF 23 encode.
4. **The chest press demo is not in the master.** It opens on its own pillar wipe and seated athlete, which matches neither the end of the squat scene nor the finale, so it is used as the optional product clip for the Precision Chest Press.
5. **Encoding for scrubbing.** H.264 High, 24 fps, keyframe every 8 frames (0.33 s), no scene-cut keyframes, `+faststart`, no audio, BT.709 tags. The desktop film has no B-frames, so decode order is display order and the canvas player can decode any frame from its keyframe; the phone files keep up to two B-frames.

### Encoder settings compared (clip 1, against the source)

| Setting | Size for 50 s | PSNR (Y) | Note |
|---|---|---|---|
| CRF 23, keyframe/8, B-frames (previous site file) | 14 MB | 40.8 dB | |
| CRF 18, keyframe/8, B-frames | 31 MB | 44.1 dB | |
| CRF 17, keyframe/8, B-frames | 35 MB | 44.8 dB | |
| CRF 17, keyframe/4 | 45 MB | 44.6 dB | |
| CRF 16, keyframe/4 | 51 MB | 45.2 dB | |
| CRF 17, every frame a keyframe | 71 MB | 42.5 dB | larger and worse |
| **CRF 17, keyframe/8, no B-frames (chosen)** | **33 MB** | **45.3 dB** | |
| 1080p lanczos upscale, CRF 17, keyframe/8 | 76 MB | 46.0 dB (scaled back) | no visible gain on screen, 2.3× size, slower decode |

At 1:1 on a 1920×1200 screen the four candidates look nearly the same; the source itself is soft (1280×720, about 3 Mbps). The 1080p upscale was not used: it adds no detail and doubles the file. An image-sequence player was also measured and not used: 720p JPEG frames decode as fast (5.8 ms) but the film would be about 188 MB, against 33 MB for the video.

## Outputs (`public/media/showroom/`)

| File | Size | Notes |
|---|---|---|
| showroom-desktop.mp4 | 33.3 MB | Desktop film, 1280×720, 50.0 s, 1,200 frames, CRF 17, keyframe every 8 frames, no B-frames |
| showroom-desktop.json | 22 KB | Frame index for the canvas player: codec, avcC record, offset/size/keyframe per frame |
| showroom-1280.mp4 | 14.0 MB | Lighter landscape film for phones and tablets held sideways, CRF 23 |
| showroom-portrait.mp4 | 5.4 MB | 576×720 (4:5) crop that pans to follow the athlete and machine (`portraitFocus` in `data/showroom.json`), CRF 25 |
| chest-press-detail.mp4 | 3.3 MB | 9.5 s from the chest press demo, CRF 20, loads only when scrolled into view |
| poster-opening.webp / -portrait / .jpg | 129 / 42 / 166 KB | First frame, shown immediately |
| poster-finale.webp / -portrait | 80 / 22 KB | Last frame, used in the Visit section |
| stills/<chapter>.webp and -portrait | 22 to 107 KB each | One frame per chapter, for the stills fallback and product images |

Desktop film against the source clips: PSNR (Y) 45.3, 47.9 and 49.5 dB for clips 1, 2 and 3 (clip 3 measured on its untouched frames).

## Timeline (`data/showroom.json`)

| Chapter | Master time | Product information shows |
|---|---|---|
| The floor (entrance) | 0 to 7.6 s | Hero copy until about 3.6 s |
| Cable training | 7.6 to 18.0 s | 11.0 to 16.8 s (from 11.0 s: before that the shot is still dissolving and the athlete walks through the text area) |
| Cardio | 18.0 to 25.0 s | 20.9 to 24.3 s (from 20.9 s: before that the treadmill sits where the text goes) |
| Strength (squat) | 25.0 to 35.4 s | 26.2 to 34.8 s |
| Through the floor (pillar) | 35.4 to 38.2 s | Nothing, the frame stays clear |
| Press | 38.2 to 45.5 s | 38.8 to 44.8 s |
| The showroom (finale) | 45.5 to 50.0 s | 46.6 s to the end |

## Rebuilding

Needs FFmpeg and Python 3 with `opencv-python-headless` and `numpy`. Run `npm run media`; it overwrites only its own outputs and keeps the lossless master in `.media-work/` (git-ignored). The build is reproducible: running it again produces byte-identical files.
