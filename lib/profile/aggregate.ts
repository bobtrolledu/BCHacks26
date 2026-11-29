/**
 * Deterministic customer-profile aggregation. Turns the full history of a
 * customer's stated preferences into one current profile:
 *  - repeated preferences are combined,
 *  - the most recent statement wins when two contradict,
 *  - the older, contradicted statement is kept but marked superseded,
 *  - every change is recorded as a conflict so nothing disappears silently.
 * No AI is involved here; the AI only extracts preferences and words the summary.
 */

import type { PreferenceCategory } from "@/lib/matching/normalize";
import { cleanText, normalizeMake } from "@/lib/matching/normalize";

export type IntentLevel = "low" | "medium" | "high";

export interface PreferenceInput {
  id: string;
  category: PreferenceCategory;
  polarity: "include" | "exclude";
  valueText: string | null;
  valueNumber: number | null;
  normalizedValue: string | null;
  statedAt: string;
}

export interface SignalInput {
  occurredAt: string;
  purchaseIntent: IntentLevel | null;
  purchaseTimeline: string | null;
  tradeIn: boolean | null;
}

export interface ProfileConflict {
  category: PreferenceCategory;
  kind: "reversed" | "changed";
  olderValue: string;
  newerValue: string;
  olderStatedAt: string;
  newerStatedAt: string;
}

export interface AggregatedProfile {
  purchaseIntent: IntentLevel | null;
  purchaseTimeline: string | null;
  tradeIn: boolean | null;
  budgetMin: number | null;
  budgetMax: number | null;
  budgetFlexible: boolean | null;
  mileageMax: number | null;
  yearMin: number | null;
  preferredMakes: string[];
  preferredModels: string[];
  preferredBodyTypes: string[];
  preferredDrivetrains: string[];
  preferredFuelTypes: string[];
  excludedMakes: string[];
  excludedBodyTypes: string[];
  desiredFeatures: string[];
  useCases: string[];
  conflicts: ProfileConflict[];
}

export interface AggregationResult {
  profile: AggregatedProfile;
  /** Preference ids that still describe what the customer wants. */
  activeIds: string[];
  /** Older preferences that a newer statement replaced. */
  superseded: { id: string; supersededBy: string }[];
}

const SCALAR_CATEGORIES = new Set<PreferenceCategory>([
  "budget_min", "budget_max", "budget_flexibility", "mileage_max", "year_min", "year_max",
]);

function valueKey(pref: PreferenceInput): string {
  return pref.normalizedValue ?? cleanText(pref.valueText ?? String(pref.valueNumber ?? ""));
}

