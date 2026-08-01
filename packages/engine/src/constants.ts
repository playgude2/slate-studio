/**
 * Slate design system — the video half.
 *
 * This mirrors the `@theme` block in `apps/web/src/app/globals.css` by hand.
 * The two are deliberately not imported from one another: this package must
 * stay dependency-free and framework-agnostic, and the video renders inside a
 * headless browser with no CSS pipeline. Change one, change the other.
 */

export const PALETTE = {
  /** Warm off-white paper. */
  canvas: "#FAFAF9",
  canvasAlt: "#FFFFFF",
  /** Faint engineering grid. */
  grid: "#EDEDEA",
  /** Dark navy rather than pure black — softer, less "printed". */
  ink: "#1B2233",
  inkMuted: "#5A6272",
  /** Hairline borders on cards. */
  line: "#E4E4E1",
  /** Doodle accents. */
  accentBlue: "#4A90E2",
  accentYellow: "#F5C542",
  accentGreen: "#5CB874",
  accentViolet: "#8B7FD4",
  /** Reserved for genuine failure states — never used decoratively. */
  accentRed: "#E05A4E",
  /** Marker highlighter, drawn behind the word currently being spoken. */
  highlight: "#FFE27A",
} as const;

/**
 * Accent rotation for sequential nodes — deterministic, index-addressed.
 *
 * Red is deliberately excluded: a node highlighted red reads as an error even
 * when it is just the fourth item in a list.
 */
export const ACCENT_CYCLE = [
  PALETTE.accentBlue,
  PALETTE.accentYellow,
  PALETTE.accentGreen,
  PALETTE.accentViolet,
] as const;

export function accentForIndex(index: number): string {
  return ACCENT_CYCLE[index % ACCENT_CYCLE.length]!;
}

export const GRID = {
  /** Line spacing in px — matches the 32px rhythm in the dashboard. */
  spacing: 32,
  /** Grid line thickness. */
  lineWidth: 1,
} as const;

export const BORDERS = {
  hairline: 1,
  /** Card outline. Thin enough to read as pen, not as a printed rule. */
  standard: 2,
  /** Connection strokes and icon glyphs. */
  heavy: 3,
  radiusSmall: 12,
  radiusLarge: 20,
} as const;

/** Soft elevation, expressed as SVG filter parameters rather than CSS. */
export const SHADOW = {
  dy: 6,
  blur: 14,
  opacity: 0.1,
} as const;

export const TYPOGRAPHY = {
  /**
   * Overridden at runtime by `@remotion/google-fonts` (see
   * `packages/renderer/src/fonts.ts`). These names are the fallback chain only —
   * a bare family name would silently fall back inside headless Chromium.
   */
  display: '"Patrick Hand", "Bradley Hand", "Segoe Print", cursive',
  body: '"Inter", ui-sans-serif, system-ui, -apple-system, sans-serif',
  mono: 'ui-monospace, "SF Mono", Menlo, monospace',
  displayTracking: "0.01em",
} as const;

export const VIDEO = {
  width: 1920,
  height: 1080,
  fps: 30,
  /** Frames a node's ink takes to draw itself on. */
  drawDurationFrames: 18,
  /** Frames a connection stroke takes to travel between two nodes. */
  connectionDrawFrames: 14,
  /** Tail padding after the last spoken word so the outro does not clip. */
  outroFrames: 24,
} as const;

/**
 * Vertical bands the diagram must stay out of, as a fraction of canvas height.
 *
 * The scene headline is drawn large across the top and the caption bar sits at
 * the bottom; both are HTML layers the layout engine knows nothing about. Laying
 * out against the full canvas puts the top of a hub-and-spoke straight through
 * the headline.
 */
export const SAFE_AREA = {
  top: 0.2,
  bottom: 0.17,
} as const;

export const CANVAS_DIMENSIONS = {
  width: VIDEO.width,
  height: VIDEO.height,
} as const;

/** Words per minute assumed when synthesising timings without a real TTS run. */
export const ESTIMATED_WPM = 150;
