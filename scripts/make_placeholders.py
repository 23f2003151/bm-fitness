"""Render previs (greybox) frame sequences for every cinematic scene.

The room, station positions and camera path follow ENVIRONMENT_BIBLE.md, so the
scroll choreography and overlay timing can be built and tested before the
Higgsfield footage exists. Output:

  public/sequences/<scene>/d/0001.webp   desktop, 1600x900
  public/sequences/<scene>/m/0001.webp   mobile, 720x900 (4:5)
  public/posters/<scene>-d.webp, <scene>-m.webp
  data/sequences.json                    frame counts and source per scene

Run: python3 scripts/make_placeholders.py
"""
import json
import math
import os
import sys
from concurrent.futures import ProcessPoolExecutor

import cairocffi as cairo
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "public", "sequences")
POSTERS = os.path.join(ROOT, "public", "posters")

W_ROOM, H_ROOM, D_ROOM = 12.0, 5.0, 36.0

# ------------------------------------------------------------------ geometry
def hexc(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


def box(x0, x1, y0, y1, z0, z1, base="#1a1a1a", tag="machine"):
    """Axis-aligned box as six quads with simple light-from-the-left shading."""
    b = hexc(base)

    def sh(k):
        return tuple(min(1, c * k + 0.012) for c in b)

    v = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0),
         (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
    faces = [
        ((0, 1, 2, 3), sh(1.05)),  # front (z0)
        ((5, 4, 7, 6), sh(0.85)),  # back (z1)
        ((4, 0, 3, 7), sh(1.75)),  # left (x0) faces the glass
        ((1, 5, 6, 2), sh(0.70)),  # right (x1)
        ((3, 2, 6, 7), sh(2.10)),  # top
        ((4, 5, 1, 0), sh(0.50)),  # bottom
    ]
    return [([v[i] for i in f], c, tag) for f, c in faces]


def prism_x(cx, cy, cz, r, x0, x1, base="#151515", n=10):
    """Cylinder along x (plates on a bar)."""
    out = []
    pts = [(cy + r * math.sin(2 * math.pi * k / n), cz + r * math.cos(2 * math.pi * k / n)) for k in range(n)]
    col = hexc(base)
    for k in range(n):
        (y_a, z_a), (y_b, z_b) = pts[k], pts[(k + 1) % n]
        shade = 0.8 + 0.6 * max(0, math.sin(2 * math.pi * (k + 0.5) / n))
        out.append(([(x0, y_a, z_a), (x1, y_a, z_a), (x1, y_b, z_b), (x0, y_b, z_b)],
                    tuple(min(1, c * shade + 0.01) for c in col), "machine"))
    out.append(([(x0, y, z) for y, z in pts], tuple(c * 1.6 for c in col), "machine"))
    out.append(([(x1, y, z) for y, z in reversed(pts)], tuple(c * 0.9 for c in col), "machine"))
    return out


def prism_z(cx, cy, z0, z1, r, base="#151515", n=10):
    out = []
    pts = [(cx + r * math.sin(2 * math.pi * k / n), cy + r * math.cos(2 * math.pi * k / n)) for k in range(n)]
    col = hexc(base)
    for k in range(n):
        (x_a, y_a), (x_b, y_b) = pts[k], pts[(k + 1) % n]
        shade = 0.8 + 0.7 * max(0, -math.sin(2 * math.pi * (k + 0.5) / n))
        out.append(([(x_a, y_a, z0), (x_b, y_b, z0), (x_b, y_b, z1), (x_a, y_a, z1)],
                    tuple(min(1, c * shade + 0.01) for c in col), "machine"))
    out.append(([(x, y, z0) for x, y in pts], tuple(c * 1.4 for c in col), "machine"))
    return out


def quad_glow(pts, color, tag="glow"):
    return [(pts, hexc(color), tag)]


# ------------------------------------------------------------------ stations
def cable_trainer():
    f = []
    for z0 in (7.0, 8.72):
        f += box(1.82, 2.10, 0.0, 2.35, z0, z0 + 0.28)
        # warm LED line on the inner face of each column
        zi = z0 + 0.28 if z0 < 8 else z0
        f += quad_glow([(2.105, 0.25, zi - 0.02), (2.105, 2.1, zi - 0.02), (2.105, 2.1, zi + 0.02), (2.105, 0.25, zi + 0.02)], "#ff7a2e")
    f += box(1.86, 2.06, 2.24, 2.36, 7.0, 9.0)
    f += box(1.60, 2.40, 0.0, 0.06, 6.9, 9.1, "#202020")
    for z in (7.6, 8.4):  # cables and handles
        f += box(2.18, 2.20, 1.05, 2.25, z, z + 0.015, "#0d0d0d")
        f += box(2.14, 2.26, 0.95, 1.06, z - 0.06, z + 0.07, "#0d0d0d")
    return f


def treadmill():
    f = []
    n = 12
    for k in range(n):  # curved slat deck, concave upward
        t0, t1 = k / n, (k + 1) / n
        z0, z1 = 14.0 + 2.0 * t0, 14.0 + 2.0 * t1
        ym = 0.28 + 0.22 * (2 * ((t0 + t1) / 2) - 1) ** 2
        f += box(6.15, 6.85, ym - 0.05, ym, z0, z1 - 0.02, "#1d1d1d")
    for x0 in (6.05, 6.85):
        f += box(x0, x0 + 0.1, 0.0, 0.42, 13.95, 16.05, "#141414")
    for x0 in (6.05, 6.85):
        f += box(x0, x0 + 0.06, 0.4, 1.25, 13.85, 13.95, "#101010")
    f += box(6.05, 6.91, 1.2, 1.28, 13.7, 13.95, "#101010")
    f += box(6.3, 6.66, 1.25, 1.5, 13.75, 13.82, "#0c0c0c")
    return f


def squat_rack():
    f = []
    f += box(1.0, 3.4, 0.0, 0.04, 20.8, 23.2, "#161616")
    for x0 in (1.4, 2.9):
        for z0 in (21.4, 22.5):
            f += box(x0, x0 + 0.08, 0.04, 2.35, z0, z0 + 0.08)
    f += box(1.4, 2.98, 2.27, 2.35, 21.4, 21.48)
    f += box(1.4, 2.98, 2.27, 2.35, 22.5, 22.58)
    f += box(1.4, 1.48, 2.27, 2.35, 21.4, 22.58)
    f += box(2.9, 2.98, 2.27, 2.35, 21.4, 22.58)
    f += box(2.98, 3.04, 1.0, 2.1, 22.0, 22.03, "#ff7a2e", "glow")
    # barbell racked on the front posts, plates either side
    f += prism_x(0, 1.42, 21.55, 0.02, 0.85, 3.55, "#9a9a9a", 8)
    for x0, x1 in ((0.95, 1.12), (3.25, 3.42)):
        f += prism_x(0, 1.42, 21.55, 0.23, x0, x1, "#121212", 14)
    return f


def chest_press():
    f = []
    f += box(7.7, 9.3, 0.0, 0.12, 28.6, 30.4, "#141414")
    f += box(8.2, 8.8, 0.12, 0.55, 29.1, 29.6, "#1a1a1a")
    f += box(8.05, 8.95, 0.55, 0.65, 28.9, 29.65)  # seat
    f += box(8.05, 8.95, 0.65, 1.55, 29.55, 29.7)  # back pad
    f += box(8.3, 8.7, 0.12, 2.05, 29.7, 30.0, "#1e1e1e")  # spine
    for x0 in (7.75, 9.15):
        f += box(x0, x0 + 0.1, 1.9, 2.0, 28.75, 29.9, "#2a2a2a")
        f += box(x0, x0 + 0.1, 1.15, 1.95, 28.75, 28.85, "#2a2a2a")
        f += box(x0 - 0.12, x0 + 0.22, 1.1, 1.18, 28.72, 28.86, "#0e0e0e")
    f += box(8.75, 9.2, 1.35, 1.65, 28.85, 28.9, "#0b0b0b")  # console
    return f


STATIONS = {
    "cable": ((1.95, 8.0), cable_trainer),
    "treadmill": ((6.5, 15.0), treadmill),
    "squat": ((2.2, 22.0), squat_rack),
    "chest": ((8.5, 29.2), chest_press),
}


def mannequin(x, z, facing, phase, alpha):
    """Simple neutral figure used only to time the athlete demos."""
    if alpha <= 0.01:
        return []
    c = "#6c6c6c"
    bob = 0.02 * math.sin(phase * 2 * math.pi)
    f = []
    dx, dz = math.sin(facing), math.cos(facing)
    px, pz = dz, -dx

    def part(w, d, y0, y1, ox=0.0, oz=0.0):
        cx, cz = x + ox * px + oz * dx, z + ox * pz + oz * dz
        return box(cx - w / 2, cx + w / 2, y0 + bob, y1 + bob, cz - d / 2, cz + d / 2, c, "figure")

    f += part(0.13, 0.16, 0.0, 0.86, -0.11)
    f += part(0.13, 0.16, 0.0, 0.86, 0.11)
    f += part(0.38, 0.22, 0.86, 1.42)
    f += part(0.17, 0.2, 1.47, 1.68)
    swing = 0.18 * math.sin(phase * 2 * math.pi)
    f += part(0.09, 0.1, 0.92, 1.4, -0.25, swing)
    f += part(0.09, 0.1, 0.92, 1.4, 0.25, swing)
    return [(p, col, (tag, alpha)) for p, col, tag in f]


# ------------------------------------------------------------------ the room
def outdoor():
    f = []
    f.append(([(-60, -0.25, -20), (0, -0.25, -20), (0, -0.25, 70), (-60, -0.25, 70)], hexc("#a9b59f"), "out"))
    f.append(([(-60, -0.25, -20), (-60, 30, -20), (-60, 30, 70), (-60, -0.25, 70)], hexc("#e7ebe6"), "out"))
    f.append(([(-14, -0.25, -20), (-14, 4.2, -20), (-14, 4.2, 70), (-14, -0.25, 70)], hexc("#c9d1c6"), "out"))
    trees = []
    for k in range(16):
        z = -4 + k * 4.3 + (1.3 if k % 2 else 0)
        xx = -3.5 - (k * 7 % 5) * 0.9
        trees.append((xx, z))
    for xx, z in trees:
        f.append(([(xx, -0.25, z - 0.08), (xx, 2.0, z - 0.08), (xx, 2.0, z + 0.08), (xx, -0.25, z + 0.08)], hexc("#5d5a52"), "out"))
        r = 1.3 + 0.3 * math.sin(z)
        cy = 3.0 + 0.4 * math.cos(z * 1.7)
        pts = [(xx, cy + r * 1.1 * math.sin(a), z + r * math.cos(a)) for a in [2 * math.pi * i / 12 for i in range(12)]]
        f.append((pts, hexc("#7f9877" if int(z) % 2 else "#6f8a69"), "out"))
    f.append(([(-0.6, -0.25, -10), (-0.6, 0.75, -10), (-0.6, 0.75, 60), (-0.6, -0.25, 60)], hexc("#5d775a"), "out"))
    f.append(([(-1.6, 0.75, -10), (-0.6, 0.75, -10), (-0.6, 0.75, 60), (-1.6, 0.75, 60)], hexc("#6f8a6a"), "out"))
    return f


def shell():
    """Room surfaces drawn in a fixed order (the room is convex)."""
    S = []
    S.append(([(0, H_ROOM, 0), (W_ROOM, H_ROOM, 0), (W_ROOM, H_ROOM, D_ROOM), (0, H_ROOM, D_ROOM)], hexc("#eeeeeb"), "ceil"))
    for x in (2.0, 3.6, 5.2, 6.8, 8.4, 10.0):
        S.append(([(x - 0.07, H_ROOM - 0.01, 1.0), (x + 0.07, H_ROOM - 0.01, 1.0), (x + 0.07, H_ROOM - 0.01, 34.5), (x - 0.07, H_ROOM - 0.01, 34.5)], (1, 1, 1), "light"))
    S.append(([(0, 0, 0), (W_ROOM, 0, 0), (W_ROOM, 0, D_ROOM), (0, 0, D_ROOM)], hexc("#c9c9c5"), "floor"))
    S.append(([(W_ROOM, 0, 0), (W_ROOM, H_ROOM, 0), (W_ROOM, H_ROOM, D_ROOM), (W_ROOM, 0, D_ROOM)], hexc("#e6e5e1"), "wall"))
    S.append(([(0, 0, D_ROOM), (W_ROOM, 0, D_ROOM), (W_ROOM, H_ROOM, D_ROOM), (0, H_ROOM, D_ROOM)], hexc("#e2e1dd"), "wall"))
    # back bay with two frosted doors
    S.append(([(4.0, 0, D_ROOM - 0.4), (8.0, 0, D_ROOM - 0.4), (8.0, 3.4, D_ROOM - 0.4), (4.0, 3.4, D_ROOM - 0.4)], hexc("#d8d7d3"), "wall"))
    for x0 in (4.25, 6.1):
        S.append(([(x0, 0, D_ROOM - 0.41), (x0 + 1.65, 0, D_ROOM - 0.41), (x0 + 1.65, 3.15, D_ROOM - 0.41), (x0, 3.15, D_ROOM - 0.41)], hexc("#f7f6f2"), "door"))
    # skirting line where the right wall meets the floor
    S.append(([(W_ROOM - 0.005, 0, 0), (W_ROOM - 0.005, 0.06, 0), (W_ROOM - 0.005, 0.06, D_ROOM), (W_ROOM - 0.005, 0, D_ROOM)], hexc("#d7d6d1"), "wall"))
    # glass wall: frame, sill and mullions (glass itself is transparent)
    S.append(([(0.0, 0, 0), (0.0, 0.12, 0), (0.0, 0.12, D_ROOM), (0.0, 0, D_ROOM)], hexc("#1c1c1c"), "mull"))
    S.append(([(0.0, H_ROOM - 0.18, 0), (0.0, H_ROOM, 0), (0.0, H_ROOM, D_ROOM), (0.0, H_ROOM - 0.18, D_ROOM)], hexc("#1c1c1c"), "mull"))
    z = 0.0
    while z <= D_ROOM + 0.01:
        S.append(([(0.0, 0, z - 0.035), (0.0, H_ROOM, z - 0.035), (0.0, H_ROOM, z + 0.035), (0.0, 0, z + 0.035)], hexc("#1c1c1c"), "mull"))
        z += 2.4
    return S


# ------------------------------------------------------------------ camera
class Cam:
    def __init__(self, x, y, z, yaw, pitch, hfov, w, h):
        self.p = (x, y, z)
        self.cy, self.sy = math.cos(math.radians(yaw)), math.sin(math.radians(yaw))
        self.cp, self.sp = math.cos(math.radians(pitch)), math.sin(math.radians(pitch))
        self.f = (w / 2) / math.tan(math.radians(hfov) / 2)
        self.w, self.h = w, h

    def to_cam(self, v):
        x, y, z = v[0] - self.p[0], v[1] - self.p[1], v[2] - self.p[2]
        xr = x * self.cy - z * self.sy
        zr = x * self.sy + z * self.cy
        yr = y * self.cp - zr * self.sp
        zr2 = y * self.sp + zr * self.cp
        return (xr, yr, zr2)

    def proj(self, c):
        return (self.w / 2 + self.f * c[0] / c[2], self.h / 2 - self.f * c[1] / c[2])


def _clip(poly, dist):
    out = []
    n = len(poly)
    for i in range(n):
        a, b = poly[i], poly[(i + 1) % n]
        da, db = dist(a), dist(b)
        if da >= 0:
            out.append(a)
        if (da >= 0) != (db >= 0):
            t = da / (da - db)
            out.append(tuple(a[k] + t * (b[k] - a[k]) for k in range(3)))
    return out


def clip_near(poly, near=0.05):
    """Clip to a slightly widened view frustum so no projected point gets huge
    (cairo's fixed-point maths overflows on very large coordinates)."""
    k = 1.6  # tan of a ~58 degree half-angle, wider than any lens used here
    for dist in (lambda v: v[2] - near,
                 lambda v: k * v[2] - v[0], lambda v: k * v[2] + v[0],
                 lambda v: k * v[2] - v[1], lambda v: k * v[2] + v[1]):
        if len(poly) < 3:
            return []
        poly = _clip(poly, dist)
    return poly


def render(cam, figures, ctx):
    w, h = cam.w, cam.h
    ctx.set_source_rgb(*hexc("#e7ebe6"))
    ctx.paint()

    def draw(poly, col, alpha=1.0):
        c = clip_near([cam.to_cam(v) for v in poly])
        if len(c) < 3:
            return
        pts = [cam.proj(v) for v in c]
        ctx.move_to(*pts[0])
        for p in pts[1:]:
            ctx.line_to(*p)
        ctx.close_path()
        if alpha < 1:
            ctx.set_source_rgba(*col, alpha)
        else:
            ctx.set_source_rgb(*col)
        ctx.fill()

    def depth(poly):
        cs = [cam.to_cam(v)[2] for v in poly]
        return sum(cs) / len(cs)

    outs = sorted(outdoor(), key=lambda f: -depth(f[0]))
    for p, c, _ in outs:
        draw(p, c)
    # soft daylight haze over the outdoor view
    ctx.set_source_rgba(1, 1, 1, 0.22)
    ctx.paint()

    for p, c, tag in shell():
        if tag == "floor":
            c0 = clip_near([cam.to_cam(v) for v in p])
            if len(c0) < 3:
                continue
            pts = [cam.proj(v) for v in c0]
            ctx.move_to(*pts[0])
            for q in pts[1:]:
                ctx.line_to(*q)
            ctx.close_path()
            g = cairo.LinearGradient(0, h * 0.45, 0, h)
            g.add_color_stop_rgb(0, *hexc("#dcdcd8"))
            g.add_color_stop_rgb(0.5, *hexc("#cbcbc7"))
            g.add_color_stop_rgb(1, *hexc("#bdbdb9"))
            ctx.set_source(g)
            ctx.fill()
            # long reflections of the glass bays on the polished floor
            for zz in [i * 2.4 + 1.2 for i in range(15)]:
                draw([(0.2, 0.001, zz - 0.9), (3.2, 0.001, zz - 0.4), (3.2, 0.001, zz + 0.4), (0.2, 0.001, zz + 0.9)], (1, 1, 1), 0.10)
            continue
        draw(p, c)

    # machines, figures and contact shadows, back to front
    items = []
    for (sx, sz), fn in STATIONS.values():
        items.append(("shadow", [(sx - 1.0, 0.002, sz - 1.3), (sx + 1.0, 0.002, sz - 1.3), (sx + 1.0, 0.002, sz + 1.3), (sx - 1.0, 0.002, sz + 1.3)], 0))
        for p, c, tag in fn():
            items.append((tag, p, c))
    for p, c, tag in figures:
        items.append((tag, p, c))
    shadows = [i for i in items if i[0] == "shadow"]
    for _, p, _ in shadows:
        draw(p, (0, 0, 0), 0.07)
    solids = [i for i in items if i[0] != "shadow"]
    solids.sort(key=lambda i: -depth(i[1]))
    for tag, p, c in solids:
        if isinstance(tag, tuple):
            draw(p, c, tag[1])
        else:
            draw(p, c)

    # gentle vignette
    g = cairo.RadialGradient(w / 2, h / 2, min(w, h) * 0.45, w / 2, h / 2, max(w, h) * 0.8)
    g.add_color_stop_rgba(0, 0, 0, 0, 0)
    g.add_color_stop_rgba(1, 0, 0, 0, 0.16)
    ctx.set_source(g)
    ctx.paint()


# ------------------------------------------------------------------ scenes
def ease(t):
    return t * t * (3 - 2 * t)


def lerp(a, b, t):
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(len(a)))


