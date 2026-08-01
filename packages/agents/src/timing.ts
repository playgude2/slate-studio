import { TemporalSyncEngine, type WordTimestamp } from "@slate/engine";

import type { SpokenWord } from "./tts/types";

/** Frames a node starts drawing before its cue word is actually spoken. */
const CUE_LEAD_FRAMES = 5;

export function wordsToTimestamps(
  words: readonly SpokenWord[],
  fps: number,
): WordTimestamp[] {
  const mapped = words.map((word) => {
    const startFrame = Math.max(0, Math.floor(word.startSeconds * fps));
    // A word must occupy at least one frame or the binary search can never
    // land on it, which would silently drop it from the captions.
    const endFrame = Math.max(startFrame + 1, Math.ceil(word.endSeconds * fps));
    return { word: word.word, startFrame, endFrame };
  });

  return TemporalSyncEngine.normalizeTimestamps(mapped);
}

function normalizeToken(token: string): string {
  return token.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/**
 * Locates the narration cue inside the spoken word track.
 *
 * Cues come back from the Visual Mapping agent as verbatim quotes, but the
 * spoken track may differ in punctuation, casing, or number expansion, so the
 * match is on normalized tokens. Multi-word cues match as a contiguous run;
 * a single-token fallback catches the common case where the model quoted a
 * phrase that TTS rendered slightly differently.
 */
export function findCueFrame(
  cue: string,
  timestamps: readonly WordTimestamp[],
): number | null {
  const cueTokens = cue.split(/\s+/).map(normalizeToken).filter(Boolean);
  if (cueTokens.length === 0 || timestamps.length === 0) return null;

  const spoken = timestamps.map((t) => normalizeToken(t.word));

  // Contiguous run match.
  for (let i = 0; i <= spoken.length - cueTokens.length; i++) {
    let matched = true;
    for (let j = 0; j < cueTokens.length; j++) {
      if (spoken[i + j] !== cueTokens[j]) {
        matched = false;
        break;
      }
    }
    if (matched) return timestamps[i]!.startFrame;
  }

  // Fall back to the rarest single token in the cue — a distinctive word is a
  // better anchor than a stopword that appears five times in the sentence.
  let best: { frame: number; occurrences: number } | null = null;
  for (const token of cueTokens) {
    if (token.length < 4) continue;
    const occurrences = spoken.filter((s) => s === token).length;
    if (occurrences === 0) continue;
    const index = spoken.indexOf(token);
    if (!best || occurrences < best.occurrences) {
      best = { frame: timestamps[index]!.startFrame, occurrences };
    }
  }

  return best?.frame ?? null;
}

export interface NodeFrameInput {
  readonly id: string;
  readonly narrationCue: string;
}

export interface NodeFrames {
  readonly startFrame: number;
  readonly endFrame: number;
}

/**
 * Assigns each node the frame window during which it is visible.
 *
 * A node is drawn on just before its cue word is spoken and then stays on
 * screen for the rest of the scene, so the diagram accumulates as the narrator
 * talks instead of flashing pieces in and out. Nodes whose cue cannot be found
 * fall back to an even spread across the scene, and the order is monotonic so a
 * mismatched cue can never make node 3 appear before node 2.
 */
export function assignNodeFrames(
  nodes: readonly NodeFrameInput[],
  timestamps: readonly WordTimestamp[],
  sceneDurationFrames: number,
): Map<string, NodeFrames> {
  const result = new Map<string, NodeFrames>();
  if (nodes.length === 0) return result;

  const spokenEnd = Math.max(sceneDurationFrames, 1);

  const rawStarts = nodes.map((node, index) => {
    const cueFrame = findCueFrame(node.narrationCue, timestamps);
    if (cueFrame !== null) return Math.max(0, cueFrame - CUE_LEAD_FRAMES);
    // Even spread over the first 70% of the scene leaves the tail for the
    // narrator to wrap up over a complete diagram.
    return Math.floor((index / nodes.length) * spokenEnd * 0.7);
  });

  // Enforce monotonic reveal order.
  let previous = -1;
  for (let i = 0; i < nodes.length; i++) {
    const start = Math.max(rawStarts[i]!, previous + 1);
    previous = start;
    result.set(nodes[i]!.id, {
      startFrame: Math.min(start, Math.max(0, spokenEnd - 1)),
      endFrame: spokenEnd,
    });
  }

  return result;
}
