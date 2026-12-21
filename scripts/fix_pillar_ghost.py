"""Hide the double-exposure ghosting in the squat-to-press pillar reveal.

In 05-06-strength-press-finale.mp4 the scene behind the dark pillar changes from
the squat rack to the press station, and for about half a second (frames 74 to
86, 3.08 s to 3.58 s) the area right of the pillar shows both scenes at once.

This script passes a second, nearer dark column across the frame, right to left,
like the camera sliding behind a closer pillar. Its leading edge enters just
before the ghosting starts; its trailing edge enters just after it ends and
reveals the clean press shot, then slides into the real pillar and disappears.
The panel's colour is sampled from the real pillar in each frame, and its edges
are feathered like an out-of-focus foreground. Flow's visible watermark is kept on top of the panel. Every other frame is untouched.

  python3 scripts/fix_pillar_ghost.py <in.mp4> <out.mp4>

Output is a near-lossless intermediate (x264 CRF 10); the final web encode
happens in scripts/build-media.sh.
"""
import subprocess
import sys

import cv2
import numpy as np

SRC, DST = sys.argv[1], sys.argv[2]
FPS = 24
I_ENTER = 68      # leading edge sits on the right border at this frame
I_TRAIL = 87      # trailing edge sits on the right border at this frame
SPEED = 95.0      # px per frame at 1280 wide, about 6x the real pillar's speed
FEATHER = 36      # px; soft edge reads as defocus and hides motion steps

# measured right edge of the real pillar (px), see the tracking notes in the
# README; frames 73 to 83 are interpolated because the ghost confuses the edge
MEASURED = {
    52: 1254, 53: 1238, 54: 1226, 55: 1206, 56: 1195, 57: 1179, 58: 1154, 59: 1139, 60: 1122,
    61: 1106, 62: 1092, 63: 1073, 64: 1058, 65: 1043, 66: 1028, 67: 1016, 68: 1003, 69: 980,
    70: 965, 71: 948, 72: 931, 84: 762, 85: 747, 86: 734, 87: 718, 88: 706, 89: 693, 90: 680,
    91: 664, 92: 651, 93: 637, 94: 622, 95: 607, 96: 590, 97: 576, 98: 561, 99: 547, 100: 532,
}


def pillar_right(i):
    if i in MEASURED:
        return MEASURED[i]
    if 72 < i < 84:
        return MEASURED[72] + (MEASURED[84] - MEASURED[72]) * (i - 72) / 12
    return None


def composite(frame, i):
    h, w = frame.shape[:2]
    lead = w - SPEED * (i - I_ENTER)          # panel's left edge
    trail = w - SPEED * (i - I_TRAIL)         # panel's right edge
    if lead >= w + FEATHER or trail <= 0:
        return frame
    rp = pillar_right(i)
    if rp is not None and trail < rp - FEATHER:
        return frame                          # panel is fully inside the real pillar now
    # texture: the real pillar's own vertical profile in this frame
    if rp is not None:
        x1 = int(max(8, rp - 70))
        x0 = int(max(0, x1 - 40))
        strip = frame[:, x0:x1].astype(np.float32).mean(axis=1, keepdims=True)
    else:
        strip = np.full((h, 1, 3), 22, np.float32)
    strip = cv2.GaussianBlur(strip, (1, 31), 0)
    panel = np.repeat(strip, w, axis=1)
    # alpha: 1 inside [lead, trail], feathered at both edges
    x = np.arange(w, dtype=np.float32)
    a = np.clip((x - lead) / FEATHER + 0.5, 0, 1) * np.clip((trail - x) / FEATHER + 0.5, 0, 1)
    a = a[None, :, None]
    out = frame.astype(np.float32) * (1 - a) + panel * a
    # put Flow's visible watermark (bottom-right sparkle and label) back on top
    if WATERMARK is not None:
        img, m = WATERMARK
        c = out[h - CORNER[0] :, w - CORNER[1] :]
        out[h - CORNER[0] :, w - CORNER[1] :] = c * (1 - m) + np.maximum(c, img) * m
    return np.clip(out, 0, 255).astype(np.uint8)


CORNER = (170, 200)  # rows, cols of the bottom-right corner that holds the watermark
WATERMARK = None


def learn_watermark(path):
    """The watermark is the only thing that stays bright in that corner in every
    frame, so the per-pixel minimum over the clip isolates it."""
    cap = cv2.VideoCapture(path)
    lo = None
    while True:
        ok, f = cap.read()
        if not ok:
            break
        c = f[-CORNER[0] :, -CORNER[1] :].astype(np.float32)
        lo = c if lo is None else np.minimum(lo, c)
    gray = cv2.cvtColor(lo.astype(np.uint8), cv2.COLOR_BGR2GRAY)
    m = cv2.GaussianBlur((gray > 48).astype(np.float32), (3, 3), 0)[:, :, None]
    return lo, m


def main():
    global WATERMARK
    WATERMARK = learn_watermark(SRC)
    cap = cv2.VideoCapture(SRC)
    w = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    h = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    enc = subprocess.Popen(
        ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{w}x{h}", "-r", str(FPS), "-i", "-",
         "-c:v", "libx264", "-preset", "slow", "-crf", "10", "-pix_fmt", "yuv420p",
         "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", DST],
        stdin=subprocess.PIPE,
    )
    i = 0
    touched = 0
    while True:
        ok, f = cap.read()
        if not ok:
            break
        g = composite(f, i)
        touched += g is not f
        enc.stdin.write(g.tobytes())
        i += 1
    enc.stdin.close()
    enc.wait()
    print(f"{i} frames, {touched} composited")


if __name__ == "__main__":
    main()
