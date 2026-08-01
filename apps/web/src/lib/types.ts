import { VideoBlueprintSchema } from "@slate/engine";
import { z } from "zod";

export const JOB_STATUSES = [
  "queued",
  "generating",
  "ready",
  "rendering",
  "rendered",
  "failed",
] as const;

export const JobStatusSchema = z.enum(JOB_STATUSES);
export type JobStatus = z.infer<typeof JobStatusSchema>;

export const DiagnosticsSchema = z.object({
  model: z.string(),
  ttsProvider: z.string(),
  wordsAligned: z.boolean(),
  // Defaulted so job documents written before these fields existed still parse.
  hasAudio: z.boolean().default(false),
  ttsWarning: z.string().nullable().default(null),
  sceneCount: z.number(),
  nodeCount: z.number(),
  usage: z.object({
    inputTokens: z.number(),
    outputTokens: z.number(),
    cacheReadTokens: z.number(),
    cacheWriteTokens: z.number(),
  }),
});

export const JobSchema = z.object({
  id: z.string(),
  /** Owner. Every read path filters on this — jobs are never global. */
  userId: z.string(),
  prompt: z.string(),
  status: JobStatusSchema,
  /** Human-readable description of what the pipeline is doing right now. */
  stage: z.string(),
  /** 0-1 for the generation phase. */
  progress: z.number(),
  /** 0-1 for the MP4 encode phase. */
  renderProgress: z.number(),
  createdAt: z.string(),
  updatedAt: z.string(),
  title: z.string().nullable(),
  blueprint: VideoBlueprintSchema.nullable(),
  diagnostics: DiagnosticsSchema.nullable(),
  videoUrl: z.string().nullable(),
  error: z.string().nullable(),
});
export type Job = z.infer<typeof JobSchema>;

/** Job shape sent to the dashboard list — blueprint omitted to keep it small. */
export type JobSummary = Omit<Job, "blueprint" | "diagnostics">;

export const CreateJobSchema = z.object({
  prompt: z
    .string()
    .trim()
    .min(8, "Describe the topic in at least a few words.")
    .max(2000, "Keep the prompt under 2000 characters."),
});

export function toSummary(job: Job): JobSummary {
  const { blueprint: _blueprint, diagnostics: _diagnostics, ...summary } = job;
  return summary;
}
