import { GRID, PALETTE } from "@slate/engine/constants";
import { AbsoluteFill } from "remotion";

/**
 * The paper base layer: a faint engineering grid on warm off-white.
 *
 * Drawn as two tiled CSS gradients rather than SVG lines — at 1920x1080 with
 * 32px spacing that would be ~90 elements re-rasterised on every frame of the
 * video, for something the compositor paints in a single pass.
 */
export function GridBackground() {
  return (
    <AbsoluteFill
      style={{
        backgroundColor: PALETTE.canvas,
        backgroundImage:
          `linear-gradient(to right, ${PALETTE.grid} ${GRID.lineWidth}px, transparent ${GRID.lineWidth}px), ` +
          `linear-gradient(to bottom, ${PALETTE.grid} ${GRID.lineWidth}px, transparent ${GRID.lineWidth}px)`,
        backgroundSize: `${GRID.spacing}px ${GRID.spacing}px`,
        backgroundPosition: "0 0",
      }}
    />
  );
}
