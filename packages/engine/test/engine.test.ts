import { describe, expect, it } from "vitest";

import {
  ProductionVideoPipeline,
  SAFE_AREA,
  SpatialLayoutEngine,
  TemporalSyncEngine,
  assembleScenes,
  sceneOffsets,
  totalDurationInFrames,
  type Dimensions,
  type LlmDriver,
  type SceneBlueprint,
  type WordTimestamp,
} from "../src/index";

const HD: Dimensions = { width: 1920, height: 1080 };

function scene(overrides: Partial<SceneBlueprint> = {}): SceneBlueprint {
  return {
    sceneId: 1,
    headline: "",
    audioScript: "Testing structures.",
    layoutType: "COMPARISON",
    nodes: [],
    connections: [],
    audioTimestamps: [],
    ...overrides,
  };
}

// =============================================================================
// SpatialLayoutEngine
// =============================================================================

describe("SpatialLayoutEngine", () => {
  it("positions COMPARISON layouts at even fractional intervals", () => {
    const blueprint = scene({
      layoutType: "COMPARISON",
      nodes: [
        { id: "n1", label: "Alpha", iconPrompt: "sketch alpha", startFrame: 0, endFrame: 30 },
        { id: "n2", label: "Beta", iconPrompt: "sketch beta", startFrame: 0, endFrame: 30 },
      ],
    });

    const out = SpatialLayoutEngine.compute(blueprint, { width: 1000, height: 1000 });

    expect(out.nodes).toHaveLength(2);
    expect(out.nodes[0]!.coords.x).toBe(1000 * (1 / 3));
    expect(out.nodes[1]!.coords.x).toBe(1000 * (2 / 3));
    expect(out.nodes[0]!.coords.y).toBe(500);
  });

  it("computes HUB_AND_SPOKE geometry precisely", () => {
    const blueprint = scene({
      sceneId: 2,
      audioScript: "Hub processing.",
      layoutType: "HUB_AND_SPOKE",
      nodes: [
        { id: "hub", label: "Center", iconPrompt: "hub", startFrame: 0, endFrame: 10 },
        { id: "spoke1", label: "S1", iconPrompt: "s1", startFrame: 0, endFrame: 10 },
        { id: "spoke2", label: "S2", iconPrompt: "s2", startFrame: 0, endFrame: 10 },
      ],
      connections: [{ fromId: "hub", toId: "spoke1" }],
    });

    const out = SpatialLayoutEngine.compute(blueprint, { width: 2000, height: 2000 });

    const hubNode = out.nodes.find((n) => n.id === "hub");
    expect(hubNode).toBeDefined();
    expect(hubNode!.coords).toEqual({ x: 1000, y: 1000 });

    // Spokes sit on an ellipse around the hub, sized to the canvas so a wide
    // frame spreads them out instead of bunching them in the middle third.
    const rx = 2000 * 0.3;
    const ry = 2000 * 0.34;
    for (const spoke of out.nodes.filter((n) => n.id !== "hub")) {
      const nx = (spoke.coords.x - 1000) / rx;
      const ny = (spoke.coords.y - 1000) / ry;
      expect(Math.hypot(nx, ny)).toBeCloseTo(1, 6);
    }

    expect(out.connections).toHaveLength(1);
    expect(out.connections[0]!.pathD.startsWith("M")).toBe(true);
    expect(out.connections[0]!.pathD).toContain("Q");
  });

  it("distributes LINEAR_TIMELINE nodes edge to edge inside the padding", () => {
    const blueprint = scene({
      layoutType: "LINEAR_TIMELINE",
      nodes: ["a", "b", "c"].map((id) => ({
        id,
        label: id.toUpperCase(),
        iconPrompt: id,
        startFrame: 0,
        endFrame: 30,
      })),
    });

    const out = SpatialLayoutEngine.compute(blueprint, HD);

    expect(out.nodes[0]!.coords.x).toBe(150);
    expect(out.nodes[2]!.coords.x).toBe(1920 - 150);
    expect(out.nodes[1]!.coords.x).toBe(960);
  });

  it("centres a single LINEAR_TIMELINE node instead of dividing by zero", () => {
    const blueprint = scene({
      layoutType: "LINEAR_TIMELINE",
      nodes: [{ id: "solo", label: "Solo", iconPrompt: "solo", startFrame: 0, endFrame: 30 }],
    });

    const out = SpatialLayoutEngine.compute(blueprint, HD);

    expect(out.nodes[0]!.coords.x).toBe(960);
    expect(Number.isNaN(out.nodes[0]!.coords.x)).toBe(false);
  });

  it("spaces CYCLICAL_PROCESS nodes evenly around a circle starting at 12 o'clock", () => {
    const blueprint = scene({
      layoutType: "CYCLICAL_PROCESS",
      nodes: ["a", "b", "c", "d"].map((id) => ({
        id,
        label: id,
        iconPrompt: id,
        startFrame: 0,
        endFrame: 30,
      })),
    });

    const out = SpatialLayoutEngine.compute(blueprint, { width: 1000, height: 1000 });

    expect(out.nodes[0]!.coords.x).toBeCloseTo(500, 6);
    expect(out.nodes[0]!.coords.y).toBeCloseTo(500 - 1000 * 0.36, 6);
    for (const node of out.nodes) {
      const nx = (node.coords.x - 500) / (1000 * 0.32);
      const ny = (node.coords.y - 500) / (1000 * 0.36);
      expect(Math.hypot(nx, ny)).toBeCloseTo(1, 6);
    }
  });

  it("blocks execution on runtime schema validation errors", () => {
    const invalidBlueprint = {
      sceneId: -5,
      audioScript: "",
      layoutType: "MALFORMED_ENUM",
      nodes: [],
      connections: [],
      audioTimestamps: [],
    };

    expect(() =>
      SpatialLayoutEngine.compute(invalidBlueprint as unknown as SceneBlueprint, HD),
    ).toThrow();
  });

  it("drops connections that reference unknown nodes rather than emitting NaN paths", () => {
    const blueprint = scene({
      layoutType: "COMPARISON",
      nodes: [{ id: "n1", label: "A", iconPrompt: "a", startFrame: 0, endFrame: 30 }],
      connections: [
        { fromId: "n1", toId: "ghost" },
        { fromId: "nobody", toId: "n1" },
      ],
    });

    const out = SpatialLayoutEngine.compute(blueprint, HD);

    expect(out.connections).toHaveLength(0);
  });

  it("shrinks node boxes so a dense layout never overlaps when fitNodes is on", () => {
    const blueprint = scene({
      layoutType: "COMPARISON",
      nodes: Array.from({ length: 6 }, (_, i) => ({
        id: `n${i}`,
        label: `N${i}`,
        iconPrompt: `n${i}`,
        startFrame: 0,
        endFrame: 30,
      })),
    });

    const fitted = SpatialLayoutEngine.computeAdaptive(blueprint, HD);

    // 6 nodes on a 1920px canvas sit ~274px apart — smaller than the 350px
    // default box, so the boxes must have been scaled down to clear each other.
    const size = fitted.nodes[0]!.dimensions.width;
    expect(size).toBeLessThan(350);

    for (let i = 1; i < fitted.nodes.length; i++) {
      const gap = fitted.nodes[i]!.coords.x - fitted.nodes[i - 1]!.coords.x;
      expect(gap).toBeGreaterThanOrEqual(size);
    }
  });

  it("leaves coordinates untouched when only fitting is enabled", () => {
    const blueprint = scene({
      layoutType: "COMPARISON",
      nodes: Array.from({ length: 5 }, (_, i) => ({
        id: `n${i}`,
        label: `N${i}`,
        iconPrompt: `n${i}`,
        startFrame: 0,
        endFrame: 30,
      })),
    });

    const plain = SpatialLayoutEngine.compute(blueprint, HD);
    const fitted = SpatialLayoutEngine.compute(blueprint, HD, { fitNodes: true });

    // Shrinking boxes must never move their centres.
    expect(fitted.nodes.map((n) => n.coords)).toEqual(plain.nodes.map((n) => n.coords));
  });

  it("keeps every node clear of the headline and caption bands", () => {
    // Regression: a 5-node hub-and-spoke drew its top node straight through the
    // scene headline, because the layout knew nothing about the HTML overlays.
    const blueprint = scene({
      layoutType: "HUB_AND_SPOKE",
      nodes: Array.from({ length: 5 }, (_, i) => ({
        id: `n${i}`,
        label: `N${i}`,
        iconPrompt: `n${i}`,
        startFrame: 0,
        endFrame: 30,
      })),
    });

    const out = SpatialLayoutEngine.computeAdaptive(blueprint, HD);
    const top = HD.height * SAFE_AREA.top;
    const bottom = HD.height * (1 - SAFE_AREA.bottom);

    for (const node of out.nodes) {
      expect(node.coords.y - node.dimensions.height / 2).toBeGreaterThanOrEqual(top - 1);
      expect(node.coords.y + node.dimensions.height / 2).toBeLessThanOrEqual(bottom + 1);
    }
  });
});

