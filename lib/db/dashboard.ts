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
    count("dormant customers", db.from("customers").select("*", head).eq("lead_status", "dormant")),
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

/** The two trend charts on the insights page: what customers ask for against stock, and how long stock has sat. */
export async function getTrendData(db: Db) {
  const [profiles, vehicles] = await Promise.all([
    db.from("customer_profiles").select("preferred_body_types, customers!inner(status)").in("customers.status", ["active", "dormant"]),
    db.from("vehicles").select("body_type, acquired_at").eq("status", "available"),
  ]);
  for (const result of [profiles, vehicles]) {
    if (result.error) throw new Error(`Could not load trends: ${result.error.message}`);
  }
  const wanted = profiles.data ?? [];
  const stock = vehicles.data ?? [];

  const aging = AGE_BUCKETS.map((label) => ({ label, vehicles: 0 }));
  for (const vehicle of stock) aging[ageBucket(daysSince(vehicle.acquired_at) ?? 0)].vehicles += 1;

  const bodyTypes = [...new Set([...stock.map((row) => row.body_type), ...wanted.flatMap((row) => row.preferred_body_types)])].sort();
  return {
    aging,
    demandVsSupply: bodyTypes.map((bodyType) => ({
      bodyType,
      wanted: wanted.filter((row) => row.preferred_body_types.includes(bodyType)).length,
      inStock: stock.filter((row) => row.body_type === bodyType).length,
    })),
  };
}
