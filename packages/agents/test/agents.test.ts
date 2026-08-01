import {
  SpatialLayoutEngine,
  TemporalSyncEngine,
  VideoBlueprintSchema,
  assignSceneDoodles,
} from "@slate/engine";
import { describe, expect, it } from "vitest";

import {
  assignNodeFrames,
  charactersToWords,
  compileIconArt,
  compileIconPath,
  estimateWordTimings,
  fallbackIconPath,
  findCueFrame,
  generateOfflineBlueprint,
  resolveIconPaths,
  withOfflineFallback,
  wordsToTimestamps,
} from "../src/index";

// =============================================================================
// Icon compilation
// =============================================================================

describe("compileIconPath", () => {
  it("compiles each primitive kind into a stroke path", () => {
    const path = compileIconPath({
      nodeId: "n1",
      primitives: [
        { kind: "rect", points: [30, 45, 40, 40], fill: "none" },
        { kind: "circle", points: [50, 30, 12], fill: "none" },
        { kind: "line", points: [50, 60, 50, 72], fill: "none" },
        { kind: "arc", points: [40, 45, 60, 45, -20], fill: "none" },
        { kind: "polyline", points: [10, 10, 20, 20, 30, 10], fill: "none" },
      ],
    });

    expect(path).toBeTruthy();
    expect(path!.startsWith("M")).toBe(true);
    expect(path).toContain("H");
    expect(path).toContain("a");
    expect(path).toContain("L");
    expect(path).toContain("Q");
    expect(path).not.toContain("NaN");
  });

  it("drops malformed primitives instead of emitting a broken path", () => {
    const path = compileIconPath({
      nodeId: "n1",
      primitives: [
        { kind: "circle", points: [50, 50], fill: "none" }, // too few points
        { kind: "rect", points: [1, 2, 3], fill: "none" }, // too few points
        { kind: "line", points: [0, 0, Number.NaN, 10], fill: "none" }, // non-finite
        { kind: "polyline", points: [1, 2, 3], fill: "none" }, // odd count
        { kind: "line", points: [10, 10, 90, 90], fill: "none" }, // the only valid one
      ],
    });

    expect(path).toBe("M 10 10 L 90 90");
  });

  it("returns null when nothing survives validation", () => {
    expect(
      compileIconPath({ nodeId: "n", primitives: [{ kind: "circle", points: [], fill: "none" }] }),
    ).toBeNull();
  });

  it("keeps geometry inside the viewBox", () => {
    const path = compileIconPath({
      nodeId: "n1",
      primitives: [
        { kind: "rect", points: [90, 90, 500, 500], fill: "none" },
        { kind: "line", points: [-50, -50, 200, 200], fill: "none" },
      ],
    })!;

    const numbers = path.match(/-?\d+(\.\d+)?/g)!.map(Number);
    for (const n of numbers) {
      expect(n).toBeGreaterThanOrEqual(-1);
      expect(n).toBeLessThanOrEqual(101);
    }
  });
});

describe("fallbackIconPath", () => {
  it("keyword-matches a known concept", () => {
    const lock = fallbackIconPath("padlock", "Security");
    const clock = fallbackIconPath("stopwatch", "Latency");
    expect(lock).not.toBe(clock);
    expect(lock.startsWith("M")).toBe(true);
  });

  it("is deterministic for unknown concepts", () => {
    const a = fallbackIconPath("quixotic widget", "Thing");
    const b = fallbackIconPath("quixotic widget", "Thing");
    expect(a).toBe(b);
  });

  it("never leaves a node without art", () => {
    const nodes = [
      { id: "a", iconPrompt: "padlock", label: "Secure" },
      { id: "b", iconPrompt: "unmappable nonsense", label: "Other" },
    ];
    // Agent C only produced a glyph for "a", and a broken one at that.
    const resolved = resolveIconPaths(nodes, [
      { nodeId: "a", primitives: [{ kind: "circle", points: [50, 50, 30], fill: "none" }] },
    ]);

    expect(resolved.get("a")).toContain("a 30 30");
    expect(resolved.get("b")).toBeTruthy();
  });
});

