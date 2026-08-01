import type { SlateConfig } from "../config";
import { estimateWordTimings } from "./estimate";
import type { SpeechResult, SpokenWord, TtsProvider } from "./types";

interface VerboseTranscription {
  duration?: number;
  words?: Array<{ word: string; start: number; end: number }>;
}

/**
 * OpenAI's speech endpoint returns audio with no timing information, so this
 * provider does a second pass: it feeds the generated audio back through the
 * transcription endpoint with word-level granularity to recover a real
 * alignment. That is forced alignment via round trip — one extra call, but it
 * buys genuinely synced captions instead of a guess.
 *
 * If the alignment pass fails for any reason the audio is still returned with
 * estimated timings, scaled to the reported duration.
 */
export class OpenAiProvider implements TtsProvider {
  readonly name = "openai";

  constructor(private readonly config: SlateConfig) {}

  async synthesize(text: string): Promise<SpeechResult> {
    const apiKey = this.config.openaiApiKey;
    if (!apiKey) throw new Error("OPENAI_API_KEY is not set.");

    const speech = await fetch("https://api.openai.com/v1/audio/speech", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: this.config.openaiTtsModel,
        voice: this.config.openaiTtsVoice,
        input: text,
        response_format: "mp3",
      }),
    });

    if (!speech.ok) {
      const detail = await speech.text().catch(() => "");
      throw new Error(
        `OpenAI synthesis failed (${speech.status}): ${detail.slice(0, 300)}`,
      );
    }

    const audio = new Uint8Array(await speech.arrayBuffer());
    const alignment = await this.align(audio, apiKey).catch(() => null);

    if (alignment && alignment.length > 0) {
      return {
        audio,
        mimeType: "audio/mpeg",
        words: alignment,
        durationSeconds: alignment[alignment.length - 1]!.endSeconds,
        aligned: true,
        provider: this.name,
      };
    }

    const estimated = estimateWordTimings(text);
    return {
      audio,
      mimeType: "audio/mpeg",
      words: estimated,
      durationSeconds: estimated.at(-1)?.endSeconds ?? 0,
      aligned: false,
      provider: this.name,
      warning:
        "OpenAI transcription alignment failed; caption timings are estimated.",
    };
  }

  private async align(
    audio: Uint8Array<ArrayBuffer>,
    apiKey: string,
  ): Promise<SpokenWord[]> {
    const form = new FormData();
    form.append("file", new Blob([audio], { type: "audio/mpeg" }), "narration.mp3");
    form.append("model", "whisper-1");
    form.append("response_format", "verbose_json");
    form.append("timestamp_granularities[]", "word");

    const response = await fetch("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
    });

    if (!response.ok) throw new Error(`alignment failed (${response.status})`);

    const payload = (await response.json()) as VerboseTranscription;
    return (payload.words ?? []).map((w) => ({
      word: w.word,
      startSeconds: w.start,
      endSeconds: w.end,
    }));
  }
}
