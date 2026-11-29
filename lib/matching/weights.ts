/**
 * Tunable matching configuration.
 *
 * The fit score is out of 100, split across five factors. Each factor is
 * scored from 0 to 1 and then weighted. When a factor cannot be judged (no
 * embeddings for the semantic factor), it is left out and the others are
 * scaled up to fill the 100, so a missing signal never counts as half a match.
 *
 * Required preferences are not weights: a vehicle that misses one is ruled out
 * before scoring.
 */
export const MATCH_WEIGHTS = {
  /** Brand, model and body type the customer named. */
  relevance: 35,
  /** Closeness in meaning between the customer's words and the vehicle description (embeddings). */
  semantic: 30,
  budget: 15,
  year: 10,
  /** Drivetrain, fuel, features and performance. */
  specs: 10,
} as const;

/** Split of the relevance factor between what was named. Only the parts the customer named count. */
/**
 * How old a vehicle must be for a question's age words to include it, in
 * years before the current model year: "classic" and "vintage" mean 30 or
 * more, "antique" 45 or more. Used when reading questions, not in scoring.
 */
export const VEHICLE_AGE_WORDS = { classic: 30, vintage: 30, antique: 45, collector: 30 } as const;

export const RELEVANCE_SPLIT = { model: 0.45, make: 0.35, bodyType: 0.2 } as const;

/** How far over budget a vehicle may be, by how firmly the budget was stated. Required budgets allow none. */
export const BUDGET_STRETCH = { required: 0, preferred: 0.1, flexible: 0.2 } as const;

/** A preferred year limit missed by this many years scores nothing for the year factor. */
export const YEAR_TOLERANCE = 5;

/** Purchase readiness, 0–100. Shown and used to order equal fits; it is not part of the fit score. */
export const READINESS = { high: 100, medium: 65, low: 25, unknown: 50 } as const;

export const MATCH_THRESHOLDS = {
  /** 80+ is a strong match and can become an opportunity automatically. */
  strong: 80,
  /** 65–79 is a good match and is shown as a suggestion. Lower scores are hidden. */
  good: 65,
} as const;

/** Cosine similarity range mapped onto the semantic factor (below = 0, above = full). */
export const SIMILARITY_RANGE = { min: 0.25, max: 0.6 } as const;

/** Fuzzy name matching (pg_trgm): a typed word maps to a make or model only above this similarity and this far ahead of the runner-up. */
export const FUZZY_MATCH = { minSimilarity: 0.4, minMargin: 0.05 } as const;

/** Bands used to derive vehicle traits (lib/matching/traits.ts) from year, price and mileage. */
export const TRAIT_BANDS = {
  /** A vehicle this many model years old or newer is "modern". */
  modernYears: 5,
  price: [
    { id: "price_under_50k", label: "Under $50,000", min: 0, max: 50_000 },
    { id: "price_50k_150k", label: "$50,000–$150,000", min: 50_000, max: 150_000 },
    { id: "price_150k_500k", label: "$150,000–$500,000", min: 150_000, max: 500_000 },
    { id: "price_over_500k", label: "Over $500,000", min: 500_000, max: Number.POSITIVE_INFINITY },
  ],
  lowMileage: 10_000,
  highMileage: 100_000,
} as const;

/** A vehicle counts as what a vague question describes when it meets this share of the checkable reading. */
export const READING_FIT = { min: 0.6 } as const;
