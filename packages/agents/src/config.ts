/**
 * Runtime configuration, resolved from the environment at call time.
 *
 * Nothing here throws on a missing key. Every external dependency has an
 * offline fallback so the whole pipeline runs end-to-end with no credentials
 * at all — that is what makes the app demoable and testable without spend.
 */

export type TtsProviderName = "elevenlabs" | "openai" | "offline";

export interface SlateConfig {
  readonly anthropicApiKey: string | undefined;
  readonly model: string;
  /** `low` | `medium` | `high` | `xhigh` | `max` — thinking depth vs cost. */
  readonly effort: "low" | "medium" | "high" | "xhigh" | "max";
  readonly ttsProvider: TtsProviderName;
  readonly elevenLabsApiKey: string | undefined;
  readonly elevenLabsVoiceId: string;
  readonly elevenLabsModelId: string;
  readonly openaiApiKey: string | undefined;
  readonly openaiTtsModel: string;
  readonly openaiTtsVoice: string;
  /** Absolute directory for job state, audio and rendered video. */
  readonly dataDir: string;
}

function env(key: string): string | undefined {
  const value = process.env[key];
  return value && value.trim().length > 0 ? value.trim() : undefined;
}

/** Picks the richest provider whose credentials are actually present. */
function resolveTtsProvider(): TtsProviderName {
  const explicit = env("TTS_PROVIDER")?.toLowerCase();
  if (explicit === "elevenlabs" || explicit === "openai" || explicit === "offline") {
    return explicit;
  }
  // ElevenLabs first: it is the only provider that returns real word-level
  // alignment, which is what the caption sync is built on.
  if (env("ELEVENLABS_API_KEY")) return "elevenlabs";
  if (env("OPENAI_API_KEY")) return "openai";
  return "offline";
}

export function loadConfig(): SlateConfig {
  return {
    anthropicApiKey: env("ANTHROPIC_API_KEY"),
    model: env("SLATE_MODEL") ?? "claude-opus-5",
    effort: (env("SLATE_EFFORT") as SlateConfig["effort"]) ?? "high",
    ttsProvider: resolveTtsProvider(),
    elevenLabsApiKey: env("ELEVENLABS_API_KEY"),
    /**
     * "Sarah" — a default voice that free-tier keys can use via the API.
     *
     * Not "Rachel" (21m00Tcm4TlvDq8ikWAM), which reads as a *library* voice and
     * returns 402 "Free users cannot use library voices via the API" — the
     * whole narration silently degrades on an otherwise perfectly good key.
     * Other safe defaults: Roger, George, Daniel, Adam.
     */
    elevenLabsVoiceId: env("ELEVENLABS_VOICE_ID") ?? "EXAVITQu4vr4xnSDxMaL",
    elevenLabsModelId: env("ELEVENLABS_MODEL_ID") ?? "eleven_turbo_v2_5",
    openaiApiKey: env("OPENAI_API_KEY"),
    openaiTtsModel: env("OPENAI_TTS_MODEL") ?? "gpt-4o-mini-tts",
    openaiTtsVoice: env("OPENAI_TTS_VOICE") ?? "alloy",
    dataDir: env("SLATE_DATA_DIR") ?? `${process.cwd()}/.data`,
  };
}

/** True when the real multi-agent path is available. */
export function hasLlmCredentials(config: SlateConfig = loadConfig()): boolean {
  return Boolean(config.anthropicApiKey);
}
