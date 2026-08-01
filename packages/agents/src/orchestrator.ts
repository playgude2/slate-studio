import {
  TemporalSyncEngine,
  VIDEO,
  assignSceneDoodles,
  VideoBlueprintSchema,
  type SceneBlueprint,
  type VideoBlueprint,
} from "@slate/engine";

import { runAssetDesigner, runScriptwriter, runVisualMapper } from "./agents";
import { loadConfig, type SlateConfig } from "./config";
import { resolveIconArt, resolveIconPaths, fallbackIconPath } from "./icons";
import { AgentClient, sumUsage, type AgentUsage } from "./llm";
import type { PlannedScene, Script } from "./schemas";
import { assignNodeFrames, wordsToTimestamps } from "./timing";
import { createTtsProvider, withOfflineFallback } from "./tts/index";
import type { TtsProvider } from "./tts/types";

export type PipelineStage =
  | "scripting"
  | "mapping"
  | "illustrating"
  | "narrating"
  | "composing";

export interface ProgressEvent {
  readonly stage: PipelineStage;
  /** 0-1 across the whole pipeline. */
  readonly progress: number;
  readonly detail: string;
}

/** Where synthesized narration is written. Returns a URL the player can load. */
export interface AudioSink {
  save(sceneIndex: number, bytes: Uint8Array, mimeType: string): Promise<string>;
}

export interface GenerateOptions {
  readonly prompt: string;
  readonly videoId: string;
  readonly config?: SlateConfig;
  readonly audioSink?: AudioSink;
  readonly tts?: TtsProvider;
  readonly onProgress?: (event: ProgressEvent) => void;
}

export interface GenerationDiagnostics {
  readonly model: string;
  /** The provider that actually produced the narration, not the one requested. */
  readonly ttsProvider: string;
  /** True when word timings came from real alignment rather than an estimate. */
  readonly wordsAligned: boolean;
  /** True when at least one scene has a real audio track. */
  readonly hasAudio: boolean;
  /** Why narration is missing or degraded, when it is. */
  readonly ttsWarning: string | null;
  readonly sceneCount: number;
  readonly nodeCount: number;
  readonly usage: AgentUsage;
}

export interface GenerationResult {
  readonly blueprint: VideoBlueprint;
  readonly diagnostics: GenerationDiagnostics;
}

const STAGE_PROGRESS: Record<PipelineStage, number> = {
  scripting: 0.15,
  mapping: 0.35,
  illustrating: 0.5,
  narrating: 0.85,
  composing: 1,
};

/**
 * The full deterministic-multi-agent workflow:
 *
 *   prompt → script → diagram geometry → icon art → narration + alignment →
 *   validated VideoBlueprint
 *
 * Each stage is independently validated, and only the final blueprint crosses
 * into the renderer — parsed one last time by `VideoBlueprintSchema` so a bad
 * payload can never reach Remotion.
 */
