import path from "node:path";

import { generate, loadConfig, type AudioSink } from "@slate/agents";
import { signMediaToken } from "./auth";
import type { VideoBlueprint } from "@slate/engine";

import { mediaDirFor, readJob, saveJob, updateJob, writeMedia } from "./store";
import type { Job } from "./types";

/**
 * Job execution.
 *
 * Generation and rendering run in-process, detached from the request that
 * started them, with progress persisted to the job document so the client can
 * poll. That is the right trade for a local-first app: no queue, no worker, no
 * broker to run. The `inFlight` map exists only to stop a double-click from
 * starting the same work twice within one process.
 */

const inFlight = new Map<string, Promise<unknown>>();

function track(key: string, work: Promise<unknown>): void {
  inFlight.set(key, work);
  void work.finally(() => {
    if (inFlight.get(key) === work) inFlight.delete(key);
  });
}

export function isRunning(key: string): boolean {
  return inFlight.has(key);
}

/** Writes each scene's narration into the job's media directory. */
function audioSinkFor(jobId: string): AudioSink {
  return {
    async save(sceneIndex, bytes, mimeType) {
      const extension = mimeType.includes("wav") ? "wav" : "mp3";
      return writeMedia(jobId, `scene-${sceneIndex + 1}.${extension}`, bytes);
    },
  };
}

export async function createJob(
  prompt: string,
  id: string,
  userId: string,
): Promise<Job> {
  const config = loadConfig();
  const usingLlm = Boolean(config.anthropicApiKey);

  return saveJob({
    id,
    userId,
    prompt,
    status: "queued",
    stage: usingLlm
      ? "Queued — waiting for the agent pipeline"
      : "Queued — no ANTHROPIC_API_KEY, using the offline storyboard",
    progress: 0,
    renderProgress: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    title: null,
    blueprint: null,
    diagnostics: null,
    videoUrl: null,
    error: null,
  });
}

export function startGeneration(jobId: string): void {
  const key = `generate:${jobId}`;
  if (isRunning(key)) return;

  track(
    key,
    (async () => {
      try {
        await updateJob(jobId, (job) => ({
          ...job,
          status: "generating",
          stage: "Starting the generation pipeline",
          error: null,
        }));

        const job = await readJob(jobId);
        if (!job) return;

        const result = await generate({
          prompt: job.prompt,
          videoId: jobId,
          audioSink: audioSinkFor(jobId),
          onProgress: (event) => {
            // Fire-and-forget: a dropped progress write is harmless, and
            // awaiting here would serialise the pipeline behind disk I/O.
            void updateJob(jobId, (current) => ({
              ...current,
              stage: event.detail,
              progress: event.progress,
            }));
          },
        });

        await updateJob(jobId, (current) => ({
          ...current,
          status: "ready",
          stage: "Storyboard ready — preview it or export an MP4",
          progress: 1,
          title: result.blueprint.title,
          blueprint: result.blueprint,
          diagnostics: result.diagnostics,
        }));
      } catch (error) {
        await updateJob(jobId, (current) => ({
          ...current,
          status: "failed",
          stage: "Generation failed",
          error: (error as Error).message,
        }));
      }
    })(),
  );
}

/**
 * Rewrites scene audio to absolute URLs for the headless render.
 *
 * The browser player loads `/api/media/...` relative to the Next app, but the
 * renderer serves the composition from its own bundle origin, so a relative
 * path would 404 there. Pointing it back at this server keeps one copy of the
 * media rather than duplicating it into a Remotion public directory.
 */
function absolutizeAudio(
  blueprint: VideoBlueprint,
  baseUrl: string,
  jobId: string,
): VideoBlueprint {
  // The token authorises the headless browser, which carries no session cookie,
  // to read just this job's media for the duration of the render.
  const token = signMediaToken(jobId);

  return {
    ...blueprint,
    sceneAudioSrc: blueprint.sceneAudioSrc.map((src) => {
      if (!src || !src.startsWith("/")) return src;
      const url = new URL(src, baseUrl);
      url.searchParams.set("token", token);
      return url.toString();
    }),
  };
}

export function startRender(jobId: string, baseUrl: string): void {
  const key = `render:${jobId}`;
  if (isRunning(key)) return;

  track(
    key,
    (async () => {
      try {
        const job = await readJob(jobId);
        if (!job?.blueprint) {
          throw new Error("This job has no storyboard to render yet.");
        }

        await updateJob(jobId, (current) => ({
          ...current,
          status: "rendering",
          stage: "Bundling the composition and launching a headless browser",
          renderProgress: 0,
          error: null,
        }));

        // Imported lazily: this pulls in esbuild and Chromium bindings, which
        // should not load on every request to the app.
        const { renderVideo } = await import("@slate/renderer/render");

        const outputPath = path.join(mediaDirFor(jobId), "video.mp4");

        await renderVideo({
          blueprint: absolutizeAudio(job.blueprint, baseUrl, jobId),
          outputPath,
          onProgress: (progress) => {
            void updateJob(jobId, (current) => ({
              ...current,
              stage: `Encoding frames — ${Math.round(progress * 100)}%`,
              renderProgress: progress,
            }));
          },
        });

        await updateJob(jobId, (current) => ({
          ...current,
          status: "rendered",
          stage: "MP4 ready to download",
          renderProgress: 1,
          videoUrl: `/api/media/${jobId}/video.mp4`,
        }));
      } catch (error) {
        await updateJob(jobId, (current) => ({
          ...current,
          // The storyboard is still good — only the export failed, so the job
          // returns to `ready` rather than being marked a total failure.
          status: current.blueprint ? "ready" : "failed",
          stage: "Render failed",
          error: (error as Error).message,
        }));
      }
    })(),
  );
}

/**
 * Marks jobs that were mid-flight when the process died.
 *
 * Without this a dev-server restart leaves a job spinning in the dashboard
 * forever, because nothing is left to advance it.
 */
export function reconcileStaleJob(job: Job): Job {
  const active = job.status === "generating" || job.status === "rendering";
  if (!active) return job;
  if (isRunning(`generate:${job.id}`) || isRunning(`render:${job.id}`)) return job;

  const stale = Date.now() - new Date(job.updatedAt).getTime() > 90_000;
  if (!stale) return job;

  return {
    ...job,
    status: job.blueprint ? "ready" : "failed",
    stage: "Interrupted — the server restarted while this job was running",
    error: job.blueprint ? null : "The server restarted mid-generation.",
  };
}
