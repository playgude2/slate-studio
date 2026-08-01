import { NextResponse } from "next/server";

import { getUser } from "@/lib/auth";
import { createJob, reconcileStaleJob, startGeneration } from "@/lib/jobs";
import { listJobs, newJobId, saveJob } from "@/lib/store";
import { CreateJobSchema, toSummary } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });

  const jobs = await listJobs(user.id);

  // Repair anything abandoned by a server restart before reporting it.
  const reconciled = await Promise.all(
    jobs.map(async (job) => {
      const next = reconcileStaleJob(job);
      return next === job ? job : saveJob(next);
    }),
  );

  return NextResponse.json({ jobs: reconciled.map(toSummary) });
}

export async function POST(request: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Expected a JSON body." }, { status: 400 });
  }

  const parsed = CreateJobSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid request." },
      { status: 400 },
    );
  }

  const job = await createJob(parsed.data.prompt, newJobId(), user.id);

  // Detached on purpose: generation runs for tens of seconds and the client
  // polls for progress rather than holding a request open.
  startGeneration(job.id);

  return NextResponse.json({ job: toSummary(job) }, { status: 201 });
}
