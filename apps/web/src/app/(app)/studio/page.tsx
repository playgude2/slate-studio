import { hasLlmCredentials, loadConfig } from "@slate/agents";

import { JobList } from "@/components/JobList";
import { PromptForm } from "@/components/PromptForm";
import { requireUser } from "@/lib/auth";
import { reconcileStaleJob } from "@/lib/jobs";
import { listJobs, saveJob } from "@/lib/store";
import { toSummary } from "@/lib/types";

export const dynamic = "force-dynamic";
export const metadata = { title: "Studio — Slate" };

/** The "what should we make clear" page: composer on top, your videos below. */
export default async function StudioPage() {
  const user = await requireUser();
  const config = loadConfig();

  const jobs = await listJobs(user.id);
  const reconciled = await Promise.all(
    jobs.map(async (job) => {
      const next = reconcileStaleJob(job);
      return next === job ? job : saveJob(next);
    }),
  );

  return (
    <main className="mx-auto max-w-3xl px-5 py-16 md:py-24">
      <div className="text-center">
        <h1 className="text-4xl md:text-5xl">What should Slate make clear?</h1>
        <p className="mx-auto mt-3 max-w-lg text-ink-muted">
          Start with a concept or a question that needs a visual explanation. Slate
          writes the script, designs each scene, narrates it, and renders a
          hand-drawn video.
        </p>
      </div>

      <div className="mt-10">
        <PromptForm llmEnabled={hasLlmCredentials(config)} />
      </div>

      <section className="mt-20">
        <div className="mb-4 flex items-baseline justify-between">
          <h2 className="text-2xl">Your videos</h2>
          {reconciled.length > 0 ? (
            <span className="text-sm text-ink-faint">{reconciled.length} total</span>
          ) : null}
        </div>
        <JobList initialJobs={reconciled.map(toSummary)} />
      </section>
    </main>
  );
}