// =============================================================================
// Timing
// =============================================================================

describe("estimateWordTimings", () => {
  it("orders words monotonically and weights by length", () => {
    const words = estimateWordTimings("A comprehensive infrastructure overhaul.");
    expect(words).toHaveLength(4);
    for (let i = 1; i < words.length; i++) {
      expect(words[i]!.startSeconds).toBeGreaterThanOrEqual(words[i - 1]!.endSeconds);
    }
    const shortWord = words[0]!.endSeconds - words[0]!.startSeconds;
    const longWord = words[1]!.endSeconds - words[1]!.startSeconds;
    expect(longWord).toBeGreaterThan(shortWord);
  });

  it("fits the track to a known audio duration", () => {
    const words = estimateWordTimings("One two three four five six seven.", 10);
    const end = words.at(-1)!.endSeconds;
    expect(end).toBeGreaterThan(8);
    expect(end).toBeLessThanOrEqual(10.01);
  });

  it("handles empty input", () => {
    expect(estimateWordTimings("   ")).toEqual([]);
  });
});

describe("charactersToWords", () => {
  it("groups ElevenLabs character alignment into words", () => {
    const words = charactersToWords({
      characters: ["H", "i", " ", "t", "h", "e", "r", "e"],
      character_start_times_seconds: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7],
      character_end_times_seconds: [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8],
    });

    expect(words.map((w) => w.word)).toEqual(["Hi", "there"]);
    expect(words[0]!.startSeconds).toBe(0);
    expect(words[0]!.endSeconds).toBeCloseTo(0.2, 6);
    expect(words[1]!.endSeconds).toBeCloseTo(0.8, 6);
  });

  it("returns nothing when the arrays are inconsistent", () => {
    expect(charactersToWords({ characters: ["a", "b"] })).toEqual([]);
    expect(charactersToWords({})).toEqual([]);
  });
});

describe("wordsToTimestamps", () => {
  it("converts seconds to frames and guarantees every word is findable", () => {
    // Two words inside the same 1/30s frame would collapse without normalization.
    const timestamps = wordsToTimestamps(
      [
        { word: "fast", startSeconds: 0, endSeconds: 0.01 },
        { word: "words", startSeconds: 0.01, endSeconds: 0.02 },
        { word: "here", startSeconds: 0.5, endSeconds: 1 },
      ],
      30,
    );

    // Frame windows are inclusive, so endFrame === startFrame is a legal
    // one-frame word. The invariant that matters is that every word is
    // reachable by the binary search and that the track is strictly ordered.
    for (const t of timestamps) {
      expect(t.endFrame).toBeGreaterThanOrEqual(t.startFrame);
      expect(TemporalSyncEngine.isolateActiveWord(timestamps, t.startFrame)).toBe(t.word);
    }
    for (let i = 1; i < timestamps.length; i++) {
      expect(timestamps[i]!.startFrame).toBeGreaterThan(timestamps[i - 1]!.endFrame);
    }
  });
});

describe("findCueFrame", () => {
  const timestamps = wordsToTimestamps(
    "the cache layer stores hot records near the edge"
      .split(" ")
      .map((word, i) => ({ word, startSeconds: i * 0.5, endSeconds: i * 0.5 + 0.45 })),
    30,
  );

  it("matches a multi-word cue as a contiguous run", () => {
    const frame = findCueFrame("cache layer", timestamps);
    expect(frame).toBe(timestamps[1]!.startFrame);
  });

  // "the cache layer stores hot records near the edge"
  //   0    1     2     3      4    5       6    7   8
  const RECORDS = 5;

  it("matches case- and punctuation-insensitively", () => {
    expect(findCueFrame("Records,", timestamps)).toBe(timestamps[RECORDS]!.startFrame);
  });

  it("falls back to the most distinctive token when the phrase does not match", () => {
    // "stored" is absent (the track says "stores") and "the" appears twice and
    // is too short to anchor, so "records" wins as the rarest usable token.
    expect(findCueFrame("the stored records", timestamps)).toBe(
      timestamps[RECORDS]!.startFrame,
    );
  });

  it("returns null when nothing matches", () => {
    expect(findCueFrame("kubernetes", timestamps)).toBeNull();
    expect(findCueFrame("", timestamps)).toBeNull();
  });
});

