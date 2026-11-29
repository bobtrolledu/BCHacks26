import { describe, expect, it } from "vitest";
import { activeHref, navItems } from "./navigation";

describe("navigation", () => {
  it("puts Board first and Insights second", () => {
    expect(navItems.slice(0, 2).map((item) => item.label)).toEqual(["Board", "Insights"]);
  });

  it("highlights the most specific item", () => {
    expect(activeHref("/admin/board")).toBe("/admin/board");
    expect(activeHref("/customers")).toBe("/customers");
    expect(activeHref("/customers/search")).toBe("/customers");
    expect(activeHref("/customers/123")).toBe("/customers");
    expect(activeHref("/customers/alerts")).toBe("/customers/alerts");
    expect(activeHref("/admin/inventory")).toBe("/admin/inventory");
    expect(activeHref("/login")).toBeNull();
  });
});
