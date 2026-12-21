// Product content. Names come from the BM Fitness brief. Descriptions only say
// what the showroom footage shows; there are no specifications, prices or
// feature claims because none have been verified yet.

export type Product = {
  slug: string;
  /** Chapter of the showroom film where it appears. */
  chapter: "cable" | "cardio" | "squat" | "press";
  index: string;
  name: string;
  category: string;
  short: string;
  description: string;
  /** Plain facts visible in the footage. */
  highlights: { label: string; value: string }[];
  /** Optional product detail clip. */
  detail?: { video: string; poster: string };
};

export const products: Product[] = [
  {
    slug: "ai-cable-trainer",
    chapter: "cable",
    index: "01",
    name: "AI Cable Trainer",
    category: "Cable training",
    short: "A twin-column cable station by the glass, built for standing pulls, rows and presses.",
    description:
      "Two weight-stack columns with adjustable pulleys, standing on its own at the edge of the floor. In the showroom film it is used for a standing cable pull.",
    highlights: [
      { label: "Station", value: "Twin column" },
      { label: "Load", value: "Weight stacks" },
      { label: "Use", value: "Pull · Row · Press" },
    ],
  },
  {
    slug: "performance-runner",
    chapter: "cardio",
    index: "02",
    name: "Performance Runner",
    category: "Cardio",
    short: "A treadmill set along the window line, with the whole floor in view as you run.",
    description:
      "The cardio station sits beside the floor-to-ceiling glass. In the showroom film it is used for a steady run.",
    highlights: [
      { label: "Station", value: "Treadmill" },
      { label: "Placement", value: "Window line" },
      { label: "Use", value: "Walk · Run" },
    ],
  },
  {
    slug: "smart-squat-rack",
    chapter: "squat",
    index: "03",
    name: "Smart Squat Rack",
    category: "Strength",
    short: "A steel rack with its own plate storage, in front of the timber wall.",
    description:
      "An open rack with uprights, hooks and plate storage built in. In the showroom film it is used for barbell squats.",
    highlights: [
      { label: "Station", value: "Rack" },
      { label: "Storage", value: "Plates on frame" },
      { label: "Use", value: "Squat · Press" },
    ],
  },
  {
    slug: "precision-chest-press",
    chapter: "press",
    index: "04",
    name: "Precision Chest Press",
    category: "Seated press",
    short: "A seated, weight-stack press station for controlled upper-body pressing.",
    description:
      "A seated press with a supported back pad and its own weight stack. In the showroom film it is used for seated presses.",
    highlights: [
      { label: "Station", value: "Seated press" },
      { label: "Load", value: "Weight stack" },
      { label: "Use", value: "Upper body" },
    ],
    detail: { video: "/media/showroom/chest-press-detail.mp4", poster: "/media/showroom/chest-press-detail.webp" },
  },
];

export const productBySlug = (slug: string) => products.find((p) => p.slug === slug);
export const productByChapter = (id: string) => products.find((p) => p.chapter === id);
export const stillFor = (p: Product, portrait = false) => `/media/showroom/stills/${p.chapter}${portrait ? "-portrait" : ""}.webp`;
