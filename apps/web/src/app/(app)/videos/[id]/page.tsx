import { notFound } from "next/navigation";

import { VideoWorkspace } from "@/components/VideoWorkspace";
import { requireUser } from "@/lib/auth";
import { reconcileStaleJob } from "@/lib/jobs";
import { readJob, saveJob } from "@/lib/store";

export const dynamic = "force-dynamic";

interface PageProps {
  readonly params: Promise<{ id: string }>;
}

export default async function VideoPage({ params }: PageProps) {
  const user = await requireUser();
  const { id } = await params;

  let job;
  try {
    job = await readJob(id);
  } catch {
    // An id that cannot be a job id at all — treat as not found rather than 500.
    notFound();
  }

  // Another account's video is indistinguishable from one that does not exist.
  if (!job || job.userId !== user.id) notFound();

  const reconciled = reconcileStaleJob(job);
  const current = reconciled === job ? job : await saveJob(reconciled);

  return <VideoWorkspace initialJob={current} />;
}

export function generateMetadata() {
  return { title: "Storyboard — Slate" };
}
