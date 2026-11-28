"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { activeHref, navItems } from "@/lib/navigation";
import { cn } from "@/lib/utils";

/** Staff navigation: one flat list. Manager-only pages are hidden from salespeople. */
export function NavLinks({ isManager, onNavigate }: { isManager: boolean; onNavigate?: () => void }) {
  const current = activeHref(usePathname());

  return (
    <nav aria-label="Main">
      <ul className="flex flex-col gap-1">
        {navItems.filter((item) => isManager || !item.managerOnly).map(({ href, label, icon: Icon }) => (
          <li key={href}>
            <Link
              href={href}
              onClick={onNavigate}
              aria-current={current === href ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors",
                current === href ? "bg-sidebar-accent text-primary" : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground",
              )}
            >
              <Icon className="size-4" aria-hidden />
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
