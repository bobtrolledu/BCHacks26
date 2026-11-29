import { redirect } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth/session";

async function HomeRedirect(): Promise<never> {
  await requireUser();
  redirect("/admin/board");
}

/** Entry point: managers land on the lead board. The proxy normally redirects before this renders. */
export default function Home() {
  return (
    <Suspense fallback={null}>
      <HomeRedirect />
    </Suspense>
  );
}
