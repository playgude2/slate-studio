import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";

import { NextResponse } from "next/server";

import { getUser, verifyMediaToken } from "@/lib/auth";
import { mediaRoot, readJob } from "@/lib/store";

export const dynamic = "force-dynamic";

const CONTENT_TYPES: Record<string, string> = {
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".mp4": "video/mp4",
  ".json": "application/json",
};

interface RouteContext {
  readonly params: Promise<{ path: string[] }>;
}

/**
 * Serves generated audio and video out of `.data/media`.
 *
 * Range requests are honoured because both `<video>` seeking and the Remotion
 * renderer's audio fetch depend on them; without a 206 path, scrubbing an
 * exported MP4 re-downloads the whole file.
 */
export async function GET(request: Request, context: RouteContext) {
  const { path: segments } = await context.params;

  /*
    Ownership gate. Media paths are `<jobId>/<file>`, and job ids are guessable
    enough that "knows the URL" is not authorisation — without this check any
    signed-out visitor could stream another account's exported video.

    Everything below answers 404, never 403: a 403 would confirm that the job
    exists, which is itself a disclosure.
  */
  const jobId = segments[0];
  if (!jobId) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }

  // Two ways in: a signed-in owner, or a render token scoped to this one job
  // (the headless renderer has no cookies — see signMediaToken).
  const token = new URL(request.url).searchParams.get("token");
  let authorised = verifyMediaToken(jobId, token);

  if (!authorised) {
    const user = await getUser();
    if (!user) {
      return NextResponse.json({ error: "Not found." }, { status: 404 });
    }
    try {
      const job = await readJob(jobId);
      authorised = Boolean(job && job.userId === user.id);
    } catch {
      authorised = false;
    }
  }

  if (!authorised) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }

  const root = mediaRoot();
  const target = path.resolve(root, ...segments);

  // Containment check: `segments` comes straight from the URL, so a resolved
  // path outside the media root must be refused rather than normalised.
  const relative = path.relative(root, target);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  let stat;
  try {
    stat = await fsp.stat(target);
  } catch {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }
  if (!stat.isFile()) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }

  const contentType =
    CONTENT_TYPES[path.extname(target).toLowerCase()] ?? "application/octet-stream";

  const range = request.headers.get("range");
  if (range) {
    const match = /bytes=(\d*)-(\d*)/.exec(range);
    if (match) {
      const start = match[1] ? Number.parseInt(match[1], 10) : 0;
      const end = match[2] ? Number.parseInt(match[2], 10) : stat.size - 1;

      if (
        Number.isNaN(start) ||
        Number.isNaN(end) ||
        start > end ||
        start >= stat.size
      ) {
        return new NextResponse(null, {
          status: 416,
          headers: { "Content-Range": `bytes */${stat.size}` },
        });
      }

      const clampedEnd = Math.min(end, stat.size - 1);
      const stream = fs.createReadStream(target, { start, end: clampedEnd });

      return new NextResponse(stream as unknown as ReadableStream, {
        status: 206,
        headers: {
          "Content-Type": contentType,
          "Content-Length": String(clampedEnd - start + 1),
          "Content-Range": `bytes ${start}-${clampedEnd}/${stat.size}`,
          "Accept-Ranges": "bytes",
          "Cache-Control": "private, max-age=3600",
        },
      });
    }
  }

  const stream = fs.createReadStream(target);
  return new NextResponse(stream as unknown as ReadableStream, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Length": String(stat.size),
      "Accept-Ranges": "bytes",
      "Cache-Control": "private, max-age=3600",
    },
  });
}
