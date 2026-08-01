# Slate — AI whiteboard explainer videos

**Type a prompt. Watch it explain itself.**

Slate turns one line of text into a narrated, hand-drawn whiteboard explainer
video. A multi-agent LLM pipeline plans the narration, the diagram geometry and
the icon art; a **deterministic engine** then computes every coordinate and every
frame — no cinematic diffusion model, no per-frame LLM calls — and Remotion
renders it to MP4.

The browser preview and the headless export run the same composition, so what
you scrub is frame-identical to what you download.

```
prompt
  │
  ├─ Agent A  Scriptwriter      → scenes + narration
  ├─ Agent B  Visual Mapping    → layout paradigm, nodes, edges, narration cues
  ├─ Agent C  Asset Designer    → icon geometry (compiled to SVG paths)
  │
  ├─ TTS + alignment            → real word-level timings
  ├─ SpatialLayoutEngine        → collision-free coordinates + edge curves
  ├─ TemporalSyncEngine         → O(log n) active-word lookup per frame
  │
  └─ Remotion                   → browser preview + H.264 MP4
```

---

## Quick start

Requires **Node 22** and **pnpm**.

```bash
nvm use            # reads .nvmrc → 22.21.1
pnpm install
pnpm dev           # http://localhost:3000
```

Create an account at `/signup`, then write a prompt in the studio. The SQLite
database is created automatically on first run — there is no migration step.

**No API keys are needed to try it.** With no credentials Slate builds a
deterministic template storyboard, synthesises word timings offline, previews in
the browser and exports a real MP4. Only the AI-written script and the voice-over
are missing.

For the full pipeline:

```bash
cp .env.example .env.local
# add ANTHROPIC_API_KEY, and optionally ELEVENLABS_API_KEY for narration
```

### ElevenLabs — two things that silently cost you the voice-over

Both return an ordinary HTTP error that reads like a broken integration when the
key is in fact fine:

1. **The key needs the `text_to_speech` permission.** API keys are scoped; one
   created without it returns `401 missing the permission text_to_speech` on
   every call. Enable it in the ElevenLabs dashboard under API Keys.
2. **Free plans cannot use Voice Library voices via the API** — those return
   `402 Free users cannot use library voices`. The default here is **Sarah**
   (`EXAVITQu4vr4xnSDxMaL`), which works on a free plan. Also safe: Roger,
   George, Daniel, Adam. Override with `ELEVENLABS_VOICE_ID`.

If synthesis fails the job still completes — the video renders with captions and
correct word timing, just no voice — and the reason is stated **on the video
page**, not buried in the server log.

### Commands

| Command | What it does |
|---|---|
| `pnpm dev` | Next.js dev server |
| `pnpm build` / `pnpm start` | Production build and serve |
| `pnpm test` | Vitest across all packages (62 tests) |
| `pnpm verify` | Standalone engine integrity runner (no dev deps needed) |
| `pnpm typecheck` | `tsc --noEmit` across all packages |
| `pnpm studio` | Remotion Studio on a built-in sample blueprint |
| `pnpm render:sample` | Render the sample to `packages/renderer/out/sample.mp4` |

The first render downloads a Chromium build (~150 MB) — one time only.

---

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

The dependency graph is acyclic and one-way: `web → agents → engine` and
`web → renderer → engine`.

### Why the layout is deterministic

The engine is a pure function of `(blueprint, canvas)`. Given the same input it
produces byte-identical coordinates, so the browser preview and the headless MP4
cannot drift apart, renders are reproducible across machines, and layout is
unit-testable to exact float equality.

Four paradigms — `COMPARISON`, `HUB_AND_SPOKE`, `LINEAR_TIMELINE`,
`CYCLICAL_PROCESS` — each a closed-form coordinate formula rather than a force
simulation.

### Why word timings do not come from the LLM

The model is never asked for frame numbers. It is asked for a **narration cue** —
a verbatim phrase from its own script. After TTS returns real word-level
alignment, `findCueFrame` locates that phrase in the spoken track and the node is
drawn on a few frames before it is said. Asking an LLM to invent frame counts
produces plausible numbers that desync the captions; this way the timing comes
from the audio that actually exists. Node reveals are forced monotonic, so a cue
that resolves out of order can never make node 3 appear before node 2.

