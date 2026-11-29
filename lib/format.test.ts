import { describe, expect, it } from "vitest";
import { daysSince, formatMoney, formatRelative, humanize } from "./format";

const now = new Date("2026-06-15T12:00:00Z").getTime();

describe("format", () => {
  it("formats money and handles missing values", () => {
    expect(formatMoney(74900)).toBe("$74,900");
    expect(formatMoney(null)).toBe("—");
  });

  it("describes elapsed time", () => {
    expect(daysSince("2026-06-12T12:00:00Z", now)).toBe(3);
    expect(formatRelative("2026-06-15T08:00:00Z", now)).toBe("Today");
    expect(formatRelative("2026-06-03T12:00:00Z", now)).toBe("12 days ago");
    expect(formatRelative("2026-03-15T12:00:00Z", now)).toBe("3 months ago");
    expect(formatRelative(null, now)).toBe("Never");
  });

  it("humanizes enum values", () => {
    expect(humanize("follow_up_required")).toBe("Follow up required");
  });
});
