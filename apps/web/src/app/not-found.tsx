import Link from "next/link";

import { Panel } from "@/components/ui";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl items-center px-5">
      <Panel className="w-full p-10 text-center">
        <p className="text-6xl text-ink-faint">404</p>
        <h1 className="mt-2 text-3xl">We could not find that page</h1>
        <p className="mt-2 text-ink-muted">
          The link may be broken, or the video may have been deleted.
        </p>
        <Link
          href="/"
          className="lift mt-6 inline-flex rounded-full border border-ink bg-ink px-5 py-2.5 text-sm font-semibold text-paper shadow-card"
        >
          Back to home
        </Link>
      </Panel>
    </main>
  );
}
