"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, Users } from "lucide-react";
import { cn } from "@/lib/utils";

const workspaces = [
  { href: "/customers", label: "Customer Intelligence", icon: Users },
  { href: "/admin", label: "Dealership Admin", icon: LayoutDashboard },
] as const;

/** Primary navigation between the two Deadstock workspaces. */
export function SidebarNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Workspaces" className="flex flex-col gap-1">
      {workspaces.map(({ href, label, icon: Icon }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
              active ? "bg-white/10 text-white" : "text-zinc-400 hover:bg-white/5 hover:text-white",
            )}
          >
            <Icon className="size-4" aria-hidden />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
