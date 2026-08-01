import { z } from "zod";

// =============================================================================
// 1. DOMAIN SCHEMAS & INTERFACES (STRATEGIC CONTRACTS)
// =============================================================================
//
// These schemas are the single source of truth for every boundary in the
// system: the LLM structured-output contract, the API payloads, and the
// Remotion composition props. Anything crossing a process boundary is parsed
// here before it is trusted.

export const LayoutTypeSchema = z.enum([
  "COMPARISON",
  "HUB_AND_SPOKE",
  "LINEAR_TIMELINE",
  "CYCLICAL_PROCESS",
]);
export type LayoutType = z.infer<typeof LayoutTypeSchema>;

export const LAYOUT_TYPES = LayoutTypeSchema.options;

/**
 * One filled shape of a generated icon.
 *
 * The library doodles are whole SVG files; art the Asset Designer draws is a
 * short list of these instead, so it can be rendered in the same filled,
 * black-outlined style rather than as thin monochrome strokes.
 */
export const IconShapeSchema = z.object({
  /** SVG path `d`, authored in a 0-100 box. */
  d: z.string(),
  /** Resolved fill colour, or "none" for an unfilled stroke. */
  fill: z.string(),
});
export type IconShape = z.infer<typeof IconShapeSchema>;

export const NodeDataSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  /** Natural-language description used by the icon provider. */
  iconPrompt: z.string().min(1),
  /** Resolved SVG path data (`d` attribute), filled in by the asset stage. */
  iconSvgPath: z.string().optional(),
  /**
   * Name of a full-colour doodle from `DOODLE_LIBRARY`, when one fits the
   * concept. This is the first choice — the artwork is hand-drawn.
   */
  iconDoodle: z.string().optional(),
  /**
   * Colour art the Asset Designer drew for this specific concept, used when the
   * library has nothing that fits. Second choice, and the reason a node about
   * "a smartphone" gets a phone rather than whichever spare library icon a hash
   * happened to land on.
   */
  iconArt: z.array(IconShapeSchema).optional(),
  startFrame: z.number().int().nonnegative(),
  endFrame: z.number().int().positive(),
});
export type NodeData = z.infer<typeof NodeDataSchema>;

export const ConnectionDataSchema = z.object({
  fromId: z.string().min(1),
  toId: z.string().min(1),
  label: z.string().optional(),
});
export type ConnectionData = z.infer<typeof ConnectionDataSchema>;

export const WordTimestampSchema = z.object({
  word: z.string().min(1),
  startFrame: z.number().int().nonnegative(),
  endFrame: z.number().int().positive(),
});
export type WordTimestamp = z.infer<typeof WordTimestampSchema>;

export const SceneBlueprintSchema = z.object({
  sceneId: z.number().int().positive(),
  /**
   * Short ALL-CAPS title drawn across the top of the scene. Defaulted rather
   * than required so blueprints generated before this field existed still parse.
   */
  headline: z.string().default(""),
  audioScript: z.string().min(1),
  layoutType: LayoutTypeSchema,
  nodes: z.array(NodeDataSchema),
  connections: z.array(ConnectionDataSchema),
  audioTimestamps: z.array(WordTimestampSchema),
});
export type SceneBlueprint = z.infer<typeof SceneBlueprintSchema>;

/** A complete video: an ordered list of scenes plus their narration tracks. */
export const VideoBlueprintSchema = z.object({
  videoId: z.string().min(1),
  title: z.string().min(1),
  fps: z.number().int().positive(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  /**
   * One narration track per scene, index-aligned with `scenes`; `null` where a
   * scene has no audio. Kept per-scene rather than stitched into one file so
   * each clip mounts inside its own Remotion `<Sequence>` — concatenating MP3
   * frames by hand drifts out of sync and breaks seeking.
   */
  sceneAudioSrc: z.array(z.string().nullable()),
  scenes: z.array(SceneBlueprintSchema).min(1),
});
export type VideoBlueprint = z.infer<typeof VideoBlueprintSchema>;

// -----------------------------------------------------------------------------
// Geometry primitives
// -----------------------------------------------------------------------------

export interface Dimensions {
  readonly width: number;
  readonly height: number;
}

export interface Coordinates {
  readonly x: number;
  readonly y: number;
}

export interface ComputedLayoutNode extends NodeData {
  /** Centre point of the node on the canvas. */
  readonly coords: Coordinates;
  readonly dimensions: Dimensions;
}

export interface ComputedLayoutConnection {
  readonly fromId: string;
  readonly toId: string;
  /** SVG path `d` attribute: edge-to-edge quadratic curve. */
  readonly pathD: string;
  readonly label?: string;
}

export interface ComputedSceneLayout {
  readonly sceneId: number;
  readonly nodes: readonly ComputedLayoutNode[];
  readonly connections: readonly ComputedLayoutConnection[];
}

/** A scene layout paired with everything the renderer needs to draw it. */
export interface ComputedScene extends ComputedSceneLayout {
  readonly layoutType: LayoutType;
  /** Large title drawn across the top of the scene. */
  readonly headline: string;
  readonly audioScript: string;
  readonly audioTimestamps: readonly WordTimestamp[];
  readonly durationInFrames: number;
}
