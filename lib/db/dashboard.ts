import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { daysSince } from "@/lib/format";
import { agingCutoff } from "@/lib/db/vehicles";
import { ATTENTION_DAYS } from "@/lib/insights/proactive";
import type { Database } from "@/types/database";

type Db = SupabaseClient<Database>;
type CountQuery = PromiseLike<{ count: number | null; error: { message: string } | null }>;

const DAY_MS = 24 * 60 * 60 * 1000;
const AGE_BUCKETS = ["0–30 days", "31–60 days", "61–90 days", "90+ days"] as const;

async function count(label: string, query: CountQuery): Promise<number> {
  const { count: total, error } = await query;
  if (error) throw new Error(`Could not count ${label}: ${error.message}`);
  return total ?? 0;
}

/** Bucket index for a vehicle's days in inventory. */
export function ageBucket(days: number): number {
  return days <= 30 ? 0 : days <= 60 ? 1 : days <= 90 ? 2 : 3;
}

/** The overview page: what needs action today, as counts and the two lists a manager works from. */
export async function getDashboardData(db: Db) {
  const head = { count: "exact" as const, head: true };
  const attentionCutoff = new Date(Date.now() - ATTENTION_DAYS * DAY_MS).toISOString();
  const [leadsWaiting, uncontactedOpportunities, dormantCustomers, agingVehicles, attention, toContact] = await Promise.all([
    count("leads waiting", db.from("customers").select("*, customer_profiles!inner(purchase_intent)", head)
      .in("status", ["active", "dormant"]).eq("customer_profiles.purchase_intent", "high").lt("last_contacted_at", attentionCutoff)),
    count("uncontacted opportunities", db.from("opportunities").select("*", head).eq("status", "new")),
    count("dormant customers", db.from("customers").select("*", head).eq("status", "dormant")),
    count("aging vehicles", db.from("vehicles").select("*", head).eq("status", "available").lte("acquired_at", agingCutoff())),
    db.from("customers")
      .select("id, first_name, last_name, last_contacted_at, users(full_name), customer_profiles!inner(purchase_intent, purchase_timeline)")
      .in("status", ["active", "dormant"]).eq("customer_profiles.purchase_intent", "high").lt("last_contacted_at", attentionCutoff)
      .order("last_contacted_at", { ascending: true }).limit(6),
    db.from("opportunities")
      .select("id, score, customers(id, first_name, last_name), vehicles(year, make, model), users(full_name)")
      .eq("status", "new")
      .order("score", { ascending: false }).order("id").limit(6),
  ]);
  for (const result of [attention, toContact]) {
    if (result.error) throw new Error(`Could not load dashboard: ${result.error.message}`);
  }

  return {
    counts: { leadsWaiting, uncontactedOpportunities, dormantCustomers, agingVehicles },
    attention: attention.data ?? [],
    toContact: toContact.data ?? [],
  };
}

/** Aggregates for the analytics page. */
export async function getAnalyticsData(db: Db) {
  const recently = new Date(Date.now() - 30 * DAY_MS).toISOString();
  const [opportunities, customers, profiles, vehicles] = await Promise.all([
    db.from("opportunities").select("status"),
    db.from("customers").select("lead_status, purchased_at"),
    db.from("customer_profiles").select("purchase_intent, preferred_body_types, customers!inner(status)").in("customers.status", ["active", "dormant"]),
    db.from("vehicles").select("body_type, acquired_at").eq("status", "available"),
  ]);
  for (const result of [opportunities, customers, profiles, vehicles]) {
    if (result.error) throw new Error(`Could not load analytics: ${result.error.message}`);
  }

  const tally = <T extends string>(values: (T | null)[], order: readonly T[]) =>
    order.map((key) => ({ key, value: values.filter((value) => value === key).length }));

  const bodyTypes = [...new Set([
    ...(vehicles.data ?? []).map((row) => row.body_type),
    ...(profiles.data ?? []).flatMap((row) => row.preferred_body_types),
  ])].sort();

  const aging = AGE_BUCKETS.map((label) => ({ label, vehicles: 0 }));
  for (const vehicle of vehicles.data ?? []) aging[ageBucket(daysSince(vehicle.acquired_at) ?? 0)].vehicles += 1;

  const leadRows = customers.data ?? [];
  const opportunityRows = opportunities.data ?? [];
  return {
    totals: {
      customers: leadRows.length,
      vehicles: (vehicles.data ?? []).length,
      activeOpportunities: opportunityRows.filter((row) => ["new", "contacted", "interested"].includes(row.status)).length,
      highIntent: (profiles.data ?? []).filter((row) => row.purchase_intent === "high").length,
      recoveredLeads: leadRows.filter((row) =>
        row.lead_status === "re_engaged" || (row.lead_status === "converted" && row.purchased_at !== null && row.purchased_at >= recently)).length,
    },
    aging,
    opportunitiesByStatus: tally((opportunities.data ?? []).map((row) => row.status), ["new", "contacted", "interested", "won", "lost", "dismissed"] as const),
    leadsByStage: tally((customers.data ?? []).map((row) => row.lead_status), ["new", "interested", "follow_up_required", "dormant", "re_engaged", "converted", "lost"] as const),
    intent: tally((profiles.data ?? []).map((row) => row.purchase_intent), ["high", "medium", "low"] as const),
    demandVsSupply: bodyTypes.map((bodyType) => ({
      bodyType,
      wanted: (profiles.data ?? []).filter((row) => row.preferred_body_types.includes(bodyType)).length,
      inStock: (vehicles.data ?? []).filter((row) => row.body_type === bodyType).length,
    })),
  };
}
