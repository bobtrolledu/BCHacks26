import Link from "next/link";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentUser } from "@/lib/auth/session";
import { NavLinks } from "./nav-links";

async function SidebarNav() {
  const user = await getCurrentUser();
  if (!user) return null;
  return (
    <>
      <NavLinks isManager={user.role === "manager"} />
      <p className="mt-auto px-3 text-xs text-muted-foreground">{user.dealershipName}</p>
    </>
  );
}

function NavSkeleton() {
  return (
    <div className="flex flex-col gap-2 px-3" aria-hidden>
      {Array.from({ length: 6 }, (_, index) => (
        <Skeleton key={index} className="h-8 bg-white/10" />
      ))}
    </div>
  );
}

/** Dark desktop sidebar. Hidden on small screens, where MobileNav replaces it. */
export function Sidebar() {
  return (
    <aside className="hidden w-64 shrink-0 flex-col gap-6 border-r bg-sidebar p-4 text-sidebar-foreground md:flex">
      <Link href="/" className="px-3 font-heading text-xl font-semibold uppercase tracking-[0.3em]">
        Deadstock
      </Link>
      <Suspense fallback={<NavSkeleton />}>
        <SidebarNav />
      </Suspense>
    </aside>
  );
}
