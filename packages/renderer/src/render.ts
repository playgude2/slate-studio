import fs from "node:fs";
import path from "node:path";

import type { VideoBlueprint } from "@slate/engine";
import { bundle } from "@remotion/bundler";
import { ensureBrowser, renderMedia, selectComposition } from "@remotion/renderer";

// Imported from the React-free module on purpose — see composition-id.ts.
import { COMPOSITION_ID } from "./composition-id";

/**
 * Headless MP4 rendering.
 *
 * Node-only: `@remotion/bundler` and `@remotion/renderer` spawn esbuild and a
 * headless Chromium, so this module must never be pulled into a browser or
 * edge bundle. Callers reach it through `@slate/renderer/render`.
 */

export interface RenderOptions {
  readonly blueprint: VideoBlueprint;
  /** Absolute path of the .mp4 to write. */
  readonly outputPath: string;
  /** Overrides entry-point discovery. */
  readonly entryPoint?: string;
  readonly onProgress?: (progress: number) => void;
  /** Parallel Chromium tabs. Defaults to Remotion's own heuristic. */
  readonly concurrency?: number;
}

export interface RenderResult {
  readonly outputPath: string;
  readonly durationInFrames: number;
  readonly fps: number;
  readonly bytes: number;
}

/**
 * Locates `entry.tsx` at runtime.
 *
 * `import.meta.url` is unreliable here: when this package is transpiled into a
 * Next.js server build the module no longer sits next to its own source. So the
 * lookup walks a list of candidates instead, with an env override as the escape
 * hatch for unusual deployment layouts.
 */
export function resolveEntryPoint(): string {
  const candidates = [
    process.env["SLATE_REMOTION_ENTRY"],
    path.join(process.cwd(), "packages/renderer/src/entry.tsx"),
    path.join(process.cwd(), "../../packages/renderer/src/entry.tsx"),
    path.join(process.cwd(), "../renderer/src/entry.tsx"),
  ].filter((candidate): candidate is string => Boolean(candidate));

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return path.resolve(candidate);
  }

  throw new Error(
    "Could not locate the Remotion entry point. Set SLATE_REMOTION_ENTRY to the " +
      "absolute path of packages/renderer/src/entry.tsx.",
  );
}

// Bundling costs seconds; the bundle only depends on source, not on the
// blueprint, so it is built once per process and reused by every render.
let bundlePromise: Promise<string> | null = null;

function getBundle(entryPoint: string): Promise<string> {
  bundlePromise ??= bundle({
    entryPoint,
    // `staticFile("icons/...")` resolves against this directory. It must be
    // passed explicitly: the default is `public/` beside the *caller's* cwd,
    // which is `apps/web` when the render is triggered from the Next server —
    // the doodle icons would silently 404 and every node would render blank.
    publicDir: path.join(path.dirname(entryPoint), "..", "public"),
    onProgress: () => undefined,
  });
  return bundlePromise;
}

export async function renderVideo(options: RenderOptions): Promise<RenderResult> {
  const entryPoint = options.entryPoint ?? resolveEntryPoint();

  // Downloads a Chromium build on first use; a no-op afterwards.
  await ensureBrowser();

  const serveUrl = await getBundle(entryPoint);
  const inputProps = { blueprint: options.blueprint };

  // Runs calculateMetadata, so duration comes from the blueprint itself.
  const composition = await selectComposition({
    serveUrl,
    id: COMPOSITION_ID,
    inputProps,
  });

  await fs.promises.mkdir(path.dirname(options.outputPath), { recursive: true });

  await renderMedia({
    composition,
    serveUrl,
    codec: "h264",
    outputLocation: options.outputPath,
    inputProps,
    ...(options.concurrency ? { concurrency: options.concurrency } : {}),
    onProgress: ({ progress }) => options.onProgress?.(progress),
  });

  const stat = await fs.promises.stat(options.outputPath);

  return {
    outputPath: options.outputPath,
    durationInFrames: composition.durationInFrames,
    fps: composition.fps,
    bytes: stat.size,
  };
}
