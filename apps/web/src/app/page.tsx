import Link from "next/link";

import { GlyphWall } from "@/components/GlyphWall";
import { Logo } from "@/components/Logo";
import { Badge, Panel } from "@/components/ui";
import { getUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

const STEPS = [
  {
    n: "1",
    title: "Type one line",
    body: "A concept, a question, a system you keep re-explaining. That is the whole input.",
  },
  {
    n: "2",
    title: "Agents write & design",
    body: "A scriptwriter drafts the narration, a mapper turns it into diagram geometry, a designer draws every icon.",
  },
  {
    n: "3",
    title: "Watch it draw itself",
    body: "Each node strokes on at the exact frame its word is spoken, then exports to MP4.",
  },
] as const;

const FEATURES = [
  {
    title: "Scripts that teach",
    body: "A hook, a structure and a payoff — written for the ear, not a bullet list read aloud.",
  },
  {
    title: "A drawn icon library",
    body: "A curated hand-drawn set is matched to your script one scene at a time, so no two ideas on screen ever wear the same picture.",
  },
  {
    title: "Deterministic layout",
    body: "Flows, comparisons, cycles and timelines are solved by closed-form geometry — no force simulation, no overlaps.",
  },
  {
    title: "Word-synced draw-on",
    body: "Timings come from real speech alignment, not from a model guessing frame numbers. The narration is the storyboard.",
  },
  {
    title: "Preview equals export",
    body: "The browser player and the headless renderer run the same composition, so what you scrub is what you download.",
  },
  {
    title: "Degrades, never dies",
    body: "No API key still renders a video. A failed voice-over still renders a video — and says why on the page.",
  },
] as const;

const EXAMPLE_CHIPS = [
  "How does the internet work?",
  "Why do we have seasons?",
  "How does a vaccine work?",
] as const;

export default async function LandingPage() {
  const user = await getUser();
  // Signed-in visitors skip the sign-up step entirely.
  const primaryHref = user ? "/studio" : "/signup";

  return (
    <div className="min-h-screen">
      {/* ---------------------------------------------------------------- nav */}
      <header className="sticky top-0 z-30 border-b border-line bg-canvas/80 backdrop-blur-sm">
        <nav className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3">
          <Link href="/" className="flex items-center gap-2.5">
            <Logo size={26} />
            <span className="text-2xl leading-none">Slate</span>
          </Link>

          <div className="flex items-center gap-6">
            <a
              href="#how"
              className="hidden text-sm text-ink-muted transition-colors hover:text-ink sm:inline"
            >
              How it works
            </a>
            <a
              href="#demo"
              className="hidden text-sm text-ink-muted transition-colors hover:text-ink sm:inline"
            >
              Demo
            </a>
            {!user ? (
              <Link
                href="/login"
                className="hidden text-sm text-ink-muted transition-colors hover:text-ink sm:inline"
              >
                Sign in
              </Link>
            ) : null}
            <Link
              href={primaryHref}
              className="lift rounded-full border border-ink bg-ink px-4 py-2 text-sm font-semibold text-paper shadow-card"
            >
              Open the studio
            </Link>
          </div>
        </nav>
      </header>

      {/* -------------------------------------------------------------- hero */}
      <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-20 md:py-28 lg:grid-cols-[1.05fr_1fr]">
        <div>
          <Badge tone="canvas" className="mb-6">
            AI whiteboard explainer videos
          </Badge>

          <h1 className="text-5xl leading-[1.05] md:text-6xl lg:text-7xl">
            Type a prompt.
            <br />
            Watch it <span className="marker">explain itself.</span>
          </h1>

          <p className="mt-6 max-w-xl text-lg text-ink-muted">
            Most AI video is built for cinematic clips. <strong>Slate</strong> is
            built for useful videos that teach and explain.
          </p>
          <p className="mt-3 max-w-xl text-ink-muted">
            One line in — a narrated, hand-drawn whiteboard video out: a real
            script, clean scene diagrams, and every icon drawn as it is spoken.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href={primaryHref}
              className="lift rounded-full border border-ink bg-ink px-6 py-3 font-semibold text-paper shadow-card"
            >
              Make a video
            </Link>
            <a
              href="#demo"
              className="lift rounded-full border border-line bg-paper px-6 py-3 font-semibold shadow-card"
            >
              Watch the demo
            </a>
          </div>
        </div>

        {/* A miniature of the studio composer, drawn in the product's own style. */}
        <Panel className="p-4 md:p-5">
          <div className="rounded-card bg-canvas p-6">
            <p className="text-center text-2xl">What should Slate make clear?</p>
            <p className="mx-auto mt-2 max-w-sm text-center text-xs leading-relaxed text-ink-muted">
              Start with a concept or a question that needs a visual explanation.
            </p>

            <div className="mt-5 rounded-control border border-line bg-paper px-4 py-3 text-sm text-ink-faint shadow-card">
              Ask Slate to explain anything…
            </div>

            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {EXAMPLE_CHIPS.map((chip) => (
                <span
                  key={chip}
                  className="rounded-full border border-line bg-paper px-3 py-1 text-xs text-ink-muted"
                >
                  {chip}
                </span>
              ))}
            </div>
          </div>
        </Panel>
      </section>

      {/* ------------------------------------------------------- icon library */}
      <section className="mx-auto max-w-6xl px-5 py-12">
        <GlyphWall />
        <p className="mx-auto mt-6 max-w-2xl text-center text-sm text-ink-muted">
          Every icon comes from Slate&rsquo;s own drawn library — one consistent
          hand, matched to the concepts in your script and revealed on the canvas
          as each one is spoken.
        </p>
      </section>

      {/* ------------------------------------------------------- how it works */}
      <section id="how" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-20">
        <h2 className="text-center text-4xl md:text-5xl">How it works</h2>

        <div className="mt-12 grid gap-5 md:grid-cols-3">
          {STEPS.map((step) => (
            <Panel key={step.n} className="p-6">
              <span className="flex h-9 w-9 items-center justify-center rounded-full border border-line bg-canvas text-lg">
                {step.n}
              </span>
              <h3 className="mt-4 text-2xl">{step.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">{step.body}</p>
            </Panel>
          ))}
        </div>
      </section>

      {/* --------------------------------------------------------------- demo */}
      <section id="demo" className="mx-auto max-w-4xl scroll-mt-20 px-5 py-20">
        <h2 className="text-center text-4xl md:text-5xl">Watch one draw itself</h2>
        <p className="mx-auto mt-3 max-w-xl text-center text-ink-muted">
          A full explainer generated by Slate from a single prompt — script,
          scenes, narration and icons included.
        </p>

        <Panel className="mt-10 overflow-hidden p-0">
          {/*
            A poster is not optional here: without one the element paints solid
            black until the user presses play, which reads as a broken embed on
            an otherwise off-white page.

            The filename carries the demo's subject rather than being a bare
            `demo.mp4`. Re-rendering the demo changes the bytes but not the URL,
            and a browser that cached the previous cut keeps serving it —
            which looks exactly like a video that lost its audio. Naming the
            file after its content means a new demo is a new URL.
          */}
          <video
            className="aspect-video w-full bg-canvas"
            controls
            preload="metadata"
            playsInline
            poster="/demo-google-search.jpg"
          >
            <source src="/demo-google-search.mp4" type="video/mp4" />
            Your browser cannot play embedded video.
          </video>
        </Panel>
      </section>

      {/* ----------------------------------------------------------- features */}
      <section className="mx-auto max-w-6xl px-5 py-20">
        <h2 className="text-center text-4xl md:text-5xl">Built to explain</h2>

        <div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature) => (
            <Panel key={feature.title} className="p-6">
              <h3 className="text-2xl">{feature.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                {feature.body}
              </p>
            </Panel>
          ))}
        </div>
      </section>

      {/* ---------------------------------------------------------------- cta */}
      <section className="mx-auto max-w-6xl px-5 pb-20">
        <div className="rounded-card bg-ink px-6 py-16 text-center shadow-card">
          <h2 className="text-4xl text-paper md:text-5xl">
            The next thing you have to explain —
            <br />
            let Slate draw it.
          </h2>
          <Link
            href={primaryHref}
            className="lift mt-8 inline-flex rounded-full bg-paper px-6 py-3 font-semibold text-ink shadow-card"
          >
            Open the studio
          </Link>
        </div>
      </section>

      {/* ------------------------------------------------------------- footer */}
      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-8">
          <Link href="/" className="flex items-center gap-2.5">
            <Logo size={22} />
            <span className="text-xl leading-none">Slate</span>
          </Link>
          <p className="text-sm text-ink-muted">
            Useful videos that teach and explain.
          </p>
        </div>
      </footer>
    </div>
  );
}
