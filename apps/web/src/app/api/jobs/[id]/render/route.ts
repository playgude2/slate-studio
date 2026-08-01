import { NextResponse } from "next/server";

import { getUser } from "@/lib/auth";
import { startRender } from "@/lib/jobs";
import { readJob } from "@/lib/store";
import { toSummary } from "@/lib/types";

export const dynamic = "force-dynamic";
// Rendering is detached, but keep the handler's own budget generous so bundling
// on a cold start is never cut off mid-flight.
export const maxDuration = 300;

interface RouteContext {
  readonly params: Promise<{ id: string }>;
}

export async function POST(request: Request, context: RouteContext) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });

  const { id } = await context.params;

  let job;
  try {
    job = await readJob(id);
  } catch {
    return NextResponse.json({ error: "Invalid job id." }, { status: 400 });
  }

  if (!job || job.userId !== user.id) {
    return NextResponse.json({ error: "Job not found." }, { status: 404 });
  }
  if (!job.blueprint) {
    return NextResponse.json(
      { error: "This job has no storyboard yet." },
      { status: 409 },
    );
  }
  if (job.status === "rendering") {
    return NextResponse.json({ job: toSummary(job) });
  }

  // The renderer's headless browser fetches scene audio back from this server,
  // so it needs the origin the request arrived on.
  const baseUrl = new URL(request.url).origin;
  startRender(id, baseUrl);

  return NextResponse.json({
    job: toSummary({ ...job, status: "rendering", stage: "Render queued" }),
  });
}
