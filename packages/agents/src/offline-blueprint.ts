import {
  TemporalSyncEngine,
  VIDEO,
  VideoBlueprintSchema,
  assignSceneDoodles,
  type LayoutType,
  type SceneBlueprint,
  type VideoBlueprint,
} from "@slate/engine";

import { fallbackIconPath } from "./icons";
import { assignNodeFrames, wordsToTimestamps } from "./timing";
import { OfflineProvider } from "./tts/offline";
import type { AudioSink, GenerationResult } from "./orchestrator";
import type { TtsProvider } from "./tts/types";

/**
 * Builds a complete, renderable video without touching an LLM.
 *
 * This is the demo and test path: it exercises every downstream stage — layout
 * geometry, word-sync timing, icon resolution, schema validation, the renderer
 * — so the product is inspectable end to end before anyone provisions a key.
 * The output is deterministic for a given prompt.
 */

const STOPWORDS = new Set([
  "the", "a", "an", "and", "or", "but", "of", "to", "in", "on", "for", "with",
  "how", "what", "why", "does", "do", "is", "are", "was", "were", "be", "been",
  "explain", "about", "video", "make", "create", "please", "can", "you", "me",
  "that", "this", "these", "those", "it", "its", "as", "at", "by", "from",
  "into", "over", "under", "between", "work", "works", "using", "use",
]);

