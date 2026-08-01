"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button, Panel } from "./ui";

export type AuthMode = "login" | "signup";

const COPY = {
  login: {
    title: "Welcome back",
    subtitle: "Sign in to make and keep your videos.",
    submit: "Sign in",
    endpoint: "/api/auth/login",
    switchText: "New here?",
    switchLabel: "Create an account",
    switchHref: "/signup",
    autoComplete: "current-password",
  },
  signup: {
    title: "Create your account",
    subtitle: "Start turning prompts into explainer videos.",
    submit: "Create account",
    endpoint: "/api/auth/signup",
    switchText: "Already have an account?",
    switchLabel: "Sign in",
    switchHref: "/login",
    autoComplete: "new-password",
  },
} as const;

export function AuthForm({ mode }: { readonly mode: AuthMode }) {
  const copy = COPY[mode];
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function submit() {
    setError(null);
    setSubmitting(true);
    try {
      const response = await fetch(copy.endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const payload = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(payload.error ?? "Something went wrong. Try again.");
        return;
      }

      // The session cookie is set by the response; refresh so server components
      // re-run and see the signed-in user.
      router.replace("/studio");
      router.refresh();
    } catch {
      setError("Network error. Is the server running?");
    } finally {
      setSubmitting(false);
    }
  }

  const canSubmit = email.trim().length > 3 && password.length >= 8 && !submitting;

  return (
    <Panel className="p-7">
      <h1 className="text-3xl">{copy.title}</h1>
      <p className="mt-1 mb-6 text-sm text-ink-muted">{copy.subtitle}</p>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (canSubmit) void submit();
        }}
        className="space-y-4"
      >
        <div>
          <label htmlFor="email" className="mb-1.5 block text-sm font-medium">
            Email
          </label>
          <input
            id="email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            className="w-full rounded-control border border-line bg-canvas px-3.5 py-2.5 text-sm placeholder:text-ink-faint focus:border-accent-blue/50 focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="password" className="mb-1.5 block text-sm font-medium">
            Password
          </label>
          <input
            id="password"
            type="password"
            required
            minLength={8}
            autoComplete={copy.autoComplete}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="At least 8 characters"
            className="w-full rounded-control border border-line bg-canvas px-3.5 py-2.5 text-sm placeholder:text-ink-faint focus:border-accent-blue/50 focus:outline-none"
          />
        </div>

        {error ? (
          <p className="rounded-control border border-accent-red/25 bg-accent-red/10 px-3.5 py-2.5 text-sm font-medium text-accent-red">
            {error}
          </p>
        ) : null}

        <Button type="submit" disabled={!canSubmit} className="w-full">
          {submitting ? "One moment…" : copy.submit}
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-ink-muted">
        {copy.switchText}{" "}
        <Link
          href={copy.switchHref}
          className="font-medium text-ink underline decoration-line underline-offset-4"
        >
          {copy.switchLabel}
        </Link>
      </p>
    </Panel>
  );
}
