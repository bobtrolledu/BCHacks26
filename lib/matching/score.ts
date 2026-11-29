import { cleanText, drivetrainSatisfies, normalizeFreeText, sameMake, type PreferenceCategory } from "./normalize";
import type { Strength } from "./read-text";
import {
  BUDGET_STRETCH, MATCH_THRESHOLDS, MATCH_WEIGHTS, READINESS, RELEVANCE_SPLIT, SIMILARITY_RANGE, YEAR_TOLERANCE,
} from "./weights";

/**
 * Deterministic customer ↔ vehicle scoring. No AI is involved: the same
 * inputs always give the same score, and every reason points at the stored
 * preference (and therefore the conversation) that supports it.
 *
 * Three kinds of evidence are combined:
 *  - exact facts: brand, model, body type, year, budget, drivetrain, fuel;
 *  - fuzzy names, resolved before scoring (see lib/matching/terms.ts);
 *  - meaning: cosine similarity of embeddings, only for what facts can't capture.
 * Required preferences are constraints and are checked first; similarity can
 * never bring back a vehicle a requirement ruled out.
 */

export interface MatchPreference {
  id: string;
  category: PreferenceCategory;
  polarity: "include" | "exclude";
  /** How firmly it was stated. Treated as "preferred" when unknown. */
  strength?: Strength;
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
  /** Older profiles' budget flag; a budget preference's own strength takes precedence. */
  budgetFlexible: boolean | null;
  /** Active preferences only (superseded statements are left out). */
  preferences: MatchPreference[];
}

export interface MatchVehicle {
  id: string;
  year: number;
  make: string;
  model: string;
  trim?: string | null;
  engine?: string | null;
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
  /** 0 when the factor could not be judged and was left out. */
  max: number;
}

export interface MatchScore {
  excluded: false;
  /** Fit out of 100. Shown to managers as a tier, not as a number. */
  score: number;
  /** Purchase readiness, 0–100, from the customer's latest stated intent. Not part of the fit score. */
  intent: number;
  tier: "strong" | "good" | "weak";
  breakdown: Record<keyof typeof MATCH_WEIGHTS, FactorScore>;
  /** What matched, each with the customer's words. */
  reasons: MatchReason[];
  /** Preferences not met, or worth knowing, that count against the match. */
  cautions: string[];
  /** True when meaning (embeddings) contributed; false when only stated facts were used. */
  semanticUsed: boolean;
  /** One plain sentence for cards and map lines. */
  summary: string;
}

export interface MatchExclusion {
  excluded: true;
  reason: string;
}

export type MatchResult = MatchScore | MatchExclusion;

const money = (value: number) => `$${Math.round(value).toLocaleString("en-US")}`;
const valueOf = (preference: MatchPreference) => preference.normalizedValue ?? normalizeFreeText(preference.valueText ?? "");
const strengthOf = (preference: MatchPreference): Strength => preference.strength ?? "preferred";
const label = (bodyType: string) => (bodyType === "suv" ? "SUV" : bodyType);
const article = (bodyType: string) => (label(bodyType) === "SUV" ? "an SUV" : `a ${bodyType}`);

/**
 * How well the vehicle's model and trim words cover a stated model: 0 when a
 * word is missing; otherwise 0.8 plus up to 0.2 for how exactly it fits, so
 * "911 GT3" ranks the 911 GT3 above the 911 GT3 RS Weissach.
 */
function modelFit(vehicle: MatchVehicle, wanted: string): number {
  const vehicleTokens = normalizeFreeText(`${vehicle.model} ${vehicle.trim ?? ""}`).split(" ").filter(Boolean);
  const wantedTokens = wanted.split(" ").filter(Boolean);
  if (wantedTokens.length === 0 || !wantedTokens.every((token) => vehicleTokens.includes(token))) return 0;
  return 0.8 + 0.2 * (wantedTokens.length / vehicleTokens.length);
}

/** A brand is matched by the vehicle's make, or by its model name when that carries the brand ("GMC HUMMER EV" for "HUMMER"). */
function brandMatches(vehicle: MatchVehicle, wanted: string): boolean {
  return sameMake(wanted, vehicle.make) || ` ${cleanText(vehicle.model)} `.includes(` ${cleanText(wanted)} `);
}

function featureMatches(vehicleFeatures: string[], wanted: string): boolean {
  const wantedText = wanted.replace(/^(a|an|the)\s+/, "");
  return vehicleFeatures.some((feature) => feature === wantedText || feature.includes(wantedText) || wantedText.includes(feature));
}

