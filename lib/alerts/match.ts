import { cleanText, drivetrainSatisfies, normalizeFreeText } from "@/lib/matching/normalize";

export interface AlertCriteria {
  makes: string[];
  models: string[];
  body_types: string[];
  drivetrains: string[];
  budget_min: number | null;
  budget_max: number | null;
  mileage_max: number | null;
  year_min: number | null;
}

export interface AlertVehicle {
  year: number;
  make: string;
  model: string;
  body_type: string;
  drivetrain: string;
  mileage: number;
  price: number;
}

/**
 * True when a vehicle meets every criterion the alert sets. An empty list or
 * an unset number means "any". A model matches when all its words appear in
 * the vehicle's model name ("911" matches "911 Carrera").
 */
export function vehicleSatisfiesAlert(alert: AlertCriteria, vehicle: AlertVehicle): boolean {
  const make = cleanText(vehicle.make);
  const modelWords = new Set(normalizeFreeText(vehicle.model).split(" "));
  return (
    (alert.makes.length === 0 || alert.makes.some((wanted) => cleanText(wanted) === make)) &&
    (alert.models.length === 0 || alert.models.some((wanted) => normalizeFreeText(wanted).split(" ").every((word) => modelWords.has(word)))) &&
    (alert.body_types.length === 0 || alert.body_types.includes(vehicle.body_type)) &&
    (alert.drivetrains.length === 0 || alert.drivetrains.some((wanted) => drivetrainSatisfies(vehicle.drivetrain, wanted))) &&
    (alert.budget_min === null || vehicle.price >= alert.budget_min) &&
    (alert.budget_max === null || vehicle.price <= alert.budget_max) &&
    (alert.mileage_max === null || vehicle.mileage <= alert.mileage_max) &&
    (alert.year_min === null || vehicle.year >= alert.year_min)
  );
}
