import type { Enums } from "@/types/database";

export const LEAD_STAGES = ["new", "interested", "follow_up_required", "dormant", "re_engaged", "converted", "lost"] as const satisfies readonly Enums<"lead_status">[];

export const LEAD_STAGE_LABELS: Record<Enums<"lead_status">, string> = {
  new: "New",
  interested: "Interested",
  follow_up_required: "Follow-up Required",
  dormant: "Dormant",
  re_engaged: "Re-engaged",
  converted: "Converted",
  lost: "Lost",
};

/**
 * The customer record changes that go with moving a lead to a new stage, so
 * the lead stage and the customer status never contradict each other
 * (a converted lead is a purchased customer and stops being matched).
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
