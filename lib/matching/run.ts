import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Enums } from "@/types/database";
import { explainMatch, scorePair, type MatchScore } from "./score";
import { MATCH_THRESHOLDS } from "./weights";

type Db = SupabaseClient<Database>;

export interface MatchRecord {
  customer: {
    id: string;
    name: string;
    status: Enums<"customer_status">;
    assignedUserId: string | null;
    assignedTo: string | null;
    lastContactedAt: string | null;
  };
  vehicle: {
    id: string;
    label: string;
    year: number;
    make: string;
    model: string;
    fuelType: string;
    trim: string | null;
    price: number;
    mileage: number;
    bodyType: string;
    drivetrain: string;
    acquiredAt: string;
    imageUrl: string | null;
    stockNumber: string | null;
  };
  result: MatchScore;
}

export interface MatchScope {
  customerId?: string;
  vehicleId?: string;
  /** Limits both sides to one dealership. Required when the client is not restricted by RLS. */
  dealershipId?: string;
  /** Lowest score to return. Defaults to the "good match" threshold. */
  minScore?: number;
  /** Called for every pair a constraint rules out, with the reason. Used to explain why a vehicle is not shown. */
  onExcluded?: (pair: { customer: MatchRecord["customer"]; vehicle: MatchRecord["vehicle"]; reason: string }) => void;
}

/** Cosine similarity of two embedding vectors, 0 when either is empty. */
export function cosine(a: number[], b: number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let index = 0; index < a.length; index += 1) {
    dot += a[index] * b[index];
    normA += a[index] * a[index];
    normB += b[index] * b[index];
  }
  return normA && normB ? dot / Math.sqrt(normA * normB) : 0;
}

/**
 * Scores customers against available vehicles and returns the matches worth
 * showing, best first. Scoring happens in memory, which is fast for one
 * dealership; scope by customer or vehicle to keep it small. At a much larger
 * scale this would run as a batch job per new vehicle or changed profile.
 */
export async function computeMatches(db: Db, scope: MatchScope = {}): Promise<MatchRecord[]> {
  let customerQuery = db
    .from("customers")
    .select(
      `id, first_name, last_name, status, assigned_user_id, last_contacted_at, users(full_name),
       customer_profiles(purchase_intent, budget_flexible),
       customer_preferences(id, category, polarity, strength, normalized_value, value_text, value_number, evidence_quote, conversation_id, is_active)`,
    )
    .in("status", ["active", "dormant"])
    .eq("customer_preferences.is_active", true);
  if (scope.customerId) customerQuery = customerQuery.eq("id", scope.customerId);
  if (scope.dealershipId) customerQuery = customerQuery.eq("dealership_id", scope.dealershipId);

  let vehicleQuery = db
    .from("vehicles")
    .select("id, stock_number, year, make, model, trim, engine, body_type, drivetrain, fuel_type, transmission, mileage, price, features, status, acquired_at, image_url")
    .eq("status", "available");
  if (scope.vehicleId) vehicleQuery = vehicleQuery.eq("id", scope.vehicleId);
  if (scope.dealershipId) vehicleQuery = vehicleQuery.eq("dealership_id", scope.dealershipId);

  const [customers, vehicles] = await Promise.all([customerQuery, vehicleQuery]);
  if (customers.error) throw new Error(`Could not load customers for matching: ${customers.error.message}`);
  if (vehicles.error) throw new Error(`Could not load vehicles for matching: ${vehicles.error.message}`);
  if (customers.data.length === 0 || vehicles.data.length === 0) return [];

  // Embeddings are optional: without them the semantic factor is neutral.
  const vectors = new Map<string, number[]>();
  const embeddings = await db
    .from("embeddings")
    .select("source_id, embedding")
    .in("content_type", ["customer_profile", "vehicle"])
    .eq("chunk_index", 0)
    .in("source_id", [...customers.data.map((row) => row.id), ...vehicles.data.map((row) => row.id)]);
  if (embeddings.error) throw new Error(`Could not load embeddings for matching: ${embeddings.error.message}`);
  for (const row of embeddings.data) vectors.set(row.source_id, JSON.parse(row.embedding) as number[]);

  const minScore = scope.minScore ?? MATCH_THRESHOLDS.good;
  const records: MatchRecord[] = [];

  for (const customer of customers.data) {
    const matchCustomer = {
      id: customer.id,
      status: customer.status,
      purchaseIntent: customer.customer_profiles?.purchase_intent ?? null,
      budgetFlexible: customer.customer_profiles?.budget_flexible ?? null,
      preferences: customer.customer_preferences.map((preference) => ({
        id: preference.id,
        category: preference.category,
        polarity: preference.polarity,
        strength: preference.strength,
        normalizedValue: preference.normalized_value,
        valueText: preference.value_text,
        valueNumber: preference.value_number,
        evidenceQuote: preference.evidence_quote,
        conversationId: preference.conversation_id,
      })),
    };
    const customerVector = vectors.get(customer.id);
    const customerRecord: MatchRecord["customer"] = {
      id: customer.id, name: `${customer.first_name} ${customer.last_name}`, status: customer.status,
      assignedUserId: customer.assigned_user_id, assignedTo: customer.users?.full_name ?? null,
      lastContactedAt: customer.last_contacted_at,
    };

    for (const vehicle of vehicles.data) {
      const vehicleRecord: MatchRecord["vehicle"] = {
        id: vehicle.id, label: `${vehicle.year} ${vehicle.make} ${vehicle.model}`, year: vehicle.year, make: vehicle.make,
        model: vehicle.model, fuelType: vehicle.fuel_type, trim: vehicle.trim, price: vehicle.price,
        mileage: vehicle.mileage, bodyType: vehicle.body_type, drivetrain: vehicle.drivetrain, acquiredAt: vehicle.acquired_at, imageUrl: vehicle.image_url,
        stockNumber: vehicle.stock_number,
      };
      const vehicleVector = vectors.get(vehicle.id);
      const similarity = customerVector && vehicleVector ? cosine(customerVector, vehicleVector) : null;
      const result = scorePair(
        matchCustomer,
        {
          id: vehicle.id, year: vehicle.year, make: vehicle.make, model: vehicle.model, trim: vehicle.trim, engine: vehicle.engine, bodyType: vehicle.body_type,
          drivetrain: vehicle.drivetrain, fuelType: vehicle.fuel_type, transmission: vehicle.transmission,
          mileage: vehicle.mileage, price: vehicle.price, features: vehicle.features, status: vehicle.status,
        },
        similarity,
      );
      if (result.excluded) {
        scope.onExcluded?.({ customer: customerRecord, vehicle: vehicleRecord, reason: result.reason });
        continue;
      }
      if (result.score < minScore) continue;
      records.push({ customer: customerRecord, vehicle: vehicleRecord, result });
    }
  }

  // Best fit first; between equal fits, the customer readier to buy first.
  return records.sort((a, b) => b.result.score - a.result.score || b.result.intent - a.result.intent);
}

