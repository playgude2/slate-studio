import crypto from "node:crypto";

import { and, eq, gt, lt } from "drizzle-orm";
import { cookies } from "next/headers";

import { db } from "./db";
import { sessions, users, type UserRow } from "./db/schema";

/**
 * Authentication.
 *
 * Built on Node's own crypto rather than argon2/bcrypt (native builds) or a JWT
 * library. scrypt is a memory-hard KDF in the standard library, and opaque
 * server-side sessions are both simpler and more revocable than signed tokens.
 */

export const SESSION_COOKIE = "slate_session";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

// scrypt parameters. N=16384 costs ~50ms per hash here — slow enough to make
// offline guessing expensive, fast enough for an interactive login.
const SCRYPT_N = 16_384;
const SCRYPT_r = 8;
const SCRYPT_p = 1;
const KEY_LEN = 64;

function scrypt(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(
      password.normalize("NFKC"),
      salt,
      KEY_LEN,
      { N: SCRYPT_N, r: SCRYPT_r, p: SCRYPT_p, maxmem: 64 * 1024 * 1024 },
      (error, derived) => (error ? reject(error) : resolve(derived)),
    );
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16);
  const derived = await scrypt(password, salt);
  // Self-describing so the parameters can be raised later without invalidating
  // existing hashes.
  return `scrypt$${SCRYPT_N}$${SCRYPT_r}$${SCRYPT_p}$${salt.toString("base64")}$${derived.toString("base64")}`;
}

export async function verifyPassword(
  password: string,
  stored: string,
): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;

  const [, n, r, p, saltB64, hashB64] = parts as [
    string, string, string, string, string, string,
  ];

  try {
    const salt = Buffer.from(saltB64, "base64");
    const expected = Buffer.from(hashB64, "base64");
    const derived = await new Promise<Buffer>((resolve, reject) => {
      crypto.scrypt(
        password.normalize("NFKC"),
        salt,
        expected.length,
        {
          N: Number(n),
          r: Number(r),
          p: Number(p),
          maxmem: 64 * 1024 * 1024,
        },
        (error, out) => (error ? reject(error) : resolve(out)),
      );
    });

    // Constant-time: a length-varying or short-circuiting compare leaks the
    // hash prefix one byte at a time.
    return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

// -----------------------------------------------------------------------------
// Sessions
// -----------------------------------------------------------------------------

/** The DB stores the digest, never the cookie value itself. */
function digest(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(12).toString("hex")}`;
}

export async function createSession(userId: string): Promise<void> {
  const token = crypto.randomBytes(32).toString("base64url");
  const expiresAt = Date.now() + SESSION_TTL_MS;

  db.insert(sessions)
    .values({
      id: digest(token),
      userId,
      expiresAt,
      createdAt: new Date().toISOString(),
    })
    .run();

  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: new Date(expiresAt),
  });
}

export async function destroySession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;

  if (token) {
    db.delete(sessions).where(eq(sessions.id, digest(token))).run();
  }
  store.delete(SESSION_COOKIE);
}

/** The signed-in user, or null. Safe to call from any server component. */
export async function getUser(): Promise<UserRow | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const rows = db
    .select({ user: users })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.id, digest(token)), gt(sessions.expiresAt, Date.now())))
    .limit(1)
    .all();

  return rows[0]?.user ?? null;
}

/**
 * The signed-in user, or a thrown error.
 *
 * Route handlers should catch this and return 401; server components should let
 * it bubble to the auth redirect in the (app) layout.
 */
export class UnauthorizedError extends Error {
  constructor() {
    super("Not signed in.");
    this.name = "UnauthorizedError";
  }
}

export async function requireUser(): Promise<UserRow> {
  const user = await getUser();
  if (!user) throw new UnauthorizedError();
  return user;
}

/** Removes expired rows. Cheap, and keeps the table from growing forever. */
export function pruneExpiredSessions(): void {
  db.delete(sessions).where(lt(sessions.expiresAt, Date.now())).run();
}

// -----------------------------------------------------------------------------
// Media tokens
// -----------------------------------------------------------------------------

/*
  The headless renderer is not a browser session.

  Remotion fetches each scene's narration back from this server over HTTP, from
  a Chromium instance that carries no cookies — so the ownership check on
  /api/media would reject the render's own audio. A short-lived HMAC scoped to
  one job id closes that gap without punching a hole for everyone else.

  The key is per-process and random: render tokens are meant to outlive a render
  (minutes), not a restart, and never persisting it means there is no long-lived
  secret to leak.
*/
const MEDIA_KEY = crypto.randomBytes(32);
const MEDIA_TOKEN_TTL_MS = 2 * 60 * 60 * 1000;

export function signMediaToken(jobId: string): string {
  const expires = Date.now() + MEDIA_TOKEN_TTL_MS;
  const mac = crypto
    .createHmac("sha256", MEDIA_KEY)
    .update(`${jobId}.${expires}`)
    .digest("base64url");
  return `${expires}.${mac}`;
}

export function verifyMediaToken(jobId: string, token: string | null): boolean {
  if (!token) return false;

  const [expiresRaw, mac] = token.split(".");
  if (!expiresRaw || !mac) return false;

  const expires = Number(expiresRaw);
  if (!Number.isFinite(expires) || expires < Date.now()) return false;

  const expected = crypto
    .createHmac("sha256", MEDIA_KEY)
    .update(`${jobId}.${expires}`)
    .digest("base64url");

  const a = Buffer.from(mac);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
