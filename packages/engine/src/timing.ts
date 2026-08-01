import type { WordTimestamp } from "./schemas";

/**
 * Handles algorithmic word alignment parsing. Uses a binary search to isolate
 * the word being spoken at an exact frame count.
 *
 * This runs once per node, per frame, inside the Remotion render loop — at
 * 30fps across a multi-minute video with a few hundred words that is tens of
 * thousands of lookups, so the O(log n) search is worth having over a scan.
 * It assumes `timestamps` is sorted by `startFrame` and non-overlapping, which
 * is guaranteed by `normalizeTimestamps`.
 */
export class TemporalSyncEngine {
  public static isolateActiveWord(
    timestamps: readonly WordTimestamp[],
    currentFrame: number,
  ): string | null {
    if (!timestamps.length) return null;

    let left = 0;
    let right = timestamps.length - 1;

    while (left <= right) {
      const mid = Math.floor((left + right) / 2);
      const segment = timestamps[mid]!;

      if (currentFrame >= segment.startFrame && currentFrame <= segment.endFrame) {
        return segment.word;
      } else if (currentFrame < segment.startFrame) {
        right = mid - 1;
      } else {
        left = mid + 1;
      }
    }

    return null;
  }

  /** Index of the active word, or -1. Used to highlight the caption run. */
  public static isolateActiveIndex(
    timestamps: readonly WordTimestamp[],
    currentFrame: number,
  ): number {
    let left = 0;
    let right = timestamps.length - 1;

    while (left <= right) {
      const mid = Math.floor((left + right) / 2);
      const segment = timestamps[mid]!;

      if (currentFrame >= segment.startFrame && currentFrame <= segment.endFrame) {
        return mid;
      } else if (currentFrame < segment.startFrame) {
        right = mid - 1;
      } else {
        left = mid + 1;
      }
    }

    return -1;
  }

  /**
   * Sorts and de-overlaps a timestamp track so the binary search above holds.
   * TTS providers occasionally emit adjacent words whose boundaries touch or
   * cross by a frame; left unfixed that makes the search skip a word.
   */
  public static normalizeTimestamps(
    timestamps: readonly WordTimestamp[],
  ): WordTimestamp[] {
    const sorted = [...timestamps].sort((a, b) => a.startFrame - b.startFrame);

    for (let i = 1; i < sorted.length; i++) {
      const previous = sorted[i - 1]!;
      const current = sorted[i]!;
      if (current.startFrame <= previous.endFrame) {
        const boundary = Math.max(current.startFrame, previous.endFrame + 1);
        sorted[i] = { ...current, startFrame: boundary };
        if (sorted[i]!.endFrame < boundary) {
          sorted[i] = { ...sorted[i]!, endFrame: boundary };
        }
      }
    }

    return sorted;
  }

  /** Last frame covered by the track — the scene's natural duration. */
  public static totalDuration(timestamps: readonly WordTimestamp[]): number {
    return timestamps.reduce((max, t) => Math.max(max, t.endFrame), 0);
  }

  /** Shifts a whole track by `offset` frames when stitching scenes together. */
  public static shift(
    timestamps: readonly WordTimestamp[],
    offset: number,
  ): WordTimestamp[] {
    return timestamps.map((t) => ({
      ...t,
      startFrame: t.startFrame + offset,
      endFrame: t.endFrame + offset,
    }));
  }
}
