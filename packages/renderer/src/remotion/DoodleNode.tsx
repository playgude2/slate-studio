import {
  BORDERS,
  PALETTE,
  VIDEO,
  type ComputedLayoutNode,
} from "@slate/engine";
import { Easing, Img, interpolate, staticFile } from "remotion";

import { DISPLAY_FONT } from "../fonts";

export interface DoodleNodeProps {
  readonly node: ComputedLayoutNode;
  readonly frame: number;
}

/** True when this node has colour artwork from either source. */
export function hasColourArt(node: ComputedLayoutNode): boolean {
  return Boolean(node.iconDoodle) || Boolean(node.iconArt?.length);
}

/**
 * A colour icon with an ALL-CAPS label beneath it.
 *
 * Two sources render identically here: a hand-drawn file from the library, or
 * filled shapes the Asset Designer drew for a concept the library does not
 * cover. Keeping both on one component is what stops a scene from mixing
 * illustration styles — the only difference is where the picture came from.
 *
 * Colour art cannot be stroke-animated the way the line glyphs are (there is no
 * single path to dash), so it is revealed by a `clip-path` wipe sweeping
 * upward, which reads as the same "being drawn" gesture.
 */
export function DoodleNode({ node, frame }: DoodleNodeProps) {
  const local = frame - node.startFrame;
  if (local < 0 || !hasColourArt(node)) return null;

  const draw = VIDEO.drawDurationFrames;
  const size = node.dimensions.width;

  const wipe = interpolate(local, [0, draw * 1.2], [0, 100], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });
  const labelProgress = interpolate(local, [draw * 0.9, draw * 1.5], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const rise = interpolate(local, [0, draw * 0.7], [14, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });

  const labelSize = Math.max(20, Math.min(size * 0.17, 40));

  return (
    <div
      style={{
        position: "absolute",
        left: node.coords.x - size / 2,
        // Nudged up so the icon plus its label reads as centred on the node's
        // anchor point, not the icon alone.
        top: node.coords.y - size / 2 - labelSize * 0.6 + rise,
        width: size,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: labelSize * 0.35,
      }}
    >
      <div style={{ width: size, height: size, clipPath: `inset(${100 - wipe}% 0 0 0)` }}>
        {node.iconDoodle ? (
          <Img
            src={staticFile(`icons/${node.iconDoodle}.svg`)}
            style={{ width: "100%", height: "100%" }}
          />
        ) : (
          <svg viewBox="0 0 100 100" width="100%" height="100%">
            {/*
              Painted in author order so the agent can lay a big body down first
              and stack details on top. Every shape is outlined in black on top
              of its fill, which is what makes generated art sit beside the
              hand-drawn set without looking foreign.
            */}
            {node.iconArt!.map((shape, i) => (
              <path
                key={i}
                d={shape.d}
                fill={shape.fill}
                stroke={PALETTE.ink}
                strokeWidth={BORDERS.heavy}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}
          </svg>
        )}
      </div>

      <span
        style={{
          fontFamily: DISPLAY_FONT,
          fontSize: labelSize,
          letterSpacing: "0.03em",
          textTransform: "uppercase",
          color: PALETTE.ink,
          textAlign: "center",
          lineHeight: 1.1,
          opacity: labelProgress,
          fontVariantLigatures: "none",
        }}
      >
        {node.label}
      </span>
    </div>
  );
}
