import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { buildFactualSummary, type AggregatedProfile } from "@/lib/profile/aggregate";
import { rebuildCustomerProfile } from "@/lib/profile/rebuild";
import type { Database, Tables } from "@/types/database";
import { profileEmbeddingText, storeEmbeddings } from "./embed";
import { AiError, generateStructured } from "./openai";
import { PROFILE_SUMMARY_SYSTEM_PROMPT } from "./prompts";
import { profileSummarySchema } from "./schemas";

type Db = SupabaseClient<Database>;

/** The facts the summary writer is allowed to use. Nothing else is sent to the model. */
function summaryFacts(profile: AggregatedProfile): Record<string, unknown> {
  return {
    wants_brands: profile.preferredMakes,
    wants_models: profile.preferredModels,
    wants_vehicle_types: profile.preferredBodyTypes,
    wants_drivetrain: profile.preferredDrivetrains,
    wants_fuel: profile.preferredFuelTypes,
    wants_features: profile.desiredFeatures,
    used_for: profile.useCases,
    does_not_want_vehicle_types: profile.excludedBodyTypes,
    does_not_want_brands: profile.excludedMakes,
    budget_max: profile.budgetMax,
    budget_is_firm: profile.budgetFlexible === null ? null : !profile.budgetFlexible,
    has_trade_in: profile.tradeIn,
    purchase_timeline: profile.purchaseTimeline,
    purchase_intent: profile.purchaseIntent,
  };
}

/** AI-worded summary of the aggregated facts. Falls back to a factual template if the model is unavailable. */
async function writeSummary(profile: AggregatedProfile): Promise<{ summary: string; source: "ai" | "manual" }> {
  const fallback = buildFactualSummary(profile);
  const hasFacts = fallback !== "No specific vehicle preferences stated yet.";
  if (!hasFacts) return { summary: fallback, source: "manual" };

  try {
    const result = await generateStructured({
      schema: profileSummarySchema,
      name: "customer_summary",
      system: PROFILE_SUMMARY_SYSTEM_PROMPT,
      user: JSON.stringify(summaryFacts(profile)),
    });
    return { summary: result.summary.trim() || fallback, source: "ai" };
  } catch (error) {
    if (!(error instanceof AiError)) throw error;
    console.error("[profile.summary] falling back to factual summary:", error.message);
    return { summary: fallback, source: "manual" };
  }
}

/**
 * Rebuilds a customer's profile from all stored preferences, writes a fresh
 * summary and updates the profile embedding. Returns the saved row and the
 * previous purchase intent so callers can react to changes.
 */
export async function refreshCustomerProfile(db: Db, customerId: string): Promise<{
  row: Tables<"customer_profiles">;
  previousIntent: Tables<"customer_profiles">["purchase_intent"];
}> {
  const { data: previous } = await db.from("customer_profiles").select("purchase_intent").eq("customer_id", customerId).maybeSingle();

  // First pass computes the facts; the summary is then written from those facts only.
  const { profile } = await rebuildCustomerProfile(db, customerId, { source: "ai" });
  const { summary } = await writeSummary(profile);
  const { data: row, error } = await db.from("customer_profiles")
    .update({ summary }).eq("customer_id", customerId).select().single();
  if (error) throw new Error(`Could not save profile summary: ${error.message}`);

  try {
    await storeEmbeddings(db, [{
      type: "customer_profile", sourceId: customerId, dealershipId: row.dealership_id, text: profileEmbeddingText(row),
    }]);
  } catch (error) {
    // The profile itself is saved; semantic search will just use the previous vector until the next refresh.
    console.error("[profile.embed]", error instanceof Error ? error.message : error);
  }

  return { row, previousIntent: previous?.purchase_intent ?? null };
}
