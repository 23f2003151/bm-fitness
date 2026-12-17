import sequences from "./sequences.json";
import type { StationKey } from "./products";

export type SceneConfig = {
  id: string;
  label: string;
  /** Share of the pinned scroll this scene takes, in viewport heights. */
  weight: number;
  /** Fraction of the scene spent travelling before the station is reached. */
  travel: number;
  kind: "hero" | "station" | "finale";
  station?: StationKey;
  /** Which side the product card sits on, so it never covers the athlete. */
  card?: "left" | "right";
};

export type SequenceMeta = {
  id: string;
  frames: { d: number; m: number };
  ext: string;
  size: { d: number[]; m: number[] };
  source?: string;
  travel?: number;
};

export const scenes: SceneConfig[] = [
  { id: "s01-entrance", label: "Entrance", weight: 1.4, travel: 1, kind: "hero" },
  { id: "s02-cable", label: "Cable trainer", weight: 2.4, travel: 0.55, kind: "station", station: "cable", card: "left" },
  { id: "s03-treadmill", label: "Performance runner", weight: 2.2, travel: 0.55, kind: "station", station: "treadmill", card: "right" },
  { id: "s04-squat", label: "Squat rack", weight: 2.2, travel: 0.55, kind: "station", station: "squat", card: "left" },
  { id: "s05-chest", label: "Chest press", weight: 2.2, travel: 0.55, kind: "station", station: "chest", card: "right" },
  { id: "s06-return", label: "The floor", weight: 1.6, travel: 1, kind: "finale" },
];

const metaById = new Map((sequences.scenes as SequenceMeta[]).map((s) => [s.id, s]));

export const sequenceSource = sequences.source as "previs" | "mixed" | "higgsfield";

export function sceneMeta(id: string): SequenceMeta {
  const m = metaById.get(id);
  if (!m) throw new Error(`No frame sequence for scene ${id}`);
  return m;
}

/** Travel fraction measured from the real footage wins over the default. */
export const sceneTravel = (s: SceneConfig) => sceneMeta(s.id).travel ?? s.travel;

export const totalWeight = scenes.reduce((a, s) => a + s.weight, 0);

/** Scroll progress (0..1) where each scene starts, plus 1 at the end. */
export const sceneStarts = (() => {
  const out: number[] = [];
  let acc = 0;
  for (const s of scenes) {
    out.push(acc / totalWeight);
    acc += s.weight;
  }
  out.push(1);
  return out;
})();

/** Map overall progress to a scene index and its local 0..1 progress. */
export function locate(progress: number): { index: number; local: number } {
  const p = Math.min(1, Math.max(0, progress));
  for (let i = 0; i < scenes.length; i++) {
    const a = sceneStarts[i];
    const b = sceneStarts[i + 1];
    if (p < b || i === scenes.length - 1) return { index: i, local: b > a ? (p - a) / (b - a) : 0 };
  }
  return { index: scenes.length - 1, local: 1 };
}
