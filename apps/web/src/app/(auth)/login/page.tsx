import { redirect } from "next/navigation";

import { AuthForm } from "@/components/AuthForm";
import { getUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sign in — Slate" };

export default async function LoginPage() {
  // Already signed in? There is nothing to do here.
  if (await getUser()) redirect("/studio");
  return <AuthForm mode="login" />;
}