### Word-level caption sync

`TemporalSyncEngine.isolateActiveWord` is a binary search over the word track,
run once per node per frame — tens of thousands of lookups across a multi-minute
video, so O(log n) beats a scan. `normalizeTimestamps` sorts and de-overlaps the
track first, because TTS providers occasionally emit words whose boundaries
touch, which would otherwise make the search skip one.

### Hand-drawn stroke animation

Every path uses `pathLength={1}`, which renormalizes the path's own length to one
unit; a single dash with `strokeDashoffset` sliding 1 → 0 then reveals the stroke
from start to end. This matters because measuring a real path length requires the
DOM, which is not available during a headless frame render.

The display face (**Patrick Hand**) is loaded into the renderer through
`@remotion/google-fonts`, which wraps the load in `delayRender`/`continueRender`
so no frame is captured before the glyphs exist. A bare `font-family` string
would silently fall back inside headless Chromium and the MP4 would quietly stop
matching the site.

### Icon generation — two tiers, one style

Every node gets colour artwork from one of two sources:

1. **The hand-drawn library** (`public/icons`, 16 icons). Claimed only on a
   confident keyword match, and **at most once per scene** — matching each node
   independently used to give five "data" nodes five identical documents.
2. **The Asset Designer draws it.** Everything the library does not cover. The
   agent does not emit SVG path strings — models are unreliable at valid `d`
   attributes — but a flat geometric DSL (`circle`, `rect`, `line`, `polyline`,
   `arc` in a 0–100 box), each primitive carrying a fill from the product
   palette. `compileIconArt` turns that into filled, black-outlined shapes so
   generated art sits beside the hand-drawn set without looking foreign. A
   malformed primitive is dropped rather than breaking the glyph.

Gaps are deliberately **not** back-filled from the library when the agent is
available: a hash-picked spare icon would silently override art drawn for the
exact concept, which is how a node labelled "Your Phone" ends up showing a book.
The offline path has no agent, so it does fill gaps (`fillGaps: true`).

Colour art cannot be stroke-animated — there is no single path to dash — so it
is revealed by a `clip-path` wipe, which reads as the same "being drawn" gesture
as the line glyphs.

### Accounts and storage

| Concern | Where it lives |
|---|---|
| Users, sessions, job metadata | SQLite (`.data/slate.db`) via Drizzle |
| Narration audio, exported MP4 | Disk (`.data/media/<jobId>/`) |

- **Passwords** are hashed with Node's built-in `crypto.scrypt` (N=16384),
  compared with `timingSafeEqual`. No native argon2/bcrypt dependency.
- **Sessions** are opaque random tokens; only their SHA-256 is stored, so a
  database dump cannot be replayed as a login.
- **`middleware.ts` is a fast path, not the gate.** It only checks that a session
  cookie exists — Next middleware runs on the edge and cannot open SQLite. The
  authoritative check is `requireUser()` in the `(app)` layout and every route.
- **Media is ownership-checked.** Every read of `/api/media/*` resolves the job
  and compares its owner, answering **404** (never 403 — a 403 would confirm the
  id exists). The headless renderer, which carries no cookies, is admitted by a
  short-lived HMAC scoped to one job id.

### Failure behaviour

One degraded stage never fails the whole job:

| Situation | Result |
|---|---|
| No `ANTHROPIC_API_KEY` | Deterministic template storyboard |
| TTS fails or has no key | Silent track with estimated timings; video still renders, and the page says why |
| Claude declines a request | Server-side fallback re-serves it (`fallbacks: "default"`) |
| Agent B returns too few scenes | Missing scene gets a placeholder built from its narration |
| Agent B omits edges | Edges inferred from the layout paradigm |
| Icon primitive malformed | That shape is dropped; the glyph still renders |
| MP4 export fails | Job returns to `ready` — the storyboard is still good |
| Server restarts mid-job | Job is reconciled, not left spinning forever |

### Routes

