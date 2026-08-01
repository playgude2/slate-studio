import { PALETTE } from "@slate/engine/constants";
import type { CSSProperties } from "react";

export interface HandDrawnPathProps {
  /** SVG path `d` attribute. */
  readonly d: string;
  /** 0 = not started, 1 = fully drawn. */
  readonly progress: number;
  readonly strokeWidth?: number;
  readonly stroke?: string;
  readonly style?: CSSProperties;
}

/**
 * Strokes a path on as if it were being drawn by hand.
 *
 * The trick is `pathLength={1}`: it renormalizes the path's own length to one
 * unit, so a single dash of length 1 with `strokeDashoffset` sliding from 1 to 0
 * reveals the stroke from start to end. Without it every path would need its
 * real length measured in the DOM first, which is not available during a
 * headless frame render.
 */
export function HandDrawnPath({
  d,
  progress,
  strokeWidth = 4,
  stroke = PALETTE.ink,
  style,
}: HandDrawnPathProps) {
  if (progress <= 0) return null;

  return (
    <path
      d={d}
      fill="none"
      stroke={stroke}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      pathLength={1}
      strokeDasharray="1 1"
      strokeDashoffset={1 - Math.min(1, progress)}
      style={style}
      shapeRendering="geometricPrecision"
    />
  );
}
