# slate

![Node](https://img.shields.io/badge/node-22.21.1-3C873A) ![pnpm](https://img.shields.io/badge/pnpm-9.15.3-F69220) ![TypeScript](https://img.shields.io/badge/typescript-5.9.3-3178C6) ![Remotion](https://img.shields.io/badge/remotion-4.0.503-000000) ![License](https://img.shields.io/badge/license-MIT-black)

**Type a prompt. Watch it explain itself.** Slate turns one line of text into a narrated, hand-drawn whiteboard explainer video — a real script, clean scene diagrams, and every icon drawn on at the exact frame its word is spoken.

Three LLM agents plan the narration, the diagram geometry and the icon art. A deterministic engine then computes every coordinate and every frame — no diffusion model, no per-frame LLM calls — and Remotion renders it to MP4. The browser preview and the headless export run the same composition, so what you scrub is frame-identical to what you download.

> Most AI video tools are built for cinematic clips. Slate is built for the thing you keep re-explaining in meetings — how a system works, why a process has five steps, what actually happens when you press search.

![Slate landing page](docs/images/01-hero.png)

```
prompt
  │
  ├─ Agent A  Scriptwriter      → scenes, narration, headlines
  ├─ Agent B  Visual Mapping    → layout paradigm, nodes, edges, narration cues
  ├─ Agent C  Asset Designer    → icon geometry (compiled to SVG paths)
  │
  ├─ TTS + alignment            → real word-level timings
  ├─ SpatialLayoutEngine        → collision-free coordinates + edge curves
  ├─ TemporalSyncEngine         → O(log n) active-word lookup per frame
  │
  └─ Remotion                   → browser preview + H.264 MP4
```

## Install

**Requires:** [Node 22](https://nodejs.org) and [pnpm](https://pnpm.io)

```bash
nvm use && pnpm install && pnpm dev      # http://localhost:3000
```

Create an account at `/signup`, then write a prompt in the studio. SQLite is created on first run — there is no migration step.

**No API keys are needed to try it.** With no credentials Slate builds a deterministic template storyboard, synthesises word timings offline, previews in the browser and exports a real MP4. Only the AI-written script and the voice-over are missing.

<details>
<summary>Running the full pipeline (Claude + narration)</summary>

```bash
cp .env.example .env.local
# ANTHROPIC_API_KEY   — the three agents
# ELEVENLABS_API_KEY  — voice-over (optional)
```

**Two ElevenLabs failures look like a broken integration when the key is fine:**

1. **The key needs the `text_to_speech` permission.** API keys are scoped; one created without it returns `401 missing the permission text_to_speech` on every call. Enable it under API Keys in the dashboard.
2. **Free plans cannot use Voice Library voices via the API** — those return `402 Free users cannot use library voices`. The default here is **Sarah** (`EXAVITQu4vr4xnSDxMaL`), which works on a free plan. Also safe: Roger, George, Daniel, Adam. Override with `ELEVENLABS_VOICE_ID`.

If synthesis fails the job still completes — the video renders with captions and correct word timing, just no voice — and the reason is stated on the video page, not buried in a server log.

</details>

## Usage

```bash
pnpm dev                 # Next.js dev server on :3000
pnpm build && pnpm start # production build and serve
pnpm test                # Vitest across all packages (62 tests)
pnpm typecheck           # tsc --noEmit across all packages
pnpm verify              # engine integrity runner, zero dev dependencies

pnpm studio              # Remotion Studio on a built-in sample blueprint
pnpm render:sample       # render the sample to packages/renderer/out/sample.mp4
```

The first render downloads a Chromium build (~150 MB), once.

| Route | Purpose |
|-------|---------|
| `/` | Marketing landing page (public) |
| `/login`, `/signup` | Credential auth |
| `/studio` | Prompt composer and your videos |
| `/videos/:id` | Player, pipeline stats, storyboard, MP4 export |
| `POST /api/auth/{signup,login,logout}` | Session lifecycle |
| `GET·POST /api/jobs`, `GET /api/jobs/:id` | User-scoped job CRUD |
| `POST /api/jobs/:id/render` | Start the MP4 export |
| `GET /api/media/*` | Ownership-checked media with HTTP Range support |

## How it works

![How it works](docs/images/02-how-it-works.png)

**Agent A writes for the ear.** A hook, a structure and a payoff — not a bullet list read aloud. It also names each scene, which becomes the headline drawn across the top.

**Agent B turns the script into geometry.** It picks one of four layout paradigms — `COMPARISON`, `HUB_AND_SPOKE`, `LINEAR_TIMELINE`, `CYCLICAL_PROCESS` — and emits nodes, edges, and a **narration cue** per node: a verbatim phrase from Agent A's own script.

**Agent C draws what the library does not have.** Not SVG path strings — models are unreliable at valid `d` attributes — but a flat geometric DSL (`circle`, `rect`, `line`, `polyline`, `arc` in a 0–100 box), each primitive carrying a fill from the product palette.

**The engine does the rest deterministically.** Layout is a pure function of `(blueprint, canvas)`: same input, byte-identical coordinates. The preview and the MP4 cannot drift apart, renders reproduce across machines, and layout is unit-testable to exact float equality.

<details>
<summary>Why frame numbers never come from the LLM</summary>

The model is never asked for a frame count. It is asked for a narration cue. After TTS returns real word-level alignment, `findCueFrame` locates that phrase in the spoken track and the node is drawn on a few frames before it is said.

Asking an LLM to invent frame numbers produces plausible values that desync the captions; this way the timing comes from audio that actually exists. Node reveals are forced monotonic, so a cue that resolves out of order can never make node 3 appear before node 2.

</details>

<details>
<summary>Word-level caption sync, and why it is a binary search</summary>

`TemporalSyncEngine.isolateActiveWord` runs once per node per frame — tens of thousands of lookups across a multi-minute video, so O(log n) beats a scan. `normalizeTimestamps` sorts and de-overlaps the track first, because TTS providers occasionally emit words whose boundaries touch, which would otherwise make the search skip one.

</details>

<details>
<summary>How the ink actually draws itself</summary>

Every path uses `pathLength={1}`, which renormalizes the path's own length to one unit; a single dash with `strokeDashoffset` sliding 1 → 0 reveals the stroke from start to end. This matters because measuring a real path length requires the DOM, which does not exist during a headless frame render.

Colour art cannot be dashed — there is no single path — so it is revealed by a `clip-path` wipe, which reads as the same gesture.

The display face (**Patrick Hand**) loads through `@remotion/google-fonts`, which wraps the load in `delayRender`/`continueRender` so no frame is captured before the glyphs exist. A bare `font-family` string would silently fall back inside headless Chromium and the MP4 would quietly stop matching the site.

</details>

## What it makes

![Generated explainer video](docs/images/03-demo.png)

The demo on the landing page is one prompt, start to finish, with nothing hand-edited:

> *How does Google Search find an answer in under a second?*

| | |
|---|---|
| Input | that one sentence |
| Output | 60 s · 1920×1080 · 30 fps · H.264 + AAC |
| Title | "Why Google Answers Instantly" — written by Agent A |
| Scenes | 5, each with its own diagram |
| Icons | 10 matched from the library, 9 drawn by Agent C |
| Narration | ElevenLabs, word-aligned to the frame |

**Icons come from two tiers, in one style.** The hand-drawn library (16 icons) is claimed only on a confident keyword match and **at most once per scene** — matching each node independently used to give five "data" nodes five identical documents. Everything else Agent C draws, and `compileIconArt` turns its DSL into filled, black-outlined shapes so generated art sits beside the hand-drawn set without looking foreign.

Gaps are deliberately **not** back-filled from the library when the agent is available. A hash-picked spare would silently override art drawn for the exact concept — which is how a node labelled "Your Phone" ends up showing a book. The offline path has no agent, so it does fill gaps.

## What you get

![Feature grid](docs/images/04-features.png)

**Deterministic layout** — four closed-form coordinate formulas, no force simulation, no overlaps, no random seed.

**Preview equals export** — the browser player and the headless renderer run the same Remotion composition.

**Word-synced draw-on** — timings come from real speech alignment, not from a model guessing frame numbers.

**Degrades, never dies** — one failed stage never fails the job:

| Situation | Result |
|-----------|--------|
| No `ANTHROPIC_API_KEY` | Deterministic template storyboard |
| TTS fails or has no key | Silent track with estimated timings; video still renders, and the page says why |
| Claude declines a request | Server-side fallback re-serves it (`fallbacks: "default"`) |
| Agent B returns too few scenes | Missing scene gets a placeholder built from its narration |
| Agent B omits edges | Edges inferred from the layout paradigm |
| Icon primitive malformed | That shape is dropped; the glyph still renders |
| MP4 export fails | Job returns to `ready` — the storyboard is still good |
| Server restarts mid-job | Job is reconciled, not left spinning forever |

## Architecture

```
apps/
  web/                 Next.js 16 app: landing, auth, studio, job API, media
packages/
  engine/              Domain schemas, layout, timing, design tokens, glyphs.
                       Pure — no I/O, no framework, Zod its only dependency.
  agents/              LLM orchestration, icon compilation, TTS + alignment
  renderer/            Remotion compositions, browser player, headless render
```

The dependency graph is acyclic and one-way: `web → agents → engine` and `web → renderer → engine`.

<details>
<summary>Accounts and storage</summary>

| Concern | Where it lives |
|---------|----------------|
| Users, sessions, job metadata | SQLite (`.data/slate.db`) via Drizzle |
| Narration audio, exported MP4 | Disk (`.data/media/<jobId>/`) |

- **Passwords** are hashed with Node's built-in `crypto.scrypt` (N=16384) and compared with `timingSafeEqual`. No native argon2/bcrypt dependency.
- **Sessions** are opaque random tokens; only their SHA-256 is stored, so a database dump cannot be replayed as a login.
- **`middleware.ts` is a fast path, not the gate.** It only checks that a session cookie exists — Next middleware runs on the edge and cannot open SQLite. The authoritative check is `requireUser()` in the `(app)` layout and every route.
- **Media is ownership-checked.** Every read of `/api/media/*` resolves the job and compares its owner, answering **404** — never 403, which would confirm the id exists. The headless renderer carries no cookies, so it is admitted by a short-lived HMAC scoped to one job id.

</details>

<details>
<summary>Anthropic API usage</summary>

- **Model:** `claude-opus-5` for all three agents.
- **Structured Outputs** (`client.beta.messages.parse` + `zodOutputFormat`) so a schema violation can never reach the engine.
- **Adaptive thinking** with per-agent `effort` — Agent C runs at `medium`, since icon geometry is mechanical once the object is chosen.
- **Refusal handling** before `content` is read: a decline arrives as HTTP 200 with `stop_reason: "refusal"`, so code that indexes `content[0]` would break.
- **Server-side fallbacks** (`fallbacks: "default"`) — routes by refusal category rather than pinning a model that would later need migrating.
- **Prompt caching** on each agent's system block. Those prompts are module constants with no interpolation: the cache key is a prefix match, so a single templated character would invalidate it on every job.

</details>

<details>
<summary>Testing</summary>

62 tests across the engine and agents packages, plus `pnpm verify` as a dependency-free integrity runner.

Coverage targets the places where a silent bug is expensive: exact-float layout geometry for all four paradigms, binary-search boundary frames, timestamp de-overlapping, cue matching and monotonic reveal order, icon primitive validation, TTS fallback honesty, and a full offline generation asserted to be schema-valid, deterministic and free of `NaN` coordinates.

The renderer is verified by actually rendering — `pnpm render:sample` produces an MP4 and stills are inspected frame by frame.

</details>

## Tech stack

Next.js 16 + React 19 + Tailwind v4 · Remotion 4 · Claude Opus 5 via the Anthropic SDK · ElevenLabs (OpenAI TTS and an offline estimator as fallbacks) · SQLite + Drizzle · Zod at every boundary. pnpm workspace, no server beyond Next, runs entirely locally.

<details>
<summary>Deviations from the original specification</summary>

The build followed a written spec closely; these are the deliberate departures.

1. **`z.freeze(...)` → `z.object(...)`.** `z.freeze` is not a Zod API. Immutability is expressed with `readonly` types and `Object.freeze` on output.
2. **`SpatialLayoutEngine.compute` is unchanged, but node *sizing* is opt-in.** The spec's fixed 350 px boxes overlap at four or more nodes. `compute()` stays a spec-exact coordinate function; `computeAdaptive()` shrinks boxes so nothing collides **without moving any centre point**. Coordinates are identical either way — asserted by a test.
3. **Hub-and-spoke starts at 12 o'clock** (`- π/2`), matching the spec's own cyclical layout, and both radial layouts are **elliptical** rather than `min(w, h) * r`. Once the headline and caption bands are reserved the usable area is much wider than tall, and a circle inscribed in the short side bunches every spoke into the middle third.
4. **`computeAdaptive` reserves a safe area** (`SAFE_AREA`) at the top and bottom so the diagram never lands under the scene headline or behind the captions. `compute()` itself still defaults to zero insets.
5. **Per-scene audio instead of one stitched track.** Each clip mounts in its own Remotion `<Sequence>`; concatenating MP3 frames by hand drifts and breaks seeking.
6. **Frame numbers are derived from TTS alignment, not requested from the LLM.**
7. **Icons are a geometric DSL, not a fine-tuned image model.** The spec suggests a Flux/SDXL LoRA; that needs GPU infrastructure and yields raster art that cannot be revealed shape by shape.
8. **`LINEAR_TIMELINE` keeps the spec's `padding = 150`.** At 1920 px that leaves the outer cards ~24 px from the frame edge — inside the canvas, and it reads as a deliberate bleed. One line in `layout.ts` if you want more margin.
9. **The Neo-Brutalist design system was replaced** with the current soft hand-drawn one, applied to both the web app and the video canvas.
10. **TypeScript pinned to 5.9.3** rather than 7.x, for guaranteed Remotion/Next/Vitest compatibility. A one-line bump.

</details>

<details>
<summary>Known limitations</summary>

- Jobs run in-process. Fine for local and single-instance use; a multi-instance deployment needs a real queue and shared storage.
- SQLite suits one process. Concurrent instances would need Postgres — the Drizzle schema ports with little change.
- Node labels are clamped to two lines; very long labels are truncated by design.

</details>

## License

MIT — see [LICENSE](./LICENSE).
