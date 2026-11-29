import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Enums } from "@/types/database";
import { saveOpportunity, type MatchRecord } from "./run";
import { MATCH_THRESHOLDS } from "./weights";

type Db = SupabaseClient<Database>;

export interface RecordedMatch {
  match: MatchRecord;
  /** Null when the match was saved without an event (a run by hand or on a schedule). */
  eventId: string | null;
  opportunityId: string | null;
  opportunityCreated: boolean;
}

/**
 * Records matches found by one cause as match events, newest on the New matches
 * page. Matches at or above `opportunityMinScore` are also saved as
 * opportunities when the pair has none yet; an existing opportunity is linked,
 * never overwritten. Idempotent: a pair already recorded for this cause is
 * skipped and not returned, so callers only notify about what is new.
 */
export async function recordMatches(
  db: Db,
  dealershipId: string,
  matches: MatchRecord[],
  trigger: Enums<"match_trigger">,
  opportunityMinScore: number = MATCH_THRESHOLDS.strong,
): Promise<RecordedMatch[]> {
  const recorded: RecordedMatch[] = [];
  for (const match of matches) {
    const already = await db.from("match_events").select("id")
      .eq("customer_id", match.customer.id).eq("vehicle_id", match.vehicle.id).eq("trigger", trigger).maybeSingle();
    if (already.error) throw new Error(`Could not check match events: ${already.error.message}`);
    if (already.data) continue;

    const existing = await db.from("opportunities").select("id")
      .eq("customer_id", match.customer.id).eq("vehicle_id", match.vehicle.id).maybeSingle();
    if (existing.error) throw new Error(`Could not check for an existing opportunity: ${existing.error.message}`);

    let opportunityId = existing.data?.id ?? null;
    let opportunityCreated = false;
    if (!opportunityId && match.result.score >= opportunityMinScore) {
      const saved = await saveOpportunity(db, dealershipId, match, "automation");
      opportunityId = saved.id;
      opportunityCreated = saved.created;
    }

    const evidence = match.result.reasons.find((reason) => reason.excerpt)?.excerpt ?? null;
    const inserted = await db.from("match_events").insert({
      dealership_id: dealershipId, customer_id: match.customer.id, vehicle_id: match.vehicle.id, opportunity_id: opportunityId,
      trigger, score: Math.round(match.result.score), reasons: match.result.reasons.slice(0, 3).map((reason) => reason.text), evidence_quote: evidence,
    }).select("id").single();
    if (inserted.error) {
      // Unique violation: the same pair and cause was recorded by a parallel run. Nothing new to report.
      if (inserted.error.code === "23505") continue;
      throw new Error(`Could not record the match: ${inserted.error.message}`);
    }
    recorded.push({ match, eventId: inserted.data.id, opportunityId, opportunityCreated });
  }
  return recorded;
}
