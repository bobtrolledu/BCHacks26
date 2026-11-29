import { drivetrainSatisfies, normalizeFreeText, type PreferenceCategory } from "./normalize";
import {
  BUDGET_STRETCH, INTENT_POINTS, MATCH_THRESHOLDS, MATCH_WEIGHTS, PREFERENCE_POINTS, SIMILARITY_RANGE, SPEC_POINTS,
} from "./weights";

/**
 * Deterministic customer ↔ vehicle scoring. No AI is involved: the same
 * inputs always give the same score, and every reason points at the stored
 * preference (and therefore the conversation) that supports it.
 */

export interface MatchPreference {
  id: string;
  category: PreferenceCategory;
  polarity: "include" | "exclude";
  normalizedValue: string | null;
  valueText: string | null;
  valueNumber: number | null;
  evidenceQuote: string | null;
  conversationId: string | null;
}

export interface MatchCustomer {
  id: string;
  status: "active" | "dormant" | "purchased" | "lost";
  purchaseIntent: "low" | "medium" | "high" | null;
  budgetFlexible: boolean | null;
  /** Active preferences only (superseded statements are left out). */
  preferences: MatchPreference[];
}

export interface MatchVehicle {
  id: string;
  year: number;
  make: string;
  model: string;
  bodyType: string;
  drivetrain: string;
  fuelType: string;
  transmission: string | null;
  mileage: number;
  price: number;
  features: string[];
  status: "available" | "pending" | "sold";
}

export interface MatchReason {
  text: string;
  preferenceId: string | null;
  conversationId: string | null;
  excerpt: string | null;
}

export interface FactorScore {
  points: number;
  max: number;
}

export interface MatchScore {
  excluded: false;
  /** Total out of 100. */
  score: number;
  /** Vehicle fit only, out of 100 (budget, preferences, semantic, specs). */
  suitability: number;
  /** Purchase readiness only, out of 100. */
  intent: number;
  tier: "strong" | "good" | "weak";
  breakdown: Record<keyof typeof MATCH_WEIGHTS, FactorScore>;
  reasons: MatchReason[];
  /** Things a salesperson should know that count against the match. */
  cautions: string[];
}

export interface MatchExclusion {
  excluded: true;
  reason: string;
}

export type MatchResult = MatchScore | MatchExclusion;

const money = (value: number) => `$${Math.round(value).toLocaleString("en-US")}`;
const valueOf = (preference: MatchPreference) => preference.normalizedValue ?? normalizeFreeText(preference.valueText ?? "");
const label = (bodyType: string) => (bodyType === "suv" ? "SUV" : bodyType);

/** A stated model matches when all of its words appear in the vehicle's model name ("es" matches "ES 350"). */
function modelMatches(vehicleModel: string, wanted: string): boolean {
  const vehicleTokens = new Set(normalizeFreeText(vehicleModel).split(" "));
  const wantedTokens = wanted.split(" ").filter(Boolean);
  return wantedTokens.length > 0 && wantedTokens.every((token) => vehicleTokens.has(token));
}

function featureMatches(vehicleFeatures: string[], wanted: string): boolean {
  const wantedText = wanted.replace(/^(a|an|the)\s+/, "");
  return vehicleFeatures.some((feature) => feature === wantedText || feature.includes(wantedText) || wantedText.includes(feature));
}

/**
 * Scores one customer against one vehicle.
 * @param similarity cosine similarity between the customer's profile and the vehicle description, or null when no embeddings exist.
 */
