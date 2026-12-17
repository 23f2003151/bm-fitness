#!/usr/bin/env node
// Turn final Higgsfield clips into the frame folders the scroll engine reads.
//
//   npm run frames -- <scene-id> <clip.mp4>[@start-end] [<clip.mp4>[@start-end] ...] [--focus 0.5] [--fps-d 20] [--fps-m 15]
//
// Clips are joined in order. For a station scene pass the travel clip first and
// the demo clip second; the share of time spent in the first clip becomes the
// scene's "travel" value, so product cards appear exactly when the camera stops.
//
// Examples (see ASSET_MANIFEST.md for clip IDs):
//   npm run frames -- s01-entrance V1.mp4@0-1.5
//   npm run frames -- s02-cable V1.mp4@1.5-5 V2.mp4
//   npm run frames -- s06-return V9.mp4
//
// Writes public/sequences/<scene>/d (1600x900 WebP) and /m (720x900 WebP, a 4:5
// crop placed by --focus: 0 = left edge, 1 = right edge), a poster for each, and
// updates data/sequences.json.
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const flags = {};
const clips = [];
let scene;
for (let i = 0; i < args.length; i++) {
  if (args[i].startsWith("--")) flags[args[i].slice(2)] = Number(args[++i]);
  else if (!scene) scene = args[i];
  else clips.push(args[i]);
}
if (!scene || !clips.length) {
  console.error("usage: npm run frames -- <scene-id> <clip.mp4>[@start-end] [...more clips] [--focus 0.5]");
  process.exit(1);
}
const fpsD = flags["fps-d"] ?? 20;
const fpsM = flags["fps-m"] ?? 15;
const focus = Math.min(1, Math.max(0, flags.focus ?? 0.5));

const metaPath = join(root, "data", "sequences.json");
const meta = JSON.parse(readFileSync(metaPath, "utf8"));
const entry = meta.scenes.find((s) => s.id === scene);
if (!entry) {
  console.error(`unknown scene ${scene}; known: ${meta.scenes.map((s) => s.id).join(", ")}`);
  process.exit(1);
}

const probe = (file) =>
  Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]).toString().trim());

// inputs with optional trims
const parts = clips.map((c) => {
  const [file, range] = c.split("@");
  const full = probe(file);
  const [a, b] = range ? range.split("-").map(Number) : [0, full];
  return { file, start: a || 0, end: Math.min(b || full, full) };
});
const durations = parts.map((p) => p.end - p.start);
const total = durations.reduce((x, y) => x + y, 0);

const inputArgs = parts.flatMap((p) => ["-ss", String(p.start), "-to", String(p.end), "-i", p.file]);
const join_ = parts.length > 1 ? `${parts.map((_, i) => `[${i}:v]setsar=1[v${i}]`).join(";")};${parts.map((_, i) => `[v${i}]`).join("")}concat=n=${parts.length}:v=1:a=0[j];[j]` : "[0:v]";

const variants = [
  { key: "d", vf: `fps=${fpsD},scale=1600:900:force_original_aspect_ratio=increase:flags=lanczos,crop=1600:900`, q: 72 },
  { key: "m", vf: `fps=${fpsM},crop=ih*4/5:ih:(iw-ih*4/5)*${focus}:0,scale=720:900:flags=lanczos`, q: 70 },
];

const counts = {};
for (const v of variants) {
  const dir = join(root, "public", "sequences", scene, v.key);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  execFileSync(
    "ffmpeg",
    ["-v", "error", "-y", ...inputArgs, "-filter_complex", `${join_}${v.vf}[out]`, "-map", "[out]", "-an", "-c:v", "libwebp", "-quality", String(v.q), "-compression_level", "4", join(dir, "%04d.webp")],
    { stdio: "inherit" },
  );
  counts[v.key] = readdirSync(dir).filter((f) => f.endsWith(".webp")).length;
  copyFileSync(join(dir, "0001.webp"), join(root, "public", "posters", `${scene}-${v.key}.webp`));
}

entry.frames = counts;
entry.size = { d: [1600, 900], m: [720, 900] };
entry.source = "higgsfield";
if (parts.length > 1) entry.travel = Number((durations[0] / total).toFixed(3));
meta.source = meta.scenes.every((s) => s.source === "higgsfield") ? "higgsfield" : "mixed";
writeFileSync(metaPath, JSON.stringify(meta, null, 2) + "\n");
console.log(`${scene}: ${counts.d} desktop frames, ${counts.m} mobile frames${entry.travel ? `, travel ${entry.travel}` : ""}`);
