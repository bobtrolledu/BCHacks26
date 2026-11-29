import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { MATCH_THRESHOLDS } from "@/lib/matching/weights";
import type { Database, Enums } from "@/types/database";

type Db = SupabaseClient<Database>;

export const MATCH_EVENT_PAGE_SIZE = 20;
export const MATCH_TRIGGERS = ["vehicle_added", "customer_signed_up", "preferences_updated"] as const satisfies readonly Enums<"match_trigger">[];

export const matchEventFiltersSchema = z.object({
  trigger: z.enum(MATCH_TRIGGERS).optional().catch(undefined),
  tier: z.enum(["strong", "good"]).optional().catch(undefined),
  unseen: z.enum(["1"]).optional().catch(undefined),
  page: z.coerce.number().int().min(1).catch(1),
});
export type MatchEventFilters = z.infer<typeof matchEventFiltersSchema>;

const EVENT_COLUMNS = `id, trigger, score, reasons, evidence_quote, created_at, opportunity_id,
  customers(id, first_name, last_name, status, lead_status),
  vehicles(id, year, make, model, trim, price, status, image_url),
  opportunities(id, status)`;

/** One page of match events for the signed-in manager's dealership, newest first, filtered in Postgres. RLS scopes the rows. */
export async function listMatchEvents(db: Db, filters: MatchEventFilters, seenAt: string | null) {
  let query = db.from("match_events").select(EVENT_COLUMNS, { count: "exact" });
  if (filters.trigger) query = query.eq("trigger", filters.trigger);
  if (filters.tier === "strong") query = query.gte("score", MATCH_THRESHOLDS.strong);
  if (filters.tier === "good") query = query.gte("score", MATCH_THRESHOLDS.good).lt("score", MATCH_THRESHOLDS.strong);
  if (filters.unseen && seenAt) query = query.gt("created_at", seenAt);

  const from = (filters.page - 1) * MATCH_EVENT_PAGE_SIZE;
  const { data, count, error } = await query
    .order("created_at", { ascending: false }).order("id").range(from, from + MATCH_EVENT_PAGE_SIZE - 1);
  if (error) throw new Error(`Could not load new matches: ${error.message}`);
  return { rows: data, total: count ?? 0 };
}

export type MatchEventRow = Awaited<ReturnType<typeof listMatchEvents>>["rows"][number];

/** When this staff member last left the New matches page, or null if they never opened it. */
export async function getMatchFeedSeenAt(db: Db, userId: string): Promise<string | null> {
  const { data, error } = await db.from("match_feed_reads").select("seen_at").eq("user_id", userId).maybeSingle();
  if (error) throw new Error(`Could not load when matches were last seen: ${error.message}`);
  return data?.seen_at ?? null;
}

/** How many match events arrived since this staff member last saw the page (all of them if never). */
export async function countUnseenMatchEvents(db: Db, userId: string): Promise<number> {
  const seenAt = await getMatchFeedSeenAt(db, userId);
  let query = db.from("match_events").select("id", { count: "exact", head: true });
  if (seenAt) query = query.gt("created_at", seenAt);
  const { count, error } = await query;
  if (error) throw new Error(`Could not count new matches: ${error.message}`);
  return count ?? 0;
}

/** Records that this staff member has seen every match event up to now. */
export async function markMatchFeedSeen(db: Db, userId: string, dealershipId: string): Promise<void> {
  const { error } = await db.from("match_feed_reads")
    .upsert({ user_id: userId, dealership_id: dealershipId, seen_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (error) throw new Error(`Could not mark matches as seen: ${error.message}`);
}