# (x, y, z, yaw, pitch); travel then a held demo with a slow push-in
SCENES = [
    {"id": "s01-entrance", "frames": 48, "path": [(6.0, 1.6, 0.6, 0, -1), (5.9, 1.6, 2.4, -3, -1)], "travel": 1.0, "fig": None},
    {"id": "s02-cable", "frames": 96, "path": [(5.9, 1.6, 2.4, -3, -1), (5.3, 1.6, 4.9, -60, -3), (5.05, 1.6, 5.35, -61, -3)], "travel": 0.55,
     "fig": ("cable", (2.75, 8.0, math.radians(-90)))},
    {"id": "s03-treadmill", "frames": 96, "path": [(5.05, 1.6, 5.35, -61, -3), (9.6, 1.6, 10.8, -24, -3), (9.4, 1.6, 11.3, -23, -3)], "travel": 0.55,
     "fig": ("treadmill", (6.5, 15.0, math.radians(180)))},
    {"id": "s04-squat", "frames": 96, "path": [(9.4, 1.6, 11.3, -23, -3), (6.1, 1.6, 18.4, -60, -3), (5.85, 1.6, 18.8, -61, -3)], "travel": 0.55,
     "fig": ("squat", (2.2, 21.8, math.radians(-90)))},
    {"id": "s05-chest", "frames": 96, "path": [(5.85, 1.6, 18.8, -61, -3), (11.0, 1.6, 25.0, -22, -2), (10.85, 1.6, 25.5, -22, -2)], "travel": 0.55,
     "fig": ("chest", (8.5, 29.15, math.radians(180)))},
    {"id": "s06-return", "frames": 72, "path": [(10.85, 1.6, 25.5, -22, -2), (6.0, 1.7, 0.9, 0, -1.5)], "travel": 1.0, "fig": None},
]