| Route | Purpose |
|---|---|
| `/` | Marketing landing page (public) |
| `/login`, `/signup` | Credential auth |
| `/studio` | Prompt composer + your videos |
| `/videos/:id` | Player, pipeline stats, storyboard, MP4 export |
| `POST /api/auth/{signup,login,logout}` | Session lifecycle |
| `GET·POST /api/jobs`, `GET /api/jobs/:id` | User-scoped job CRUD |
| `POST /api/jobs/:id/render` | Start the MP4 export |
| `GET /api/media/*` | Ownership-checked media with HTTP Range support |

---

## Anthropic API usage

- **Model:** `claude-opus-5` for all three agents.
- **Structured Outputs** (`client.beta.messages.parse` + `zodOutputFormat`) so a
  schema violation can never reach the engine.
- **Adaptive thinking** with per-agent `effort` — Agent C runs at `medium`, since
  icon geometry is mechanical once the object is chosen.
- **Refusal handling** before `content` is read: a decline arrives as HTTP 200
  with `stop_reason: "refusal"`, so code that indexes `content[0]` would break.
- **Server-side fallbacks** (`fallbacks: "default"`) — routes by refusal category
  rather than pinning a model that would later need migrating.
- **Prompt caching** on each agent's system block. Those prompts are module
  constants with no interpolation: the cache key is a prefix match, so a single
  templated character would invalidate it on every job.

## Testing

62 tests across the engine and agents packages, plus `pnpm verify` as a
dependency-free integrity runner.

```bash
pnpm test
```

Coverage targets the places where a silent bug is expensive: exact-float layout
geometry for all four paradigms, binary-search boundary frames, timestamp
de-overlapping, cue matching and monotonic reveal order, icon primitive
validation, TTS fallback honesty, and a full offline generation asserted to be
schema-valid, deterministic and free of `NaN` coordinates.

The renderer is verified by actually rendering: `pnpm render:sample` produces an
MP4, and stills are inspected frame by frame.

---

## Deviations from the original specification

The build followed a written spec closely; these are the deliberate departures.

1. **`z.freeze(...)` → `z.object(...)`.** `z.freeze` is not a Zod API.
   Immutability is expressed with `readonly` types and `Object.freeze` on output.
2. **`SpatialLayoutEngine.compute` is unchanged, but node *sizing* is opt-in.**
   The spec's fixed 350 px boxes overlap at four or more nodes. `compute()` stays
   a spec-exact coordinate function; `computeAdaptive()` shrinks boxes so nothing
   collides **without moving any centre point**. Coordinates are identical either
   way — asserted by a test.
3. **Hub-and-spoke starts at 12 o'clock** (`- π/2`), matching the spec's own
   cyclical layout, and both radial layouts are **elliptical** rather than
   `min(w, h) * r`. Once the headline and caption bands are reserved the usable
   area is much wider than tall, and a circle inscribed in the short side bunches
   every spoke into the middle third.
4. **`computeAdaptive` reserves a safe area** (`SAFE_AREA`) at the top and bottom
   so the diagram never lands under the scene headline or behind the captions.
   `compute()` itself still defaults to zero insets and is unchanged.
5. **Per-scene audio instead of one stitched track.** Each clip mounts in its own
   Remotion `<Sequence>`; concatenating MP3 frames by hand drifts and breaks
   seeking.
6. **Frame numbers are derived from TTS alignment, not requested from the LLM.**
7. **Icons are a geometric DSL, not a fine-tuned image model.** The spec suggests
   a Flux/SDXL LoRA; that needs GPU infrastructure and yields raster art that
   cannot be revealed shape by shape.
8. **`LINEAR_TIMELINE` keeps the spec's `padding = 150`.** At 1920 px that leaves
   the outer cards ~24 px from the frame edge — inside the canvas, and it reads
   as a deliberate bleed. One line in `layout.ts` if you want more margin.
9. **The Neo-Brutalist design system was replaced** with the current soft
   hand-drawn one, applied to both the web app and the video canvas.
10. **TypeScript pinned to 5.9.3** rather than 7.x, for guaranteed
   Remotion/Next/Vitest compatibility. A one-line bump.

## Known limitations

- Jobs run in-process. Fine for local and single-instance use; a multi-instance
  deployment needs a real queue and shared storage.
- SQLite suits one process. Concurrent instances would need Postgres — the
  Drizzle schema ports with little change.
- Node labels are clamped to two lines; very long labels are truncated by design.

## License

MIT — see [LICENSE](./LICENSE).
