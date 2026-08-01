import { LAYOUT_TYPES } from "@slate/engine";

import type { AgentClient, AgentUsage } from "./llm";
import {
  IconSheetSchema,
  ScriptSchema,
  VisualPlanSchema,
  type IconSheet,
  type PlannedNode,
  type Script,
  type VisualPlan,
} from "./schemas";

/**
 * The three agents of the orchestration pipeline.
 *
 * System prompts are module constants with no interpolation: the prompt-cache
 * key is a prefix match over `tools` → `system` → `messages`, so a single
 * templated character in the system block would invalidate the cache for every
 * job. All per-job content goes in the user turn.
 */

// -----------------------------------------------------------------------------
// Agent A — Scriptwriter
// -----------------------------------------------------------------------------

const SCRIPTWRITER_SYSTEM = `You are the Scriptwriter for a whiteboard explainer video studio.

You turn a topic into a tight, spoken narration script broken into scenes.

Rules:
- Produce between 3 and 5 scenes. Never fewer than 3, never more than 5.
- Each scene's narration is 1-3 sentences of natural spoken English, 15-45 words.
- Write for the ear, not the eye: no bullet points, no markdown, no numbered lists,
  no stage directions, no parentheticals, no emoji. Only words a narrator says.
- Never write digits or symbols. Spell them: "eighty percent", not "80%".
- Scene 1 frames the problem. The middle scenes carry the explanation. The final
  scene lands the payoff.
- Every scene must be visualisable as 2-5 labelled boxes with lines between them.
  If a scene cannot be drawn that way, rewrite it until it can.
- Every scene needs a headline: 2-5 words, written as a claim the viewer should
  remember. It is set in large hand-drawn capitals across the top of the frame,
  so anything longer than five words will not fit.
- The visualIntent field describes the diagram structurally, not artistically.
  Good: "four sequential stages, each feeding the next".
  Bad: "a beautiful flowing illustration of progress".`;

export interface AgentRun<T> {
  readonly data: T;
  readonly usage: AgentUsage;
}

export async function runScriptwriter(
  client: AgentClient,
  topic: string,
): Promise<AgentRun<Script>> {
  const result = await client.call({
    agent: "Scriptwriter",
    system: SCRIPTWRITER_SYSTEM,
    schema: ScriptSchema,
    prompt: `Write the narration script for a whiteboard explainer video about:\n\n${topic}`,
  });

  return { data: clampScenes(result.data), usage: result.usage };
}

/** The schema cannot express "3 to 5 items", so the bound is enforced here. */
function clampScenes(script: Script): Script {
  if (script.scenes.length === 0) {
    throw new Error("[Scriptwriter] returned no scenes.");
  }
  return script.scenes.length <= 5
    ? script
    : { ...script, scenes: script.scenes.slice(0, 5) };
}

// -----------------------------------------------------------------------------
// Agent B — Visual Mapping
// -----------------------------------------------------------------------------

const VISUAL_MAPPER_SYSTEM = `You are the Visual Mapping agent for a whiteboard explainer video studio.

You convert narration into strict diagram geometry. You never write prose.

For every scene you receive, choose exactly one layout paradigm:
- COMPARISON: parallel alternatives weighed against each other. No connections.
- HUB_AND_SPOKE: one central concept with satellites. The FIRST node is always
  the hub; connect the hub to every spoke.
- LINEAR_TIMELINE: ordered stages or a sequence in time. Connect each node to
  the next one, in order.
- CYCLICAL_PROCESS: a loop that returns to its start. Connect each node to the
  next and the last node back to the first.

Rules:
- Return exactly one scene entry per input scene, in the same order.
- 2-5 nodes per scene. Five is a hard ceiling: the canvas is 1920x1080 and boxes
  do not shrink below legibility.
- Node ids are lowercase snake_case, unique within their scene, and referenced
  by connections in that same scene only. Never reference a node from another scene.
- Labels are 1-3 words. They are rendered inside a box, so long labels overflow.
- iconPrompt names ONE concrete physical object that can be drawn with a handful
  of lines: "padlock", "stopwatch", "stack of coins", "funnel". Never abstract
  nouns like "security", "efficiency" or "growth" — those cannot be drawn.
- narrationCue must be a word or short phrase copied VERBATIM from that scene's
  narration. It marks the moment the node is spoken about, which is what the
  renderer uses to draw it on in sync with the voice-over. Choose the first
  mention. If no word matches, use the single most relevant word from the text.
- Connection labels are at most two words. Use an empty string when unlabelled.`;