export async function generateVideoBlueprint(
  options: GenerateOptions,
): Promise<GenerationResult> {
  const config = options.config ?? loadConfig();
  const report = (stage: PipelineStage, detail: string) =>
    options.onProgress?.({ stage, progress: STAGE_PROGRESS[stage], detail });

  const client = new AgentClient(config);
  const usages: AgentUsage[] = [];

  // --- Agent A: narrative structure -----------------------------------------
  report("scripting", "Writing the narration script");
  const script = await runScriptwriter(client, options.prompt);
  usages.push(script.usage);

  // --- Agent B: geometry ----------------------------------------------------
  report("mapping", `Mapping ${script.data.scenes.length} scenes to diagrams`);
  const plan = await runVisualMapper(client, script.data);
  usages.push(plan.usage);

  const scenes = reconcileScenes(script.data, plan.data.scenes);

  // --- Agent C: icon art ----------------------------------------------------
  // Node ids are only unique *within* a scene, so icon requests are namespaced
  // by scene. Without this, two scenes that both name a node "focus" would
  // share one glyph — and it would be whichever the model happened to draw.
  const iconRequests = scenes.flatMap((scene, index) =>
    scene.plan.nodes.map((node) => ({
      ...node,
      id: iconKey(index, node.id),
    })),
  );
  report("illustrating", `Designing ${iconRequests.length} icons`);
  const icons = await runAssetDesigner(client, iconRequests);
  usages.push(icons.usage);
  const iconPaths = resolveIconPaths(iconRequests, icons.data.icons);
  // Filled colour art, drawn per concept. This is what covers everything the
  // hand-drawn library does not have a picture for.
  const iconArt = resolveIconArt(icons.data.icons);

  // --- Narration + word alignment ------------------------------------------
  const tts = options.tts ?? withOfflineFallback(createTtsProvider(config));
  const fps = VIDEO.fps;

  const sceneBlueprints: SceneBlueprint[] = [];
  const sceneAudioSrc: (string | null)[] = [];
  let everyTrackAligned = true;
  // Recorded from the results themselves rather than from the requested
  // provider, so a silent fallback cannot be reported as a success.
  const providersUsed = new Set<string>();
  let ttsWarning: string | null = null;

  for (let index = 0; index < scenes.length; index++) {
    const { headline, narration, plan: scenePlan } = scenes[index]!;
    report(
      "narrating",
      `Narrating scene ${index + 1} of ${scenes.length} via ${tts.name}`,
    );

    const speech = await tts.synthesize(narration);
    if (!speech.aligned) everyTrackAligned = false;
    providersUsed.add(speech.provider);
    ttsWarning ??= speech.warning ?? null;

    const audioTimestamps = wordsToTimestamps(speech.words, fps);
    const spokenFrames = TemporalSyncEngine.totalDuration(audioTimestamps);
    const sceneFrames = Math.max(spokenFrames, VIDEO.drawDurationFrames * 2);

    const frames = assignNodeFrames(scenePlan.nodes, audioTimestamps, sceneFrames);
    // Library icons are claimed only on a confident match. Gaps are deliberately
    // left for the Asset Designer: a hash-picked spare icon would silently
    // override art drawn for this exact concept.
    const doodles = assignSceneDoodles(scenePlan.nodes);

    sceneBlueprints.push({
      sceneId: index + 1,
      headline: headline.toUpperCase(),
      audioScript: narration,
      layoutType: scenePlan.layoutType,
      nodes: scenePlan.nodes.map((node) => {
        const window = frames.get(node.id) ?? {
          startFrame: 0,
          endFrame: sceneFrames,
        };
        return {
          id: node.id,
          label: node.label,
          iconPrompt: node.iconPrompt,
          iconSvgPath:
            iconPaths.get(iconKey(index, node.id)) ??
            fallbackIconPath(node.iconPrompt, node.label),
          ...(doodles.has(node.id) ? { iconDoodle: doodles.get(node.id)! } : {}),
          ...(iconArt.has(iconKey(index, node.id))
            ? { iconArt: iconArt.get(iconKey(index, node.id))! }
            : {}),
          startFrame: window.startFrame,
          endFrame: window.endFrame,
        };
      }),
      connections: sanitizeConnections(scenePlan),
      audioTimestamps,
    });

    if (speech.audio && speech.mimeType && options.audioSink) {
      sceneAudioSrc.push(
        await options.audioSink.save(index, speech.audio, speech.mimeType),
      );
    } else {
      sceneAudioSrc.push(null);
    }
  }

  // --- Final validation -----------------------------------------------------
  report("composing", "Computing layout geometry");

  const blueprint = VideoBlueprintSchema.parse({
    videoId: options.videoId,
    title: script.data.title,
    fps,
    width: VIDEO.width,
    height: VIDEO.height,
    sceneAudioSrc,
    scenes: sceneBlueprints,
  } satisfies VideoBlueprint);

  const hasAudio = sceneAudioSrc.some((src) => src !== null);

  return {
    blueprint,
    diagnostics: {
      model: config.model,
      ttsProvider: [...providersUsed].sort().join(" + ") || tts.name,
      wordsAligned: everyTrackAligned,
      hasAudio,
      // Cover the case where synthesis "succeeded" but nothing was persisted —
      // otherwise a silent video ships with no explanation at all.
      ttsWarning:
        ttsWarning ??
        (hasAudio
          ? null
          : `No narration track was produced (provider: ${config.ttsProvider}).`),
      sceneCount: blueprint.scenes.length,
      nodeCount: iconRequests.length,
      usage: sumUsage(usages),
    },
  };
}

