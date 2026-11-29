import { describe, expect, it } from "vitest";
import { activeHref, navItems } from "./navigation";

describe("navigation", () => {
  it("puts Board first, Insights second and New matches third", () => {
    expect(navItems.map((item) => item.label)).toEqual(["Board", "Insights", "New matches", "Match map", "Customers", "Inventory", "Alerts", "Automations"]);
  });

  it("highlights the most specific item", () => {
    expect(activeHref("/admin/board")).toBe("/admin/board");
    expect(activeHref("/customers")).toBe("/customers");
    expect(activeHref("/customers/search")).toBe("/customers");
    expect(activeHref("/customers/123")).toBe("/customers");
    expect(activeHref("/customers/alerts")).toBe("/customers/alerts");
    expect(activeHref("/admin/inventory")).toBe("/admin/inventory");
    expect(activeHref("/admin/match-map")).toBe("/admin/match-map");
    expect(activeHref("/admin/matches")).toBe("/admin/matches");
    expect(activeHref("/login")).toBeNull();
  });
});