// =============================================================================
// TemporalSyncEngine
// =============================================================================

describe("TemporalSyncEngine", () => {
  const timeline: WordTimestamp[] = [
    { word: "Welcome", startFrame: 10, endFrame: 20 },
    { word: "To", startFrame: 21, endFrame: 35 },
    { word: "Chalk", startFrame: 36, endFrame: 60 },
  ];

  it("identifies the active word via binary search", () => {
    expect(TemporalSyncEngine.isolateActiveWord(timeline, 5)).toBeNull();
    expect(TemporalSyncEngine.isolateActiveWord(timeline, 15)).toBe("Welcome");
    expect(TemporalSyncEngine.isolateActiveWord(timeline, 21)).toBe("To");
    expect(TemporalSyncEngine.isolateActiveWord(timeline, 50)).toBe("Chalk");
    expect(TemporalSyncEngine.isolateActiveWord(timeline, 61)).toBeNull();
  });

  it("resolves every inclusive boundary frame", () => {
    expect(TemporalSyncEngine.isolateActiveWord(timeline, 10)).toBe("Welcome");
    expect(TemporalSyncEngine.isolateActiveWord(timeline, 20)).toBe("Welcome");
    expect(TemporalSyncEngine.isolateActiveWord(timeline, 35)).toBe("To");
    expect(TemporalSyncEngine.isolateActiveWord(timeline, 60)).toBe("Chalk");
  });

  it("returns null for an empty track", () => {
    expect(TemporalSyncEngine.isolateActiveWord([], 12)).toBeNull();
    expect(TemporalSyncEngine.isolateActiveIndex([], 12)).toBe(-1);
  });

  it("reports the active index for caption highlighting", () => {
    expect(TemporalSyncEngine.isolateActiveIndex(timeline, 15)).toBe(0);
    expect(TemporalSyncEngine.isolateActiveIndex(timeline, 50)).toBe(2);
    expect(TemporalSyncEngine.isolateActiveIndex(timeline, 100)).toBe(-1);
  });

  it("normalizes overlapping tracks so the search stays sound", () => {
    const messy: WordTimestamp[] = [
      { word: "b", startFrame: 8, endFrame: 20 },
      { word: "a", startFrame: 0, endFrame: 10 },
      { word: "c", startFrame: 18, endFrame: 30 },
    ];

    const clean = TemporalSyncEngine.normalizeTimestamps(messy);

    expect(clean.map((t) => t.word)).toEqual(["a", "b", "c"]);
    for (let i = 1; i < clean.length; i++) {
      expect(clean[i]!.startFrame).toBeGreaterThan(clean[i - 1]!.endFrame);
    }
    // Every word must still be reachable after de-overlapping.
    for (const t of clean) {
      expect(TemporalSyncEngine.isolateActiveWord(clean, t.startFrame)).toBe(t.word);
    }
  });

  it("shifts a track when stitching scenes onto a global timeline", () => {
    const shifted = TemporalSyncEngine.shift(timeline, 100);
    expect(shifted[0]!.startFrame).toBe(110);
    expect(TemporalSyncEngine.totalDuration(shifted)).toBe(160);
  });
});