def cam_at(scene, t):
    path, travel = scene["path"], scene["travel"]
    if len(path) == 2 or t <= travel:
        tt = t / travel if travel > 0 else 1
        return lerp(path[0], path[1], ease(min(1, tt)))
    tt = (t - travel) / (1 - travel)
    return lerp(path[1], path[2], tt)


def render_frame(args):
    scene, i, variant = args
    n = scene["frames"]
    t = i / (n - 1)
    x, y, z, yaw, pitch = cam_at(scene, t)
    if variant == "d":
        w, h, fov = 1600, 900, 69.0
    else:
        w, h, fov = 720, 900, 58.0
    figs = []
    if scene["fig"]:
        _, (fx, fz, facing) = scene["fig"]
        travel = scene["travel"]
        a = 0 if t < travel else min(1, (t - travel) / 0.12)
        figs = mannequin(fx, fz, facing, (t - travel) * 2.2, a * 0.92)
    surf = cairo.ImageSurface(cairo.FORMAT_RGB24, w, h)
    ctx = cairo.Context(surf)
    ctx.set_antialias(cairo.ANTIALIAS_GOOD)
    render(Cam(x, y, z, yaw, pitch, fov, w, h), figs, ctx)
    buf = surf.get_data()
    img = Image.frombuffer("RGB", (w, h), bytes(buf), "raw", "BGRX", 0, 1)
    d = os.path.join(OUT, scene["id"], variant)
    img.save(os.path.join(d, f"{i + 1:04d}.webp"), "WEBP", quality=74, method=4)
    if i == 0:
        img.save(os.path.join(POSTERS, f"{scene['id']}-{variant}.webp"), "WEBP", quality=80)
    return i


