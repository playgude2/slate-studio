"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Logo } from "./Logo";

export function AppHeader({ email }: { readonly email: string }) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  async function signOut() {
    setSigningOut(true);
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    router.replace("/");
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-canvas/80 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3">
        <Link href="/studio" className="flex items-center gap-2.5">
          <Logo size={26} />
          <span className="text-2xl leading-none">Slate</span>
        </Link>

        <div className="flex items-center gap-4">
          <span className="hidden text-sm text-ink-muted sm:inline">{email}</span>
          <button
            type="button"
            onClick={() => void signOut()}
            disabled={signingOut}
            className="rounded-full border border-line bg-paper px-3.5 py-1.5 text-sm font-medium text-ink-muted shadow-card transition-colors hover:text-ink disabled:opacity-50"
          >
            {signingOut ? "Signing out…" : "Sign out"}
          </button>
        </div>
      </div>
    </header>
  );
}