// =============================================================================
// ProductionVideoPipeline
// =============================================================================

describe("ProductionVideoPipeline", () => {
  const driver: LlmDriver = {
    generateStructuredJson: async (p: string) => ({
      sceneId: 99,
      audioScript: `Generated logic for prompt: ${p}`,
      layoutType: "LINEAR_TIMELINE",
      nodes: [
        { id: "ai_1", label: "AI Node", iconPrompt: "ai vector", startFrame: 0, endFrame: 50 },
      ],
      connections: [],
      audioTimestamps: [{ word: "Generated", startFrame: 0, endFrame: 10 }],
    }),
  };

  it("ingests raw LLM output and formats it into a computed layout", async () => {
    const pipeline = new ProductionVideoPipeline(driver);
    const output = await pipeline.orchestrateSceneGeneration("Render production vector models", {
      width: 1000,
      height: 1000,
    });

    expect(output.sceneId).toBe(99);
    expect(output.nodes[0]!.label).toBe("AI Node");
  });

  it("rejects an empty prompt before spending a token", async () => {
    let called = false;
    const spy: LlmDriver = {
      generateStructuredJson: async () => {
        called = true;
        return {};
      },
    };

    await expect(
      new ProductionVideoPipeline(spy).orchestrateSceneGeneration("   ", HD),
    ).rejects.toThrow(/Prompt validation failed/);
    expect(called).toBe(false);
  });

  it("wraps malformed LLM output in a pipeline error", async () => {
    const broken: LlmDriver = {
      generateStructuredJson: async () => ({ sceneId: "not-a-number" }),
    };

    await expect(
      new ProductionVideoPipeline(broken).orchestrateSceneGeneration("go", HD),
    ).rejects.toThrow(/Fatal generation exception/);
  });
});

