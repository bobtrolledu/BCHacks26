import { z } from "zod";

export const PREFERENCE_CATEGORIES = [
  "make", "model", "body_type", "drivetrain", "fuel_type", "transmission", "feature", "performance",
  "budget_min", "budget_max", "budget_flexibility", "mileage_max", "year_min", "year_max", "use_case",
] as const;

/**
 * What the model must return for one conversation. Structured Outputs requires
 * every field to be present, so "unknown" is expressed as null or an empty list.
 */
export const extractionSchema = z.object({
  preferences: z.array(
    z.object({
      category: z.enum(PREFERENCE_CATEGORIES),
      polarity: z.enum(["include", "exclude"]),
      strength: z.enum(["required", "preferred", "flexible"]),
      value: z.string(),
      evidence_quote: z.string(),
      confidence: z.number(),
    }),
  ),
  purchase_intent: z.enum(["low", "medium", "high"]).nullable(),
  purchase_timeline: z.string().nullable(),
  trade_in: z.boolean().nullable(),
  summary: z.string(),
});
export type RawExtraction = z.infer<typeof extractionSchema>;

export const profileSummarySchema = z.object({ summary: z.string() });

export const SEARCH_INTENTS = ["customer_search", "vehicle_demand", "dormant_matches", "postponed"] as const;

/** A natural-language question converted into filters the database can apply. */
export const searchCriteriaSchema = z.object({
  intent: z.enum(SEARCH_INTENTS),
  semantic_query: z.string(),
  reading: z.array(z.object({ trait: z.string(), importance: z.enum(["core", "nice"]) })),
  ungrounded: z.array(z.string()),
  keywords: z.array(z.string()),
  makes: z.array(z.string()),
  models: z.array(z.string()),
  body_types: z.array(z.string()),
  drivetrains: z.array(z.string()),
  fuel_types: z.array(z.string()),
  features: z.array(z.string()),
  budget_max: z.number().nullable(),
  year_min: z.number().nullable(),
  year_max: z.number().nullable(),
  customer_statuses: z.array(z.enum(["active", "dormant", "purchased", "lost"])),
  exclude_purchased: z.boolean(),
  purchase_intent: z.enum(["low", "medium", "high"]).nullable(),
  min_days_since_contact: z.number().nullable(),
});
export type RawSearchCriteria = z.infer<typeof searchCriteriaSchema>;
