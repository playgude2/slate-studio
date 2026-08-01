import fs from "node:fs";
import path from "node:path";

import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";

import * as schema from "./schema";

/**
 * The database handle.
 *
 * `better-sqlite3` is synchronous, which suits this app: every query is a local
 * file read measured in microseconds, and synchronous access makes
 * read-modify-write cycles atomic without the mutex the filesystem store needed.
 *
 * Cached on `globalThis` because Next's dev server re-evaluates modules on every
 * hot reload — without this each edit would open a new connection and eventually
 * exhaust file handles.
 */

export const DATA_DIR =
  process.env["SLATE_DATA_DIR"] ?? path.join(process.cwd(), ".data");

const DB_PATH = path.join(DATA_DIR, "slate.db");

declare global {
  // eslint-disable-next-line no-var
  var __slateDb: ReturnType<typeof createDb> | undefined;
}

function createDb() {
  fs.mkdirSync(DATA_DIR, { recursive: true });

  const sqlite = new Database(DB_PATH);
  // WAL lets the polling reads run concurrently with pipeline writes instead of
  // blocking on them; FK enforcement makes the cascade deletes real.
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");

  migrate(sqlite);

  return drizzle(sqlite, { schema });
}

/**
 * Schema creation, run on first connection.
 *
 * Deliberately `CREATE TABLE IF NOT EXISTS` rather than a drizzle-kit migration
 * folder: this is a single-file local database with one schema version, and
 * requiring a generate/apply step before `pnpm dev` would be friction for no
 * safety gain. `pnpm db:studio` still works for inspection.
 */
function migrate(sqlite: Database.Database): void {
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id            TEXT PRIMARY KEY,
      email         TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at    TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id         TEXT PRIMARY KEY,
      user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions(user_id);

    CREATE TABLE IF NOT EXISTS jobs (
      id              TEXT PRIMARY KEY,
      user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      prompt          TEXT NOT NULL,
      status          TEXT NOT NULL,
      stage           TEXT NOT NULL DEFAULT '',
      progress        REAL NOT NULL DEFAULT 0,
      render_progress REAL NOT NULL DEFAULT 0,
      title           TEXT,
      blueprint       TEXT,
      diagnostics     TEXT,
      video_url       TEXT,
      error           TEXT,
      created_at      TEXT NOT NULL,
      updated_at      TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS jobs_user_created_idx ON jobs(user_id, created_at);
  `);
}

export const db = globalThis.__slateDb ?? createDb();

if (process.env.NODE_ENV !== "production") {
  globalThis.__slateDb = db;
}

export { schema };
