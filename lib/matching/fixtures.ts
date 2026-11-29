import { aggregateProfile } from "@/lib/profile/aggregate";
import type { SeedCustomer, SeedVehicle } from "@/scripts/seed/data/types";
import { EMPTY_PREFERENCES, type PortalPreferences } from "@/lib/portal/preferences-form";
import { buildPreferenceStatements } from "@/lib/portal/statements";
import { normalizePreferenceValue } from "./normalize";
import { strengthForQuote } from "./read-text";
import type { MatchCustomer, MatchVehicle } from "./score";

/**
 * Builds matcher inputs straight from the seed data files, applying the same
 * normalization and aggregation the database path uses. Used by the scenario tests.
 */
export function customerFromSeed(seed: SeedCustomer): MatchCustomer {
  const flexibility = seed.conversations.flatMap((conversation) => conversation.preferences ?? [])
    .filter((preference) => preference.category === "budget_flexibility")
    .map((preference) => normalizePreferenceValue("budget_flexibility", String(preference.value)) as "strict" | "flexible").at(-1) ?? null;
  const preferences = seed.conversations.flatMap((conversation, conversationIndex) =>
    (conversation.preferences ?? []).map((preference, index) => ({
      strength: strengthForQuote(preference.category, preference.quote, flexibility),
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
    id: seed.key, year: seed.year, make: seed.make, model: seed.model, trim: seed.trim, engine: seed.engine, bodyType: seed.bodyType, drivetrain: seed.drivetrain,
    fuelType: seed.fuelType, transmission: seed.transmission, mileage: seed.mileage, price: seed.price, features: seed.features,
    status: seed.status ?? "available",
  };
}

/** A customer built from what they typed, read the way the portal and the shop read it. */
export function customerFromWords(form: Partial<PortalPreferences>, vocabulary: { makes: string[]; models: string[] }): MatchCustomer {
  const { statements } = buildPreferenceStatements({ ...EMPTY_PREFERENCES, ...form }, vocabulary);
  return {
    id: "typed", status: "active", purchaseIntent: null,
    budgetFlexible: statements.some((statement) => statement.category === "budget_flexibility" && statement.normalizedValue === "strict") ? false : null,
    preferences: statements.map((statement, index) => ({
      id: `typed-${index}`, category: statement.category, polarity: "include" as const, strength: statement.strength, normalizedValue: statement.normalizedValue,
      valueText: statement.valueText, valueNumber: statement.valueNumber, evidenceQuote: statement.quote, conversationId: null,
    })),
  };
}
