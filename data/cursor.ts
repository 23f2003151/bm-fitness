// "Champagne Flow": the decorative cursor trail. Every visual and timing
// parameter lives here so it can be tuned without touching the drawing code.
// The native mouse pointer is always kept; this only draws a ribbon of light
// behind it on desktops (fine pointer with hover) when motion is not reduced.

export const CURSOR = {
  /**
   * Master switch. Set to false, or set NEXT_PUBLIC_PREMIUM_CURSOR=off in the
   * environment, to remove the trail. Nothing else on the site depends on it.
   */
  enabled: process.env.NEXT_PUBLIC_PREMIUM_CURSOR !== "off",

  colors: {
    /** fine luminous core */
    core: "#FFF4DC",
    /** soft glow around the core */
    glow: "#DFC08C",
    /** outer edge; the muted gold gives the trail definition over bright footage */
    edge: "#A17E44",
  },

  /** How long each point of the trail lives (ms): slow movement uses min, fast movement max. */
  lifetime: { min: 230, max: 460 },
  /** Pointer speed (px per ms) at which the trail reaches its longest lifetime. */
  speedForMaxLife: 2.4,
  /** Longest the trail may be, in CSS pixels, however fast the pointer moves. */
  maxLength: 520,

  /** Widths at the head of the trail, in CSS pixels; everything tapers to nothing at the tail. */
  coreWidth: 2.1,
  glowWidth: 14,
  edgeWidth: 30,
  /** Opacity of each layer at the head. */
  coreAlpha: 1,
  glowAlpha: 0.26,
  edgeAlpha: 0.09,
  /** Opacity left at the far end of the trail, as a share of the head's. */
  tailAlpha: 0.08,
  /** Taper exponent: 1 is linear, higher thins the trail sooner. */
  taper: 1.1,

  /** Two fine translucent strands that drift away from the core toward the tail. */
  strands: { count: 2, width: 0.8, alpha: 0.5, spread: 9, wave: 0.9 },

  /** Over links and buttons the trail is a little brighter and fuller. */
  hoverBoost: 0.4,

  /** A small ring on click. */
  ripple: { enabled: true, duration: 520, from: 3, to: 17, width: 1, alpha: 0.5 },

  /** Points kept in the trail buffer. */
  maxPoints: 48,
  /**
   * Smoothing. The trail is drawn as curves through points at least this far
   * apart (CSS px); a move shorter than this slides the newest point instead of
   * adding one. Raise it (4 to 8) for a rounder, calmer line, lower it to follow
   * every small movement of the hand.
   */
  minSpacing: 1.5,
  /** Highest device pixel ratio the canvas is drawn at. */
  dprCap: 2,
  /** The trail pauses for this long after a key is pressed in a form field. */
  typingPauseMs: 1200,
};

export type CursorConfig = typeof CURSOR;
