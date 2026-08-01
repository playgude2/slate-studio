import {
  VIDEO,
  VideoBlueprintSchema,
  type SceneBlueprint,
  type VideoBlueprint,
  type WordTimestamp,
} from "@slate/engine";

/**
 * A static blueprint so `pnpm studio` opens on something real, and so the
 * renderer can be exercised without running the agent pipeline.
 */

/** Even word timings — good enough for a fixture, unlike a real TTS track. */
function track(sentence: string, framesPerWord = 11): WordTimestamp[] {
  return sentence
    .split(/\s+/)
    .filter(Boolean)
    .map((word, i) => ({
      word,
      startFrame: i * framesPerWord,
      endFrame: i * framesPerWord + framesPerWord - 1,
    }));
}

function scene(
  sceneId: number,
  layoutType: SceneBlueprint["layoutType"],
  narration: string,
  nodes: ReadonlyArray<{ id: string; label: string; icon: string; cueIndex: number }>,
  connections: SceneBlueprint["connections"],
): SceneBlueprint {
  const audioTimestamps = track(narration);
  const end = audioTimestamps.at(-1)?.endFrame ?? VIDEO.drawDurationFrames * 2;

  return {
    sceneId,
    audioScript: narration,
    layoutType,
    nodes: nodes.map((node) => ({
      id: node.id,
      label: node.label,
      iconPrompt: node.label,
      iconSvgPath: node.icon,
      startFrame: Math.max(
        0,
        (audioTimestamps[node.cueIndex]?.startFrame ?? 0) - 5,
      ),
      endFrame: end,
    })),
    connections,
    audioTimestamps,
  };
}

const LOCK =
  "M 30 45 H 70 V 85 H 30 Z M 40 45 Q 40 20 50 20 Q 60 20 60 45 M 50 60 V 72";
const CLOUD = "M 30 65 a 14 14 0 0 1 2 -28 a 20 20 0 0 1 37 6 a 12 12 0 0 1 -3 22 Z";
const CLOCK = "M 15 50 a 35 35 0 1 0 70 0 a 35 35 0 1 0 -70 0 M 50 30 V 52 L 66 62";
const DB =
  "M 25 25 a 25 10 0 1 0 50 0 a 25 10 0 1 0 -50 0 M 25 25 V 75 a 25 10 0 0 0 50 0 V 25 M 25 50 a 25 10 0 0 0 50 0";
const BOLT = "M 56 12 L 32 54 H 48 L 42 88 L 68 44 H 52 Z";

export const SAMPLE_BLUEPRINT: VideoBlueprint = VideoBlueprintSchema.parse({
  videoId: "sample",
  title: "How A CDN Works",
  fps: VIDEO.fps,
  width: VIDEO.width,
  height: VIDEO.height,
  sceneAudioSrc: [null, null],
  scenes: [
    scene(
      1,
      "HUB_AND_SPOKE",
      "At the centre sits the edge cache, and every request touches it first before reaching the origin database or the security layer.",
      [
        { id: "cache", label: "Edge Cache", icon: CLOUD, cueIndex: 4 },
        { id: "origin", label: "Origin", icon: DB, cueIndex: 14 },
        { id: "auth", label: "Security", icon: LOCK, cueIndex: 17 },
        { id: "speed", label: "Latency", icon: CLOCK, cueIndex: 9 },
      ],
      [
        { fromId: "cache", toId: "origin", label: "miss" },
        { fromId: "cache", toId: "auth" },
        { fromId: "cache", toId: "speed" },
      ],
    ),
    scene(
      2,
      "LINEAR_TIMELINE",
      "A cache hit returns instantly, a miss travels to the origin, and the response is stored on the way back.",
      [
        { id: "hit", label: "Hit", icon: BOLT, cueIndex: 2 },
        { id: "miss", label: "Miss", icon: CLOCK, cueIndex: 6 },
        { id: "store", label: "Store", icon: DB, cueIndex: 15 },
      ],
      [
        { fromId: "hit", toId: "miss" },
        { fromId: "miss", toId: "store" },
      ],
    ),
  ],
} satisfies VideoBlueprint);
