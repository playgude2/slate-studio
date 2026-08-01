"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Badge, Button } from "./ui";

const EXAMPLES = [
  "How does a CDN cache static assets at the edge?",
  "Explain the difference between TCP and UDP",
  "How does OAuth 2.0 authorization code flow work?",
  "Compare monolith, modular monolith and microservices",
] as const;

export function PromptForm({ llmEnabled }: { readonly llmEnabled: boolean }) {
  const router = useRouter();
  const [prompt, setPrompt] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function submit(value: string) {
    setError(null);
    setSubmitting(true);
    try {
      const response = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: value }),
      });
      const payload = await response.json();

      if (!response.ok) {
        setError(payload.error ?? "Could not start the job.");
        return;
      }

      // Straight to the workspace so the user watches the pipeline run.
      router.push(`/videos/${payload.job.id}`);
    } catch {
      setError("Network error — is the dev server still running?");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void submit(prompt);
      }}
    >
      <div className="rounded-card border border-line bg-paper p-2 shadow-card focus-within:border-accent-blue/40">
        <textarea
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          rows={3}
          maxLength={2000}
          placeholder="Ask Slate to explain anything…"
          className="w-full resize-none bg-transparent px-4 py-3 text-lg placeholder:text-ink-faint focus:outline-none"
          onKeyDown={(event) => {
            // Cmd/Ctrl+Enter submits — the textarea owns plain Enter.
            if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
              event.preventDefault();
              void submit(prompt);
            }
          }}
        />

        <div className="flex flex-wrap items-center justify-between gap-3 px-2 pb-1">
          <div className="flex items-center gap-2">
            <Badge tone={llmEnabled ? "green" : "canvas"}>
              {llmEnabled ? "Multi-agent" : "Offline mode"}
            </Badge>
            <Badge tone="canvas">16:9</Badge>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs text-ink-faint">
              {prompt.trim().length < 8 ? "At least 8 characters" : "⌘ + ↵"}
            </span>
            <Button
              type="submit"
              pill
              disabled={submitting || prompt.trim().length < 8}
            >
              {submitting ? "Starting…" : "Make a video"}
            </Button>
          </div>
        </div>
      </div>

      {error ? (
        <p className="mt-4 rounded-control border border-accent-red/25 bg-accent-red/10 px-4 py-2.5 text-sm font-medium text-accent-red">
          {error}
        </p>
      ) : null}

      <div className="mt-5 flex flex-wrap justify-center gap-2">
        {EXAMPLES.map((example) => (
          <button
            key={example}
            type="button"
            onClick={() => setPrompt(example)}
            className="lift rounded-full border border-line bg-paper px-3.5 py-1.5 text-sm text-ink-muted shadow-card transition-colors hover:text-ink"
          >
            {example}
          </button>
        ))}
      </div>
    </form>
  );
}
