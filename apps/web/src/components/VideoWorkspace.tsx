"use client";

import { assembleScenes, totalDurationInFrames } from "@slate/engine";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";

import type { Job } from "@/lib/types";

import { StatusBadge } from "./JobList";
import { Badge, Button, Panel, ProgressBar } from "./ui";

// The Remotion Player touches the DOM and must never render on the server.
const WhiteboardPlayer = dynamic(
  () => import("@slate/renderer/player").then((m) => m.WhiteboardPlayer),
  {
    ssr: false,
    loading: () => (
      <div className="flex aspect-video w-full items-center justify-center bg-canvas">
        <span className="text-sm font-medium text-ink-faint">Loading player…</span>
      </div>
    ),
  },
);

const LAYOUT_LABEL: Record<string, string> = {
  COMPARISON: "Comparison",
  HUB_AND_SPOKE: "Hub & spoke",
  LINEAR_TIMELINE: "Timeline",
  CYCLICAL_PROCESS: "Cycle",
};

export function VideoWorkspace({ initialJob }: { readonly initialJob: Job }) {
  const [job, setJob] = useState(initialJob);
  const [actionError, setActionError] = useState<string | null>(null);

  const active =
    job.status === "queued" || job.status === "generating" || job.status === "rendering";

  useEffect(() => {
    if (!active) return;

    let cancelled = false;
    const tick = async () => {
      try {
        const response = await fetch(`/api/jobs/${job.id}`, { cache: "no-store" });
        if (!response.ok) return;
        const payload = await response.json();
        if (!cancelled) setJob(payload.job as Job);
      } catch {
        // Transient — the next tick retries.
      }
    };

    const interval = setInterval(tick, 1200);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [active, job.id]);

  // Derived from the same pure function the renderer uses, so the duration
  // shown here is exactly the exported video's length.
  const stats = useMemo(() => {
    if (!job.blueprint) return null;
    const scenes = assembleScenes(job.blueprint.scenes, {
      width: job.blueprint.width,
      height: job.blueprint.height,
    });
    const frames = totalDurationInFrames(scenes);
    return {
      frames,
      seconds: frames / job.blueprint.fps,
      nodes: job.blueprint.scenes.reduce((sum, s) => sum + s.nodes.length, 0),
      words: job.blueprint.scenes.reduce((sum, s) => sum + s.audioTimestamps.length, 0),
    };
  }, [job.blueprint]);

  async function requestRender() {
    setActionError(null);
    try {
      const response = await fetch(`/api/jobs/${job.id}/render`, { method: "POST" });
      const payload = await response.json();
      if (!response.ok) {
        setActionError(payload.error ?? "Could not start the render.");
        return;
      }
      setJob((current) => ({ ...current, status: "rendering", renderProgress: 0 }));
    } catch {
      setActionError("Network error while starting the render.");
    }
  }

  return (
    <main className="mx-auto max-w-6xl px-5 py-10">
      <nav className="mb-6">
        <Link
          href="/studio"
          className="inline-flex items-center gap-2 text-sm font-medium text-ink-muted transition-colors hover:text-ink"
        >
          ← Back to studio
        </Link>
      </nav>

      <header className="mb-8">
        <div className="mb-2 flex flex-wrap items-center gap-3">
          <h1 className="text-4xl md:text-5xl">{job.title ?? "Generating…"}</h1>
          <StatusBadge status={job.status} />
        </div>
        <p className="max-w-3xl text-ink-muted">{job.prompt}</p>
      </header>

      {active ? (
        <Panel className="mb-8 p-6">
          <p className="mb-3 font-medium">{job.stage}</p>
          <ProgressBar
            value={job.status === "rendering" ? job.renderProgress : job.progress}
            tone={job.status === "rendering" ? "blue" : "yellow"}
          />
        </Panel>
      ) : null}

      {job.error ? (
        <Panel tone="red" className="mb-8 border-accent-red/25 p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-accent-red">
            Error
          </p>
          <p className="mt-1 font-medium">{job.error}</p>
        </Panel>
      ) : null}

      {actionError ? (
        <Panel tone="red" className="mb-8 border-accent-red/25 p-5">
          <p className="font-medium">{actionError}</p>
        </Panel>
      ) : null}

      {/*
        A silent export used to look identical to a narrated one. Now the
        reason is stated on the page rather than only in the server terminal.
      */}
      {job.diagnostics?.ttsWarning ? (
        <Panel tone="yellow" className="mb-8 border-accent-yellow/40 p-5">
          <p className="text-xs font-semibold uppercase tracking-wider">
            No voice-over in this video
          </p>
          <p className="mt-1 font-medium">{job.diagnostics.ttsWarning}</p>
          <p className="mt-2 text-sm text-ink-muted">
            The storyboard, captions and word timing are unaffected — only the
            narration audio is missing.
          </p>
        </Panel>
      ) : null}

      {job.blueprint ? (
        /*
          `lg:items-start` is load-bearing: grid rows default to `stretch`, so a
          long storyboard would set the row height and drag the player out of
          view. With items-start each column sizes independently.
        */
        <div className="grid gap-8 lg:grid-cols-[1.6fr_1fr] lg:items-start">
          <div className="min-w-0 lg:sticky lg:top-6">
            <Panel className="overflow-hidden p-0">
              <div className="aspect-video w-full bg-canvas">
                <WhiteboardPlayer blueprint={job.blueprint} />
              </div>
            </Panel>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Button
                onClick={() => void requestRender()}
                disabled={job.status === "rendering"}
                tone={job.status === "rendering" ? "canvas" : "ink"}
              >
                {job.status === "rendering" ? "Rendering MP4…" : "Export MP4"}
              </Button>

              {job.videoUrl ? (
                <a
                  href={job.videoUrl}
                  download={`${job.title ?? "slate"}.mp4`}
                  className="lift inline-flex items-center gap-2 rounded-control border border-accent-green bg-accent-green px-5 py-2.5 text-sm font-semibold text-paper shadow-card"
                >
                  ↓ Download MP4
                </a>
              ) : null}

              <button
                type="button"
                className="text-sm font-medium text-ink-muted underline decoration-line underline-offset-4 transition-colors hover:text-ink"
                onClick={() => {
                  // The blueprint lives in the job document, not on disk.
                  const blob = new Blob([JSON.stringify(job.blueprint, null, 2)], {
                    type: "application/json",
                  });
                  const url = URL.createObjectURL(blob);
                  const anchor = document.createElement("a");
                  anchor.href = url;
                  anchor.download = `${job.id}-blueprint.json`;
                  anchor.click();
                  URL.revokeObjectURL(url);
                }}
              >
                Download blueprint JSON
              </button>
            </div>

            {job.status === "rendering" ? (
              <div className="mt-4">
                <ProgressBar value={job.renderProgress} tone="blue" />
              </div>
            ) : null}
          </div>

          {/*
            Sticky, height-capped column. `min-h-0` is required on every flex
            ancestor of a scroll container — children default to
            `min-height:auto` and will refuse to shrink, so the list would grow
            the column instead of scrolling inside it.
          */}
          <aside className="flex min-h-0 flex-col gap-5 lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)]">
            <Panel className="shrink-0 p-5">
              <h2 className="mb-3 text-2xl">Pipeline</h2>
              <dl className="space-y-2 text-sm">
                {stats ? (
                  <>
                    <Row label="Duration" value={`${stats.seconds.toFixed(1)}s`} />
                    <Row label="Frames" value={String(stats.frames)} />
                    <Row label="Scenes" value={String(job.blueprint.scenes.length)} />
                    <Row label="Nodes" value={String(stats.nodes)} />
                    <Row label="Synced words" value={String(stats.words)} />
                  </>
                ) : null}
                {job.diagnostics ? (
                  <>
                    <Row label="Model" value={job.diagnostics.model} />
                    <Row label="Voice" value={job.diagnostics.ttsProvider} />
                    <Row
                      label="Narration"
                      value={job.diagnostics.hasAudio ? "Audio track" : "Silent"}
                    />
                    <Row
                      label="Word timing"
                      value={job.diagnostics.wordsAligned ? "TTS aligned" : "Estimated"}
                    />
                    <Row
                      label="Tokens"
                      value={`${job.diagnostics.usage.inputTokens} in / ${job.diagnostics.usage.outputTokens} out`}
                    />
                  </>
                ) : null}
              </dl>
            </Panel>

            <Panel className="flex min-h-0 flex-1 flex-col p-5">
              <div className="mb-3 flex shrink-0 items-baseline justify-between">
                <h2 className="text-2xl">Storyboard</h2>
                <span className="text-xs text-ink-faint">
                  {job.blueprint.scenes.length} scenes
                </span>
              </div>

              {/*
                The scroll container is INSIDE the panel. Putting overflow on the
                Panel itself would clip its rounded corners and soft shadow.
              */}
              <ol className="scroll-soft min-h-0 flex-1 space-y-4 overflow-y-auto pr-2 max-lg:max-h-[60vh]">
                {job.blueprint.scenes.map((scene) => (
                  <li
                    key={scene.sceneId}
                    className="border-t border-line pt-3 first:border-0 first:pt-0"
                  >
                    <div className="mb-2 flex items-center gap-2">
                      <Badge tone="blue">Scene {scene.sceneId}</Badge>
                      <Badge tone="canvas">
                        {LAYOUT_LABEL[scene.layoutType] ?? scene.layoutType}
                      </Badge>
                    </div>
                    <p className="mb-2 text-sm leading-relaxed text-ink-muted">
                      {scene.audioScript}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {scene.nodes.map((node) => (
                        <span
                          key={node.id}
                          className="rounded-full border border-line bg-canvas px-2 py-0.5 text-xs font-medium"
                          title={`${node.iconPrompt} · frames ${node.startFrame}–${node.endFrame}`}
                        >
                          {node.label}
                        </span>
                      ))}
                    </div>
                  </li>
                ))}
              </ol>
            </Panel>
          </aside>
        </div>
      ) : null}
    </main>
  );
}

function Row({ label, value }: { readonly label: string; readonly value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-ink-muted">{label}</dt>
      <dd className="text-right font-semibold">{value}</dd>
    </div>
  );
}
