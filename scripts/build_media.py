"""Build every web media asset from the original Google Flow clips.

  python3 scripts/build_media.py

Reads media-source/showroom/ (never modified) and data/showroom.json, writes
public/media/showroom/:

  showroom-1280.mp4        landscape master, 1280x720, 24 fps, H.264, no audio
  showroom-portrait.mp4    576x720 (4:5) crop that pans to follow the subject
  poster-opening[-portrait].{webp,jpg}, poster-finale[-portrait].webp
  stills/<chapter>[-portrait].webp   one frame per chapter
  chest-press-detail.mp4 / .webp      optional product clip, not in the master

Encoding is tuned for scrubbing: a keyframe every 8 frames (0.33 s), no scene-cut
keyframes, two B-frames at most, +faststart. Run it again after changing the clips
or the timeline; it overwrites its own outputs only.
"""
import json
import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "media-source", "showroom")
OUT = os.path.join(ROOT, "public", "media", "showroom")
WORK = os.path.join(ROOT, ".media-work")
CFG = json.load(open(os.path.join(ROOT, "data", "showroom.json")))
COLOR = ["-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709"]
SCRUB = "keyint=8:min-keyint=8:scenecut=0:bframes=2:ref=3"


def ff(*args):
    subprocess.run(["ffmpeg", "-v", "error", "-y", *args], check=True)


def x264(crf, extra=()):
    return ["-c:v", "libx264", "-preset", "slow", "-tune", "film", "-crf", str(crf), "-profile:v", "high",
            "-pix_fmt", "yuv420p", "-x264-params", SCRUB, *COLOR, "-an", "-movflags", "+faststart", *extra]


def focus_expr():
    """ffmpeg expression for the portrait crop's left edge over time, eased between keys."""
    keys = CFG["portraitFocus"]["keys"]
    w = CFG["portraitFocus"]["width"]
    expr = str(keys[-1][1])
    for (t0, x0), (t1, x1) in reversed(list(zip(keys, keys[1:]))):
        s = f"((t-{t0})/{t1 - t0})"
        ease = f"({s}*{s}*(3-2*{s}))"
        expr = f"if(lt(t,{t1}),{x0}+({x1 - x0})*{ease},{expr})"
    expr = f"if(lt(t,{keys[0][0]}),{keys[0][1]},{expr})"
    return f"min(max(({expr})-{w // 2},0),iw-{w})"


def focus_at(t):
    """Same curve as focus_expr(), evaluated in Python for single stills."""
    keys = CFG["portraitFocus"]["keys"]
    w = CFG["portraitFocus"]["width"]
    x = keys[-1][1]
    if t <= keys[0][0]:
        x = keys[0][1]
    for (t0, x0), (t1, x1) in zip(keys, keys[1:]):
        if t0 <= t < t1:
            s = (t - t0) / (t1 - t0)
            x = x0 + (x1 - x0) * s * s * (3 - 2 * s)
            break
    return int(min(max(x - w // 2, 0), 1280 - w))


def main():
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(os.path.join(OUT, "stills"), exist_ok=True)
    os.makedirs(WORK, exist_ok=True)

    # 1. clean the ghosting in clip 3 into a near-lossless intermediate
    clips = []
    for c in CFG["clips"]:
        path = os.path.join(SRC, c["file"])
        if c.get("fix") == "pillar-ghost":
            fixed = os.path.join(WORK, "c3_fixed.mp4")
            subprocess.run([sys.executable, os.path.join(ROOT, "scripts", "fix_pillar_ghost.py"), path, fixed], check=True)
            path = fixed
        clips.append((path, c["duration"]))

    # 2. join the three clips with hard cuts (their boundary frames already match)
    inputs, labels = [], []
    for i, (p, d) in enumerate(clips):
        inputs += ["-t", str(d), "-i", p]
        labels.append(f"[{i}:v]scale=1280:720:flags=lanczos,fps=24,setsar=1,format=yuv420p[v{i}]")
    graph = ";".join(labels) + ";" + "".join(f"[v{i}]" for i in range(len(clips))) + f"concat=n={len(clips)}:v=1:a=0[m]"
    master = os.path.join(WORK, "master_lossless.mp4")
    ff(*inputs, "-filter_complex", graph, "-map", "[m]", "-c:v", "libx264", "-preset", "slow", "-crf", "8", "-pix_fmt", "yuv420p", *COLOR, master)

    # 3. web encodes
    ff("-i", master, *x264(23), os.path.join(OUT, "showroom-1280.mp4"))
    ff("-i", master, "-vf", f"crop=576:720:'{focus_expr()}':0", *x264(25), os.path.join(OUT, "showroom-portrait.mp4"))

    # 4. posters and chapter stills (decoded from the master, so they match the video exactly)
    def still(t, name, portrait=False, q=82):
        vf = "scale=1280:720" if not portrait else f"crop=576:720:{focus_at(t)}:0"
        ff("-ss", f"{t:.3f}", "-i", master, "-frames:v", "1", "-vf", vf, "-c:v", "libwebp", "-quality", str(q), os.path.join(OUT, name))

    end = sum(d for _, d in clips) - 0.05
    still(0, "poster-opening.webp", q=86)
    still(0, "poster-opening-portrait.webp", True, q=86)
    ff("-ss", "0", "-i", master, "-frames:v", "1", "-q:v", "3", os.path.join(OUT, "poster-opening.jpg"))
    still(end, "poster-finale.webp", q=86)
    still(end, "poster-finale-portrait.webp", True, q=86)
    for ch in CFG["chapters"]:
        still(min(ch["still"], end), f"stills/{ch['id']}.webp")
        still(min(ch["still"], end), f"stills/{ch['id']}-portrait.webp", True)

    # 5. the standalone chest press clip, as an optional product detail video
    demo = os.path.join(SRC, "chest-press-demo.mp4")
    ff("-ss", "2.2", "-i", demo, "-t", "9.5", "-vf", "scale=1280:720:flags=lanczos,fps=24", *x264(24), os.path.join(OUT, "chest-press-detail.mp4"))
    ff("-ss", "4.0", "-i", demo, "-frames:v", "1", "-vf", "scale=1280:720", "-c:v", "libwebp", "-quality", "82", os.path.join(OUT, "chest-press-detail.webp"))

    for f in sorted(os.listdir(OUT)) + [f"stills/{s}" for s in sorted(os.listdir(os.path.join(OUT, "stills")))]:
        p = os.path.join(OUT, f)
        if os.path.isfile(p):
            print(f"{os.path.getsize(p) / 1024:9.0f} KB  {f}")


if __name__ == "__main__":
    main()
