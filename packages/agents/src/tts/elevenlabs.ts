import type { SlateConfig } from "../config";
import { estimateWordTimings } from "./estimate";
import type { SpeechResult, SpokenWord, TtsProvider } from "./types";

interface ElevenLabsAlignment {
  characters?: string[];
  character_start_times_seconds?: number[];
  character_end_times_seconds?: number[];
}

interface ElevenLabsResponse {
  audio_base64?: string;
  alignment?: ElevenLabsAlignment;
  normalized_alignment?: ElevenLabsAlignment;
}

/**
 * Groups per-character alignment into per-word spans.
 *
 * ElevenLabs returns one timing per character including whitespace, so a word
 * boundary is a whitespace character. A word's span runs from the first
 * character's start to the last character's end.
 */
export function charactersToWords(alignment: ElevenLabsAlignment): SpokenWord[] {
  const chars = alignment.characters ?? [];
  const starts = alignment.character_start_times_seconds ?? [];
  const ends = alignment.character_end_times_seconds ?? [];
  if (chars.length === 0 || chars.length !== starts.length) return [];

  const words: SpokenWord[] = [];
  let buffer = "";
  let wordStart = 0;
  let wordEnd = 0;

  const flush = () => {
    if (buffer.length > 0) {
      words.push({ word: buffer, startSeconds: wordStart, endSeconds: wordEnd });
      buffer = "";
    }
  };

  for (let i = 0; i < chars.length; i++) {
    const char = chars[i]!;
    if (/\s/.test(char)) {
      flush();
      continue;
    }
    if (buffer.length === 0) wordStart = starts[i] ?? wordEnd;
    buffer += char;
    wordEnd = ends[i] ?? starts[i] ?? wordEnd;
  }
  flush();

  return words;
}

/**
 * Turns ElevenLabs' two most common rejections into something actionable.
 *
 * Both arrive as a generic HTTP error whose fix is a specific setting, and both
 * are easy to mistake for "the integration is broken" when the key is fine.
 */
function describeFailure(status: number, detail: string): string {
  const message = /"message"\s*:\s*"([^"]+)"/.exec(detail)?.[1] ?? detail.slice(0, 300);

  if (status === 401 && message.includes("text_to_speech")) {
    return `${message} — enable the "text_to_speech" permission on this API key in the ElevenLabs dashboard.`;
  }
  if (status === 402 && message.toLowerCase().includes("library voice")) {
    return `${message} — set ELEVENLABS_VOICE_ID to a default voice your plan allows (e.g. Sarah EXAVITQu4vr4xnSDxMaL, Roger CwhRBWXzGAHq8TQ4Fs17, George JBFqnCBsd6RMkjVDRZzb).`;
  }
  return message;
}

/**
 * The preferred provider: it is the only one that returns character-level
 * alignment in the same call as the audio, so captions line up with the voice
 * without a second transcription round trip.
 */
export class ElevenLabsProvider implements TtsProvider {
  readonly name = "elevenlabs";

  constructor(private readonly config: SlateConfig) {}

  async synthesize(text: string): Promise<SpeechResult> {
    const { elevenLabsApiKey, elevenLabsVoiceId, elevenLabsModelId } = this.config;
    if (!elevenLabsApiKey) throw new Error("ELEVENLABS_API_KEY is not set.");

    const response = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(elevenLabsVoiceId)}/with-timestamps?output_format=mp3_44100_128`,
      {
        method: "POST",
        headers: {
          "xi-api-key": elevenLabsApiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ text, model_id: elevenLabsModelId }),
      },
    );

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new Error(
        `ElevenLabs synthesis failed (${response.status}): ${describeFailure(
          response.status,
          detail,
        )}`,
      );
    }

    const payload = (await response.json()) as ElevenLabsResponse;
    if (!payload.audio_base64) {
      throw new Error("ElevenLabs returned no audio payload.");
    }

    const audio = Uint8Array.from(Buffer.from(payload.audio_base64, "base64"));

    // `normalized_alignment` tracks the text as actually spoken (numbers and
    // abbreviations expanded), which is what the viewer hears.
    const alignment = payload.normalized_alignment ?? payload.alignment;
    const words = alignment ? charactersToWords(alignment) : [];

    if (words.length > 0) {
      return {
        audio,
        mimeType: "audio/mpeg",
        words,
        durationSeconds: words[words.length - 1]!.endSeconds,
        aligned: true,
        provider: this.name,
      };
    }

    // Audio arrived but alignment did not — keep the voice, estimate the timing.
    const estimated = estimateWordTimings(text);
    return {
      audio,
      mimeType: "audio/mpeg",
      words: estimated,
      durationSeconds: estimated.at(-1)?.endSeconds ?? 0,
      aligned: false,
      provider: this.name,
      warning:
        "ElevenLabs returned audio but no alignment; caption timings are estimated.",
    };
  }
}
