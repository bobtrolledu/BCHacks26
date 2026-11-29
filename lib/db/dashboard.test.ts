import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/insights/proactive", () => ({ ATTENTION_DAYS: 14 }));

const { ageBucket } = await import("./dashboard");

describe("ageBucket", () => {
  it("places days in inventory into the right bucket at each boundary", () => {
    expect([0, 30, 31, 60, 61, 90, 91, 400].map(ageBucket)).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
  });
});
