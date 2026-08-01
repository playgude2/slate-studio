import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

import { desc, eq } from "drizzle-orm";

import { DATA_DIR, db } from "./db";
import { jobs, type JobRow } from "./db/schema";
import { JobSchema, type Job } from "./types";

/**
 * Job persistence.
 *
 * Metadata lives in SQLite; generated media stays on disk under
 * `.data/media/<jobId>/`. The exported surface is unchanged from the earlier
 * filesystem implementation, so the pipeline and the API routes did not have to
 * be rewritten around the database.
 *
 * The per-job async mutex the filesystem version needed is gone: `better-sqlite3`
 * is synchronous, so a read-modify-write inside `db.transaction` cannot
 * interleave with another writer.
 */

const MEDIA_DIR = path.join(DATA_DIR, "media");

export function newJobId(): string {
  // Time-ordered prefix so listings and directory names sort chronologically.
  return `${Date.now().toString(36)}-${crypto.randomBytes(4).toString("hex")}`;
}

export function mediaDirFor(jobId: string): string {
  return path.join(MEDIA_DIR, sanitizeId(jobId));
}

export function mediaRoot(): string {
  return MEDIA_DIR;
}

/**
 * Job ids reach the filesystem from URL params, so they are constrained to the
 * character set `newJobId` produces. Anything else is rejected rather than
 * escaped — there is no legitimate id containing a path separator.
 */
export function sanitizeId(jobId: string): string {
  if (!/^[a-z0-9-]{4,64}$/i.test(jobId)) {
    throw new Error(`Invalid job id: ${jobId}`);
  }
  return jobId;
}

// -----------------------------------------------------------------------------
// Row <-> domain mapping
// -----------------------------------------------------------------------------

/**
 * Blueprint and diagnostics are stored as JSON text. They are re-validated by
 * `JobSchema` on the way out, so a hand-edited row surfaces as a clear parse
 * error rather than as undefined behaviour deep in the renderer.
 */
function rowToJob(row: JobRow): Job {
  return JobSchema.parse({
    id: row.id,
    userId: row.userId,
    prompt: row.prompt,
    status: row.status,
    stage: row.stage,
    progress: row.progress,
    renderProgress: row.renderProgress,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    title: row.title,
    blueprint: row.blueprint ? JSON.parse(row.blueprint) : null,
    diagnostics: row.diagnostics ? JSON.parse(row.diagnostics) : null,
    videoUrl: row.videoUrl,
    error: row.error,
  });
}

function jobToRow(job: Job): JobRow {
  return {
    id: job.id,
    userId: job.userId,
    prompt: job.prompt,
    status: job.status,
    stage: job.stage,
    progress: job.progress,
    renderProgress: job.renderProgress,
    title: job.title,
    blueprint: job.blueprint ? JSON.stringify(job.blueprint) : null,
    diagnostics: job.diagnostics ? JSON.stringify(job.diagnostics) : null,
    videoUrl: job.videoUrl,
    error: job.error,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
  };
}

// -----------------------------------------------------------------------------
// Queries
// -----------------------------------------------------------------------------

export async function saveJob(job: Job): Promise<Job> {
  const next: Job = { ...job, updatedAt: new Date().toISOString() };
  const row = jobToRow(next);

  db.insert(jobs)
    .values(row)
    .onConflictDoUpdate({ target: jobs.id, set: row })
    .run();

  return next;
}

export async function readJob(jobId: string): Promise<Job | null> {
  const row = db.select().from(jobs).where(eq(jobs.id, sanitizeId(jobId))).get();
  return row ? rowToJob(row) : null;
}

/**
 * Applies a mutation to the persisted job.
 *
 * The read and the write share one synchronous transaction, so two overlapping
 * progress updates cannot clobber each other — the failure mode that the
 * filesystem implementation needed an explicit mutex to avoid.
 */
export async function updateJob(
  jobId: string,
  mutate: (job: Job) => Job,
): Promise<Job | null> {
  const id = sanitizeId(jobId);

  return db.transaction((tx) => {
    const row = tx.select().from(jobs).where(eq(jobs.id, id)).get();
    if (!row) return null;

    const next: Job = {
      ...mutate(rowToJob(row)),
      updatedAt: new Date().toISOString(),
    };
    const updated = jobToRow(next);

    tx.update(jobs).set(updated).where(eq(jobs.id, id)).run();
    return next;
  });
}

/** A single user's jobs, newest first. Covered by `jobs_user_created_idx`. */
export async function listJobs(userId: string, limit = 50): Promise<Job[]> {
  const rows = db
    .select()
    .from(jobs)
    .where(eq(jobs.userId, userId))
    .orderBy(desc(jobs.createdAt))
    .limit(limit)
    .all();

  return rows.map(rowToJob);
}

export async function deleteJob(jobId: string): Promise<void> {
  const id = sanitizeId(jobId);
  db.delete(jobs).where(eq(jobs.id, id)).run();
  // Best-effort: an orphaned media directory is harmless, a failed delete is not.
  await fs.rm(mediaDirFor(id), { recursive: true, force: true }).catch(() => undefined);
}

export async function writeMedia(
  jobId: string,
  filename: string,
  bytes: Uint8Array,
): Promise<string> {
  const dir = mediaDirFor(jobId);
  await fs.mkdir(dir, { recursive: true });
  const safeName = path.basename(filename);
  await fs.writeFile(path.join(dir, safeName), bytes);
  return `/api/media/${sanitizeId(jobId)}/${safeName}`;
}
