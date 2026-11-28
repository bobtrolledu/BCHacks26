import {
  BarChart3, Bell, Car, LayoutDashboard, Lightbulb, Link2, Search, Users, Workflow, Zap, type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

export interface NavSection {
  title: string;
  managerOnly: boolean;
  items: NavItem[];
}

export const navSections: NavSection[] = [
  {
    title: "Customer Intelligence",
    managerOnly: false,
    items: [
      { href: "/customers", label: "Customers", icon: Users },
      { href: "/customers/search", label: "Search", icon: Search },
      { href: "/customers/alerts", label: "Alerts", icon: Bell },
      { href: "/customers/matches", label: "Matches", icon: Link2 },
    ],
  },
  {
    title: "Dealership Admin",
    managerOnly: true,
    items: [
      { href: "/admin", label: "Overview", icon: LayoutDashboard },
      { href: "/admin/insights", label: "Insights", icon: Lightbulb },
      { href: "/admin/leads", label: "Leads", icon: Workflow },
      { href: "/admin/inventory", label: "Inventory", icon: Car },
      { href: "/admin/automations", label: "Automations", icon: Zap },
      { href: "/admin/analytics", label: "Analytics", icon: BarChart3 },
    ],
  },
];

/** The nav item whose href is the longest prefix of the current path. */
export function activeHref(pathname: string): string | null {
  const matches = navSections
    .flatMap((section) => section.items)
    .filter((item) => pathname === item.href || pathname.startsWith(`${item.href}/`))
    .sort((a, b) => b.href.length - a.href.length);
  return matches[0]?.href ?? null;
}