describe("assignNodeFrames", () => {
  const timestamps = wordsToTimestamps(
    "first we build the engine then we add the renderer and finally the dashboard"
      .split(" ")
      .map((word, i) => ({ word, startSeconds: i * 0.4, endSeconds: i * 0.4 + 0.35 })),
    30,
  );
  const sceneFrames = TemporalSyncEngine.totalDuration(timestamps);

  it("anchors each node just before its cue is spoken", () => {
    const frames = assignNodeFrames(
      [
        { id: "engine", narrationCue: "engine" },
        { id: "renderer", narrationCue: "renderer" },
        { id: "dashboard", narrationCue: "dashboard" },
      ],
      timestamps,
      sceneFrames,
    );

    const engineCue = findCueFrame("engine", timestamps)!;
    expect(frames.get("engine")!.startFrame).toBe(Math.max(0, engineCue - 5));
    expect(frames.get("renderer")!.startFrame).toBeGreaterThan(
      frames.get("engine")!.startFrame,
    );
    expect(frames.get("dashboard")!.startFrame).toBeGreaterThan(
      frames.get("renderer")!.startFrame,
    );
  });

  it("keeps nodes on screen for the rest of the scene", () => {
    const frames = assignNodeFrames(
      [{ id: "engine", narrationCue: "engine" }],
      timestamps,
      sceneFrames,
    );
    expect(frames.get("engine")!.endFrame).toBe(sceneFrames);
  });

  it("forces monotonic reveal order even when cues resolve out of order", () => {
    const frames = assignNodeFrames(
      [
        { id: "late", narrationCue: "dashboard" },
        { id: "early", narrationCue: "engine" },
      ],
      timestamps,
      sceneFrames,
    );

    expect(frames.get("early")!.startFrame).toBeGreaterThan(
      frames.get("late")!.startFrame,
    );
  });

  it("spreads nodes evenly when no cue matches", () => {
    const frames = assignNodeFrames(
      [
        { id: "a", narrationCue: "nonexistent" },
        { id: "b", narrationCue: "alsomissing" },
      ],
      timestamps,
      sceneFrames,
    );

    expect(frames.get("a")!.startFrame).toBe(0);
    expect(frames.get("b")!.startFrame).toBeGreaterThan(0);
  });

  it("never places a start frame past the end of the scene", () => {
    const frames = assignNodeFrames(
      Array.from({ length: 40 }, (_, i) => ({ id: `n${i}`, narrationCue: "x" })),
      timestamps,
      20,
    );
    for (const window of frames.values()) {
      expect(window.startFrame).toBeLessThan(20);
    }
  });
});

// =============================================================================
// Offline generation — the full pipeline without an LLM
// =============================================================================

