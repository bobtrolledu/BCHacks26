import { describe, expect, it } from "vitest";
import { activeHref } from "./navigation";

describe("activeHref", () => {
  it("prefers the most specific nav item", () => {
    expect(activeHref("/customers")).toBe("/customers");
    expect(activeHref("/customers/search")).toBe("/customers");
    expect(activeHref("/customers/matches")).toBe("/customers/matches");
    expect(activeHref("/customers/123")).toBe("/customers");
    expect(activeHref("/admin")).toBe("/admin");
    expect(activeHref("/admin/inventory")).toBe("/admin/inventory");
    expect(activeHref("/admin/automations")).toBeNull();
    expect(activeHref("/login")).toBeNull();
  });
});
