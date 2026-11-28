import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { SearchCriteria } from "@/lib/search/criteria";
import type { Database, Enums } from "@/types/database";
import { answerInsightQuery } from "./query";
import type { InsightQueryResponse, InsightResult } from "./types";

type Db = SupabaseClient<Database>;

const toJson = (value: unknown) => JSON.parse(JSON.stringify(value));

function fields(response: InsightQueryResponse) {
  return {
    title: response.result.title,
    summary: response.result.summary,
    customer_count: response.result.count,
    result: toJson(response.result),
    suggested_action: response.result.suggestedAction,
    last_run_at: new Date().toISOString(),
  };
}

/** Runs a question and stores it as a saved insight, with the interpreted criteria so reruns are repeatable. */
export async function saveInsight(
  db: Db,
  user: { id: string; dealershipId: string },
  query: string,
  frequency: Enums<"insight_frequency">,
): Promise<{ id: string; response: InsightQueryResponse }> {
  const response = await answerInsightQuery(db, query);
  const { data, error } = await db
    .from("insights")
    .insert({
      ...fields(response), dealership_id: user.dealershipId, created_by: user.id, kind: "query", category: "query",
      query, criteria: toJson(response.criteria), is_saved: true, frequency,
    })
    .select("id")
    .single();
  if (error) throw new Error(`Could not save insight: ${error.message}`);
  return { id: data.id, response };
}

/** Re-runs a saved insight against current data, reusing its stored interpretation. Returns null if it does not exist. */
export async function rerunSavedInsight(db: Db, insightId: string): Promise<InsightResult | null> {
  const { data: insight, error } = await db.from("insights").select("id, query, criteria").eq("id", insightId).maybeSingle();
  if (error) throw new Error(`Could not load insight: ${error.message}`);
  if (!insight?.query) return null;

  const response = await answerInsightQuery(db, insight.query, (insight.criteria as SearchCriteria | null) ?? undefined);
  const { error: updateError } = await db.from("insights").update(fields(response)).eq("id", insightId);
  if (updateError) throw new Error(`Could not update insight: ${updateError.message}`);
  return response.result;
}

const FREQUENCY_DAYS = { daily: 1, weekly: 7 } as const;

/** True when a recurring insight has not run within its interval. */
export function isInsightDue(frequency: Enums<"insight_frequency">, lastRunAt: string | null, now: number = Date.now()): boolean {
  if (frequency === "none") return false;
  if (!lastRunAt) return true;
  // One hour of slack so a daily job that fires slightly early still runs.
  return now - new Date(lastRunAt).getTime() >= FREQUENCY_DAYS[frequency] * 24 * 60 * 60 * 1000 - 60 * 60 * 1000;
}
