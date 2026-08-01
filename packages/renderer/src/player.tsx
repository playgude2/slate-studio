"use client";

import type { VideoBlueprint } from "@slate/engine";
import { Player } from "@remotion/player";

import { WhiteboardVideo, durationForBlueprint } from "./remotion/WhiteboardVideo";

export interface WhiteboardPlayerProps {
  readonly blueprint: VideoBlueprint;
  /** CSS width of the player surface; height follows the 16:9 aspect. */
  readonly className?: string;
  readonly autoPlay?: boolean;
}

/**
 * Browser preview.
 *
 * Runs the same composition the headless renderer does, so what the user
 * scrubs through in the dashboard is frame-identical to the exported MP4 —
 * there is no separate preview implementation to drift out of sync.
 */
export function WhiteboardPlayer({
  blueprint,
  className,
  autoPlay = false,
}: WhiteboardPlayerProps) {
  return (
    <Player
      component={WhiteboardVideo}
      inputProps={{ blueprint }}
      durationInFrames={durationForBlueprint(blueprint)}
      fps={blueprint.fps}
      compositionWidth={blueprint.width}
      compositionHeight={blueprint.height}
      controls
      autoPlay={autoPlay}
      loop
      className={className}
      style={{ width: "100%", height: "100%" }}
      acknowledgeRemotionLicense
    />
  );
}
