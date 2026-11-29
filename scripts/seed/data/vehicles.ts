import inventory from "./inventory.json";
import type { ScrapedVehicle, SeedVehicle } from "./types";

/**
 * The demo inventory: real vehicles captured from the August Luxury Motorcars
 * listing by `npm run scrape:inventory` (see scripts/scrape-inventory.ts).
 *
 * Two things are NOT from the listing, because it does not publish them:
 * - Days on the lot. It is estimated from the listing id (older listings have
 *   lower ids), spread between MIN_DAYS and MAX_DAYS, so aging views have data.
 * - Equipment lists. `features` is empty, so matching never credits a feature.
 */
const MIN_DAYS = 3;
const MAX_DAYS = 95;

const scraped = inventory.vehicles as ScrapedVehicle[];
const newestFirst = [...scraped].sort((a, b) => Number(b.sourceId) - Number(a.sourceId)).map((vehicle) => vehicle.sourceId);

/** Stable key for a vehicle: its stock number in lowercase, for example "au-2400". */
const keyFor = (vehicle: ScrapedVehicle) => vehicle.stockNumber.toLowerCase();

function describe(vehicle: ScrapedVehicle): string {
  const name = [vehicle.year, vehicle.make, vehicle.model, vehicle.trim].filter(Boolean).join(" ");
  const details = [vehicle.color, vehicle.engine, `${vehicle.transmission} transmission`, vehicle.drivetrain].filter(Boolean).join(", ");
  return `${name}. ${details}.`;
}

export const vehicles: SeedVehicle[] = scraped.map((vehicle) => {
  const rank = newestFirst.indexOf(vehicle.sourceId) / Math.max(newestFirst.length - 1, 1);
  return {
    key: keyFor(vehicle),
    stockNumber: vehicle.stockNumber,
    vin: vehicle.vin,
    year: vehicle.year, make: vehicle.make, model: vehicle.model, trim: vehicle.trim,
    bodyType: vehicle.bodyType, drivetrain: vehicle.drivetrain, fuelType: vehicle.fuelType,
    transmission: vehicle.transmission, engine: vehicle.engine,
    mileage: vehicle.mileage, price: vehicle.price, color: vehicle.color, imageUrl: vehicle.imageUrl,
    features: [],
    description: describe(vehicle),
    daysInInventory: Math.round(MIN_DAYS + rank * (MAX_DAYS - MIN_DAYS)),
  };
});