/**
 * Saves a match as an opportunity with its evidence. Idempotent: a customer and
 * vehicle pair has at most one opportunity, so a repeat call refreshes the
 * score and evidence but keeps the status a manager has set.
 */
export async function saveOpportunity(
  db: Db,
  dealershipId: string,
  record: MatchRecord,
  source: Enums<"opportunity_source">,
): Promise<{ id: string; created: boolean }> {
  const { result } = record;
  const fields = {
    score: result.score,
    suitability_score: result.score,
    intent_score: result.intent,
    score_breakdown: JSON.parse(JSON.stringify({ factors: result.breakdown, cautions: result.cautions })),
    reasons: result.reasons.map((reason) => reason.text),
    explanation: explainMatch(record.customer.name, record.vehicle.label, result),
  };

  const existing = await db.from("opportunities").select("id")
    .eq("customer_id", record.customer.id).eq("vehicle_id", record.vehicle.id).maybeSingle();
  if (existing.error) throw new Error(`Could not check for an existing opportunity: ${existing.error.message}`);

  let id: string;
  let created = false;
  if (existing.data) {
    id = existing.data.id;
    const { error } = await db.from("opportunities").update(fields).eq("id", id);
    if (error) throw new Error(`Could not update opportunity: ${error.message}`);
    const cleared = await db.from("opportunity_evidence").delete().eq("opportunity_id", id);
    if (cleared.error) throw new Error(`Could not refresh evidence: ${cleared.error.message}`);
  } else {
    const inserted = await db.from("opportunities").insert({
      ...fields, dealership_id: dealershipId, customer_id: record.customer.id, vehicle_id: record.vehicle.id,
      assigned_user_id: record.customer.assignedUserId, status: "new", source,
    }).select("id").single();
    if (inserted.error) {
      // Unique violation: another request created it at the same moment. Treat as already existing.
      if (inserted.error.code !== "23505") throw new Error(`Could not create opportunity: ${inserted.error.message}`);
      const raced = await db.from("opportunities").select("id")
        .eq("customer_id", record.customer.id).eq("vehicle_id", record.vehicle.id).single();
      if (raced.error) throw new Error(`Could not create opportunity: ${raced.error.message}`);
      return { id: raced.data.id, created: false };
    }
    id = inserted.data.id;
    created = true;
  }

  // Match events for this pair (shown on New matches) point at the opportunity, however it was saved.
  const linked = await db.from("match_events").update({ opportunity_id: id })
    .eq("customer_id", record.customer.id).eq("vehicle_id", record.vehicle.id).is("opportunity_id", null);
  if (linked.error) throw new Error(`Could not link match events: ${linked.error.message}`);

  const evidence = result.reasons
    .filter((reason) => reason.conversationId && reason.excerpt)
    .map((reason) => ({
      dealership_id: dealershipId, opportunity_id: id, conversation_id: reason.conversationId!,
      preference_id: reason.preferenceId, excerpt: reason.excerpt!,
    }));
  if (evidence.length > 0) {
    const { error } = await db.from("opportunity_evidence").insert(evidence);
    if (error) throw new Error(`Could not save evidence: ${error.message}`);
  }
  return { id, created };
}

/** Creates opportunities for every strong match that does not have one yet. Returns how many were created. */
export async function saveStrongMatches(
  db: Db,
  dealershipId: string,
  scope: MatchScope,
  source: Enums<"opportunity_source">,
  minScore: number = MATCH_THRESHOLDS.strong,
): Promise<{ created: MatchRecord[]; alreadyExisting: number }> {
  const matches = await computeMatches(db, { ...scope, minScore });
  const created: MatchRecord[] = [];
  let alreadyExisting = 0;
  for (const match of matches) {
    const existing = await db.from("opportunities").select("id")
      .eq("customer_id", match.customer.id).eq("vehicle_id", match.vehicle.id).maybeSingle();
    if (existing.error) throw new Error(`Could not check for an existing opportunity: ${existing.error.message}`);
    if (existing.data) {
      alreadyExisting += 1;
      continue;
    }
    const saved = await saveOpportunity(db, dealershipId, match, source);
    if (saved.created) created.push(match);
    else alreadyExisting += 1;
  }
  return { created, alreadyExisting };
}
