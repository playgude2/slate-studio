import { redirect } from "next/navigation";

import { AuthForm } from "@/components/AuthForm";
import { getUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "Create an account — Slate" };

export default async function SignupPage() {
  if (await getUser()) redirect("/studio");
  return <AuthForm mode="signup" />;
}
