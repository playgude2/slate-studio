import {
  BORDERS,
  PALETTE,
  SHADOW,
  TYPOGRAPHY,
  VIDEO,
  type ComputedScene,
} from "@slate/engine";
import { AbsoluteFill, Audio, useCurrentFrame } from "remotion";

import { DISPLAY_FONT } from "../fonts";
import { Captions } from "./Captions";
import { Connection } from "./Connection";
import { GridBackground } from "./GridBackground";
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
  sceneIndex,
  totalScenes,
  title,
  audioSrc,
  width,
  height,
}: SceneProps) {
  // Frames are scene-local: every scene is mounted in its own <Sequence>.
  const frame = useCurrentFrame();

  const nodeById = new Map(scene.nodes.map((node) => [node.id, node]));

  return (
    <AbsoluteFill>
      <GridBackground />

      {audioSrc ? <Audio src={audioSrc} /> : null}

      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        style={{ position: "absolute", inset: 0 }}
      >
        {/*
          One shared soft-shadow filter for every card in the scene. Defining it
          per NodeCard would emit a duplicate filter for each node and force the
          rasteriser to build the same blur repeatedly on every frame.
        */}
        <defs>
          <filter id="slate-soft-shadow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation={SHADOW.blur} />
          </filter>
        </defs>

        {/* Edges first so node cards always sit on top of the lines. */}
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

        {scene.nodes.map((node, index) => (
          <NodeCard key={node.id} node={node} index={index} frame={frame} />
        ))}
      </svg>

      {/* Title chip — persistent orientation for the viewer. */}
      <div
        style={{
          position: "absolute",
          top: height * 0.05,
          left: width * 0.045,
          display: "flex",
          alignItems: "center",
          gap: 14,
          padding: "10px 22px",
          backgroundColor: PALETTE.canvasAlt,
          border: `${BORDERS.hairline}px solid ${PALETTE.line}`,
          borderRadius: 999,
          boxShadow: "0 4px 16px rgba(27, 34, 51, 0.07)",
        }}
      >
        <span
          style={{
            fontFamily: DISPLAY_FONT,
            fontSize: 36,
            letterSpacing: TYPOGRAPHY.displayTracking,
            color: PALETTE.ink,
          }}
        >
          {title}
        </span>
        <span
          style={{
            fontFamily: TYPOGRAPHY.body,
            fontWeight: 600,
            fontSize: 22,
            color: PALETTE.inkMuted,
            backgroundColor: PALETTE.canvas,
            border: `${BORDERS.hairline}px solid ${PALETTE.line}`,
            borderRadius: 999,
            padding: "3px 14px",
          }}
        >
          {sceneIndex + 1}/{totalScenes}
        </span>
      </div>

      <Captions
        timestamps={scene.audioTimestamps}
        frame={frame}
        canvasWidth={width}
        canvasHeight={height}
      />
    </AbsoluteFill>
  );
}
