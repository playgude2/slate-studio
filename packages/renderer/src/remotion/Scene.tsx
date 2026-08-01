import { PALETTE, VIDEO, type ComputedScene } from "@slate/engine";
import { AbsoluteFill, Audio, Easing, interpolate, useCurrentFrame } from "remotion";

import { DISPLAY_FONT } from "../fonts";
import { Captions } from "./Captions";
import { Connection } from "./Connection";
import { DoodleNode, hasColourArt } from "./DoodleNode";
import { NodeCard } from "./NodeCard";

export interface SceneProps {
  readonly scene: ComputedScene;
  readonly sceneIndex: number;
  readonly totalScenes: number;
  readonly title: string;
  readonly audioSrc: string | null;
  readonly width: number;
  readonly height: number;
}

export function Scene({
  scene,
  title,
  audioSrc,
  width,
  height,
}: SceneProps) {
  // Frames are scene-local: every scene is mounted in its own <Sequence>.
  const frame = useCurrentFrame();

  const nodeById = new Map(scene.nodes.map((node) => [node.id, node]));

  // Colour art — library file or agent-drawn shapes — renders in the HTML
  // layer. Only nodes with neither fall back to the stroke-animated line card,
  // which in practice means the agent returned nothing usable for them.
  const doodleNodes = scene.nodes.filter(hasColourArt);
  const glyphNodes = scene.nodes.filter((node) => !hasColourArt(node));

  const headline = scene.headline || title;
  const headlineIn = interpolate(frame, [0, 14], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });
  const headlineSize = Math.min(
    // Long headlines shrink to stay on one line rather than wrapping into the
    // diagram area.
    width * 0.062,
    (width * 0.86) / Math.max(headline.length * 0.46, 1),
  );

  return (
    <AbsoluteFill style={{ backgroundColor: PALETTE.canvas }}>
      {audioSrc ? <Audio src={audioSrc} /> : null}

      {/* Big centred headline, the way a presenter would write it first. */}
      <div
        style={{
          position: "absolute",
          top: height * 0.06,
          left: 0,
          right: 0,
          display: "flex",
          justifyContent: "center",
          opacity: headlineIn,
          transform: `translateY(${(1 - headlineIn) * -12}px)`,
        }}
      >
        <span
          style={{
            fontFamily: DISPLAY_FONT,
            fontSize: headlineSize,
            letterSpacing: "0.01em",
            textTransform: "uppercase",
            color: PALETTE.ink,
            textAlign: "center",
            lineHeight: 1.05,
            fontVariantLigatures: "none",
            maxWidth: width * 0.9,
          }}
        >
          {headline}
        </span>
      </div>

      {/* Edges and any line-glyph cards share the vector layer. */}
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        style={{ position: "absolute", inset: 0 }}
      >
        <defs>
          <filter id="slate-soft-shadow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation={14} />
          </filter>
        </defs>

        {scene.connections.map((connection) => {
          const from = nodeById.get(connection.fromId);
          const to = nodeById.get(connection.toId);
          if (!from || !to) return null;

          // An edge cannot be drawn before both of its endpoints exist.
          const startFrame =
            Math.max(from.startFrame, to.startFrame) + VIDEO.drawDurationFrames * 0.6;

          return (
            <Connection
              key={`${connection.fromId}-${connection.toId}`}
              connection={connection}
              startFrame={startFrame}
              frame={frame}
            />
          );
        })}

        {glyphNodes.map((node) => (
          <NodeCard
            key={node.id}
            node={node}
            index={scene.nodes.indexOf(node)}
            frame={frame}
          />
        ))}
      </svg>

      {doodleNodes.map((node) => (
        <DoodleNode key={node.id} node={node} frame={frame} />
      ))}

      <Captions
        timestamps={scene.audioTimestamps}
        frame={frame}
        canvasWidth={width}
        canvasHeight={height}
      />
    </AbsoluteFill>
  );
}
