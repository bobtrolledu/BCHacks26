import { Car, Lightbulb, ListChecks, Sun, Users, type LucideIcon } from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  managerOnly: boolean;
}

/**
 * The whole staff app in one short list. Salespeople see the two pages they
 * work from; managers also get the day's overview, inventory and insights.
 * Automations are a setting, so they live in the account menu instead.
 */
export const navItems: NavItem[] = [
  { href: "/admin", label: "Today", icon: Sun, managerOnly: true },
  { href: "/customers/matches", label: "Follow-ups", icon: ListChecks, managerOnly: false },
  { href: "/customers", label: "Customers", icon: Users, managerOnly: false },
  { href: "/admin/inventory", label: "Inventory", icon: Car, managerOnly: true },
  { href: "/admin/insights", label: "Insights", icon: Lightbulb, managerOnly: true },
];

/** "Today" is a single page, so it is highlighted only on an exact match, not for other pages under /admin. */
const EXACT_ONLY = "/admin";

/** The nav item whose href is the longest prefix of the current path. */
export function activeHref(pathname: string): string | null {
  const matches = navItems
    .filter((item) => pathname === item.href || (item.href !== EXACT_ONLY && pathname.startsWith(`${item.href}/`)))
    .sort((a, b) => b.href.length - a.href.length);
  return matches[0]?.href ?? null;
}