function displayValue(pref: PreferenceInput): string {
  const value = pref.valueNumber !== null ? String(pref.valueNumber) : (pref.normalizedValue ?? pref.valueText ?? "");
  return pref.polarity === "exclude" ? `not ${value}` : value;
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

/** Builds the current profile from every preference and intent signal on record. */
export function aggregateProfile(preferences: PreferenceInput[], signals: SignalInput[]): AggregationResult {
  const ordered = [...preferences].sort((a, b) => a.statedAt.localeCompare(b.statedAt));
  const superseded = new Map<string, string>();
  const conflicts: ProfileConflict[] = [];

  const recordConflict = (older: PreferenceInput, newer: PreferenceInput, kind: ProfileConflict["kind"]) => {
    superseded.set(older.id, newer.id);
    conflicts.push({
      category: older.category,
      kind,
      olderValue: displayValue(older),
      newerValue: displayValue(newer),
      olderStatedAt: older.statedAt,
      newerStatedAt: newer.statedAt,
    });
  };

  // Scalars: the latest statement replaces all earlier ones.
  const latestScalar = new Map<PreferenceCategory, PreferenceInput>();
  // Lists: the latest statement about a specific value decides include vs. exclude.
  const latestByValue = new Map<string, PreferenceInput>();

  for (const pref of ordered) {
    if (SCALAR_CATEGORIES.has(pref.category)) {
      const previous = latestScalar.get(pref.category);
      if (previous) {
        if (valueKey(previous) !== valueKey(pref)) recordConflict(previous, pref, "changed");
        else superseded.set(previous.id, pref.id);
      }
      latestScalar.set(pref.category, pref);
      continue;
    }

    const key = `${pref.category}:${valueKey(pref)}`;
    const previous = latestByValue.get(key);
    if (previous && previous.polarity !== pref.polarity) {
      // Mark every earlier statement about this value, not just the last one.
      for (const earlier of ordered) {
        if (earlier === pref) break;
        if (`${earlier.category}:${valueKey(earlier)}` === key && earlier.polarity !== pref.polarity && !superseded.has(earlier.id)) {
          recordConflict(earlier, pref, "reversed");
        }
      }
    }
    latestByValue.set(key, pref);
  }

  const active = ordered.filter((pref) => !superseded.has(pref.id));
  const list = (category: PreferenceCategory, polarity: "include" | "exclude") =>
    unique(active.filter((p) => p.category === category && p.polarity === polarity).map(valueKey).filter(Boolean));
  const scalar = (category: PreferenceCategory) => latestScalar.get(category)?.valueNumber ?? null;

  const flexibility = latestScalar.get("budget_flexibility");
  const latestSignal = <K extends keyof SignalInput>(field: K): SignalInput[K] | null => {
    const sorted = [...signals].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
    return sorted.find((signal) => signal[field] !== null)?.[field] ?? null;
  };

  return {
    profile: {
      purchaseIntent: latestSignal("purchaseIntent"),
      purchaseTimeline: latestSignal("purchaseTimeline"),
      tradeIn: latestSignal("tradeIn"),
      budgetMin: scalar("budget_min"),
      budgetMax: scalar("budget_max"),
      budgetFlexible: flexibility ? valueKey(flexibility) !== "strict" : null,
      mileageMax: scalar("mileage_max"),
      yearMin: scalar("year_min"),
      // Brands in their canonical spelling, so profiles stored before the fix still match ("Mclaren" → "McLaren").
      preferredMakes: unique(list("make", "include").map(normalizeMake)),
      preferredModels: list("model", "include"),
      preferredBodyTypes: list("body_type", "include"),
      preferredDrivetrains: list("drivetrain", "include"),
      preferredFuelTypes: list("fuel_type", "include"),
      excludedMakes: unique(list("make", "exclude").map(normalizeMake)),
      excludedBodyTypes: list("body_type", "exclude"),
      desiredFeatures: list("feature", "include"),
      useCases: list("use_case", "include"),
      conflicts,
    },
    activeIds: active.map((pref) => pref.id),
    superseded: [...superseded].map(([id, supersededBy]) => ({ id, supersededBy })),
  };
}

function formatMoney(value: number): string {
  return `$${Math.round(value).toLocaleString("en-US")}`;
}

/**
 * Plain-language summary built only from the aggregated facts. Used when no
 * AI-written summary is available; it never states anything not in the profile.
 */
export function buildFactualSummary(profile: AggregatedProfile): string {
  const wants = [
    ...profile.preferredDrivetrains,
    ...profile.preferredFuelTypes,
    ...profile.preferredMakes,
    ...profile.preferredModels,
    ...profile.preferredBodyTypes,
  ];
  if (wants.length === 0 && profile.budgetMax === null && profile.desiredFeatures.length === 0) {
    return "No specific vehicle preferences stated yet.";
  }

  const parts: string[] = [];
  parts.push(wants.length > 0 ? `Interested in: ${wants.join(", ")}.` : "Vehicle type not stated.");
  if (profile.budgetMax !== null) {
    const strictness = profile.budgetFlexible === false ? " (firm)" : profile.budgetFlexible ? " (some flexibility)" : "";
    parts.push(`Budget up to ${formatMoney(profile.budgetMax)}${strictness}.`);
  }
  if (profile.desiredFeatures.length > 0) parts.push(`Wants: ${profile.desiredFeatures.join(", ")}.`);
  const excluded = [...profile.excludedBodyTypes, ...profile.excludedMakes];
  if (excluded.length > 0) parts.push(`Does not want: ${excluded.join(", ")}.`);
  if (profile.tradeIn) parts.push("Has a trade-in.");
  if (profile.purchaseTimeline) parts.push(`Timeline: ${profile.purchaseTimeline}.`);
  return parts.join(" ");
}
