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
  landscape: "/media/showroom/showroom-1280.mp4",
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

/** Scroll distance in viewport heights for each second of footage. */
export const VH_PER_SECOND = 13;

/** Time the camera reaches a chapter's subject: the start of its hold, or its start. */
export const arrivalTime = (c: Chapter) => (c.hold ? c.hold[0] + 0.4 : c.start + 0.01);
