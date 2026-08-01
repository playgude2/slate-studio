import {
  BORDERS,
  PALETTE,
  TYPOGRAPHY,
  VIDEO,
  type ComputedLayoutConnection,
} from "@slate/engine";
import { interpolate } from "remotion";

import { HandDrawnPath } from "./HandDrawnPath";

export interface ConnectionProps {
  readonly connection: ComputedLayoutConnection;
  /** Frame at which this edge begins drawing. */
  readonly startFrame: number;
  readonly frame: number;
}

interface Quadratic {
  readonly x1: number;
  readonly y1: number;
  readonly cx: number;
  readonly cy: number;
  readonly x2: number;
  readonly y2: number;
}

/**
 * Recovers the control points from the engine's `M x y Q cx cy x2 y2` output.
 *
 * The renderer needs the end tangent to orient the arrowhead, and the curve
 * midpoint to place the edge label. Reading them back from the path string keeps
 * the engine's output the single source of truth instead of recomputing the
 * geometry here and risking a drift between the two.
 */
function parseQuadratic(pathD: string): Quadratic | null {
  const numbers = pathD.match(/-?\d+(?:\.\d+)?/g)?.map(Number);
  if (!numbers || numbers.length < 6) return null;
  const [x1, y1, cx, cy, x2, y2] = numbers as [
    number, number, number, number, number, number,
  ];
  return { x1, y1, cx, cy, x2, y2 };
}

/** Point on a quadratic Bézier at t. */
function pointAt(q: Quadratic, t: number): { x: number; y: number } {
  const mt = 1 - t;
  return {
    x: mt * mt * q.x1 + 2 * mt * t * q.cx + t * t * q.x2,
    y: mt * mt * q.y1 + 2 * mt * t * q.cy + t * t * q.y2,
  };
}

export function Connection({ connection, startFrame, frame }: ConnectionProps) {
  const local = frame - startFrame;
  if (local < 0) return null;

  const duration = VIDEO.connectionDrawFrames;
  const progress = interpolate(local, [0, duration], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const quad = parseQuadratic(connection.pathD);

  // Arrowhead and label only appear once the line has actually arrived.
  const tipProgress = interpolate(local, [duration * 0.85, duration * 1.15], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  let arrowhead: string | null = null;
  let labelPoint: { x: number; y: number } | null = null;

  if (quad) {
    // Tangent at t=1 on a quadratic points away from the control point.
    const dx = quad.x2 - quad.cx;
    const dy = quad.y2 - quad.cy;
    const length = Math.hypot(dx, dy) || 1;
    const ux = dx / length;
    const uy = dy / length;
    const size = 30;
    const spread = 0.42;

    const leftX = quad.x2 - size * (ux * Math.cos(spread) - uy * Math.sin(spread));
    const leftY = quad.y2 - size * (uy * Math.cos(spread) + ux * Math.sin(spread));
    const rightX = quad.x2 - size * (ux * Math.cos(-spread) - uy * Math.sin(-spread));
    const rightY = quad.y2 - size * (uy * Math.cos(-spread) + ux * Math.sin(-spread));

    arrowhead = `M ${leftX.toFixed(1)} ${leftY.toFixed(1)} L ${quad.x2} ${quad.y2} L ${rightX.toFixed(1)} ${rightY.toFixed(1)}`;
    labelPoint = pointAt(quad, 0.5);
  }

  const labelWidth = (connection.label?.length ?? 0) * 12 + 24;

  // Heavier and darker than a UI rule: on a 1920px canvas a 3px grey line
  // disappears, and the reference style draws these as confident marker strokes.
  const STROKE = BORDERS.heavy * 2.5;

  return (
    <g>
      <HandDrawnPath
        d={connection.pathD}
        progress={progress}
        strokeWidth={STROKE}
        stroke={PALETTE.ink}
      />

      {arrowhead && tipProgress > 0 ? (
        <path
          d={arrowhead}
          fill="none"
          stroke={PALETTE.ink}
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={tipProgress}
        />
      ) : null}

      {connection.label && labelPoint && tipProgress > 0 ? (
        <g opacity={tipProgress}>
          <rect
            x={labelPoint.x - labelWidth / 2}
            y={labelPoint.y - 18}
            width={labelWidth}
            height={36}
            rx={999}
            fill={PALETTE.canvasAlt}
            stroke={PALETTE.line}
            strokeWidth={BORDERS.hairline}
          />
          <text
            x={labelPoint.x}
            y={labelPoint.y + 6}
            textAnchor="middle"
            fill={PALETTE.inkMuted}
            style={{
              fontFamily: TYPOGRAPHY.body,
              fontWeight: 600,
              fontSize: 19,
            }}
          >
            {connection.label}
          </text>
        </g>
      ) : null}
    </g>
  );
}
