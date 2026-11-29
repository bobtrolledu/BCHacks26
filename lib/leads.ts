import type { Enums } from "@/types/database";

/** Columns on the lead board, in pipeline order. */
export const BOARD_STAGES = ["dormant", "new", "interested", "follow_up_required", "in_talks"] as const satisfies readonly Enums<"lead_status">[];

/**
 * Stages a manager can choose. "Sold" is the converted stage: it marks the
 * customer as purchased and takes them off the board. Older stages (lost,
 * re-engaged) stay in the database for history but are no longer offered.
 */
export const LEAD_STAGES = [...BOARD_STAGES, "converted"] as const satisfies readonly Enums<"lead_status">[];

export const LEAD_STAGE_LABELS: Record<Enums<"lead_status">, string> = {
  dormant: "Dormant",
  new: "New",
  interested: "Interested",
  follow_up_required: "Follow-up Required",
  in_talks: "In talks",
  converted: "Sold",
  re_engaged: "Re-engaged",
  lost: "Lost",
};

/**
 * The customer record changes that go with moving a lead to a new stage, so
 * the lead stage and the customer status never contradict each other
 * (a sold lead is a purchased customer and stops being matched).
 */
export function customerUpdateForLeadStage(
  stage: Enums<"lead_status">,
  current: { purchasedAt: string | null },
  now: Date = new Date(),
): { lead_status: Enums<"lead_status">; status: Enums<"customer_status">; purchased_at: string | null } {
  switch (stage) {
    case "converted":
      return { lead_status: stage, status: "purchased", purchased_at: current.purchasedAt ?? now.toISOString() };
    case "lost":
      return { lead_status: stage, status: "lost", purchased_at: null };
    case "dormant":
      return { lead_status: stage, status: "dormant", purchased_at: null };
    default:
      return { lead_status: stage, status: "active", purchased_at: null };
  }
}
