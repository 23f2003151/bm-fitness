// Cinematic timing configuration. The numbers live in showroom.json so the media
// build script and the site read the same timeline.
import showroom from "./showroom.json";

export type Chapter = {
  id: string;
  label: string;
  start: number;
  end: number;
  /** When the machine is held in frame and its information may show. */
  hold?: [number, number];
  /** Time of the representative still used for fallbacks and product images. */
  still: number;
  product?: string;
  /** Side with negative space in the landscape frame. */
  side?: "left" | "right";
};

export const chapters = showroom.chapters as Chapter[];
export const DURATION = chapters[chapters.length - 1].end;
export const FPS = showroom.fps;

export const MEDIA = {
  /** Desktop film for the canvas player, and the <video> fallback. */
  desktop: "/media/showroom/showroom-desktop.mp4",
  desktopIndex: "/media/showroom/showroom-desktop.json",
  /** Lighter landscape film for phones and tablets held sideways. */
  landscapeLight: "/media/showroom/showroom-1280.mp4",
  portrait: "/media/showroom/showroom-portrait.mp4",
  poster: { landscape: "/media/showroom/poster-opening.webp", portrait: "/media/showroom/poster-opening-portrait.webp" },
  finale: { landscape: "/media/showroom/poster-finale.webp", portrait: "/media/showroom/poster-finale-portrait.webp" },
  still: (id: string, portrait = false) => `/media/showroom/stills/${id}${portrait ? "-portrait" : ""}.webp`,
  chestPressDetail: { video: "/media/showroom/chest-press-detail.mp4", poster: "/media/showroom/chest-press-detail.webp" },
};

/** Index of the chapter playing at time t. */
export function chapterAt(t: number): number {
  for (let i = chapters.length - 1; i >= 0; i--) if (t >= chapters[i].start) return i;
  return 0;
}

// ------------------------------------------------------------------ scroll pacing
//
// Scroll does not map to film time linearly. While a machine is held in frame and
// its copy is on screen, the camera moves at HOLD_PACE of its travelling speed per
// pixel scrolled, so there is time to read and look; between machines it moves at
// full speed. The change is eased over RAMP seconds so the camera never lurches.

/** Viewport heights of scroll per second of travelling footage. */
export const VH_PER_SECOND = 10.5;
const HOLD_PACE = 0.68;
const RAMP = 0.7;
const STEP = 0.02;

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Scroll weight per film second at time t: 1 travelling, 1 / HOLD_PACE held. */
function weight(t: number) {
  let hold = 0;
  for (const c of chapters) {
    if (!c.hold) continue;
    const [a, b] = c.hold;
    hold = Math.max(hold, Math.min(smoothstep(a - RAMP, a, t), 1 - smoothstep(b, b + RAMP, t)));
  }
  return 1 + (1 / HOLD_PACE - 1) * hold;
}

/** cum[i]: weighted seconds from 0 to i * STEP. */
const cum = (() => {
  const n = Math.ceil(DURATION / STEP);
  const out = new Float64Array(n + 1);
  for (let i = 1; i <= n; i++) out[i] = out[i - 1] + STEP * weight((i - 0.5) * STEP);
  return out;
})();
const TOTAL = cum[cum.length - 1];

/** Total scroll length of the film, in viewport heights. */
export const SCROLL_VH = Math.round(TOTAL * VH_PER_SECOND);

/** Film time for a scroll progress 0..1 through the pinned section. */
export function timeAt(progress: number): number {
  const target = Math.min(1, Math.max(0, progress)) * TOTAL;
  let lo = 0,
    hi = cum.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] < target) lo = mid;
    else hi = mid;
  }
  const span = cum[hi] - cum[lo] || 1;
  return Math.min(DURATION, (lo + (target - cum[lo]) / span) * STEP);
}

/** Scroll progress 0..1 at which the film reaches time t. */
export function progressAt(t: number): number {
  const x = Math.min(DURATION, Math.max(0, t)) / STEP;
  const i = Math.min(cum.length - 2, Math.floor(x));
  return (cum[i] + (cum[i + 1] - cum[i]) * (x - i)) / TOTAL;
}

/** Time the camera reaches a chapter's subject: just inside its hold, or its start. */
export const arrivalTime = (c: Chapter) => (c.hold ? c.hold[0] + 0.35 : c.start + 0.01);
