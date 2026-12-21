// Pointer-driven motion: text that leans toward the mouse, product pictures that
// float, buttons that are drawn to the pointer, and the slow drift of the film's
// overlay copy. Every distance, angle and spring lives here so the motion can be
// tuned without touching lib/pointerMotion.ts.
//
// Springs: stiffness pulls an element toward where it should be, damping slows
// it down. Higher stiffness is quicker; damping close to 2 × √stiffness settles
// without overshoot, a little less gives a soft, natural overshoot.

export const MOTION = {
  /**
   * Master switch. Set to false, or set NEXT_PUBLIC_POINTER_MOTION=off in the
   * environment, to remove all of these effects. ?magnetic=off turns them off for
   * one visit. The cursor trail is separate (data/cursor.ts).
   */
  enabled: process.env.NEXT_PUBLIC_POINTER_MOTION !== "off",

  /**
   * Headlines and selected copy (data-magnetic="text"). The element leans toward
   * the pointer while the pointer is over it or within `radius` of it, and eases
   * back when the pointer moves away. A data-strength attribute on the element
   * sets its own maximum distance in px.
   */
  text: {
    /** Default maximum distance (px) when an element sets no data-strength. */
    strength: 8,
    /** Vertical movement as a share of horizontal, so lines of type never crowd each other. */
    vertical: 0.55,
    /** How far from its edges (px) the pointer starts to pull. */
    radius: 170,
    stiffness: 120,
    damping: 18,
  },

  /**
   * The film's overlay copy (.depth) drifts slightly against the pointer, so it
   * reads as a layer in front of the footage. Distances at the edge of the screen.
   */
  depth: { x: 7, y: 4, stiffness: 50, damping: 13 },

  /** Call-to-action buttons (data-magnetic="button"). The clickable area itself never moves. */
  button: {
    /** How far the pill moves toward the pointer (px). */
    pill: 4,
    /** How far the label and arrow move (px); more than the pill, so they read as a layer above it. */
    content: 7,
    /** How far from its edges (px) the pointer starts to pull. */
    radius: 70,
    stiffness: 210,
    damping: 21,
  },

  /**
   * Product pictures (data-float). "frame" pictures move, tilt and lift as a whole
   * with the picture inside drifting the other way; "pan" pictures (full-width
   * ones) keep their frame still and only the picture inside drifts.
   */
  image: {
    /** Frame movement toward the pointer (px). */
    move: 6,
    /** Largest tilt (degrees). */
    tilt: 2,
    /** Scale while the pointer is over the picture. */
    scale: 1.018,
    /** Perspective of the tilt (px): lower is more dramatic. */
    perspective: 1600,
    /** Picture inside the frame: drift the other way (px), and scale to keep its edges covered. */
    inner: 5,
    innerScale: 1.02,
    /** Full-width "pan" pictures: drift (px) and scale. */
    pan: 10,
    panScale: 1.022,
    /** How far from its edges (px) the pointer starts to have an effect. */
    radius: 40,
    stiffness: 95,
    damping: 17,
  },

  /** Below this (px, or degrees) an element counts as at rest and its inline style is cleared. */
  rest: 0.02,
};

export type MotionConfig = typeof MOTION;
