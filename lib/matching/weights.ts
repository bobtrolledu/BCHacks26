/**
 * Tunable matching configuration. Points per factor add up to 100.
 * Suitability (how well the vehicle fits) is reported separately from
 * purchase intent (how ready the customer is), and both feed the total.
 */
export const MATCH_WEIGHTS = {
  budget: 25,
  preferences: 25,
  semantic: 20,
  specs: 15,
  intent: 15,
} as const;

/** Split of the "preferences" factor. */
export const PREFERENCE_POINTS = { bodyType: 10, make: 8, model: 7 } as const;
/** Split of the "specs" factor. */
export const SPEC_POINTS = { drivetrain: 7, fuelType: 3, features: 5 } as const;

export const INTENT_POINTS = { high: 15, medium: 10, low: 4, unknown: 7 } as const;

export const MATCH_THRESHOLDS = {
  /** 80+ is a strong match and can become an opportunity automatically. */
  strong: 80,
  /** 65–79 is a good match and is shown as a suggestion. Lower scores are hidden. */
  good: 65,
} as const;

/** A flexible (or unstated) budget tolerates this much over the stated maximum, with a penalty. */
export const BUDGET_STRETCH = 0.1;

/** Cosine similarity range mapped onto the semantic factor (below = 0 points, above = full points). */
export const SIMILARITY_RANGE = { min: 0.25, max: 0.6 } as const;