/** Engine, trim and model words that mark a performance car. Equipment lists are often empty, so the description words are what is available. */
const PERFORMANCE_WORDS = /\b(v8|v10|v12|supercharged|twin turbo|turbo s|gt3|gt2|rs|amg|svr|z06|zr1|trx|hellcat|speciale|superveloce|dark horse|super bee|hemi|ss|r t|m3|m5|570s|650s|750s|aventador|gallardo|evora|spyder|spider)\b/;

function performanceMatches(vehicle: MatchVehicle): boolean {
  return PERFORMANCE_WORDS.test(` ${cleanText(`${vehicle.model} ${vehicle.trim ?? ""} ${vehicle.engine ?? ""}`)} `);
}

/**
 * Scores one customer against one vehicle.
 * @param similarity cosine similarity between the customer's profile and the vehicle description, or null when either has no embedding.
 */
export function scorePair(customer: MatchCustomer, vehicle: MatchVehicle, similarity: number | null): MatchResult {
  const includes = (category: PreferenceCategory) =>
    customer.preferences.filter((preference) => preference.category === category && preference.polarity === "include");
  const excludes = (category: PreferenceCategory) =>
    customer.preferences.filter((preference) => preference.category === category && preference.polarity === "exclude");
  const numeric = (category: PreferenceCategory) => includes(category).find((preference) => preference.valueNumber !== null);
  const required = (preferences: MatchPreference[]) => preferences.filter((preference) => strengthOf(preference) === "required");

  // ---- Constraints: these override everything else, including similarity. ----
  if (vehicle.status !== "available") return { excluded: true, reason: "Vehicle is not available." };
  if (customer.status === "purchased") return { excluded: true, reason: "Customer has already purchased." };
  if (customer.status === "lost") return { excluded: true, reason: "Lead is closed." };

  const wantedBodies = includes("body_type");
  const wantedMakes = includes("make");
  const wantedModels = includes("model");
  const wantedDrivetrains = includes("drivetrain");
  const wantedFuels = includes("fuel_type");
  const wantedFeatures = [...includes("feature"), ...includes("transmission")];
  const wantedPerformance = includes("performance");

  const statedAnything = wantedBodies.length + wantedMakes.length + wantedModels.length + wantedDrivetrains.length
    + wantedFuels.length + wantedPerformance.length > 0;
  if (!statedAnything) return { excluded: true, reason: "Customer has not stated what kind of vehicle they want." };

  if (excludes("body_type").some((preference) => valueOf(preference) === vehicle.bodyType)) {
    return { excluded: true, reason: `Customer said they do not want ${article(vehicle.bodyType)}.` };
  }
  if (excludes("make").some((preference) => sameMake(valueOf(preference), vehicle.make))) {
    return { excluded: true, reason: `Customer said they do not want a ${vehicle.make}.` };
  }
  if (excludes("fuel_type").some((preference) => valueOf(preference) === vehicle.fuelType)) {
    return { excluded: true, reason: `Customer said they do not want a ${vehicle.fuelType} vehicle.` };
  }

  const modelFits = wantedModels.map((preference) => ({ preference, fit: modelFit(vehicle, valueOf(preference)) }));
  const bestModel = modelFits.sort((a, b) => b.fit - a.fit)[0];
  const namedModel = !!bestModel && bestModel.fit > 0;
  const makeHit = wantedMakes.find((preference) => brandMatches(vehicle, valueOf(preference)));
  const bodyHit = wantedBodies.find((preference) => valueOf(preference) === vehicle.bodyType);

  const requiredMakes = required(wantedMakes);
  if (requiredMakes.length > 0 && !requiredMakes.some((preference) => brandMatches(vehicle, valueOf(preference)))) {
    return { excluded: true, reason: `Customer requires ${requiredMakes.map((preference) => preference.valueText ?? valueOf(preference)).join(" or ")}; this is a ${vehicle.make}.` };
  }
  const requiredModels = required(wantedModels);
  if (requiredModels.length > 0 && !requiredModels.some((preference) => modelFit(vehicle, valueOf(preference)) > 0)) {
    return { excluded: true, reason: `Customer requires the ${requiredModels.map((preference) => preference.valueText ?? valueOf(preference)).join(" or ")}.` };
  }
  // A required body type rules others out, unless the customer named this exact model.
  const requiredBodies = required(wantedBodies);
  if (requiredBodies.length > 0 && !namedModel && !requiredBodies.some((preference) => valueOf(preference) === vehicle.bodyType)) {
    return {
      excluded: true,
      reason: `Customer asked for ${requiredBodies.map((preference) => label(valueOf(preference))).join(" or ")}; this is ${article(vehicle.bodyType)}.`,
    };
  }
  const requiredDrivetrains = required(wantedDrivetrains);
  if (requiredDrivetrains.length > 0 && !requiredDrivetrains.some((preference) => drivetrainSatisfies(vehicle.drivetrain, valueOf(preference)))) {
    return { excluded: true, reason: `Customer requires ${requiredDrivetrains.map(valueOf).join(" or ")}; this vehicle is ${vehicle.drivetrain}.` };
  }
  const requiredFuels = required(wantedFuels);
  if (requiredFuels.length > 0 && !requiredFuels.some((preference) => valueOf(preference) === vehicle.fuelType)) {
    return { excluded: true, reason: `Customer requires ${requiredFuels.map(valueOf).join(" or ")}; this vehicle is ${vehicle.fuelType}.` };
  }

  const budget = numeric("budget_max");
  // A budget's own strength decides; older profiles fall back to their flexibility flag.
  const budgetStrength: Strength = budget?.strength ?? (customer.budgetFlexible === false ? "required" : customer.budgetFlexible ? "flexible" : "preferred");
  if (budget?.valueNumber != null) {
    const ceiling = budget.valueNumber * (1 + BUDGET_STRETCH[budgetStrength]);
    if (vehicle.price > ceiling) {
      return {
        excluded: true,
        reason: budgetStrength === "required"
          ? `Price ${money(vehicle.price)} is over the customer's firm limit of ${money(budget.valueNumber)}.`
          : `Price ${money(vehicle.price)} is more than ${BUDGET_STRETCH[budgetStrength] * 100}% over the stated budget of ${money(budget.valueNumber)}.`,
      };
    }
  }
  const yearMin = numeric("year_min");
  const yearMax = numeric("year_max");
  if (yearMin?.valueNumber != null && vehicle.year < yearMin.valueNumber && strengthOf(yearMin) === "required") {
    return { excluded: true, reason: `Customer requires ${yearMin.valueNumber} or newer; this is a ${vehicle.year}.` };
  }
  if (yearMax?.valueNumber != null && vehicle.year > yearMax.valueNumber && strengthOf(yearMax) === "required") {
    return { excluded: true, reason: `Customer requires ${yearMax.valueNumber} or older; this is a ${vehicle.year}.` };
  }
  const mileageMax = numeric("mileage_max");
  if (mileageMax?.valueNumber != null && vehicle.mileage > mileageMax.valueNumber && strengthOf(mileageMax) !== "flexible") {
    return { excluded: true, reason: "Vehicle mileage is above the customer's limit." };
  }

  // ---- Scoring: each factor from 0 to 1. ----
  const reasons: MatchReason[] = [];
  const cautions: string[] = [];
  const cite = (text: string, preference: MatchPreference | null) =>
    reasons.push({
      text, preferenceId: preference?.id ?? null, conversationId: preference?.conversationId ?? null, excerpt: preference?.evidenceQuote ?? null,
    });
  const missed = (text: string, preferences: MatchPreference[]) => {
    // A flexible wish that is not met is not worth a caution.
    if (preferences.some((preference) => strengthOf(preference) !== "flexible")) cautions.push(text);
  };
  const flexibleOnly = (preferences: MatchPreference[]) => preferences.every((preference) => strengthOf(preference) === "flexible");

  // Relevance: brand, model and body type, counting only what was named.
  const parts: { weight: number; value: number }[] = [];
  if (wantedModels.length > 0) {
    if (namedModel) {
      cite(`Customer asked for the ${vehicle.model}${bestModel.fit === 1 && vehicle.trim ? ` ${vehicle.trim}` : ""} by name.`, bestModel.preference);
      parts.push({ weight: RELEVANCE_SPLIT.model, value: bestModel.fit });
    } else {
      parts.push({ weight: RELEVANCE_SPLIT.model, value: flexibleOnly(wantedModels) ? 0.5 : makeHit ? 0.3 : 0 });
      missed(`Customer asked about the ${wantedModels.map((preference) => preference.valueText ?? valueOf(preference)).join(" or ")}, not the ${vehicle.model}.`, wantedModels);
    }
  }
  if (wantedMakes.length > 0) {
    if (makeHit) {
      cite(requiredMakes.length > 0 ? `Exact brand match: ${vehicle.make}.` : `${vehicle.make} is one of the brands the customer asked about.`, makeHit);
      parts.push({ weight: RELEVANCE_SPLIT.make, value: 1 });
    } else {
      parts.push({ weight: RELEVANCE_SPLIT.make, value: flexibleOnly(wantedMakes) ? 0.5 : 0 });
      missed(`Customer asked about ${wantedMakes.map((preference) => preference.valueText ?? valueOf(preference)).join(", ")}, not ${vehicle.make}.`, wantedMakes);
    }
  }
  if (wantedBodies.length > 0) {
    if (bodyHit) {
      cite(`Customer asked for ${article(vehicle.bodyType)}.`, bodyHit);
      parts.push({ weight: RELEVANCE_SPLIT.bodyType, value: 1 });
    } else {
      // A model requested by name implies its body style.
      parts.push({ weight: RELEVANCE_SPLIT.bodyType, value: namedModel ? 1 : flexibleOnly(wantedBodies) ? 0.5 : 0 });
      if (!namedModel) missed(`Customer asked for ${wantedBodies.map((preference) => label(valueOf(preference))).join(" or ")}; this is ${article(vehicle.bodyType)}.`, wantedBodies);
    }
  }
  const relevance = parts.length === 0 ? 0.5 : parts.reduce((sum, part) => sum + part.weight * part.value, 0) / parts.reduce((sum, part) => sum + part.weight, 0);

  // Budget.
  let budgetValue = 0.5;
  if (budget?.valueNumber == null) {
    cautions.push("Customer has not stated a budget.");
  } else if (vehicle.price <= budget.valueNumber) {
    budgetValue = 1;
    cite(`Within budget: ${money(vehicle.price)} of ${money(budget.valueNumber)}.`, budget);
  } else {
    const over = (vehicle.price - budget.valueNumber) / budget.valueNumber;
    budgetValue = Math.max(0.2, 1 - (over / BUDGET_STRETCH[budgetStrength]) * 0.8);
    cautions.push(`Price ${money(vehicle.price)} is ${Math.round(over * 100)}% above the stated budget of ${money(budget.valueNumber)}.`);
  }

  // Year.
  let yearValue = 0.5;
  if (yearMin?.valueNumber != null || yearMax?.valueNumber != null) {
    const below = yearMin?.valueNumber != null ? Math.max(0, yearMin.valueNumber - vehicle.year) : 0;
    const above = yearMax?.valueNumber != null ? Math.max(0, vehicle.year - yearMax.valueNumber) : 0;
    if (below === 0 && above === 0) {
      yearValue = 1;
      if (yearMin?.valueNumber != null) cite(`Meets the year they asked for: ${vehicle.year}, ${yearMin.valueNumber} or newer.`, yearMin);
      else cite(`Meets the year they asked for: ${vehicle.year}, ${yearMax!.valueNumber} or older.`, yearMax!);
    } else {
      const limit = below > 0 ? yearMin! : yearMax!;
      yearValue = strengthOf(limit) === "flexible" ? 0.6 : Math.max(0, 1 - (below + above) / YEAR_TOLERANCE);
      missed(below > 0 ? `Wanted ${yearMin!.valueNumber} or newer; this is a ${vehicle.year}.` : `Wanted ${yearMax!.valueNumber} or older; this is a ${vehicle.year}.`, [limit]);
    }
  }

  // Specs: drivetrain, fuel, features and performance, counting only what was named.
  const specs: number[] = [];
  if (wantedDrivetrains.length > 0) {
    const hit = wantedDrivetrains.find((preference) => drivetrainSatisfies(vehicle.drivetrain, valueOf(preference)));
    if (hit) cite(`Customer asked for ${valueOf(hit)}; this vehicle is ${vehicle.drivetrain}.`, hit);
    else missed(`Customer asked for ${wantedDrivetrains.map(valueOf).join(" or ")}; this vehicle is ${vehicle.drivetrain}.`, wantedDrivetrains);
    specs.push(hit ? 1 : flexibleOnly(wantedDrivetrains) ? 0.5 : 0);
  }
  if (wantedFuels.length > 0) {
    const hit = wantedFuels.find((preference) => valueOf(preference) === vehicle.fuelType);
    if (hit) cite(`Customer asked for ${vehicle.fuelType === "electric" ? "an electric" : `a ${vehicle.fuelType}`} vehicle.`, hit);
    else missed(`Customer asked for ${wantedFuels.map(valueOf).join(" or ")}; this vehicle is ${vehicle.fuelType}.`, wantedFuels);
    specs.push(hit ? 1 : flexibleOnly(wantedFuels) ? 0.5 : 0);
  }
  if (wantedFeatures.length > 0) {
    const vehicleFeatures = [...vehicle.features.map(normalizeFreeText), ...(vehicle.transmission ? [normalizeFreeText(vehicle.transmission)] : [])];
    let matched = 0;
    for (const preference of wantedFeatures) {
      if (featureMatches(vehicleFeatures, valueOf(preference))) {
        matched += 1;
        cite(`Has ${valueOf(preference).replace(/^(a|an|the)\s+/, "")}, which the customer asked for.`, preference);
      }
    }
    specs.push(matched / wantedFeatures.length);
  }
  if (wantedPerformance.length > 0) {
    const hit = performanceMatches(vehicle);
    if (hit) cite(`Performance car (${[vehicle.trim, vehicle.engine].filter(Boolean).join(", ") || vehicle.model}), as the customer wanted.`, wantedPerformance[0]);
    specs.push(hit ? 1 : 0.3);
  }
  const specValue = specs.length === 0 ? 0.5 : specs.reduce((sum, value) => sum + value, 0) / specs.length;

  // Meaning: only when both sides have an embedding. Otherwise left out and the other factors are scaled up.
  const semanticUsed = similarity !== null;
  const semanticValue = semanticUsed ? Math.min(1, Math.max(0, (similarity - SIMILARITY_RANGE.min) / (SIMILARITY_RANGE.max - SIMILARITY_RANGE.min))) : 0;
  if (semanticUsed && semanticValue >= 0.6) {
    reasons.push({ text: "Close in meaning to what the customer described.", preferenceId: null, conversationId: null, excerpt: null });
  }

  const factors: Record<keyof typeof MATCH_WEIGHTS, { value: number; max: number }> = {
    relevance: { value: relevance, max: MATCH_WEIGHTS.relevance },
    semantic: { value: semanticValue, max: semanticUsed ? MATCH_WEIGHTS.semantic : 0 },
    budget: { value: budgetValue, max: MATCH_WEIGHTS.budget },
    year: { value: yearValue, max: MATCH_WEIGHTS.year },
    specs: { value: specValue, max: MATCH_WEIGHTS.specs },
  };
  const available = Object.values(factors).reduce((sum, factor) => sum + factor.max, 0);
  const earned = Object.values(factors).reduce((sum, factor) => sum + factor.value * factor.max, 0);
  const score = Math.round((earned / available) * 100);
  const tier = score >= MATCH_THRESHOLDS.strong ? "strong" : score >= MATCH_THRESHOLDS.good ? "good" : "weak";

  const result: MatchScore = {
    excluded: false,
    score,
    intent: READINESS[customer.purchaseIntent ?? "unknown"],
    tier,
    breakdown: Object.fromEntries(
      Object.entries(factors).map(([key, factor]) => [key, { points: Number((factor.value * factor.max).toFixed(1)), max: factor.max }]),
    ) as MatchScore["breakdown"],
    reasons,
    cautions,
    semanticUsed,
    summary: "",
  };
  result.summary = summarizeMatch(result);
  return result;
}

/** One sentence from the strongest reason and at most one caution, for cards and map lines. */
export function summarizeMatch(result: Pick<MatchScore, "reasons" | "cautions">): string {
  const first = result.reasons[0]?.text ?? "Fits what the customer asked for.";
  const concern = result.cautions.find((caution) => !caution.startsWith("Customer has not stated"));
  return concern ? `${first} ${concern}` : first;
}

/** One-paragraph explanation assembled only from the scored reasons and cautions. No raw numbers. */
export function explainMatch(customerName: string, vehicleName: string, result: MatchScore): string {
  const tier = result.tier === "strong" ? "a strong match" : result.tier === "good" ? "a good match" : "a possible match";
  const why = result.reasons.map((reason) => reason.text).join(" ");
  const but = result.cautions.length ? ` Keep in mind: ${result.cautions.join(" ")}` : "";
  return `The ${vehicleName} is ${tier} for ${customerName}. ${why}${but}`.trim();
}
