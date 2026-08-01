import { VIDEO } from "@slate/engine";
import { Composition } from "remotion";

import { COMPOSITION_ID } from "./composition-id";
import { SAMPLE_BLUEPRINT } from "./sample";
import { WhiteboardVideo, durationForBlueprint } from "./remotion/WhiteboardVideo";

export { COMPOSITION_ID };

/**
 * Composition registry.
 *
 * `calculateMetadata` derives the duration from the blueprint that is actually
 * passed in, so the same registration serves any generated video without the
 * caller having to pre-compute a frame count.
 */
export function Root() {
  return (
    <Composition
      id={COMPOSITION_ID}
      component={WhiteboardVideo}
      fps={VIDEO.fps}
      width={VIDEO.width}
      height={VIDEO.height}
      durationInFrames={durationForBlueprint(SAMPLE_BLUEPRINT)}
      defaultProps={{ blueprint: SAMPLE_BLUEPRINT }}
      calculateMetadata={({ props }) => ({
        durationInFrames: durationForBlueprint(props.blueprint),
        fps: props.blueprint.fps,
        width: props.blueprint.width,
        height: props.blueprint.height,
      })}
    />
  );
}
