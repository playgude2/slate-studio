import {
  BORDERS,
  PALETTE,
  SHADOW,
  TYPOGRAPHY,
  VIDEO,
  accentForIndex,
  type ComputedLayoutNode,
} from "@slate/engine";
import { Easing, interpolate } from "remotion";

import { DISPLAY_FONT } from "../fonts";
import { HandDrawnPath } from "./HandDrawnPath";

export interface NodeCardProps {
  readonly node: ComputedLayoutNode;
  readonly index: number;
  readonly frame: number;
}

/** Splits a label across at most two lines so it stays inside the card. */
function wrapLabel(label: string, maxChars: number): string[] {
  const words = label.trim().split(/\s+/);
  if (label.length <= maxChars || words.length === 1) return [label];

  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length > maxChars && current) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 2);
}

/**
 * A single diagram node: soft rounded card, hairline outline, gentle elevation.
 *
 * The reveal is staged — paper fades in, the outline strokes itself on, then the
 * icon draws, then the label and its marker highlight arrive. That ordering is
 * what makes it read as "being drawn" rather than "fading in".
 */
export function NodeCard({ node, index, frame }: NodeCardProps) {
  const local = frame - node.startFrame;
  if (local < 0) return null;

  const { width, height } = node.dimensions;
  const x0 = node.coords.x - width / 2;
  const y0 = node.coords.y - height / 2;
  const radius = BORDERS.radiusLarge;
  const draw = VIDEO.drawDurationFrames;

  // Rounded-rect outline as an explicit path so it can be stroked on.
  const outline =
    `M ${x0 + radius} ${y0} ` +
    `H ${x0 + width - radius} Q ${x0 + width} ${y0} ${x0 + width} ${y0 + radius} ` +
    `V ${y0 + height - radius} Q ${x0 + width} ${y0 + height} ${x0 + width - radius} ${y0 + height} ` +
    `H ${x0 + radius} Q ${x0} ${y0 + height} ${x0} ${y0 + height - radius} ` +
    `V ${y0 + radius} Q ${x0} ${y0} ${x0 + radius} ${y0} Z`;

  const paperOpacity = interpolate(local, [0, draw * 0.35], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const outlineProgress = interpolate(local, [0, draw], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });
  const iconProgress = interpolate(local, [draw * 0.4, draw * 1.5], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const labelProgress = interpolate(local, [draw * 1.1, draw * 1.7], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.quad),
  });

  // A gentle settle rather than the old overshoot — softer system, softer motion.
  const rise = interpolate(local, [0, draw * 0.6], [12, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });

  const iconBox = width * 0.42;
  const iconScale = iconBox / 100;
  const iconX = node.coords.x - iconBox / 2;
  const iconY = y0 + height * 0.14;

  const accent = accentForIndex(index);
  const lines = wrapLabel(node.label, 14);
  const labelSize = Math.max(20, Math.min(width * 0.15, 52));
  const labelBaseline = y0 + height * (lines.length > 1 ? 0.72 : 0.79);

  return (
    <g transform={`translate(0 ${rise})`} opacity={paperOpacity}>
      {/* Soft elevation: a blurred offset silhouette, defined once in Scene. */}
      <rect
        x={x0}
        y={y0 + SHADOW.dy}
        width={width}
        height={height}
        rx={radius}
        fill={PALETTE.ink}
        opacity={SHADOW.opacity}
        filter="url(#slate-soft-shadow)"
      />
      <rect
        x={x0}
        y={y0}
        width={width}
        height={height}
        rx={radius}
        fill={PALETTE.canvasAlt}
      />

      <HandDrawnPath
        d={outline}
        progress={outlineProgress}
        strokeWidth={BORDERS.standard}
        stroke={PALETTE.line}
      />

      {node.iconSvgPath ? (
        <g transform={`translate(${iconX} ${iconY}) scale(${iconScale})`}>
          <HandDrawnPath
            d={node.iconSvgPath}
            progress={iconProgress}
            // Stroke is scaled up so it renders at a constant on-screen weight
            // regardless of how far the 0-100 glyph box was scaled down.
            strokeWidth={BORDERS.heavy / iconScale}
          />
        </g>
      ) : null}

      {/* Marker highlight sweeps in behind the label. */}
      <rect
        x={node.coords.x - width * 0.3}
        y={labelBaseline - labelSize * 0.6}
        width={width * 0.6 * labelProgress}
        height={labelSize * 0.8}
        rx={4}
        fill={accent}
        opacity={0.2 * labelProgress}
      />

      <text
        x={node.coords.x}
        y={labelBaseline}
        textAnchor="middle"
        fill={PALETTE.ink}
        opacity={labelProgress}
        style={{
          fontFamily: DISPLAY_FONT,
          fontSize: labelSize,
          letterSpacing: TYPOGRAPHY.displayTracking,
        }}
      >
        {lines.map((line, i) => (
          <tspan key={line + i} x={node.coords.x} dy={i === 0 ? 0 : labelSize * 1.05}>
            {line}
          </tspan>
        ))}
      </text>
    </g>
  );
}
