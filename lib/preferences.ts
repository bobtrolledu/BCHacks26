import { formatMoney, formatNumber } from "@/lib/format";
import type { Enums } from "@/types/database";

export const PREFERENCE_CATEGORY_LABELS: Record<Enums<"pref_category">, string> = {
  make: "Brands",
  model: "Models",
  body_type: "Vehicle types",
  drivetrain: "Drivetrain",
  fuel_type: "Fuel",
  transmission: "Transmission",
  feature: "Desired features",
  budget_min: "Minimum budget",
  budget_max: "Budget",
  budget_flexibility: "Budget flexibility",
  mileage_max: "Maximum mileage",
  year_min: "Earliest model year",
  year_max: "Latest model year",
  performance: "Performance",
  use_case: "Used for",
};

/** Display order of preference groups on the customer profile. */
export const PREFERENCE_CATEGORY_ORDER: Enums<"pref_category">[] = [
  "make", "model", "body_type", "drivetrain", "fuel_type", "transmission", "budget_max", "budget_min",
  "budget_flexibility", "feature", "performance", "use_case", "mileage_max", "year_min", "year_max",
];

interface PreferenceValue {
  category: Enums<"pref_category">;
  value_text: string | null;
  value_number: number | null;
  normalized_value: string | null;
}

/** Human-readable value of a stored preference. */
export function preferenceLabel(preference: PreferenceValue): string {
  const { category, value_number: number } = preference;
  if (number !== null) {
    if (category === "budget_max") return `Up to ${formatMoney(number)}`;
    if (category === "budget_min") return `From ${formatMoney(number)}`;
    if (category === "mileage_max") return `Under ${formatNumber(number)} km`;
    if (category === "year_min") return `${number} or newer`;
    if (category === "year_max") return `${number} or older`;
    return formatNumber(number);
  }
  const text = preference.normalized_value ?? preference.value_text ?? "";
  if (category === "body_type") return text === "suv" ? "SUV" : text.charAt(0).toUpperCase() + text.slice(1);
  if (category === "budget_flexibility") return text === "strict" ? "Firm limit" : "Some flexibility";
  if (category === "make" || category === "drivetrain") return text;
  return preference.value_text ?? text;
}
