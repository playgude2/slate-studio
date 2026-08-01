import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Workspace packages ship TypeScript source rather than a build artefact, so
  // Next compiles them as part of the app. This keeps the monorepo free of a
  // build-ordering step during development.
  transpilePackages: ["@slate/engine", "@slate/agents", "@slate/renderer"],

  // The Remotion bundler and renderer spawn esbuild and a headless Chromium and
  // load platform-specific native binaries. They must stay external to the
  // server bundle or Next will try to trace and inline them.
  serverExternalPackages: [
    // Native N-API addon — bundling it breaks the .node binding resolution.
    "better-sqlite3",
    "@remotion/bundler",
    "@remotion/renderer",
    "@remotion/compositor-darwin-arm64",
    "@remotion/compositor-darwin-x64",
    "@remotion/compositor-linux-x64-gnu",
    "@remotion/compositor-linux-arm64-gnu",
    "@remotion/compositor-linux-x64-musl",
    "@remotion/compositor-linux-arm64-musl",
    "@remotion/compositor-win32-x64-msvc",
    "esbuild",
  ],

  typedRoutes: false,
};

export default nextConfig;
