import { z } from "zod";
import { BODY_TYPES, FUEL_TYPES } from "@/lib/matching/normalize";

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
