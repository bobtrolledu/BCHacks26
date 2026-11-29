import { Bell, Car, Kanban, Lightbulb, Network, Sparkles, Users, Zap, type LucideIcon } from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

/**
 * The staff app, in order of use. Board and Insights come first: what needs
 * attention, then what to offer whom; New matches shows each match as it is found, and the Match map shows the same
 * matches as a picture. Every item opens a page with a clear next action.
 */
export const navItems: NavItem[] = [
  { href: "/admin/board", label: "Board", icon: Kanban },
  { href: "/admin/insights", label: "Insights", icon: Lightbulb },
  { href: "/admin/matches", label: "New matches", icon: Sparkles },
  { href: "/admin/match-map", label: "Match map", icon: Network },
  { href: "/customers", label: "Customers", icon: Users },
  { href: "/admin/inventory", label: "Inventory", icon: Car },
  { href: "/customers/alerts", label: "Alerts", icon: Bell },
  { href: "/admin/automations", label: "Automations", icon: Zap },
];

/** The nav item whose href is the longest prefix of the current path. */
export function activeHref(pathname: string): string | null {
  const matches = navItems
    .filter((item) => pathname === item.href || pathname.startsWith(`${item.href}/`))
    .sort((a, b) => b.href.length - a.href.length);
  return matches[0]?.href ?? null;
}
