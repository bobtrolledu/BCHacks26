"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { activeHref, navItems } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { UnseenMatchesBadge } from "./unseen-matches-badge";

/** Staff navigation: one flat list. */
export function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const current = activeHref(usePathname());

  return (
    <nav aria-label="Main">
      <ul className="flex flex-col gap-1">
        {navItems.map(({ href, label, icon: Icon }) => (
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
              {href === "/admin/matches" && <UnseenMatchesBadge onPage={current === href} />}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
