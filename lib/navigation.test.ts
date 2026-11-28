import { describe, expect, it } from "vitest";
import { activeHref } from "./navigation";

describe("activeHref", () => {
  it("prefers the most specific nav item", () => {
    expect(activeHref("/customers")).toBe("/customers");
    expect(activeHref("/customers/search")).toBe("/customers/search");
    expect(activeHref("/customers/123")).toBe("/customers");
    expect(activeHref("/admin/inventory")).toBe("/admin/inventory");
    expect(activeHref("/login")).toBeNull();
  });
});
