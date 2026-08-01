import { hasLlmCredentials, loadConfig } from "./config";
import { generateOfflineBlueprint } from "./offline-blueprint";
import {
  generateVideoBlueprint,
  type GenerateOptions,
  type GenerationResult,
} from "./orchestrator";

/**
 * Single entry point used by the API layer.
 *
 * Picks the multi-agent path when an Anthropic key is present and the
 * deterministic template path otherwise, so callers never have to branch on
 * credentials. Both paths return the same validated `VideoBlueprint`.
 */
export async function generate(options: GenerateOptions): Promise<GenerationResult> {
  const config = options.config ?? loadConfig();

  if (!hasLlmCredentials(config)) {
    options.onProgress?.({
      stage: "scripting",
      progress: 0.1,
      detail: "No ANTHROPIC_API_KEY — building a template storyboard offline",
    });

    return generateOfflineBlueprint({
      prompt: options.prompt,
      videoId: options.videoId,
      ...(options.audioSink ? { audioSink: options.audioSink } : {}),
      ...(options.tts ? { tts: options.tts } : {}),
    });
  }

  return generateVideoBlueprint({ ...options, config });
}
