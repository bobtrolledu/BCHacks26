import { describe, expect, it } from "vitest";
import { customerUpdateForLeadStage } from "./leads";

const now = new Date("2026-06-15T12:00:00Z");

describe("customerUpdateForLeadStage", () => {
  it("marks a converted lead as purchased, keeping an existing purchase date", () => {
    expect(customerUpdateForLeadStage("converted", { purchasedAt: null }, now)).toEqual({
      lead_status: "converted", status: "purchased", purchased_at: "2026-06-15T12:00:00.000Z",
    });
    expect(customerUpdateForLeadStage("converted", { purchasedAt: "2026-05-01T00:00:00Z" }, now).purchased_at).toBe("2026-05-01T00:00:00Z");
  });

  it("keeps status in step with the other stages", () => {
    expect(customerUpdateForLeadStage("lost", { purchasedAt: null }, now).status).toBe("lost");
    expect(customerUpdateForLeadStage("dormant", { purchasedAt: null }, now).status).toBe("dormant");
    for (const stage of ["new", "interested", "follow_up_required", "re_engaged"] as const) {
      expect(customerUpdateForLeadStage(stage, { purchasedAt: null }, now).status).toBe("active");
    }
  });

  it("clears the purchase date when a converted lead is reopened", () => {
    expect(customerUpdateForLeadStage("re_engaged", { purchasedAt: "2026-05-01T00:00:00Z" }, now).purchased_at).toBeNull();
  });
});
