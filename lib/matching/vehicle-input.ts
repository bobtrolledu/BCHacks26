import type { TablesInsert } from "@/types/database";
import type { VehicleInput } from "@/lib/validation/schemas";
import { normalizeBodyType, normalizeDrivetrain, normalizeFreeText, normalizeFuelType, normalizeMake } from "./normalize";

type VehicleRow = Omit<TablesInsert<"vehicles">, "dealership_id">;

/**
 * Converts validated vehicle input into a database row with standardized
 * attributes, so "all-wheel drive" and "AWD" are stored (and matched) the same
 * way. Returns an error message when an attribute cannot be recognized.
 */
export function toVehicleRow(input: VehicleInput): { ok: true; row: VehicleRow } | { ok: false; error: string } {
  const bodyType = normalizeBodyType(input.body_type);
  if (!bodyType) return { ok: false, error: `body_type "${input.body_type}" is not recognized (try sedan, suv, truck, coupe, convertible, hatchback, minivan, wagon)` };
  const drivetrain = normalizeDrivetrain(input.drivetrain);
  if (!drivetrain) return { ok: false, error: `drivetrain "${input.drivetrain}" is not recognized (try AWD, 4WD, FWD, RWD)` };
  const fuelType = normalizeFuelType(input.fuel_type);
  if (!fuelType) return { ok: false, error: `fuel_type "${input.fuel_type}" is not recognized (try gas, hybrid, phev, electric, diesel)` };

  return {
    ok: true,
    row: {
      stock_number: input.stock_number ?? null,
      vin: input.vin ?? null,
      year: input.year,
      make: normalizeMake(input.make),
      model: input.model,
      trim: input.trim ?? null,
      body_type: bodyType,
      drivetrain,
      fuel_type: fuelType,
      transmission: input.transmission ? normalizeFreeText(input.transmission) : null,
      engine: input.engine ?? null,
      mileage: input.mileage,
      price: input.price,
      exterior_color: input.exterior_color ?? null,
      seats: input.seats ?? null,
      features: [...new Set(input.features.map(normalizeFreeText))],
      description: input.description ?? null,
    },
  };
}
