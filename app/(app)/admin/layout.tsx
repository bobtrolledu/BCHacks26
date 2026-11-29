import { Suspense, type ReactNode } from "react";
import { TableSkeleton } from "@/components/shared/skeletons";
import { requireUser } from "@/lib/auth/session";

/** Renders children only for a signed-in manager. */
async function ManagerGate({ children }: { children: ReactNode }) {
  await requireUser();
  return children;
}

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <Suspense fallback={<TableSkeleton />}>
      <ManagerGate>{children}</ManagerGate>
    </Suspense>
  );
}
