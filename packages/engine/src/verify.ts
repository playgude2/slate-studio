/**
 * Standalone architecture-integrity runner.
 *
 * The Vitest suite in `test/` is the real safety net; this exists so the core
 * invariants can be checked in any bare Node environment (a container, a CI
 * image without dev dependencies) with `pnpm verify`.
 */

import { SpatialLayoutEngine } from "./layout";
import { ProductionVideoPipeline, type LlmDriver } from "./pipeline";
import type { Dimensions, SceneBlueprint, WordTimestamp } from "./schemas";
import { TemporalSyncEngine } from "./timing";

export class SystemTestRunner {
  public static async runAllTests(): Promise<number> {
    const line = "=".repeat(72);
    console.log(line);
    console.log("STARTING SLATE SYSTEM DESIGN TESTING ENGINE");
    console.log(line);

    let failureCount = 0;
    const run = async (testName: string, testFn: () => void | Promise<void>) => {
      try {
        await testFn();
        console.log(`  PASS  ${testName}`);
      } catch (e) {
        console.error(`  FAIL  ${testName}\n        Reason: ${(e as Error).message}`);
        failureCount++;
      }
    };

    const assert = (condition: boolean, message: string) => {
      if (!condition) throw new Error(message);
    };

    await run("SpatialLayoutEngine positions COMPARISON topologies", () => {
      const blueprint: SceneBlueprint = {
        sceneId: 1,
        headline: "",
        audioScript: "Testing structures.",
        layoutType: "COMPARISON",
        nodes: [
          { id: "n1", label: "Alpha", iconPrompt: "sketch alpha", startFrame: 0, endFrame: 30 },
          { id: "n2", label: "Beta", iconPrompt: "sketch beta", startFrame: 0, endFrame: 30 },
        ],
        connections: [],
        audioTimestamps: [],
      };
      const canvas: Dimensions = { width: 1000, height: 1000 };
      const out = SpatialLayoutEngine.compute(blueprint, canvas);

      assert(out.nodes.length === 2, "Node structural size mismatch");
      assert(out.nodes[0]!.coords.x === 1000 * (1 / 3), "Incorrect coordinate for item 0");
      assert(out.nodes[1]!.coords.x === 1000 * (2 / 3), "Incorrect coordinate for item 1");
    });

    await run("SpatialLayoutEngine computes HUB_AND_SPOKE geometry precisely", () => {
      const blueprint: SceneBlueprint = {
        sceneId: 2,
        headline: "",
        audioScript: "Hub processing.",
        layoutType: "HUB_AND_SPOKE",
        nodes: [
          { id: "hub", label: "Center", iconPrompt: "hub", startFrame: 0, endFrame: 10 },
          { id: "spoke1", label: "S1", iconPrompt: "s1", startFrame: 0, endFrame: 10 },
          { id: "spoke2", label: "S2", iconPrompt: "s2", startFrame: 0, endFrame: 10 },
        ],
        connections: [{ fromId: "hub", toId: "spoke1" }],
        audioTimestamps: [],
      };
      const out = SpatialLayoutEngine.compute(blueprint, { width: 2000, height: 2000 });

      const hubNode = out.nodes.find((n) => n.id === "hub");
      assert(
        !!hubNode && hubNode.coords.x === 1000 && hubNode.coords.y === 1000,
        "Hub failed to resolve at center coordinates",
      );
      assert(out.connections.length === 1, "Path matrix resolution failed");
      assert(out.connections[0]!.pathD.startsWith("M"), "Path vector initialization malformed");
    });

    await run("SpatialLayoutEngine blocks structurally dirty payloads", () => {
      const invalidBlueprint = {
        sceneId: -5,
        audioScript: "",
        layoutType: "MALFORMED_ENUM",
        nodes: [],
        connections: [],
        audioTimestamps: [],
      };

      let threw = false;
      try {
        SpatialLayoutEngine.compute(invalidBlueprint as unknown as SceneBlueprint, {
          width: 1920,
          height: 1080,
        });
      } catch {
        threw = true;
      }
      assert(threw, "Validation engine allowed a dirty schema payload to execute");
    });

    await run("TemporalSyncEngine isolates words via binary search", () => {
      const timeline: WordTimestamp[] = [
        { word: "Welcome", startFrame: 10, endFrame: 20 },
        { word: "To", startFrame: 21, endFrame: 35 },
        { word: "Chalk", startFrame: 36, endFrame: 60 },
      ];

      assert(TemporalSyncEngine.isolateActiveWord(timeline, 5) === null, "Out-of-bounds leak");
      assert(TemporalSyncEngine.isolateActiveWord(timeline, 15) === "Welcome", "Inner interval miss");
      assert(TemporalSyncEngine.isolateActiveWord(timeline, 21) === "To", "Edge alignment mismatch");
      assert(TemporalSyncEngine.isolateActiveWord(timeline, 50) === "Chalk", "Long tail failure");
      assert(TemporalSyncEngine.isolateActiveWord(timeline, 61) === null, "Post-timeline overflow");
    });

    await run("ProductionVideoPipeline ingests raw LLM returns", async () => {
      const dynamicMockLlm: LlmDriver = {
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

      const pipe = new ProductionVideoPipeline(dynamicMockLlm);
      const output = await pipe.orchestrateSceneGeneration("Render production vector models", {
        width: 1000,
        height: 1000,
      });

      assert(output.sceneId === 99, "Orchestration identifier tracking lost");
      assert(output.nodes[0]!.label === "AI Node", "Nested element data lost");
    });

    console.log(line);
    if (failureCount === 0) {
      console.log("SYSTEM INTEGRITY ASSURANCE MATRIX: ALL TESTS VERIFIED SUCCESSFUL");
    } else {
      console.error(`MATRIX FAILURE: ${failureCount} COMPONENT TESTING ERRORS ENCOUNTERED`);
    }
    console.log(line);

    return failureCount;
  }
}

const failures = await SystemTestRunner.runAllTests();
if (failures > 0) process.exit(1);
