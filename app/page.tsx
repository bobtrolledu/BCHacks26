import { redirect } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth/session";

async function RoleRedirect(): Promise<never> {
  const user = await requireUser();
  redirect(user.role === "manager" ? "/admin" : "/customers");
}

/** Entry point: managers land on the admin dashboard, salespeople on their customers. */
export default function Home() {
  return (
    <Suspense fallback={null}>
      <RoleRedirect />
    </Suspense>
  );
}