describe("generateOfflineBlueprint", () => {
  it("produces a schema-valid blueprint that the layout engine can compute", async () => {
    const { blueprint, diagnostics } = await generateOfflineBlueprint({
      prompt: "How does a CDN cache static assets at the edge?",
      videoId: "test-video",
    });

    expect(() => VideoBlueprintSchema.parse(blueprint)).not.toThrow();
    expect(blueprint.scenes.length).toBeGreaterThanOrEqual(3);
    expect(blueprint.sceneAudioSrc).toHaveLength(blueprint.scenes.length);
    expect(diagnostics.nodeCount).toBeGreaterThan(0);

    for (const scene of blueprint.scenes) {
      const layout = SpatialLayoutEngine.computeAdaptive(scene, {
        width: blueprint.width,
        height: blueprint.height,
      });
      expect(layout.nodes.length).toBe(scene.nodes.length);
      for (const node of layout.nodes) {
        expect(Number.isFinite(node.coords.x)).toBe(true);
        expect(Number.isFinite(node.coords.y)).toBe(true);
        expect(node.iconSvgPath).toBeTruthy();
      }
      for (const connection of layout.connections) {
        expect(connection.pathD).not.toContain("NaN");
      }
    }
  });

  it("keeps every connection pointing at a node in the same scene", async () => {
    const { blueprint } = await generateOfflineBlueprint({
      prompt: "Compare monolith and microservices architectures",
      videoId: "test-video-2",
    });

    for (const scene of blueprint.scenes) {
      const ids = new Set(scene.nodes.map((n) => n.id));
      for (const c of scene.connections) {
        expect(ids.has(c.fromId)).toBe(true);
        expect(ids.has(c.toId)).toBe(true);
      }
    }
  });

  it("is deterministic for the same prompt", async () => {
    const a = await generateOfflineBlueprint({ prompt: "event sourcing", videoId: "x" });
    const b = await generateOfflineBlueprint({ prompt: "event sourcing", videoId: "x" });
    expect(JSON.stringify(a.blueprint)).toBe(JSON.stringify(b.blueprint));
  });

  it("survives a one-word prompt", async () => {
    const { blueprint } = await generateOfflineBlueprint({
      prompt: "DNS",
      videoId: "terse",
    });
    expect(blueprint.scenes.length).toBeGreaterThanOrEqual(3);
    for (const scene of blueprint.scenes) {
      expect(scene.nodes.length).toBeGreaterThan(0);
    }
  });
});

// =============================================================================
// Topic phrasing
// =============================================================================

describe("offline narration phrasing", () => {
  it("rewrites a question prompt so it reads inside a statement", async () => {
    const { blueprint } = await generateOfflineBlueprint({
      prompt: "How does a CDN cache static assets at the edge?",
      videoId: "phrasing",
    });

    const narration = blueprint.scenes.map((s) => s.audioScript).join(" ");
    // The raw interrogative must not be spliced mid-sentence.
    expect(narration).not.toContain("How does");
    expect(narration).not.toContain("edge?");
    // The title still reads as a title.
    expect(blueprint.title).toMatch(/^How/);
  });

  it("preserves acronyms when lowercasing the topic head", async () => {
    const { blueprint } = await generateOfflineBlueprint({
      prompt: "DNS resolution order",
      videoId: "acronym",
    });
    expect(blueprint.scenes[0]!.audioScript).toContain("DNS");
  });
});

// =============================================================================
// TTS fallback honesty
// =============================================================================

describe("withOfflineFallback", () => {
  const failing = {
    name: "elevenlabs",
    async synthesize(): Promise<never> {
      throw new Error(
        "ElevenLabs synthesis failed (401): missing the permission text_to_speech",
      );
    },
  };

  it("reports the provider that actually ran, not the one requested", async () => {
    const result = await withOfflineFallback(failing).synthesize("Hello there.");

    // The regression this guards: reporting "elevenlabs" here made a silent
    // 401 indistinguishable from a successful narration.
    expect(result.provider).toBe("offline");
    expect(result.audio).toBeNull();
  });

  it("carries the underlying reason so the UI can explain the silence", async () => {
    const result = await withOfflineFallback(failing).synthesize("Hello there.");

    expect(result.warning).toContain("elevenlabs unavailable");
    expect(result.warning).toContain("text_to_speech");
  });

  it("still yields usable word timings so the video renders", async () => {
    const result = await withOfflineFallback(failing).synthesize("One two three.");

    expect(result.words.length).toBe(3);
    expect(result.durationSeconds).toBeGreaterThan(0);
  });

  it("passes a healthy provider straight through", async () => {
    const healthy = {
      name: "elevenlabs",
      async synthesize() {
        return {
          audio: new Uint8Array([1, 2, 3]) as Uint8Array<ArrayBuffer>,
          mimeType: "audio/mpeg",
          words: [{ word: "hi", startSeconds: 0, endSeconds: 1 }],
          durationSeconds: 1,
          aligned: true,
          provider: "elevenlabs",
        };
      },
    };

    const result = await withOfflineFallback(healthy).synthesize("hi");
    expect(result.provider).toBe("elevenlabs");
    expect(result.warning).toBeUndefined();
  });
});

