import { Suspense, type ReactNode } from "react";
import { TableSkeleton } from "@/components/shared/skeletons";
import { requireManager } from "@/lib/auth/session";

/** Renders children only for managers; salespeople are redirected to their workspace. */
async function ManagerGate({ children }: { children: ReactNode }) {
  await requireManager();
  return children;
}

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <Suspense fallback={<TableSkeleton />}>
      <ManagerGate>{children}</ManagerGate>
    </Suspense>
  );
}