// -----------------------------------------------------------------------------
// Repair layer
// -----------------------------------------------------------------------------

interface ReconciledScene {
  readonly headline: string;
  readonly narration: string;
  readonly plan: PlannedScene;
}

/**
 * Pairs each narrated scene with its geometry.
 *
 * Structured Outputs guarantees the *shape* of Agent B's response but not that
 * it returned one entry per scene. Rather than failing the job on an off-by-one
 * from the model, a scene without geometry gets a single-node placeholder built
 * from its own narration, and surplus geometry is dropped.
 */
function reconcileScenes(
  script: Script,
  planned: readonly PlannedScene[],
): ReconciledScene[] {
  return script.scenes.map((scene, index) => {
    const plan = planned[index];
    if (plan && plan.nodes.length > 0) {
      return {
        headline: scene.headline,
        narration: scene.narration,
        // Five nodes is the legibility ceiling the prompt asks for; enforce it.
        plan: { ...plan, nodes: dedupeNodes(plan.nodes).slice(0, 5) },
      };
    }
    return {
      headline: scene.headline,
      narration: scene.narration,
      plan: placeholderScene(scene.narration),
    };
  });
}

function dedupeNodes(nodes: PlannedScene["nodes"]): PlannedScene["nodes"] {
  const seen = new Set<string>();
  return nodes.filter((node) => {
    if (seen.has(node.id)) return false;
    seen.add(node.id);
    return true;
  });
}

function placeholderScene(narration: string): PlannedScene {
  const keyword =
    narration
      .split(/\s+/)
      .map((w) => w.replace(/[^A-Za-z0-9-]/g, ""))
      .filter((w) => w.length > 4)[0] ?? "Idea";

  return {
    layoutType: "HUB_AND_SPOKE",
    nodes: [
      {
        id: "focus",
        label: keyword.slice(0, 18),
        iconPrompt: "box",
        narrationCue: keyword,
      },
    ],
    connections: [],
  };
}

function iconKey(sceneIndex: number, nodeId: string): string {
  return `s${sceneIndex + 1}_${nodeId}`;
}

/**
 * Drops edges that point at nodes which did not survive reconciliation, and
 * normalizes the sentinel empty-string label the schema uses for "unlabelled"
 * (Structured Outputs has no optional fields, so absence is encoded as "").
 *
 * When the model returns no edges at all for a layout whose whole meaning is
 * the edges, they are inferred from the paradigm — a LINEAR_TIMELINE with no
 * connections renders as disconnected boxes, which reads as a bug.
 */
function sanitizeConnections(scene: PlannedScene): SceneBlueprint["connections"] {
  const ids = new Set(scene.nodes.map((n) => n.id));

  const explicit = scene.connections
    .filter((c) => ids.has(c.fromId) && ids.has(c.toId) && c.fromId !== c.toId)
    .map((c) => {
      const label = c.label.trim();
      return label.length > 0
        ? { fromId: c.fromId, toId: c.toId, label }
        : { fromId: c.fromId, toId: c.toId };
    });

  if (explicit.length > 0) return explicit;
  return inferConnections(scene);
}

function inferConnections(scene: PlannedScene): SceneBlueprint["connections"] {
  const ids = scene.nodes.map((n) => n.id);
  if (ids.length < 2) return [];

  switch (scene.layoutType) {
    case "COMPARISON":
      // Parallel alternatives are deliberately unconnected.
      return [];
    case "HUB_AND_SPOKE": {
      const [hub, ...spokes] = ids as [string, ...string[]];
      return spokes.map((toId) => ({ fromId: hub, toId }));
    }
    case "LINEAR_TIMELINE":
      return ids.slice(0, -1).map((fromId, i) => ({ fromId, toId: ids[i + 1]! }));
    case "CYCLICAL_PROCESS":
      return ids.map((fromId, i) => ({ fromId, toId: ids[(i + 1) % ids.length]! }));
    default:
      return [];
  }
}
