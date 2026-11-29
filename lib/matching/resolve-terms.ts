import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import type { Vocabulary } from "./read-text";
import { applyTermResolutions, candidateTerms } from "./terms";
import { FUZZY_MATCH } from "./weights";

type Db = SupabaseClient<Database>;

/**
 * Rewrites misspelled brands and models in a customer's text using trigram
 * similarity (pg_trgm) against the dealership's own stock, through the
 * resolve_vehicle_terms database function. A word is only rewritten when one
 * make or model is clearly the closest; everything else is left as typed.
 */
export async function resolveTypedText(
  db: Db, dealershipId: string | null, text: string, vocabulary: Vocabulary,
): Promise<ReturnType<typeof applyTermResolutions>> {
  const terms = candidateTerms(text, vocabulary);
  if (terms.length === 0) return { text, readAs: [], replaced: [] };
  // Without an explicit dealership, the signed-in manager's own (RLS decides).
  let target = dealershipId;
  if (!target) {
    const own = await db.rpc("current_dealership_id");
    if (own.error) throw new Error(`Could not resolve vehicle names: ${own.error.message}`);
    target = own.data;
  }
  if (!target) return { text, readAs: [], replaced: [] };
  const { data, error } = await db.rpc("resolve_vehicle_terms", {
    terms, target_dealership: target, min_similarity: FUZZY_MATCH.minSimilarity, min_margin: FUZZY_MATCH.minMargin,
  });
  if (error) throw new Error(`Could not resolve vehicle names: ${error.message}`);
  return applyTermResolutions(text, data.map((row) => ({ term: row.term, value: row.value })));
}
