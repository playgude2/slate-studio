import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

/**
 * Slate's persistence schema.
 *
 * Everything that must be queried or owned lives here. Generated media
 * (narration MP3s and the exported MP4) stays on disk under `.data/media/<jobId>/`
 * — SQLite is a poor place for tens of megabytes of video, and the filesystem
 * already gives us HTTP Range streaming for free.
 */

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  /** Stored lowercased; uniqueness is therefore case-insensitive in practice. */
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  createdAt: text("created_at").notNull(),
});

export const sessions = sqliteTable(
  "sessions",
  {
    /**
     * The SHA-256 of the cookie value, never the value itself. A dump of this
     * table therefore cannot be replayed to impersonate anyone.
     */
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: integer("expires_at").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("sessions_user_idx").on(table.userId)],
);

export const jobs = sqliteTable(
  "jobs",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    prompt: text("prompt").notNull(),
    status: text("status").notNull(),
    stage: text("stage").notNull().default(""),
    progress: integer("progress", { mode: "number" }).notNull().default(0),
    renderProgress: integer("render_progress", { mode: "number" }).notNull().default(0),
    title: text("title"),
    /** Serialised VideoBlueprint. Re-validated by Zod on read. */
    blueprint: text("blueprint"),
    diagnostics: text("diagnostics"),
    videoUrl: text("video_url"),
    error: text("error"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  // The dashboard's only query is "this user's jobs, newest first".
  (table) => [index("jobs_user_created_idx").on(table.userId, table.createdAt)],
);

export type UserRow = typeof users.$inferSelect;
export type SessionRow = typeof sessions.$inferSelect;
export type JobRow = typeof jobs.$inferSelect;
