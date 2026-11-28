import { aggregateProfile } from "@/lib/profile/aggregate";
import type { SeedCustomer, SeedVehicle } from "@/scripts/seed/data/types";
import { normalizePreferenceValue } from "./normalize";
import type { MatchCustomer, MatchVehicle } from "./score";

/**
 * Builds matcher inputs straight from the seed data files, applying the same
 * normalization and aggregation the database path uses. Shared by the unit
 * tests and the seed script.
 */
export function customerFromSeed(seed: SeedCustomer): MatchCustomer {
  const preferences = seed.conversations.flatMap((conversation, conversationIndex) =>
    (conversation.preferences ?? []).map((preference, index) => ({
      id: `${seed.key}-${conversationIndex}-${index}`,
      category: preference.category,
      polarity: preference.polarity ?? ("include" as const),
      valueText: typeof preference.value === "number" ? null : preference.value,
      valueNumber: typeof preference.value === "number" ? preference.value : null,
      normalizedValue: typeof preference.value === "number" ? null : normalizePreferenceValue(preference.category, preference.value),
      evidenceQuote: preference.quote,
      conversationId: `${seed.key}-${conversationIndex}`,
      // Larger daysAgo means older, so invert it to sort oldest first.
      statedAt: String(100000 - conversation.daysAgo).padStart(6, "0"),
    })),
  );
  const signals = seed.conversations.map((conversation) => ({
    occurredAt: String(100000 - conversation.daysAgo).padStart(6, "0"),
    purchaseIntent: conversation.intent ?? null,
    purchaseTimeline: conversation.timeline ?? null,
    tradeIn: conversation.tradeIn ?? null,
  }));
  const { profile, activeIds } = aggregateProfile(preferences, signals);
  const active = new Set(activeIds);

  return {
    id: seed.key,
    status: seed.status,
    purchaseIntent: profile.purchaseIntent,
    budgetFlexible: profile.budgetFlexible,
    preferences: preferences.filter((preference) => active.has(preference.id)),
  };
}

export function vehicleFromSeed(seed: SeedVehicle): MatchVehicle {
  return {
    id: seed.key, year: seed.year, make: seed.make, model: seed.model, bodyType: seed.bodyType, drivetrain: seed.drivetrain,
    fuelType: seed.fuelType, transmission: seed.transmission, mileage: seed.mileage, price: seed.price, features: seed.features,
    status: seed.status ?? "available",
  };
}