PRODUCTS = {
    # key: (centre x, centre y, centre z, orbit radius, camera height)
    "cable": (1.95, 1.2, 8.0, 6.2, 1.9),
    "treadmill": (6.5, 0.6, 15.0, 5.0, 1.9),
    "squat": (2.2, 1.2, 22.0, 6.6, 2.0),
    "chest": (8.5, 1.05, 29.3, 5.6, 1.9),
}
TURN_FRAMES = 48


def render_product(args):
    key, i = args
    cx, cy, cz, r, hy = PRODUCTS[key]
    a = math.radians(-60 + 360 * i / TURN_FRAMES)
    x, z = cx + r * math.sin(a), cz + r * math.cos(a)
    yaw = math.degrees(a) + 180
    pitch = -math.degrees(math.atan2(hy - cy, r))
    w = h = 1000
    cam = Cam(x, hy, z, yaw, pitch, 42, w, h)
    surf = cairo.ImageSurface(cairo.FORMAT_RGB24, w, h)
    ctx = cairo.Context(surf)
    g = cairo.RadialGradient(w / 2, h * 0.42, 40, w / 2, h * 0.5, w * 0.75)
    g.add_color_stop_rgb(0, *hexc("#fbfbfa"))
    g.add_color_stop_rgb(1, *hexc("#ecebe7"))
    ctx.set_source(g)
    ctx.paint()

    def draw(poly, col, alpha=1.0):
        c = clip_near([cam.to_cam(v) for v in poly])
        if len(c) < 3:
            return
        pts = [cam.proj(v) for v in c]
        ctx.move_to(*pts[0])
        for p in pts[1:]:
            ctx.line_to(*p)
        ctx.close_path()
        ctx.set_source_rgba(*col, alpha)
        ctx.fill()

    for k, (rad, al) in enumerate(((1.7, 0.035), (1.35, 0.045), (1.0, 0.06), (0.7, 0.07))):
        draw([(cx + rad * math.cos(t), 0.0, cz + rad * 1.15 * math.sin(t)) for t in [2 * math.pi * j / 40 for j in range(40)]], (0, 0, 0), al)
    faces = STATIONS[key][1]()
    faces.sort(key=lambda f: -sum(cam.to_cam(v)[2] for v in f[0]) / len(f[0]))
    for p, c, _ in faces:
        draw(p, c)
    buf = surf.get_data()
    img = Image.frombuffer("RGB", (w, h), bytes(buf), "raw", "BGRX", 0, 1)
    d = os.path.join(ROOT, "public", "turntables", key)
    img.save(os.path.join(d, f"{i + 1:04d}.webp"), "WEBP", quality=78, method=4)
    return i


