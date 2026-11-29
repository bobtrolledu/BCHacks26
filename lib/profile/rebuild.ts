import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Enums, Tables } from "@/types/database";
import { aggregateProfile, buildFactualSummary, type AggregatedProfile } from "./aggregate";

type Db = SupabaseClient<Database>;

export interface RebuildOptions {
  /** AI-written summary. When omitted, a factual summary is generated from the profile. */
  summary?: string;
  source: Enums<"data_source">;
}

function fail(step: string, message: string): never {
  throw new Error(`Profile rebuild failed (${step}): ${message}`);
}

/**
 * Recomputes a customer's profile from every stored preference and intent
 * signal, marks contradicted preferences as superseded, and saves the snapshot.
 */
export async function rebuildCustomerProfile(
  db: Db,
  customerId: string,
  options: RebuildOptions,
): Promise<{ profile: AggregatedProfile; row: Tables<"customer_profiles"> }> {
  const [customer, preferences, signals] = await Promise.all([
    db.from("customers").select("id, dealership_id").eq("id", customerId).single(),
    db.from("customer_preferences")
      .select("id, category, polarity, value_text, value_number, normalized_value, stated_at")
      .eq("customer_id", customerId),
    db.from("conversation_extractions")
      .select("purchase_intent, purchase_timeline, trade_in, conversations!inner(customer_id, occurred_at)")
      .eq("conversations.customer_id", customerId),
  ]);
  if (customer.error) fail("load customer", customer.error.message);
  if (preferences.error) fail("load preferences", preferences.error.message);
  if (signals.error) fail("load signals", signals.error.message);

  const { profile, activeIds, superseded } = aggregateProfile(
    preferences.data.map((row) => ({
      id: row.id,
      category: row.category,
      polarity: row.polarity,
      valueText: row.value_text,
      valueNumber: row.value_number,
      normalizedValue: row.normalized_value,
      statedAt: row.stated_at,
    })),
    signals.data.map((row) => ({
      occurredAt: row.conversations.occurred_at,
      purchaseIntent: row.purchase_intent,
      purchaseTimeline: row.purchase_timeline,
      tradeIn: row.trade_in,
    })),
  );

  if (activeIds.length > 0) {
    const { error } = await db.from("customer_preferences")
      .update({ is_active: true, superseded_by: null }).in("id", activeIds);
    if (error) fail("activate preferences", error.message);
  }
  for (const { id, supersededBy } of superseded) {
    const { error } = await db.from("customer_preferences")
      .update({ is_active: false, superseded_by: supersededBy }).eq("id", id);
    if (error) fail("supersede preference", error.message);
  }

  const { data: row, error } = await db.from("customer_profiles")
    .upsert(
      {
        dealership_id: customer.data.dealership_id,
        customer_id: customerId,
        summary: options.summary ?? buildFactualSummary(profile),
        purchase_intent: profile.purchaseIntent,
        purchase_timeline: profile.purchaseTimeline,
        trade_in: profile.tradeIn,
        budget_min: profile.budgetMin,
        budget_max: profile.budgetMax,
        budget_flexible: profile.budgetFlexible,
        mileage_max: profile.mileageMax,
        year_min: profile.yearMin,
        preferred_makes: profile.preferredMakes,
        preferred_models: profile.preferredModels,
        preferred_body_types: profile.preferredBodyTypes,
        preferred_drivetrains: profile.preferredDrivetrains,
        preferred_fuel_types: profile.preferredFuelTypes,
        excluded_makes: profile.excludedMakes,
        excluded_body_types: profile.excludedBodyTypes,
        desired_features: profile.desiredFeatures,
        use_cases: profile.useCases,
        conflicts: JSON.parse(JSON.stringify(profile.conflicts)),
        source: options.source,
        generated_at: new Date().toISOString(),
      },
      { onConflict: "customer_id" },
    )
    .select()
    .single();
  if (error) fail("save profile", error.message);

  return { profile, row };
}
