"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import type { JobStatus, JobSummary } from "@/lib/types";

import { LocalTime } from "./LocalTime";
import { Badge, Panel, ProgressBar, type Tone } from "./ui";

export const STATUS_TONE: Record<JobStatus, Tone> = {
  queued: "canvas",
  generating: "yellow",
  ready: "green",
  rendering: "blue",
  rendered: "green",
  failed: "red",
};

const STATUS_LABEL: Record<JobStatus, string> = {
  queued: "Queued",
  generating: "Generating",
  ready: "Ready",
  rendering: "Rendering",
  rendered: "Exported",
  failed: "Failed",
};

export function StatusBadge({ status }: { readonly status: JobStatus }) {
  return <Badge tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</Badge>;
}

function isActive(status: JobStatus): boolean {
  return status === "queued" || status === "generating" || status === "rendering";
}

export function JobList({ initialJobs }: { readonly initialJobs: JobSummary[] }) {
  const [jobs, setJobs] = useState(initialJobs);

  // Poll only while something is actually in flight, so an idle dashboard makes
  // no requests at all.
  const shouldPoll = jobs.some((job) => isActive(job.status));

  useEffect(() => {
    if (!shouldPoll) return;

    let cancelled = false;
    const tick = async () => {
      try {
        const response = await fetch("/api/jobs", { cache: "no-store" });
        if (!response.ok) return;
        const payload = await response.json();
        if (!cancelled) setJobs(payload.jobs as JobSummary[]);
      } catch {
        // Transient failure — the next tick retries.
      }
    };

    const interval = setInterval(tick, 1500);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [shouldPoll]);

  if (jobs.length === 0) {
    return (
      <Panel className="p-10 text-center">
        <p className="text-ink-muted">
          No videos yet. Describe something above to make the first one.
        </p>
      </Panel>
    );
  }

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {jobs.map((job) => (
        <Link key={job.id} href={`/videos/${job.id}`} className="block">
          <Panel className="lift h-full p-5">
            <div className="mb-3 flex items-start justify-between gap-3">
              <h3 className="text-2xl leading-tight">
                {job.title ?? "Untitled storyboard"}
              </h3>
              <StatusBadge status={job.status} />
            </div>

            <p className="mb-4 line-clamp-2 text-sm text-ink-muted">{job.prompt}</p>

            {isActive(job.status) ? (
              <div className="space-y-2">
                <ProgressBar
                  value={job.status === "rendering" ? job.renderProgress : job.progress}
                  tone={job.status === "rendering" ? "blue" : "yellow"}
                />
                <p className="text-xs text-ink-faint">{job.stage}</p>
              </div>
            ) : (
              <p className="text-xs text-ink-faint">
                {job.error ?? <LocalTime iso={job.createdAt} />}
              </p>
            )}
          </Panel>
        </Link>
      ))}
    </div>
  );
}
