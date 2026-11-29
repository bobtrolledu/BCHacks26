import { describe, expect, it } from "vitest";
import { customerFromSeed, vehicleFromSeed } from "@/lib/matching/fixtures";
import { scorePair, type MatchVehicle } from "@/lib/matching/score";
import { toVehicleRow } from "@/lib/matching/vehicle-input";
import { MATCH_THRESHOLDS } from "@/lib/matching/weights";
import { vehicleInputSchema } from "@/lib/validation/schemas";
import { backgroundCustomers } from "@/scripts/seed/data/background";
import { vehicles as seedVehicles } from "@/scripts/seed/data/vehicles";
import { DEMO_ARRIVALS, findDemoArrival } from "./arrivals";

/** The arrival as the matcher sees it after the add-vehicle path has standardized it. */
function arrivalVehicle(key: string): MatchVehicle {
  const arrival = findDemoArrival(key)!;
  const converted = toVehicleRow(vehicleInputSchema.parse(arrival.vehicle));
  if (!converted.ok) throw new Error(converted.error);
  const row = converted.row;
  return {
    id: key, year: row.year, make: row.make, model: row.model, trim: row.trim ?? null, engine: row.engine ?? null, bodyType: row.body_type,
    drivetrain: row.drivetrain, fuelType: row.fuel_type, transmission: row.transmission ?? null, mileage: row.mileage ?? 0, price: row.price,
    features: row.features ?? [], status: "available",
  };
}

function seedCustomer(key: string) {
  const seed = backgroundCustomers.find((customer) => customer.key === key);
  if (!seed) throw new Error(`No seed customer ${key}`);
  return customerFromSeed(seed);
}

const stock = seedVehicles.map(vehicleFromSeed);

describe("demo arrivals (S12)", () => {
  it("every arrival is valid vehicle input with a unique stock number that is not already in stock", () => {
    const stockNumbers = new Set(seedVehicles.map((vehicle) => vehicle.stockNumber));
    for (const arrival of DEMO_ARRIVALS) {
      expect(toVehicleRow(vehicleInputSchema.parse(arrival.vehicle)).ok).toBe(true);
      expect(stockNumbers.has(arrival.vehicle.stock_number!)).toBe(false);
    }
    expect(new Set(DEMO_ARRIVALS.map((arrival) => arrival.vehicle.stock_number)).size).toBe(DEMO_ARRIVALS.length);
  });

  for (const [customerKey, arrivalKey] of [["rachel-cohen", "bmw-m5"], ["mei-lin", "porsche-taycan"]] as const) {
    it(`${customerKey} has no strong match in today's stock`, () => {
      const customer = seedCustomer(customerKey);
      const strong = stock.filter((vehicle) => {
        const result = scorePair(customer, vehicle, null);
        return !result.excluded && result.score >= MATCH_THRESHOLDS.strong;
      });
      expect(strong.map((vehicle) => `${vehicle.make} ${vehicle.model}`)).toEqual([]);
    });

    it(`${customerKey} is a strong match for the ${arrivalKey} arrival`, () => {
      const result = scorePair(seedCustomer(customerKey), arrivalVehicle(arrivalKey), null);
      if (result.excluded) throw new Error("The arrival was excluded for this customer.");
      expect(result.score).toBeGreaterThanOrEqual(MATCH_THRESHOLDS.strong);
    });
  }
});
