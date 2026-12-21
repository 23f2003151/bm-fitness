"""Build every web media asset from the original Google Flow clips.

  python3 scripts/build_media.py

Reads media-source/showroom/ (never modified) and data/showroom.json, writes
public/media/showroom/:

  showroom-desktop.mp4     desktop film, 1280x720, 24 fps, H.264 CRF 17, no audio
  showroom-desktop.json    frame index for the canvas player (scripts/mp4_index.py)
  showroom-1280.mp4        lighter landscape film (CRF 23) for phones and tablets held sideways
  showroom-portrait.mp4    576x720 (4:5) crop that pans to follow the subject (phones)
  poster-opening[-portrait].{webp,jpg}, poster-finale[-portrait].webp
  stills/<chapter>[-portrait].webp   one frame per chapter
  chest-press-detail.mp4 / .webp      optional product clip, not in the master

One lossy generation: the source clips are decoded, the 27 repaired pillar frames
are laid over clip 3, and the result is kept as a lossless master (x264 qp 0)
that every output is encoded from.

The desktop film has a keyframe every 8 frames (0.33 s) and no B-frames, so decode
order is display order: the canvas player decodes at most 8 frames to show any
frame, and the <video> fallback seeks just as cheaply. Run it again after changing
the clips or the timeline; it overwrites its own outputs only.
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
# desktop: no B-frames so decode order is display order for WebCodecs
DESKTOP = "keyint=8:min-keyint=8:scenecut=0:bframes=0:ref=3"


def ff(*args):
    subprocess.run(["ffmpeg", "-v", "error", "-y", *args], check=True)


def x264(crf, params=SCRUB, extra=()):
    return ["-c:v", "libx264", "-preset", "slow", "-tune", "film", "-crf", str(crf), "-profile:v", "high",
            "-pix_fmt", "yuv420p", "-x264-params", params, *COLOR, "-an", "-movflags", "+faststart", *extra]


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

    # 1. repaint the ghosted frames of clip 3 (lossless PNGs, those frames only)
    clips, patch = [], None
    for c in CFG["clips"]:
        path = os.path.join(SRC, c["file"])
        if c.get("fix") == "pillar-ghost":
            frames = os.path.join(WORK, "c3_frames")
            subprocess.run([sys.executable, os.path.join(ROOT, "scripts", "fix_pillar_ghost.py"), path, frames], check=True)
            patch = (len(clips), frames, json.load(open(os.path.join(frames, "range.json"))))
        clips.append((path, c["duration"]))

    # 2. join the three clips with hard cuts (their boundary frames already match);
    #    every frame outside the patch is the source frame, decoded once
    inputs, labels = [], []
    for i, (p, d) in enumerate(clips):
        inputs += ["-t", str(d), "-i", p]
    for i in range(len(clips)):
        src = f"[{i}:v]"
        if patch and patch[0] == i:
            # deterministic splice: original frames before and after, repaired PNGs between
            k, frames, rng = patch
            a, b = rng["first"], rng["last"]
            inputs += ["-framerate", str(CFG["fps"]), "-start_number", str(a), "-i", os.path.join(frames, "%04d.png")]
            n = len(clips)
            labels.append(f"{src}split=2[c{i}a][c{i}b]")
            labels.append(f"[c{i}a]trim=start_frame=0:end_frame={a},setpts=PTS-STARTPTS,settb=AVTB,setsar=1,format=yuv420p[c{i}0]")
            labels.append(f"[{n}:v]setpts=PTS-STARTPTS,settb=AVTB,setsar=1,format=yuv420p[c{i}1]")
            labels.append(f"[c{i}b]trim=start_frame={b + 1},setpts=PTS-STARTPTS,settb=AVTB,setsar=1,format=yuv420p[c{i}2]")
            labels.append(f"[c{i}0][c{i}1][c{i}2]concat=n=3:v=1:a=0[o{i}]")
            src = f"[o{i}]"
        labels.append(f"{src}settb=AVTB,setsar=1,format=yuv420p[v{i}]")
    graph = ";".join(labels) + ";" + "".join(f"[v{i}]" for i in range(len(clips))) + f"concat=n={len(clips)}:v=1:a=0[m]"
    master = os.path.join(WORK, "master_lossless.mp4")
    ff(*inputs, "-filter_complex", graph, "-map", "[m]", "-c:v", "libx264", "-preset", "veryfast", "-qp", "0", "-pix_fmt", "yuv420p", *COLOR, master)

    # 3. web encodes
    desktop = os.path.join(OUT, "showroom-desktop.mp4")
    ff("-i", master, *x264(17, DESKTOP), desktop)
    subprocess.run([sys.executable, os.path.join(ROOT, "scripts", "mp4_index.py"), desktop, os.path.join(OUT, "showroom-desktop.json")], check=True)
    ff("-i", master, *x264(23), os.path.join(OUT, "showroom-1280.mp4"))
    ff("-i", master, "-vf", f"crop=576:720:'{focus_expr()}':0", *x264(25), os.path.join(OUT, "showroom-portrait.mp4"))

    # 4. posters and chapter stills (decoded from the master, so they match the video exactly)
    def still(t, name, portrait=False, q=88):
        vf = "scale=1280:720" if not portrait else f"crop=576:720:{focus_at(t)}:0"
        ff("-ss", f"{t:.3f}", "-i", master, "-frames:v", "1", "-vf", vf, "-c:v", "libwebp", "-quality", str(q), os.path.join(OUT, name))

    end = sum(d for _, d in clips) - 0.05
    still(0, "poster-opening.webp", q=92)
    still(0, "poster-opening-portrait.webp", True, q=86)
    ff("-ss", "0", "-i", master, "-frames:v", "1", "-q:v", "2", os.path.join(OUT, "poster-opening.jpg"))
    still(end, "poster-finale.webp", q=92)
    still(end, "poster-finale-portrait.webp", True, q=86)
    for ch in CFG["chapters"]:
        still(min(ch["still"], end), f"stills/{ch['id']}.webp")
        still(min(ch["still"], end), f"stills/{ch['id']}-portrait.webp", True)

    # 5. the standalone chest press clip, as an optional product detail video
    demo = os.path.join(SRC, "chest-press-demo.mp4")
    ff("-ss", "2.2", "-i", demo, "-t", "9.5", "-vf", "scale=1280:720:flags=lanczos,fps=24", *x264(20), os.path.join(OUT, "chest-press-detail.mp4"))
    ff("-ss", "4.0", "-i", demo, "-frames:v", "1", "-vf", "scale=1280:720", "-c:v", "libwebp", "-quality", "88", os.path.join(OUT, "chest-press-detail.webp"))

    for f in sorted(os.listdir(OUT)) + [f"stills/{s}" for s in sorted(os.listdir(os.path.join(OUT, "stills")))]:
        p = os.path.join(OUT, f)
        if os.path.isfile(p):
            print(f"{os.path.getsize(p) / 1024:9.0f} KB  {f}")


if __name__ == "__main__":
    main()
