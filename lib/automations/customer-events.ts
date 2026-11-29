import "server-only";
import type { Enums } from "@/types/database";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClientForUser } from "@/lib/supabase/impersonate";
import { runAutomation } from "./engine";

/**
 * Matches a customer who just signed up or changed what they want against
 * stock, records the matches for the New matches page and tells their manager.
 * Portal customers have no table access under RLS, so the work runs as the
 * dealership's longest-serving manager, as the scheduled jobs do; RLS still
 * keeps it inside that dealership. Best effort: failures are logged, never thrown.
 */
export async function afterCustomerPreferencesSaved(
  dealershipId: string,
  customerId: string,
  trigger: Exclude<Enums<"match_trigger">, "vehicle_added">,
): Promise<void> {
  try {
    const manager = await createAdminClient().from("users").select("email")
      .eq("dealership_id", dealershipId).eq("role", "manager").order("created_at").limit(1).maybeSingle();
    if (manager.error) throw new Error(manager.error.message);
    if (!manager.data) throw new Error("The dealership has no manager to run matching as.");
    const db = await createClientForUser(manager.data.email);
    await runAutomation(db, dealershipId, "new_inventory_match", {
      type: "event", ref: `customer:${customerId}`, customerIds: [customerId], matchTrigger: trigger,
    });
  } catch (error) {
    console.error("[customer.matches]", error instanceof Error ? error.message : error);
  }
}
