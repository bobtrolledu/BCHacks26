import Link from "next/link";
import type { ReactNode } from "react";
import { SidebarNav } from "./sidebar-nav";

/** Application frame: dark sidebar with workspace navigation and a light content area. */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="flex shrink-0 flex-col gap-6 bg-zinc-950 p-4 text-zinc-100 md:w-64">
        <Link href="/" className="px-3 text-lg font-semibold tracking-tight">
          Deadstock
        </Link>
        <SidebarNav />
      </aside>
      <main className="flex-1 bg-background p-6 md:p-8">{children}</main>
    </div>
  );
}