def station_stills():
    """The frame where the camera arrives at each station, for the collection."""
    d = os.path.join(ROOT, "public", "images", "stations")
    os.makedirs(d, exist_ok=True)
    for s in SCENES:
        if not s["fig"]:
            continue
        for v, n in (("d", s["frames"]), ("m", max(24, int(s["frames"] * 0.75)))):
            idx = round(s["travel"] * (n - 1)) + 1
            src = os.path.join(OUT, s["id"], v, f"{idx:04d}.webp")
            Image.open(src).save(os.path.join(d, f"{s['fig'][0]}-{v}.webp"), "WEBP", quality=80)


def main():
    if sys.argv[1:] == ["--products"]:
        jobs = []
        for key in PRODUCTS:
            os.makedirs(os.path.join(ROOT, "public", "turntables", key), exist_ok=True)
            jobs += [(key, i) for i in range(TURN_FRAMES)]
        with ProcessPoolExecutor(max_workers=2) as ex:
            list(ex.map(render_product, jobs, chunksize=6))
        station_stills()
        print("turntable frames:", len(jobs))
        return
    only = sys.argv[1:] or None
    os.makedirs(POSTERS, exist_ok=True)
    jobs = []
    for s in SCENES:
        if only and s["id"] not in only:
            continue
        for v in ("d", "m"):
            os.makedirs(os.path.join(OUT, s["id"], v), exist_ok=True)
            for i in range(s["frames"] if v == "d" else max(24, int(s["frames"] * 0.75))):
                jobs.append(({**s, "frames": s["frames"] if v == "d" else max(24, int(s["frames"] * 0.75))}, i, v))
    with ProcessPoolExecutor(max_workers=2) as ex:
        for _ in ex.map(render_frame, jobs, chunksize=8):
            pass
    meta = {
        "source": "previs",
        "scenes": [
            {"id": s["id"], "frames": {"d": s["frames"], "m": max(24, int(s["frames"] * 0.75))}, "ext": "webp",
             "size": {"d": [1600, 900], "m": [720, 900]}}
            for s in SCENES
        ],
    }
    os.makedirs(os.path.join(ROOT, "data"), exist_ok=True)
    with open(os.path.join(ROOT, "data", "sequences.json"), "w") as fh:
        json.dump(meta, fh, indent=2)
    print("frames:", len(jobs))


if __name__ == "__main__":
    main()
