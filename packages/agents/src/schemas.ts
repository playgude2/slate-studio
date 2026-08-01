import { LayoutTypeSchema } from "@slate/engine";
import { z } from "zod";

/**
 * LLM-facing contracts — one per agent.
 *
 * These are deliberately narrower than the engine's `SceneBlueprint`. The model
 * is never asked to invent frame numbers: timing is derived from the real TTS
 * alignment afterwards. Asking an LLM for frame counts produces plausible
 * nonsense that desyncs the captions, so the boundary is drawn here on purpose.
 *
 * Structured Outputs ignores numeric/length constraints (the SDK strips them
 * and validates client-side), so counts are steered through the prompts and
 * enforced in `repair.ts` rather than the schema.
 */

// -----------------------------------------------------------------------------
// Agent A — Scriptwriter
// -----------------------------------------------------------------------------

export const ScriptSceneSchema = z.object({
  headline: z
    .string()
    .describe(
      "Two to five words, drawn large across the top of the scene. A statement, not a label: 'THE MIDDLEMAN PROBLEM', not 'Introduction'.",
    ),
  narration: z
    .string()
    .describe("Spoken voice-over for this scene. One to three plain sentences."),
  visualIntent: z
    .string()
    .describe(
      "What the viewer should see, described structurally — e.g. 'three options compared side by side'.",
    ),
});
export type ScriptScene = z.infer<typeof ScriptSceneSchema>;

export const ScriptSchema = z.object({
  title: z.string().describe("Punchy video title, at most six words."),
  scenes: z.array(ScriptSceneSchema).describe("Ordered scenes covering the explanation."),
});
export type Script = z.infer<typeof ScriptSchema>;

// -----------------------------------------------------------------------------
// Agent B — Visual Mapping
// -----------------------------------------------------------------------------

export const PlannedNodeSchema = z.object({
  id: z
    .string()
    .describe("Short lowercase slug, unique within the scene, e.g. 'cache_layer'."),
  label: z
    .string()
    .describe("On-canvas text. One to three words — it has to fit inside a box."),
  iconPrompt: z
    .string()
    .describe("Concrete physical object to draw as a black-and-white line glyph."),
  /**
   * Ties a node to the narration so it can be drawn on exactly as it is
   * mentioned. This is the hook the word-level sync hangs off.
   */
  narrationCue: z
    .string()
    .describe(
      "The exact word or short phrase from this scene's narration that introduces this node.",
    ),
});
export type PlannedNode = z.infer<typeof PlannedNodeSchema>;

export const PlannedConnectionSchema = z.object({
  fromId: z.string().describe("id of the source node in this scene"),
  toId: z.string().describe("id of the target node in this scene"),
  label: z.string().describe("Optional two-word edge label. Empty string for none."),
});
export type PlannedConnection = z.infer<typeof PlannedConnectionSchema>;

export const PlannedSceneSchema = z.object({
  layoutType: LayoutTypeSchema.describe(
    "COMPARISON for parallel alternatives, HUB_AND_SPOKE for one centre with satellites, LINEAR_TIMELINE for ordered steps, CYCLICAL_PROCESS for a loop.",
  ),
  nodes: z.array(PlannedNodeSchema).describe("Two to five nodes. Never more than five."),
  connections: z
    .array(PlannedConnectionSchema)
    .describe("Edges between nodes in this scene. Empty array for COMPARISON."),
});
export type PlannedScene = z.infer<typeof PlannedSceneSchema>;

export const VisualPlanSchema = z.object({
  scenes: z
    .array(PlannedSceneSchema)
    .describe("Exactly one entry per input scene, in the same order."),
});
export type VisualPlan = z.infer<typeof VisualPlanSchema>;

// -----------------------------------------------------------------------------
// Agent C — Asset Designer
// -----------------------------------------------------------------------------

export const PrimitiveKindSchema = z.enum(["circle", "rect", "line", "polyline", "arc"]);
export type PrimitiveKind = z.infer<typeof PrimitiveKindSchema>;

/**
 * A flat geometric DSL rather than raw SVG path strings.
 *
 * Models are unreliable at emitting valid `d` attributes but very good at
 * naming shapes and coordinates, so we take coordinates and compile the path
 * ourselves in `icons.ts`. A malformed primitive degrades to a dropped shape
 * instead of a broken glyph.
 */
export const IconFillSchema = z.enum([
  "none",
  "blue",
  "yellow",
  "green",
  "violet",
  "red",
  "paper",
  "ink",
]);
export type IconFill = z.infer<typeof IconFillSchema>;

export const IconPrimitiveSchema = z.object({
  kind: PrimitiveKindSchema,
  points: z
    .array(z.number())
    .describe(
      "Numbers in a 0-100 box. circle:[cx,cy,r] rect:[x,y,w,h] line:[x1,y1,x2,y2] polyline:[x1,y1,x2,y2,...] arc:[x1,y1,x2,y2,bow] where bow is how far the curve bulges.",
    ),
  /**
   * Structured Outputs has no optional fields, so "none" is the explicit
   * no-fill value rather than an absent key.
   */
  fill: IconFillSchema.describe(
    "Flat colour filling this shape, or 'none' for an unfilled outline. Every shape is outlined in black regardless.",
  ),
});
export type IconPrimitive = z.infer<typeof IconPrimitiveSchema>;

export const IconSpecSchema = z.object({
  nodeId: z.string().describe("The node id this glyph belongs to."),
  primitives: z
    .array(IconPrimitiveSchema)
    .describe("Three to eight primitives that read as the object at a glance."),
});
export type IconSpec = z.infer<typeof IconSpecSchema>;

export const IconSheetSchema = z.object({
  icons: z.array(IconSpecSchema).describe("One entry per node id supplied."),
});
export type IconSheet = z.infer<typeof IconSheetSchema>;
