import { VIDEO } from "./constants";
import { SpatialLayoutEngine } from "./layout";
import {
  SceneBlueprintSchema,
  type ComputedScene,
  type ComputedSceneLayout,
  type Dimensions,
  type SceneBlueprint,
} from "./schemas";
import { TemporalSyncEngine } from "./timing";

// =============================================================================
// 3. AGENT ORCHESTRATION PIPELINE LOGIC (AI CORE SUBSYSTEM)
// =============================================================================

/**
 * The single seam between the deterministic engine and any LLM.
 *
 * Everything downstream of this interface is pure geometry, so the engine can
 * be tested exhaustively without a network call, and the real Anthropic driver
 * in `@slate/agents` is substitutable with a fixture in one line.
 */
export interface LlmDriver {
  generateStructuredJson(prompt: string): Promise<unknown>;
}

/** Retained under the name used by the original specification. */
export type MockLlmDriver = LlmDriver;

export class ProductionVideoPipeline {
  constructor(private readonly llmDriver: LlmDriver) {}

  public async orchestrateSceneGeneration(
    userPrompt: string,
    canvas: Dimensions,
  ): Promise<ComputedSceneLayout> {
    if (!userPrompt.trim()) {
      throw new Error("[Pipeline] Prompt validation failed: String parameter cannot be empty.");
    }

    try {
      const rawResponse = await this.llmDriver.generateStructuredJson(userPrompt);
      const parsedBlueprint = SceneBlueprintSchema.parse(rawResponse);
      return SpatialLayoutEngine.compute(parsedBlueprint, canvas);
    } catch (error) {
      throw new Error(`[Pipeline] Fatal generation exception: ${(error as Error).message}`);
    }
  }
}

/**
 * Turns validated scene blueprints into everything the renderer needs:
 * resolved coordinates, a normalized word track, and a frame duration.
 *
 * Timestamps arrive scene-relative from the TTS stage; the renderer mounts
 * each scene in its own `<Sequence>`, so they stay scene-relative here.
 */
export function assembleScenes(
  blueprints: readonly SceneBlueprint[],
  canvas: Dimensions,
): ComputedScene[] {
  return blueprints.map((blueprint) => {
    const layout = SpatialLayoutEngine.computeAdaptive(blueprint, canvas);
    const audioTimestamps = TemporalSyncEngine.normalizeTimestamps(
      blueprint.audioTimestamps,
    );

    const spokenEnd = TemporalSyncEngine.totalDuration(audioTimestamps);
    const drawnEnd = blueprint.nodes.reduce((max, n) => Math.max(max, n.endFrame), 0);
    const durationInFrames = Math.max(
      spokenEnd,
      drawnEnd,
      VIDEO.drawDurationFrames,
    ) + VIDEO.outroFrames;

    return {
      ...layout,
      layoutType: blueprint.layoutType,
      headline: blueprint.headline,
      audioScript: blueprint.audioScript,
      audioTimestamps,
      durationInFrames,
    };
  });
}

/** Total frame count of an assembled video — the Remotion composition length. */
export function totalDurationInFrames(scenes: readonly ComputedScene[]): number {
  return scenes.reduce((sum, scene) => sum + scene.durationInFrames, 0);
}

/** Absolute start frame of each scene, for `<Sequence from={...}>`. */
export function sceneOffsets(scenes: readonly ComputedScene[]): number[] {
  const offsets: number[] = [];
  let cursor = 0;
  for (const scene of scenes) {
    offsets.push(cursor);
    cursor += scene.durationInFrames;
  }
  return offsets;
}
