import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { z } from "zod";

import { loadConfig, type SlateConfig } from "./config";

/** Claude declined the request on policy grounds. Not a bug — surface it. */
export class AgentRefusalError extends Error {
  constructor(
    readonly agent: string,
    readonly category: string | null,
    explanation: string | null,
  ) {
    super(
      `[${agent}] Claude declined this request${category ? ` (${category})` : ""}.` +
        (explanation ? ` ${explanation}` : ""),
    );
    this.name = "AgentRefusalError";
  }
}

/** The model answered but the payload did not satisfy the agent's schema. */
export class AgentContractError extends Error {
  constructor(agent: string, detail: string) {
    super(`[${agent}] Structured output did not satisfy the contract: ${detail}`);
    this.name = "AgentContractError";
  }
}

export class MissingCredentialsError extends Error {
  constructor() {
    super("ANTHROPIC_API_KEY is not set — cannot run the generation agents.");
    this.name = "MissingCredentialsError";
  }
}

export interface StructuredCallOptions<TSchema extends z.ZodType> {
  /** Agent name, used in errors and logs. */
  readonly agent: string;
  /** Stable instruction block — cached across calls. Keep it byte-identical. */
  readonly system: string;
  readonly prompt: string;
  readonly schema: TSchema;
  readonly maxTokens?: number;
  readonly effort?: SlateConfig["effort"];
}

export interface AgentUsage {
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly cacheReadTokens: number;
  readonly cacheWriteTokens: number;
}

export interface StructuredResult<T> {
  readonly data: T;
  readonly usage: AgentUsage;
  /** Model that actually served the response — differs if a fallback ran. */
  readonly servedBy: string;
}

/**
 * Thin wrapper over the Messages API that every agent shares.
 *
 * Responsibilities kept here rather than duplicated per agent:
 *  - Structured Outputs, so a schema violation can never reach the engine.
 *  - Refusal handling before `content` is touched, since a decline is a 200.
 *  - Server-side fallbacks, so a false-positive safety trip self-recovers.
 *  - Prompt caching on the shared system block.
 */
export class AgentClient {
  private readonly client: Anthropic;

  constructor(private readonly config: SlateConfig = loadConfig()) {
    if (!config.anthropicApiKey) throw new MissingCredentialsError();
    this.client = new Anthropic({
      apiKey: config.anthropicApiKey,
      // A single agent turn with adaptive thinking can run for minutes.
      timeout: 10 * 60 * 1000,
      maxRetries: 3,
    });
  }

  async call<TSchema extends z.ZodType>(
    options: StructuredCallOptions<TSchema>,
  ): Promise<StructuredResult<z.infer<TSchema>>> {
    const { agent, system, prompt, schema } = options;

    const message = await this.client.beta.messages.parse({
      model: this.config.model,
      max_tokens: options.maxTokens ?? 16_000,
      // Adaptive thinking is the only supported mode on current models; depth
      // is steered by `effort` instead of a token budget.
      thinking: { type: "adaptive" },
      output_config: {
        effort: options.effort ?? this.config.effort,
        format: zodOutputFormat(schema),
      },
      system: [
        {
          type: "text",
          text: system,
          cache_control: { type: "ephemeral" },
        },
      ],
      messages: [{ role: "user", content: prompt }],
      // Opus 5's safety classifiers can decline benign requests; "default"
      // re-serves the turn on Anthropic's recommended fallback by category
      // rather than pinning a model we would later have to migrate.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    });

    if (message.stop_reason === "refusal") {
      throw new AgentRefusalError(
        agent,
        message.stop_details?.category ?? null,
        message.stop_details?.explanation ?? null,
      );
    }

    if (message.stop_reason === "max_tokens") {
      throw new AgentContractError(
        agent,
        "response hit the max_tokens ceiling before the JSON closed",
      );
    }

    if (!message.parsed_output) {
      throw new AgentContractError(agent, "no parseable JSON in the response");
    }

    return {
      data: message.parsed_output,
      servedBy: message.model,
      usage: {
        inputTokens: message.usage.input_tokens,
        outputTokens: message.usage.output_tokens,
        cacheReadTokens: message.usage.cache_read_input_tokens ?? 0,
        cacheWriteTokens: message.usage.cache_creation_input_tokens ?? 0,
      },
    };
  }
}

export function sumUsage(usages: readonly AgentUsage[]): AgentUsage {
  return usages.reduce<AgentUsage>(
    (total, u) => ({
      inputTokens: total.inputTokens + u.inputTokens,
      outputTokens: total.outputTokens + u.outputTokens,
      cacheReadTokens: total.cacheReadTokens + u.cacheReadTokens,
      cacheWriteTokens: total.cacheWriteTokens + u.cacheWriteTokens,
    }),
    { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 },
  );
}
