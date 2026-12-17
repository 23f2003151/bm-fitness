// Product content. Copy is draft marketing copy for BM Fitness to review.
// `highlights` are qualitative and safe to publish. `sampleSpecs` are
// illustrative placeholders and are always shown with a "Sample data" label
// until real specifications are supplied.

export type StationKey = "cable" | "treadmill" | "squat" | "chest";

export type Product = {
  slug: string;
  station: StationKey;
  index: string;
  name: string;
  category: string;
  short: string;
  description: string;
  highlights: { label: string; value: string }[];
  sampleSpecs: { label: string; value: string }[];
  tags: string[];
};

export const products: Product[] = [
  {
    slug: "ai-cable-trainer",
    station: "cable",
    index: "01",
    name: "AI Cable Trainer",
    category: "Functional strength",
    short: "Twin pulleys, one quiet tower. Adjustable resistance in a footprint that sits flush against the glass.",
    description:
      "Two independent pulleys run the full height of a single tower. Set the height, set the load, and train pushes, pulls and rotations without moving to another machine.",
    highlights: [
      { label: "Resistance", value: "Adjustable" },
      { label: "Movement", value: "Precision guided" },
      { label: "Footprint", value: "Compact" },
    ],
    sampleSpecs: [
      { label: "Pulley positions", value: "24" },
      { label: "Weight stacks", value: "2 × 90 kg" },
      { label: "Footprint", value: "1.6 × 1.1 m" },
    ],
    tags: ["Push", "Pull", "Rotate"],
  },
  {
    slug: "performance-runner",
    station: "treadmill",
    index: "02",
    name: "Performance Runner",
    category: "Conditioning",
    short: "A curved running deck that moves at the speed of your stride. Lean in to go faster, ease off to slow down.",
    description:
      "The curve does the work a console usually does. Step forward and the slatted deck picks up pace; settle back and it slows. The frame is built like a machine, not furniture.",
    highlights: [
      { label: "Surface", value: "Curved slat deck" },
      { label: "Drive", value: "Movement-driven" },
      { label: "Frame", value: "Industrial steel" },
    ],
    sampleSpecs: [
      { label: "Deck length", value: "1.9 m" },
      { label: "Slats", value: "56" },
      { label: "Footprint", value: "2.0 × 0.9 m" },
    ],
    tags: ["Sprint", "Intervals", "Steady state"],
  },
  {
    slug: "smart-squat-rack",
    station: "squat",
    index: "03",
    name: "Smart Squat Rack",
    category: "Strength",
    short: "A rigid four-post frame on its own platform, with hooks and safeties that move with you.",
    description:
      "Four uprights, one platform, no wobble. J-hooks and safeties adjust along the posts so every lift, from the back squat to the overhead press, starts at the right height.",
    highlights: [
      { label: "Construction", value: "Heavy-duty steel" },
      { label: "Configuration", value: "Adjustable" },
      { label: "Training", value: "Squat · Press · Pull" },
    ],
    sampleSpecs: [
      { label: "Uprights", value: "75 × 75 mm" },
      { label: "Hole spacing", value: "50 mm" },
      { label: "Rated load", value: "450 kg" },
    ],
    tags: ["Squat", "Press", "Pull-up"],
  },
  {
    slug: "precision-chest-press",
    station: "chest",
    index: "04",
    name: "Precision Chest Press",
    category: "Upper body",
    short: "Independent arms that converge as you press, on a seat that holds you still.",
    description:
      "Each arm moves on its own and draws toward the midline as you extend, following the natural path of the chest. The seat and back pad keep the rest of the body quiet, so the effort lands where it should.",
    highlights: [
      { label: "Arms", value: "Independent, converging" },
      { label: "Loading", value: "Plate-loaded" },
      { label: "Seat", value: "Adjustable" },
    ],
    sampleSpecs: [
      { label: "Seat positions", value: "7" },
      { label: "Arm travel", value: "62 cm" },
      { label: "Plate horns", value: "2 × 50 mm" },
    ],
    tags: ["Press", "Unilateral", "Seated"],
  },
];

export const productBySlug = (slug: string) => products.find((p) => p.slug === slug);
export const productByStation = (station: StationKey) => products.find((p) => p.station === station)!;
