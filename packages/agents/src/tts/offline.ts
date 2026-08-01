import { estimateWordTimings } from "./estimate";
import type { SpeechResult, TtsProvider } from "./types";

/**
 * Silent provider: produces a timing track and no audio.
 *
 * This is what makes the whole pipeline runnable with zero credentials — the
 * video renders, the captions animate in sync with the synthetic timeline, and
 * only the voice-over is missing. It is also what the tests run against, since
 * its output is fully deterministic.
 */
export class OfflineProvider implements TtsProvider {
  readonly name = "offline";

  async synthesize(text: string): Promise<SpeechResult> {
    const words = estimateWordTimings(text);
    return {
      audio: null,
      mimeType: null,
      words,
      durationSeconds: words.at(-1)?.endSeconds ?? 0,
      aligned: false,
      provider: this.name,
    };
  }
}