// =============================================================================
// Scene assembly
// =============================================================================

describe("assembleScenes", () => {
  const blueprints: SceneBlueprint[] = [
    scene({
      sceneId: 1,
      nodes: [{ id: "a", label: "A", iconPrompt: "a", startFrame: 0, endFrame: 40 }],
      audioTimestamps: [{ word: "one", startFrame: 0, endFrame: 30 }],
    }),
    scene({
      sceneId: 2,
      layoutType: "LINEAR_TIMELINE",
      nodes: [{ id: "b", label: "B", iconPrompt: "b", startFrame: 0, endFrame: 60 }],
      audioTimestamps: [{ word: "two", startFrame: 0, endFrame: 90 }],
    }),
  ];

  it("sizes each scene to cover both its drawing and its narration", () => {
    const scenes = assembleScenes(blueprints, HD);

    // Scene 1: narration ends at 30, ink ends at 40 -> the longer one wins.
    expect(scenes[0]!.durationInFrames).toBe(40 + 24);
    // Scene 2: narration (90) outlasts the ink (60).
    expect(scenes[1]!.durationInFrames).toBe(90 + 24);
  });

  it("produces contiguous sequence offsets that sum to the composition length", () => {
    const scenes = assembleScenes(blueprints, HD);
    const offsets = sceneOffsets(scenes);

    expect(offsets).toEqual([0, scenes[0]!.durationInFrames]);
    expect(totalDurationInFrames(scenes)).toBe(
      scenes[0]!.durationInFrames + scenes[1]!.durationInFrames,
    );
  });
});
