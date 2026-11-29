import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { BOARD_STAGES } from "@/lib/leads";
import type { Database, Enums } from "@/types/database";

type Db = SupabaseClient<Database>;

export const leadFiltersSchema = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
});
export type LeadFilters = z.infer<typeof leadFiltersSchema>;

export interface LeadRow {
  id: string;
  name: string;
  stage: Enums<"lead_status">;
  intent: Enums<"intent_level"> | null;
  interest: string;
  lastContactedAt: string | null;
  matchedInventory: { count: number; best: string | null };
  nextAction: string | null;
}

/** Open leads (customers in a board stage) with what they want, their best saved match and next open task. Capped at 200 rows. */
export async function listLeads(db: Db, filters: LeadFilters): Promise<LeadRow[]> {
  let query = db
    .from("customers")
    .select(
      `id, first_name, last_name, lead_status, last_contacted_at,
       customer_profiles(purchase_intent, summary),
       opportunities(score, status, vehicles(year, make, model)),
       tasks(title, status, due_at)`,
    )
    // Only open leads are on the board; sold (and older closed stages) drop off.
    .in("lead_status", [...BOARD_STAGES])
    .order("last_contacted_at", { ascending: false, nullsFirst: false })
    .limit(200);
  const search = filters.q?.replace(/[%,()*\\]/g, " ").trim();
  if (search) query = query.or(`first_name.ilike.%${search}%,last_name.ilike.%${search}%`);

  const { data, error } = await query;
  if (error) throw new Error(`Could not load leads: ${error.message}`);

  return data.map((customer) => {
    const live = customer.opportunities.filter((opportunity) => !["dismissed", "lost"].includes(opportunity.status)).sort((a, b) => b.score - a.score);
    const openTasks = customer.tasks.filter((task) => task.status === "open").sort((a, b) => (a.due_at ?? "9").localeCompare(b.due_at ?? "9"));
    return {
      id: customer.id,
      name: `${customer.first_name} ${customer.last_name}`,
      stage: customer.lead_status,
      intent: customer.customer_profiles?.purchase_intent ?? null,
      interest: customer.customer_profiles?.summary ?? "No preferences stated yet.",
      lastContactedAt: customer.last_contacted_at,
      matchedInventory: {
        count: live.length,
        best: live[0] ? `${live[0].vehicles.year} ${live[0].vehicles.make} ${live[0].vehicles.model}` : null,
      },
      nextAction: openTasks[0]?.title ?? null,
    };
  });
}