function keywords(prompt: string, limit: number): string[] {
  const seen = new Set<string>();
  const words: string[] = [];

  for (const raw of prompt.split(/[\s,./|—–-]+/)) {
    const word = raw.replace(/[^A-Za-z0-9+#]/g, "");
    if (word.length < 3) continue;
    const key = word.toLowerCase();
    if (STOPWORDS.has(key) || seen.has(key)) continue;
    seen.add(key);
    words.push(word.length > 14 ? word.slice(0, 14) : word);
    if (words.length >= limit) break;
  }

  // Guarantee enough material to build a diagram from a terse prompt.
  const filler = ["Input", "Process", "Output", "Result", "Review"];
  let i = 0;
  while (words.length < limit) words.push(filler[i++ % filler.length]!);
  return words;
}

function titleCase(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

/**
 * Turns a raw prompt into a phrase that reads naturally mid-sentence.
 *
 * A prompt is usually a question ("How does a CDN cache assets?"), but the
 * templates embed it inside a statement. Left alone that produces
 * "In practice How does a CDN cache assets? is a cycle" — so the trailing
 * punctuation goes, and a leading interrogative is rewritten into a noun phrase.
 */
function cleanTopic(prompt: string): string {
  let topic = prompt.trim().replace(/\s+/g, " ").replace(/[?!.]+$/, "");

  // "How does a CDN cache assets" -> "a CDN cache assets" reads badly, so drop
  // the interrogative opener and keep the subject.
  topic = topic.replace(
    /^(how|what|why|when|where|who|explain|describe|tell me about|compare)\s+(does|do|is|are|did|can|should|would)?\s*/i,
    "",
  );

  if (topic.length === 0) return "this idea";

  // Lowercase a leading capital unless it looks like an acronym or proper noun
  // ("CDN", "OAuth" stay as-is; "The" becomes "the").
  const [first = "", ...rest] = topic.split(" ");
  const isAcronymOrProper = /^[A-Z]{2,}$/.test(first) || /[A-Z]/.test(first.slice(1));
  const head = isAcronymOrProper ? first : first.charAt(0).toLowerCase() + first.slice(1);

  return [head, ...rest].join(" ").slice(0, 80);
}

interface SceneTemplate {
  readonly headline: string;
  readonly layoutType: LayoutType;
  readonly narrate: (topic: string, terms: readonly string[]) => string;
  readonly nodeCount: number;
}

const TEMPLATES: readonly SceneTemplate[] = [
  {
    headline: "THE BIG PICTURE",
    layoutType: "HUB_AND_SPOKE",
    nodeCount: 4,
    narrate: (topic, t) =>
      `Let's talk about ${topic}. At the centre sits ${t[0]}, and everything else connects back to it. ` +
      `Around it you will find ${t[1]}, ${t[2]}, and ${t[3]}.`,
  },
  {
    headline: "HOW IT FLOWS",
    layoutType: "LINEAR_TIMELINE",
    nodeCount: 4,
    narrate: (_topic, t) =>
      `The flow runs in order. First comes ${t[0]}, which hands off to ${t[1]}. ` +
      `Then ${t[2]} takes over, and finally ${t[3]} closes the loop.`,
  },
  {
    headline: "WEIGHING THE OPTIONS",
    layoutType: "COMPARISON",
    nodeCount: 3,
    narrate: (_topic, t) =>
      `Now compare the options side by side. ${titleCase(t[0]!)} is the simple choice. ` +
      `${titleCase(t[1]!)} trades simplicity for control. ${titleCase(t[2]!)} sits in between.`,
  },
  {
    headline: "IT GOES AROUND",
    layoutType: "CYCLICAL_PROCESS",
    nodeCount: 4,
    narrate: (topic, t) =>
      `In practice ${topic} is a cycle, not a straight line. ${titleCase(t[0]!)} feeds ${t[1]}, ` +
      `${t[1]} informs ${t[2]}, and ${t[3]} sends you back to the start.`,
  },
];

export interface OfflineOptions {
  readonly prompt: string;
  readonly videoId: string;
  readonly audioSink?: AudioSink;
  readonly tts?: TtsProvider;
}

export async function generateOfflineBlueprint(
  options: OfflineOptions,
): Promise<GenerationResult> {
  const topic = cleanTopic(options.prompt);
  const terms = keywords(options.prompt, 6);
  const tts = options.tts ?? new OfflineProvider();
  const fps = VIDEO.fps;

  const sceneBlueprints: SceneBlueprint[] = [];
  const sceneAudioSrc: (string | null)[] = [];
  let nodeCount = 0;

  for (let index = 0; index < TEMPLATES.length; index++) {
    const template = TEMPLATES[index]!;
    // Rotate the keyword window per scene so scenes do not all describe the
    // same three nouns.
    const sceneTerms = Array.from(
      { length: template.nodeCount },
      (_, i) => terms[(index + i) % terms.length]!,
    );

    const narration = template.narrate(topic, sceneTerms);
    const speech = await tts.synthesize(narration);
    const audioTimestamps = wordsToTimestamps(speech.words, fps);
    const spokenFrames = TemporalSyncEngine.totalDuration(audioTimestamps);
    const sceneFrames = Math.max(spokenFrames, VIDEO.drawDurationFrames * 2);

    const planned = sceneTerms.map((term, i) => ({
      id: `n${i + 1}`,
      label: titleCase(term),
      iconPrompt: term,
      narrationCue: term,
    }));

    const frames = assignNodeFrames(planned, audioTimestamps, sceneFrames);
    // No Asset Designer on this path, so every gap has to be filled from the
    // library — a hash-picked icon beats no icon at all.
    const doodles = assignSceneDoodles(planned, { fillGaps: true });
    nodeCount += planned.length;

    sceneBlueprints.push({
      sceneId: index + 1,
      headline: template.headline,
      audioScript: narration,
      layoutType: template.layoutType,
      nodes: planned.map((node) => {
        const window = frames.get(node.id) ?? { startFrame: 0, endFrame: sceneFrames };
        return {
          id: node.id,
          label: node.label,
          iconPrompt: node.iconPrompt,
          iconSvgPath: fallbackIconPath(node.iconPrompt, node.label),
          ...(doodles.has(node.id) ? { iconDoodle: doodles.get(node.id)! } : {}),
          startFrame: window.startFrame,
          endFrame: window.endFrame,
        };
      }),
      connections: inferForLayout(
        template.layoutType,
        planned.map((n) => n.id),
      ),
      audioTimestamps,
    });

    if (speech.audio && speech.mimeType && options.audioSink) {
      sceneAudioSrc.push(await options.audioSink.save(index, speech.audio, speech.mimeType));
    } else {
      sceneAudioSrc.push(null);
    }
  }

  const blueprint = VideoBlueprintSchema.parse({
    videoId: options.videoId,
    // Built from the original prompt, not the mid-sentence phrasing: a title
    // should read "How A CDN Caches Assets", not "a CDN caches assets".
    title: buildTitle(options.prompt),
    fps,
    width: VIDEO.width,
    height: VIDEO.height,
    sceneAudioSrc,
    scenes: sceneBlueprints,
  } satisfies VideoBlueprint);

  return {
    blueprint,
    diagnostics: {
      model: "offline-template",
      ttsProvider: tts.name,
      wordsAligned: false,
      hasAudio: sceneAudioSrc.some((src) => src !== null),
      ttsWarning: null,
      sceneCount: blueprint.scenes.length,
      nodeCount,
      usage: {
        inputTokens: 0,
        outputTokens: 0,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
      },
    },
  };
}

function buildTitle(topic: string): string {
  const words = topic.split(" ").slice(0, 6).map(titleCase).join(" ");
  return words.length > 0 ? words : "Untitled Explainer";
}

function inferForLayout(
  layoutType: LayoutType,
  ids: readonly string[],
): SceneBlueprint["connections"] {
  if (ids.length < 2) return [];
  switch (layoutType) {
    case "COMPARISON":
      return [];
    case "HUB_AND_SPOKE": {
      const [hub, ...spokes] = ids as [string, ...string[]];
      return spokes.map((toId) => ({ fromId: hub, toId }));
    }
    case "LINEAR_TIMELINE":
      return ids.slice(0, -1).map((fromId, i) => ({ fromId, toId: ids[i + 1]! }));
    case "CYCLICAL_PROCESS":
      return ids.map((fromId, i) => ({ fromId, toId: ids[(i + 1) % ids.length]! }));
  }
}
