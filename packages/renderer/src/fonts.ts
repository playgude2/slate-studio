import { loadFont } from "@remotion/google-fonts/PatrickHand";

/**
 * The display face for the video canvas.
 *
 * A bare `font-family: "Patrick Hand"` string is not enough inside headless
 * Chromium — the font is not installed there, so it silently falls back to a
 * system sans and the MP4 quietly stops matching the site. `loadFont()` injects
 * the @font-face and wraps the load in Remotion's `delayRender`/`continueRender`
 * pair, so no frame is captured before the glyphs are available.
 *
 * Loaded at module scope and imported by `Root.tsx`, so it runs once for both
 * Remotion Studio and the headless renderer.
 */
const patrickHand = loadFont();

/** Resolved family name — pass this to `fontFamily`, not the literal string. */
export const DISPLAY_FONT = patrickHand.fontFamily;

/** Resolves once the webfont is actually usable. Useful in tests. */
export const displayFontReady = patrickHand.waitUntilDone;
