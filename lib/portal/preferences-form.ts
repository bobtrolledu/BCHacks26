import { z } from "zod";
import { BODY_TYPES, FUEL_TYPES, normalizePreferenceValue, type PreferenceCategory } from "@/lib/matching/normalize";

/** How soon the customer expects to buy, and the purchase intent each answer implies. */
export const TIMELINES = {
  this_month: { label: "This month", intent: "high" },
  one_to_three_months: { label: "In 1–3 months", intent: "medium" },
  just_looking: { label: "Just looking for now", intent: "low" },
} as const;

export type Timeline = keyof typeof TIMELINES;

export const BODY_TYPE_LABELS: Record<(typeof BODY_TYPES)[number], string> = {
  sedan: "Sedan", suv: "SUV", truck: "Truck", coupe: "Coupe", convertible: "Convertible",
  hatchback: "Hatchback", minivan: "Minivan", wagon: "Wagon",
};

export const FUEL_LABELS: Record<(typeof FUEL_TYPES)[number], string> = {
  gas: "Gas", hybrid: "Hybrid", phev: "Plug-in hybrid", electric: "Electric", diesel: "Diesel",
};

/** What a customer can tell the dealership in the portal. Every field is optional, but something must be filled in. */
export const portalPreferencesSchema = z.object({
  bodyTypes: z.array(z.enum(BODY_TYPES)).max(BODY_TYPES.length),
  makes: z.array(z.string().trim().min(1).max(40)).max(12),
  fuelTypes: z.array(z.enum(FUEL_TYPES)).max(FUEL_TYPES.length),
  budgetMax: z.number().int().min(1000).max(1_000_000).nullable(),
  needsAwd: z.boolean(),
  timeline: z.enum(["this_month", "one_to_three_months", "just_looking"]).nullable(),
  tradeIn: z.boolean(),
  notes: z.string().trim().max(1000),
}).refine(
  (value) => value.bodyTypes.length + value.makes.length + value.fuelTypes.length > 0
    || value.budgetMax !== null || value.needsAwd || value.timeline !== null || value.notes.length > 0,
  { message: "Tell us at least one thing you are looking for." },
);

export type PortalPreferences = z.infer<typeof portalPreferencesSchema>;

/** The form before the customer has answered anything. */
export const EMPTY_PREFERENCES: PortalPreferences = {
  bodyTypes: [], makes: [], fuelTypes: [], budgetMax: null, needsAwd: false, timeline: null, tradeIn: false, notes: "",
};

export interface PreferenceStatement {
  category: PreferenceCategory;
  valueText: string | null;
  valueNumber: number | null;
  normalizedValue: string | null;
  /** The sentence in the saved message that this preference came from. */
  quote: string;
}

function joinWords(words: string[]): string {
  return words.length <= 1 ? (words[0] ?? "") : `${words.slice(0, -1).join(", ")} or ${words.at(-1)}`;
}

/**
 * Turns the portal form into the customer's own message plus one preference per
 * answer. Each preference quotes the sentence it came from, so portal answers
 * carry evidence exactly like preferences found in an email or call.
 */
export function buildPreferenceStatements(form: PortalPreferences): { content: string; statements: PreferenceStatement[] } {
  const sentences: string[] = [];
  const statements: PreferenceStatement[] = [];
  const add = (sentence: string, category: PreferenceCategory, values: (string | number)[]) => {
    sentences.push(sentence);
    for (const value of values) {
      statements.push(typeof value === "number"
        ? { category, valueText: null, valueNumber: value, normalizedValue: null, quote: sentence }
        : { category, valueText: value, valueNumber: null, normalizedValue: normalizePreferenceValue(category, value), quote: sentence });
    }
  };

  if (form.bodyTypes.length > 0) {
    add(`Vehicle type I am looking for: ${joinWords(form.bodyTypes.map((type) => BODY_TYPE_LABELS[type]))}.`, "body_type", form.bodyTypes);
  }
  if (form.makes.length > 0) add(`Brands I like: ${joinWords(form.makes)}.`, "make", form.makes);
  if (form.fuelTypes.length > 0) {
    add(`Fuel type I would like: ${joinWords(form.fuelTypes.map((fuel) => FUEL_LABELS[fuel].toLowerCase()))}.`, "fuel_type", form.fuelTypes);
  }
  if (form.needsAwd) add("I need all-wheel drive.", "drivetrain", ["AWD"]);
  if (form.budgetMax !== null) add(`My budget is up to $${form.budgetMax.toLocaleString("en-US")}.`, "budget_max", [form.budgetMax]);
  if (form.timeline) sentences.push(`When I plan to buy: ${TIMELINES[form.timeline].label.toLowerCase()}.`);
  if (form.tradeIn) sentences.push("I have a vehicle to trade in.");
  if (form.notes) sentences.push(form.notes);

  return { content: sentences.join(" "), statements };
}
