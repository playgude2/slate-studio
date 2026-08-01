import { redirect } from "next/navigation";

import { AppHeader } from "@/components/AppHeader";
import { getUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

/**
 * The authenticated shell.
 *
 * This is the real gate. `middleware.ts` only checks that a session cookie
 * exists — it runs on the edge and cannot open SQLite — so the actual session
 * lookup happens here, once, for every page in the group.
 */
export default async function AppLayout({
  children,
}: {
  readonly children: React.ReactNode;
}) {
  const user = await getUser();
  if (!user) redirect("/login");

  return (
    <div className="min-h-screen">
      <AppHeader email={user.email} />
      {children}
    </div>
  );
}