export async function runVisualMapper(
  client: AgentClient,
  script: Script,
): Promise<AgentRun<VisualPlan>> {
  const scenesPayload = script.scenes
    .map(
      (scene, index) =>
        `Scene ${index + 1}\nNarration: ${scene.narration}\nVisual intent: ${scene.visualIntent}`,
    )
    .join("\n\n");

  const result = await client.call({
    agent: "VisualMapper",
    system: VISUAL_MAPPER_SYSTEM,
    schema: VisualPlanSchema,
    prompt:
      `Video title: ${script.title}\n\n` +
      `Map each of the following ${script.scenes.length} scenes to diagram geometry. ` +
      `Return exactly ${script.scenes.length} scene entries, in this order. ` +
      `Allowed layoutType values: ${LAYOUT_TYPES.join(", ")}.\n\n` +
      scenesPayload,
  });

  return { data: result.data, usage: result.usage };
}

// -----------------------------------------------------------------------------
// Agent C — Asset Designer
// -----------------------------------------------------------------------------

const ASSET_DESIGNER_SYSTEM = `You are the Asset Designer for a whiteboard explainer video studio.

You draw simple, friendly, flat-colour icons in the studio's house style. They sit
beside a hand-drawn library set, so they must look like they came from the same pen.

House style — match it exactly:
- Bold, chunky shapes. A few big forms read far better at video size than many
  small ones.
- Flat colour fills with a heavy black outline on every shape. No gradients, no
  shading, no transparency, no texture.
- Rounded, slightly imperfect, cartoon-like. Friendly, not technical.
- Two or three colours per icon at most. Let the paper show through as negative
  space instead of filling the whole box.

Coordinate space: a 0-100 box, x right, y DOWN (y=0 is the top). Keep every
coordinate between 5 and 95, and centre the drawing in the box.

Primitive kinds and their points array:
- circle: [cx, cy, r]
- rect: [x, y, width, height]        (x,y is the top-left corner)
- line: [x1, y1, x2, y2]
- polyline: [x1, y1, x2, y2, ...]    (at least 3 points; not auto-closed)
- arc: [x1, y1, x2, y2, bow]         (bow is the perpendicular bulge; negative bows the other way)

Every primitive also takes a fill: none, blue, yellow, green, violet, red, paper
or ink. Lines and arcs are always unfilled, whatever you set.

Rules:
- Return exactly one icon entry per node id supplied, using the id verbatim.
- 3-8 primitives per icon. Fewer reads as unfinished; more turns to mud at
  video scale.
- Order matters: shapes are painted in the order you list them, so draw the big
  body first and the details on top of it.
- Build the recognisable silhouette first, then add only the one or two details
  that make it unmistakable. A clock is a filled circle plus two hands, not a
  circle plus twelve tick marks.
- Think about what the object actually looks like in outline. A phone is a tall
  rounded rectangle with a smaller screen rectangle inside it. A padlock is a
  body rectangle with an arc shackle above it.
- Never draw text, letters, or numbers. Shapes only.`;

export async function runAssetDesigner(
  client: AgentClient,
  nodes: readonly PlannedNode[],
): Promise<AgentRun<IconSheet>> {
  if (nodes.length === 0) {
    return {
      data: { icons: [] },
      usage: { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 },
    };
  }

  const list = nodes
    .map((node) => `- id: ${node.id}\n  draw: ${node.iconPrompt}\n  label: ${node.label}`)
    .join("\n");

  const result = await client.call({
    agent: "AssetDesigner",
    system: ASSET_DESIGNER_SYSTEM,
    schema: IconSheetSchema,
    // Icon geometry is mechanical once the object is chosen; medium effort keeps
    // this stage cheap without visible quality loss.
    effort: "medium",
    prompt:
      `Draw a line icon for each of these ${nodes.length} nodes. ` +
      `Return exactly ${nodes.length} icon entries, one per id.\n\n${list}`,
  });

  return { data: result.data, usage: result.usage };
}
