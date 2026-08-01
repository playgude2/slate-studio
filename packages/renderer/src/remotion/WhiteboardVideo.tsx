import {
  assembleScenes,
  sceneOffsets,
  totalDurationInFrames,
  type VideoBlueprint,
} from "@slate/engine";
import { AbsoluteFill, Sequence } from "remotion";

import { Scene } from "./Scene";

/**
 * Declared as a type alias rather than an interface on purpose: Remotion's
 * `Composition` constrains props to `Record<string, unknown>`, and TypeScript
 * only grants an implicit index signature to type aliases, not interfaces.
 */
export type WhiteboardVideoProps = {
  readonly blueprint: VideoBlueprint;
};

/**
 * Top-level composition.
 *
 * All geometry comes from `assembleScenes`, which is pure and shared with the
 * API and the tests — the renderer computes no layout of its own. That is what
 * makes the browser preview and the headless MP4 frame-identical.
 */
export function WhiteboardVideo({ blueprint }: WhiteboardVideoProps) {
  const scenes = assembleScenes(blueprint.scenes, {
    width: blueprint.width,
    height: blueprint.height,
  });
  const offsets = sceneOffsets(scenes);

  return (
    <AbsoluteFill style={{ backgroundColor: "#FAFAFA" }}>
      {scenes.map((scene, index) => (
        <Sequence
          key={scene.sceneId}
          from={offsets[index]!}
          durationInFrames={scene.durationInFrames}
          // Scenes are laid out over the same canvas, so the sequence must not
          // impose its own stacking context offset.
          layout="none"
        >
          <Scene
            scene={scene}
            sceneIndex={index}
            totalScenes={scenes.length}
            title={blueprint.title}
            audioSrc={blueprint.sceneAudioSrc[index] ?? null}
            width={blueprint.width}
            height={blueprint.height}
          />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
}

/** Total composition length for a blueprint — used by `calculateMetadata`. */
export function durationForBlueprint(blueprint: VideoBlueprint): number {
  const scenes = assembleScenes(blueprint.scenes, {
    width: blueprint.width,
    height: blueprint.height,
  });
  // Never return 0: Remotion rejects a zero-length composition.
  return Math.max(1, totalDurationInFrames(scenes));
}
