import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { allowRequest } = await import("./rate-limit");

describe("allowRequest", () => {
  it("allows up to the limit within a window, then refuses", () => {
    const results = Array.from({ length: 4 }, () => allowRequest("a", 3, 1000, 10_000));
    expect(results).toEqual([true, true, true, false]);
  });

  it("starts fresh after the window and counts each key separately", () => {
    for (let call = 0; call < 3; call += 1) allowRequest("b", 2, 1000, 20_000);
    expect(allowRequest("b", 2, 1000, 20_500)).toBe(false);
    expect(allowRequest("b", 2, 1000, 21_000)).toBe(true);
    expect(allowRequest("c", 2, 1000, 20_500)).toBe(true);
  });
});
