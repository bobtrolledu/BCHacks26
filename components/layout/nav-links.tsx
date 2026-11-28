"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { activeHref, navSections } from "@/lib/navigation";
import { cn } from "@/lib/utils";

/** Workspace navigation. The admin section is shown to managers only. */
export function NavLinks({ isManager, onNavigate }: { isManager: boolean; onNavigate?: () => void }) {
  const current = activeHref(usePathname());

  return (
    <nav aria-label="Main" className="flex flex-col gap-6">
      {navSections
        .filter((section) => isManager || !section.managerOnly)
        .map((section) => (
          <div key={section.title}>
            <p className="mb-2 px-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">{section.title}</p>
            <ul className="flex flex-col gap-0.5">
              {section.items.map(({ href, label, icon: Icon }) => (
                <li key={href}>
                  <Link
                    href={href}
                    onClick={onNavigate}
                    aria-current={current === href ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                      current === href ? "bg-sidebar-accent text-primary" : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground",
                    )}
                  >
                    <Icon className="size-4" aria-hidden />
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
    </nav>
  );
}