// =============================================================================
// Doodle assignment
// =============================================================================

describe("assignSceneDoodles", () => {
  it("never gives two nodes in a scene the same artwork", () => {
    // All five read as "data"; naive per-node matching returned five documents.
    const nodes = ["packet", "payload", "chunk", "segment", "frame"].map((w, i) => ({
      id: `n${i}`,
      iconPrompt: `${w} of data`,
      label: w,
    }));

    const assigned = assignSceneDoodles(nodes, { fillGaps: true });
    expect(assigned.size).toBe(5);
    expect(new Set(assigned.values()).size).toBe(5);
  });

  it("fills every gap when nothing else can draw (offline path)", () => {
    const nodes = ["zblorg", "quixotic", "flumox"].map((w, i) => ({
      id: `n${i}`,
      iconPrompt: w,
      label: w,
    }));

    const assigned = assignSceneDoodles(nodes, { fillGaps: true });
    for (const node of nodes) {
      expect(assigned.get(node.id)).toBeTruthy();
    }
  });

  it("still honours a confident keyword match", () => {
    const assigned = assignSceneDoodles([
      { id: "a", iconPrompt: "padlock", label: "Encrypted" },
      { id: "b", iconPrompt: "stopwatch", label: "Latency" },
    ]);
    expect(assigned.get("a")).toBe("lock");
    expect(assigned.get("b")).toBe("clock");
  });

  it("is deterministic", () => {
    const nodes = [{ id: "x", iconPrompt: "unmappable", label: "Thing" }];
    expect(assignSceneDoodles(nodes)).toEqual(assignSceneDoodles(nodes));
  });
});

// =============================================================================
// Generated colour art
// =============================================================================

describe("compileIconArt", () => {
  it("keeps shapes separate so each can carry its own fill", () => {
    const art = compileIconArt({
      nodeId: "n1",
      primitives: [
        { kind: "rect", points: [30, 40, 40, 45], fill: "blue" },
        { kind: "circle", points: [50, 30, 12], fill: "yellow" },
      ],
    })!;

    // compileIconPath flattens to one stroke; art must not, or every shape
    // would share a single colour.
    expect(art).toHaveLength(2);
    expect(art[0]!.fill).not.toBe(art[1]!.fill);
    expect(art[0]!.fill).toMatch(/^#/);
  });

  it("refuses to fill open shapes, which would render as wedges", () => {
    const art = compileIconArt({
      nodeId: "n1",
      primitives: [
        { kind: "line", points: [10, 10, 90, 90], fill: "green" },
        { kind: "arc", points: [10, 50, 90, 50, 20], fill: "red" },
      ],
    })!;

    expect(art.every((s) => s.fill === "none")).toBe(true);
  });

  it("drops malformed primitives but keeps the rest", () => {
    const art = compileIconArt({
      nodeId: "n1",
      primitives: [
        { kind: "circle", points: [50, 50], fill: "blue" }, // too few points
        { kind: "rect", points: [10, 10, 30, 30], fill: "green" },
      ],
    })!;

    expect(art).toHaveLength(1);
  });

  it("returns null when nothing survives", () => {
    expect(
      compileIconArt({ nodeId: "n", primitives: [{ kind: "circle", points: [], fill: "blue" }] }),
    ).toBeNull();
  });
});

describe("assignSceneDoodles gap policy", () => {
  it("leaves unmatched nodes alone by default, so agent art is not overridden", () => {
    // The regression this guards: a hash-picked spare icon replaced art the
    // Asset Designer had drawn for the concept, so "Your Phone" showed a book.
    const assigned = assignSceneDoodles([
      { id: "known", iconPrompt: "padlock", label: "Secure" },
      { id: "novel", iconPrompt: "pair of scissors", label: "Snip" },
    ]);

    expect(assigned.get("known")).toBe("lock");
    expect(assigned.has("novel")).toBe(false);
  });
});
