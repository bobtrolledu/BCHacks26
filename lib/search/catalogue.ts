import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { buildCatalogue, deriveVehicleTraits, type CatalogueEntry, type DerivedTraits } from "@/lib/matching/traits";
import type { Database } from "@/types/database";

type Db = SupabaseClient<Database>;

/**
 * Traits of every available vehicle, derived from the listing columns when a
 * question is asked. The signed-in user's client limits this to their
 * dealership (RLS). Deriving is in-memory and cheap; at tens of thousands of
 * vehicles the traits would be stored in an indexed column instead.
 */
export async function loadVehicleTraits(db: Db): Promise<Map<string, DerivedTraits>> {
  const { data, error } = await db.from("vehicles")
    .select("id, year, model, trim, engine, body_type, drivetrain, fuel_type, transmission, price, mileage")
    .eq("status", "available");
  if (error) throw new Error(`Could not load vehicles: ${error.message}`);
  const currentYear = new Date().getFullYear();
  return new Map(data.map((row) => [row.id, deriveVehicleTraits({
    year: row.year, model: row.model, trim: row.trim, engine: row.engine, bodyType: row.body_type, drivetrain: row.drivetrain,
    fuelType: row.fuel_type, transmission: row.transmission, price: Number(row.price), mileage: row.mileage,
  }, currentYear)]));
}

/** The traits present in the dealership's available stock, for reading vague questions. */
export async function loadTraitCatalogue(db: Db, traits?: Map<string, DerivedTraits>): Promise<CatalogueEntry[]> {
  return buildCatalogue([...(traits ?? await loadVehicleTraits(db)).values()]);
}
