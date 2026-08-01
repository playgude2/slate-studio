import { loadConfig, type SlateConfig } from "../config";
import { ElevenLabsProvider } from "./elevenlabs";
import { OfflineProvider } from "./offline";
import { OpenAiProvider } from "./openai";
import type { TtsProvider } from "./types";

export * from "./types";
export { estimateWordTimings, tokenize } from "./estimate";
export { charactersToWords } from "./elevenlabs";
export { OfflineProvider } from "./offline";

export function createTtsProvider(config: SlateConfig = loadConfig()): TtsProvider {
  switch (config.ttsProvider) {
    case "elevenlabs":
      return new ElevenLabsProvider(config);
    case "openai":
      return new OpenAiProvider(config);
    case "offline":
      return new OfflineProvider();
  }
}

/**
 * Wraps a provider so a synthesis failure degrades to silent timings instead of
 * failing the whole job. A video with captions and no voice-over is still a
 * usable result; a 500 is not.
 *
 * The degraded result carries `provider: "offline"` and a `warning` describing
 * the failure. Reporting the *requested* provider here previously made a silent
 * 401 look like a successful ElevenLabs run — the job claimed narration it did
 * not have, and the only trace was a line in the server terminal.
 */
export function withOfflineFallback(provider: TtsProvider): TtsProvider {
  if (provider.name === "offline") return provider;
  const offline = new OfflineProvider();

  return {
    name: provider.name,
    async synthesize(text) {
      try {
        return await provider.synthesize(text);
      } catch (error) {
        const reason = (error as Error).message;
        console.warn(`[tts] ${provider.name} failed, using silent timings: ${reason}`);
        const degraded = await offline.synthesize(text);
        return { ...degraded, warning: `${provider.name} unavailable — ${reason}` };
      }
    },
  };
}
