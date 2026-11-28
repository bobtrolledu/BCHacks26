import { redirect } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth/session";

async function RoleRedirect(): Promise<never> {
  const user = await requireUser();
  redirect(user.role === "manager" ? "/admin" : "/customers/matches");
}

/** Entry point: managers land on the day's overview, salespeople on their follow-ups. */
export default function Home() {
  return (
    <Suspense fallback={null}>
      <RoleRedirect />
    </Suspense>
  );
}
