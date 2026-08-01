import { NextResponse } from "next/server";

import { getUser } from "@/lib/auth";
import { reconcileStaleJob } from "@/lib/jobs";
import { readJob, saveJob } from "@/lib/store";

export const dynamic = "force-dynamic";

interface RouteContext {
  readonly params: Promise<{ id: string }>;
}

export async function GET(_request: Request, context: RouteContext) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });

  const { id } = await context.params;

  let job;
  try {
    job = await readJob(id);
  } catch {
    return NextResponse.json({ error: "Invalid job id." }, { status: 400 });
  }

  // 404 rather than 403 for someone else's job — a 403 would confirm the id
  // exists, which is itself information.
  if (!job || job.userId !== user.id) {
    return NextResponse.json({ error: "Job not found." }, { status: 404 });
  }

  const reconciled = reconcileStaleJob(job);
  return NextResponse.json({
    job: reconciled === job ? job : await saveJob(reconciled),
  });
}
