import { ESTIMATED_WPM } from "@slate/engine/constants";

import type { SpokenWord } from "./types";

/** Extra pause, in seconds, after a word ending in the given punctuation. */
const PAUSES: ReadonlyArray<readonly [RegExp, number]> = [
  [/[.!?]["')\]]?$/, 0.32],
  [/[,;:]["')\]]?$/, 0.16],
];

function trailingPause(word: string): number {
  for (const [pattern, pause] of PAUSES) {
    if (pattern.test(word)) return pause;
  }
  return 0;
}

export function tokenize(text: string): string[] {
  return text.split(/\s+/).filter((w) => w.length > 0);
}

/**
 * Estimates word timings without a real alignment pass.
 *
 * Time is distributed by word length rather than evenly — "a" and
 * "infrastructure" are not spoken for the same duration — plus a pause after
 * sentence and clause boundaries. When `targetDuration` is known (because we
 * have the audio) the whole track is scaled to fit it exactly, which keeps
 * drift bounded to within a word instead of accumulating across the scene.
 */
export function estimateWordTimings(
  text: string,
  targetDuration?: number,
): SpokenWord[] {
  const words = tokenize(text);
  if (words.length === 0) return [];

  const weights = words.map((word) => {
    const syllabic = Math.max(1, word.replace(/[^a-zA-Z0-9]/g, "").length);
    return syllabic + 2;
  });
  const pauses = words.map(trailingPause);

  const weightTotal = weights.reduce((a, b) => a + b, 0);
  const pauseTotal = pauses.reduce((a, b) => a + b, 0);

  const naturalSpeech = (words.length / ESTIMATED_WPM) * 60;
  let speechBudget = naturalSpeech;

  if (targetDuration !== undefined && targetDuration > 0) {
    // Reserve the pauses, then fit the spoken portion into what remains.
    speechBudget = Math.max(targetDuration - pauseTotal, targetDuration * 0.5);
  }

  const perWeight = speechBudget / weightTotal;

  const result: SpokenWord[] = [];
  let cursor = 0;
  for (let i = 0; i < words.length; i++) {
    const duration = weights[i]! * perWeight;
    result.push({
      word: words[i]!,
      startSeconds: cursor,
      endSeconds: cursor + duration,
    });
    cursor += duration + pauses[i]!;
  }

  return result;
}

export function estimatedDuration(words: readonly SpokenWord[]): number {
  return words.reduce((max, w) => Math.max(max, w.endSeconds), 0);
}
