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
 *
 * The topic is deliberately universal — how a message crosses the internet —
 * so the sample reads as a product demo rather than as a test fixture.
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
  headline: string,
  layoutType: SceneBlueprint["layoutType"],
  narration: string,
  nodes: ReadonlyArray<{ id: string; label: string; doodle: string; cueIndex: number }>,
  connections: SceneBlueprint["connections"],
): SceneBlueprint {
  const audioTimestamps = track(narration);
  const end = audioTimestamps.at(-1)?.endFrame ?? VIDEO.drawDurationFrames * 2;

  return {
    sceneId,
    headline,
    audioScript: narration,
    layoutType,
    nodes: nodes.map((node) => ({
      id: node.id,
      label: node.label,
      iconPrompt: node.doodle,
      iconDoodle: node.doodle,
      startFrame: Math.max(0, (audioTimestamps[node.cueIndex]?.startFrame ?? 0) - 5),
      endFrame: end,
    })),
    connections,
    audioTimestamps,
  };
}

export const SAMPLE_BLUEPRINT: VideoBlueprint = VideoBlueprintSchema.parse({
  videoId: "sample",
  title: "How The Internet Works",
  fps: VIDEO.fps,
  width: VIDEO.width,
  height: VIDEO.height,
  sceneAudioSrc: [null, null],
  scenes: [
    scene(
      1,
      "EVERY CLICK IS A JOURNEY",
      "LINEAR_TIMELINE",
      "You click a link and a request leaves your laptop, races across the network, and reaches a server on the other side of the world.",
      [
        { id: "req", label: "Request", doodle: "document", cueIndex: 6 },
        { id: "net", label: "Network", doodle: "network", cueIndex: 12 },
        { id: "srv", label: "Server", doodle: "server", cueIndex: 16 },
      ],
      [
        { fromId: "req", toId: "net" },
        { fromId: "net", toId: "srv", label: "routed" },
      ],
    ),
    scene(
      2,
      "SAFE, FAST, EVERYWHERE",
      "HUB_AND_SPOKE",
      "The reply comes back encrypted so nobody can read it, cached nearby so it arrives quickly, and it works the same way anywhere on earth.",
      [
        { id: "globe", label: "Anywhere", doodle: "globe", cueIndex: 2 },
        { id: "lock", label: "Encrypted", doodle: "lock", cueIndex: 5 },
        { id: "cache", label: "Cached", doodle: "database", cueIndex: 12 },
        { id: "fast", label: "Fast", doodle: "clock", cueIndex: 16 },
      ],
      [
        { fromId: "globe", toId: "lock" },
        { fromId: "globe", toId: "cache" },
        { fromId: "globe", toId: "fast" },
      ],
    ),
  ],
} satisfies VideoBlueprint);
