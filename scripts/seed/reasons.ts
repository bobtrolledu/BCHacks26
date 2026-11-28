import { drivetrainSatisfies, normalizeFreeText } from "@/lib/matching/normalize";
import type { Tables } from "@/types/database";

export interface SeedReason {
  text: string;
  preferenceId: string;
  conversationId: string | null;
  excerpt: string | null;
}

type Preference = Pick<
  Tables<"customer_preferences">,
  "id" | "category" | "polarity" | "normalized_value" | "value_number" | "conversation_id" | "evidence_quote"
>;
type Vehicle = Pick<Tables<"vehicles">, "make" | "model" | "body_type" | "drivetrain" | "fuel_type" | "price" | "features">;

function money(value: number): string {
  return `$${Math.round(value).toLocaleString("en-US")}`;
}

/**
 * Lists the stated preferences a vehicle satisfies, each tied to the
 * preference that supports it. Only facts on record are used.
 */
export function reasonsFor(preferences: Preference[], vehicle: Vehicle): SeedReason[] {
  const reasons: SeedReason[] = [];
  const features = vehicle.features.map(normalizeFreeText);

  for (const pref of preferences) {
    if (pref.polarity !== "include") continue;
    const value = pref.normalized_value ?? "";
    let text: string | null = null;

    switch (pref.category) {
      case "make":
        if (value === vehicle.make) text = `${vehicle.make} is one of the brands the customer asked about.`;
        break;
      case "model":
        if (normalizeFreeText(vehicle.model).includes(value)) text = `Customer asked for the ${vehicle.model} by name.`;
        break;
      case "body_type":
        if (value === vehicle.body_type) text = `Customer asked for a ${vehicle.body_type}.`;
        break;
      case "drivetrain":
        if (drivetrainSatisfies(vehicle.drivetrain, value)) text = `Customer asked for ${value}; this vehicle is ${vehicle.drivetrain}.`;
        break;
      case "fuel_type":
        if (value === vehicle.fuel_type) text = `Customer asked for a ${vehicle.fuel_type} vehicle.`;
        break;
      case "feature":
        if (features.includes(value)) text = `Has ${value}, which the customer asked for.`;
        break;
      case "budget_max":
        if (pref.value_number !== null && vehicle.price <= pref.value_number) {
          text = `Price ${money(vehicle.price)} is within the stated budget of ${money(pref.value_number)}.`;
        } else if (pref.value_number !== null && vehicle.price <= pref.value_number * 1.1) {
          text = `Price ${money(vehicle.price)} is slightly above the stated budget of ${money(pref.value_number)}.`;
        }
        break;
    }

    if (text && !reasons.some((reason) => reason.text === text)) {
      reasons.push({ text, preferenceId: pref.id, conversationId: pref.conversation_id, excerpt: pref.evidence_quote });
    }
  }
  return reasons;
}
