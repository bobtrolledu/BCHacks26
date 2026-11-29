import "server-only";
import { AiError, embedTexts } from "@/lib/ai/openai";
import { cosine } from "@/lib/matching/run";
import { scorePair } from "@/lib/matching/score";
import { resolveTypedText } from "@/lib/matching/resolve-terms";
import { closeToBest } from "@/lib/search/fusion";
import { buildPreferenceStatements } from "@/lib/portal/statements";
import { createAdminClient } from "@/lib/supabase/admin";
import { shopperEmbeddingText, toPortalPreferences, type ShopperProfile } from "./profile";

/** Lowest score shown to a shopper; the same bar the customer portal uses. */
const MIN_SCORE = 50;
/** When a shopper's words name nothing concrete, vehicles are ranked by meaning alone above this similarity. */
const MIN_SIMILARITY = 0.25;
/** Meaning-only results must score within this of the closest vehicle (see closeToBest). */
const SIMILARITY_MARGIN = 0.05;
const MAX_RESULTS = 24;
const MAX_REASONS = 3;

export interface ShopVehicle {
  id: string;
  title: string;
  trim: string | null;
  price: number;
  mileage: number;
  bodyType: string;
  drivetrain: string;
  fuelType: string;
  imageUrl: string | null;
  dealershipName: string;
  /** Match score out of 100, or null when ranked by meaning alone. */
  score: number | null;
  reasons: string[];
}

export interface ShopRecommendations {
  vehicles: ShopVehicle[];
  /** True when meaning-based (embedding) similarity contributed; false when only the stated facts were used. */
  usedSemantic: boolean;
  /** Misspelled names that were understood, for example 'Read "Mclaran" as McLaren'. */
  readAs: string[];
}

/**
 * Recommends vehicles for a visitor who has no account. The inventory is every
 * available vehicle in the database, read with the service-role client because
 * a signed-out visitor has no access of their own; only listing facts leave
 * this function. Scoring is the same engine staff and the portal use: stated
 * facts decide, and when the AI provider is reachable the similarity between
 * the shopper's words and each vehicle's description adjusts the score.
 */
export async function recommendVehicles(profile: ShopperProfile): Promise<ShopRecommendations> {
  const db = createAdminClient();
  const { data: vehicles, error } = await db.from("vehicles")
    .select("id, dealership_id, year, make, model, trim, engine, body_type, drivetrain, fuel_type, transmission, mileage, price, features, status, image_url, dealerships(name)")
    .eq("status", "available");
  if (error) throw new Error(`Could not load vehicles: ${error.message}`);

  const vocabulary = { makes: [...new Set(vehicles.map((vehicle) => vehicle.make))], models: [...new Set(vehicles.map((vehicle) => vehicle.model))] };
  // The shop serves the first dealership's stock (one dealership in this demo); misspellings are resolved against it.
  const dealershipId = vehicles[0]?.dealership_id ?? null;
  const resolved = dealershipId ? await resolveTypedText(db, dealershipId, profile.needs, vocabulary) : { text: profile.needs, readAs: [] };
  const { statements } = buildPreferenceStatements(toPortalPreferences({ ...profile, needs: resolved.text }), vocabulary);
  const shopper = {
    id: "shopper", status: "active" as const, purchaseIntent: null, budgetFlexible: null,
    preferences: statements.map((statement, index) => ({
      id: `statement-${index}`, category: statement.category, polarity: "include" as const, strength: statement.strength,
      normalizedValue: statement.normalizedValue, valueText: statement.valueText, valueNumber: statement.valueNumber,
      evidenceQuote: statement.quote, conversationId: null,
    })),
  };

  const similarities = await similarityByVehicle(profile, vehicles.map((vehicle) => vehicle.id));
  const toShopVehicle = (vehicle: (typeof vehicles)[number], score: number | null, reasons: string[]): ShopVehicle => ({
    id: vehicle.id, title: `${vehicle.year} ${vehicle.make} ${vehicle.model}`, trim: vehicle.trim, price: vehicle.price,
    mileage: vehicle.mileage, bodyType: vehicle.body_type, drivetrain: vehicle.drivetrain, fuelType: vehicle.fuel_type,
    imageUrl: vehicle.image_url, dealershipName: vehicle.dealerships?.name ?? "", score, reasons,
  });

  const scored = vehicles.flatMap((vehicle) => {
    const result = scorePair(shopper, {
      id: vehicle.id, year: vehicle.year, make: vehicle.make, model: vehicle.model, trim: vehicle.trim, engine: vehicle.engine, bodyType: vehicle.body_type,
      drivetrain: vehicle.drivetrain, fuelType: vehicle.fuel_type, transmission: vehicle.transmission,
      mileage: vehicle.mileage, price: vehicle.price, features: vehicle.features, status: vehicle.status,
    }, similarities?.get(vehicle.id) ?? null);
    if (result.excluded || result.score < MIN_SCORE) return [];
    const reasons = result.reasons.slice(0, MAX_REASONS)
      .map((reason) => reason.text.replace(/^Customer asked/, "You asked").replace(/the customer asked about/, "you asked about").replace("the stated budget", "your budget"));
    return [toShopVehicle(vehicle, result.score, reasons)];
  }).sort((a, b) => (b.score ?? 0) - (a.score ?? 0));

  // Nothing concrete was stated (no type, brand, drivetrain or fuel): fall back to meaning alone, within any budget given.
  if (scored.length === 0 && statements.every((statement) => statement.category === "budget_max") && similarities) {
    const byMeaning = closeToBest(vehicles
      .filter((vehicle) => profile.maxPrice === null || vehicle.price <= profile.maxPrice)
      .map((vehicle) => ({ vehicle, similarity: similarities.get(vehicle.id) ?? 0 }))
      .sort((a, b) => b.similarity - a.similarity), MIN_SIMILARITY, SIMILARITY_MARGIN);
    return { vehicles: byMeaning.slice(0, MAX_RESULTS).map((entry) => toShopVehicle(entry.vehicle, null, ["Close to what you described."])), usedSemantic: true, readAs: resolved.readAs };
  }

  return { vehicles: scored.slice(0, MAX_RESULTS), usedSemantic: similarities !== null, readAs: resolved.readAs };
}

/** Similarity between the shopper's words and each vehicle that has a stored embedding, or null when the AI provider is unavailable. */
async function similarityByVehicle(profile: ShopperProfile, vehicleIds: string[]): Promise<Map<string, number> | null> {
  if (vehicleIds.length === 0) return null;
  const db = createAdminClient();
  const stored = await db.from("embeddings").select("source_id, embedding")
    .eq("content_type", "vehicle").eq("chunk_index", 0).in("source_id", vehicleIds);
  if (stored.error) throw new Error(`Could not load vehicle embeddings: ${stored.error.message}`);
  // Without vehicle embeddings there is nothing to compare against, so skip the provider call.
  if (stored.data.length === 0) return null;

  let shopperVector: number[];
  try {
    [shopperVector] = await embedTexts([shopperEmbeddingText(profile)]);
  } catch (error) {
    if (!(error instanceof AiError)) throw error;
    console.error("[shop.embed]", error.message);
    return null;
  }
  return new Map(stored.data.map((row) => [row.source_id, cosine(shopperVector, JSON.parse(row.embedding) as number[])]));
}