export function scorePair(customer: MatchCustomer, vehicle: MatchVehicle, similarity: number | null): MatchResult {
  const includes = (category: PreferenceCategory) =>
    customer.preferences.filter((preference) => preference.category === category && preference.polarity === "include");
  const excludes = (category: PreferenceCategory) =>
    customer.preferences.filter((preference) => preference.category === category && preference.polarity === "exclude");
  const numeric = (category: PreferenceCategory) => includes(category).find((preference) => preference.valueNumber !== null);

  // ---- Hard exclusions: these override everything else, including similarity. ----
  if (vehicle.status !== "available") return { excluded: true, reason: "Vehicle is not available." };
  if (customer.status === "purchased") return { excluded: true, reason: "Customer has already purchased." };
  if (customer.status === "lost") return { excluded: true, reason: "Lead is closed." };

  const wantedBodies = includes("body_type");
  const wantedMakes = includes("make");
  const wantedModels = includes("model");
  const wantedDrivetrains = includes("drivetrain");
  const wantedFuels = includes("fuel_type");
  const wantedFeatures = [...includes("feature"), ...includes("transmission")];
  const budget = numeric("budget_max");

  const statedAnything = wantedBodies.length + wantedMakes.length + wantedModels.length + wantedDrivetrains.length + wantedFuels.length > 0;
  if (!statedAnything) return { excluded: true, reason: "Customer has not stated what kind of vehicle they want." };

  if (excludes("body_type").some((preference) => valueOf(preference) === vehicle.bodyType)) {
    return { excluded: true, reason: `Customer said they do not want ${label(vehicle.bodyType) === "SUV" ? "an SUV" : `a ${vehicle.bodyType}`}.` };
  }
  if (excludes("make").some((preference) => valueOf(preference) === vehicle.make)) {
    return { excluded: true, reason: `Customer said they do not want a ${vehicle.make}.` };
  }
  if (excludes("fuel_type").some((preference) => valueOf(preference) === vehicle.fuelType)) {
    return { excluded: true, reason: `Customer said they do not want a ${vehicle.fuelType} vehicle.` };
  }

  const strictBudget = customer.budgetFlexible === false;
  if (budget?.valueNumber != null) {
    const ceiling = budget.valueNumber * (strictBudget ? 1 : 1 + BUDGET_STRETCH);
    if (vehicle.price > ceiling) {
      return {
        excluded: true,
        reason: strictBudget
          ? `Price ${money(vehicle.price)} is over the customer's firm limit of ${money(budget.valueNumber)}.`
          : `Price ${money(vehicle.price)} is more than ${BUDGET_STRETCH * 100}% over the stated budget of ${money(budget.valueNumber)}.`,
      };
    }
  }
  const yearMin = numeric("year_min");
  if (yearMin?.valueNumber != null && vehicle.year < yearMin.valueNumber) {
    return { excluded: true, reason: `Customer wants ${yearMin.valueNumber} or newer.` };
  }
  const mileageMax = numeric("mileage_max");
  if (mileageMax?.valueNumber != null && vehicle.mileage > mileageMax.valueNumber) {
    return { excluded: true, reason: "Vehicle mileage is above the customer's limit." };
  }

  // A stated body type is a requirement, unless the customer asked for this exact model by name.
  const namedModel = wantedModels.some((preference) => modelMatches(vehicle.model, valueOf(preference)));
  if (wantedBodies.length > 0 && !namedModel && !wantedBodies.some((preference) => valueOf(preference) === vehicle.bodyType)) {
    return {
      excluded: true,
      reason: `Customer asked for a ${wantedBodies.map((preference) => label(valueOf(preference))).join(" or ")}; this is a ${label(vehicle.bodyType)}.`,
    };
  }

  // ---- Scoring. ----
  const reasons: MatchReason[] = [];
  const cautions: string[] = [];
  const cite = (text: string, preference: MatchPreference | null) =>
    reasons.push({
      text, preferenceId: preference?.id ?? null, conversationId: preference?.conversationId ?? null, excerpt: preference?.evidenceQuote ?? null,
    });

  // Vehicle preferences: body type, brand, model.
  const modelHit = wantedModels.find((preference) => modelMatches(vehicle.model, valueOf(preference)));
  const makeHit = wantedMakes.find((preference) => valueOf(preference) === vehicle.make);
  const bodyHit = wantedBodies.find((preference) => valueOf(preference) === vehicle.bodyType);

  let preferencePoints = 0;
  if (modelHit) {
    preferencePoints += PREFERENCE_POINTS.model;
    cite(`Customer asked for the ${vehicle.model} by name.`, modelHit);
  } else if (wantedModels.length === 0) {
    preferencePoints += PREFERENCE_POINTS.model / 2;
  } else if (makeHit) {
    preferencePoints += 2;
  }

  if (makeHit) {
    preferencePoints += PREFERENCE_POINTS.make;
    cite(`${vehicle.make} is one of the brands the customer asked about.`, makeHit);
  } else if (wantedMakes.length === 0) {
    preferencePoints += PREFERENCE_POINTS.make / 2;
  } else {
    cautions.push(`Customer asked about ${wantedMakes.map(valueOf).join(", ")}, not ${vehicle.make}.`);
  }

  if (bodyHit) {
    preferencePoints += PREFERENCE_POINTS.bodyType;
    cite(`Customer asked for ${label(vehicle.bodyType) === "SUV" ? "an SUV" : `a ${vehicle.bodyType}`}.`, bodyHit);
  } else {
    // A model requested by name implies its body style; otherwise an unstated body type is neutral.
    preferencePoints += modelHit ? PREFERENCE_POINTS.bodyType : PREFERENCE_POINTS.bodyType / 2;
  }

  // Budget.
  let budgetPoints: number = MATCH_WEIGHTS.budget / 2;
  if (budget?.valueNumber == null) {
    cautions.push("Customer has not stated a budget.");
  } else if (vehicle.price <= budget.valueNumber) {
    budgetPoints = MATCH_WEIGHTS.budget;
    cite(`Price ${money(vehicle.price)} is within the stated budget of ${money(budget.valueNumber)}.`, budget);
  } else {
    const over = (vehicle.price - budget.valueNumber) / budget.valueNumber;
    budgetPoints = 15 - (over / BUDGET_STRETCH) * 10;
    cautions.push(`Price ${money(vehicle.price)} is ${Math.round(over * 100)}% above the stated budget of ${money(budget.valueNumber)}.`);
  }

  // Drivetrain and specifications.
  let specPoints = 0;
  const drivetrainHit = wantedDrivetrains.find((preference) => drivetrainSatisfies(vehicle.drivetrain, valueOf(preference)));
  if (drivetrainHit) {
    specPoints += SPEC_POINTS.drivetrain;
    cite(`Customer asked for ${valueOf(drivetrainHit)}; this vehicle is ${vehicle.drivetrain}.`, drivetrainHit);
  } else if (wantedDrivetrains.length === 0) {
    specPoints += SPEC_POINTS.drivetrain / 2;
  } else {
    cautions.push(`Customer asked for ${wantedDrivetrains.map(valueOf).join(" or ")}; this vehicle is ${vehicle.drivetrain}.`);
  }

  const fuelHit = wantedFuels.find((preference) => valueOf(preference) === vehicle.fuelType);
  if (fuelHit) {
    specPoints += SPEC_POINTS.fuelType;
    cite(`Customer asked for ${vehicle.fuelType === "electric" ? "an electric" : `a ${vehicle.fuelType}`} vehicle.`, fuelHit);
  } else if (wantedFuels.length === 0) {
    specPoints += SPEC_POINTS.fuelType / 2;
  } else {
    cautions.push(`Customer asked for ${wantedFuels.map(valueOf).join(" or ")}; this vehicle is ${vehicle.fuelType}.`);
  }

  if (wantedFeatures.length === 0) {
    specPoints += SPEC_POINTS.features / 2;
  } else {
    const vehicleFeatures = [...vehicle.features.map(normalizeFreeText), ...(vehicle.transmission ? [normalizeFreeText(vehicle.transmission)] : [])];
    let matched = 0;
    for (const preference of wantedFeatures) {
      if (featureMatches(vehicleFeatures, valueOf(preference))) {
        matched += 1;
        cite(`Has ${valueOf(preference).replace(/^(a|an|the)\s+/, "")}, which the customer asked for.`, preference);
      }
    }
    specPoints += (matched / wantedFeatures.length) * SPEC_POINTS.features;
  }

  // Semantic similarity: neutral when embeddings are unavailable, so it never invents or hides a match on its own.
  let semanticPoints: number = MATCH_WEIGHTS.semantic / 2;
  if (similarity !== null) {
    const ratio = (similarity - SIMILARITY_RANGE.min) / (SIMILARITY_RANGE.max - SIMILARITY_RANGE.min);
    semanticPoints = Math.min(1, Math.max(0, ratio)) * MATCH_WEIGHTS.semantic;
  }

  // Purchase intent is kept apart from suitability.
  const intentPoints = INTENT_POINTS[customer.purchaseIntent ?? "unknown"];

  const suitabilityPoints = budgetPoints + preferencePoints + semanticPoints + specPoints;
  const suitabilityMax = MATCH_WEIGHTS.budget + MATCH_WEIGHTS.preferences + MATCH_WEIGHTS.semantic + MATCH_WEIGHTS.specs;
  const score = Math.round(suitabilityPoints + intentPoints);

  return {
    excluded: false,
    score,
    suitability: Math.round((suitabilityPoints / suitabilityMax) * 100),
    intent: Math.round((intentPoints / MATCH_WEIGHTS.intent) * 100),
    tier: score >= MATCH_THRESHOLDS.strong ? "strong" : score >= MATCH_THRESHOLDS.good ? "good" : "weak",
    breakdown: {
      budget: { points: Number(budgetPoints.toFixed(1)), max: MATCH_WEIGHTS.budget },
      preferences: { points: Number(preferencePoints.toFixed(1)), max: MATCH_WEIGHTS.preferences },
      semantic: { points: Number(semanticPoints.toFixed(1)), max: MATCH_WEIGHTS.semantic },
      specs: { points: Number(specPoints.toFixed(1)), max: MATCH_WEIGHTS.specs },
      intent: { points: intentPoints, max: MATCH_WEIGHTS.intent },
    },
    reasons,
    cautions,
  };
}

/** One-paragraph explanation assembled only from the scored reasons and cautions. */
export function explainMatch(customerName: string, vehicleName: string, result: MatchScore): string {
  const tier = result.tier === "strong" ? "a strong match" : result.tier === "good" ? "a good match" : "a weak match";
  const why = result.reasons.map((reason) => reason.text).join(" ");
  const but = result.cautions.length ? ` Keep in mind: ${result.cautions.join(" ")}` : "";
  return `The ${vehicleName} is ${tier} for ${customerName} (${result.score}/100). ${why}${but}`.trim();
}
