import Link from "next/link";

import { Logo } from "@/components/Logo";

/** Centred card shell shared by sign in and sign up. */
export default function AuthLayout({
  children,
}: {
  readonly children: React.ReactNode;
}) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-5 py-16">
      <Link href="/" className="mb-8 flex flex-col items-center gap-3">
        <Logo size={44} />
        <span className="text-3xl">Slate</span>
      </Link>

      <div className="w-full max-w-sm">{children}</div>

      <p className="mt-10 max-w-xs text-center text-xs leading-relaxed text-ink-faint">
        Slate keeps your videos private to your account.
      </p>
    </main>
  );
}
