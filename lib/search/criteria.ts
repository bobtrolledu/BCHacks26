import {
  cleanText, normalizeBodyType, normalizeDrivetrain, normalizeFreeText, normalizeFuelType, normalizeMake,
  scanBodyTypes, scanDrivetrains, scanFuelTypes,
} from "@/lib/matching/normalize";
import { parseAmount } from "@/lib/ai/extraction";
import type { RawSearchCriteria } from "@/lib/ai/schemas";

export type SearchIntent = RawSearchCriteria["intent"];

/** Search criteria in standard form, ready to be applied as database filters. */
export interface SearchCriteria {
  intent: SearchIntent;
  semanticQuery: string;
  keywords: string[];
  makes: string[];
  models: string[];
  bodyTypes: string[];
  drivetrains: string[];
  fuelTypes: string[];
  features: string[];
  budgetMax: number | null;
  statuses: ("active" | "dormant" | "purchased" | "lost")[];
  excludePurchased: boolean;
  purchaseIntent: "low" | "medium" | "high" | null;
  minDaysSinceContact: number | null;
  /** How the question was interpreted: by the AI model, or by built-in rules when the model is unavailable. */
  parsedBy: "ai" | "rules";
}

export interface Vocabulary {
  makes: string[];
  models: string[];
}

const unique = <T,>(values: T[]) => [...new Set(values)];
const present = <T,>(value: T | null): value is T => value !== null;

/** Converts raw model output into standard values, dropping anything unrecognized. */
export function normalizeCriteria(raw: RawSearchCriteria, query: string): SearchCriteria {
  return {
    intent: raw.intent,
    semanticQuery: raw.semantic_query.trim() || query,
    keywords: unique(raw.keywords.map((keyword) => keyword.trim()).filter((keyword) => keyword.length > 1)).slice(0, 6),
    makes: unique(raw.makes.map(normalizeMake)),
    models: unique(raw.models.map(normalizeFreeText).filter(Boolean)),
    bodyTypes: unique(raw.body_types.map(normalizeBodyType).filter(present)),
    drivetrains: unique(raw.drivetrains.map(normalizeDrivetrain).filter(present)),
    fuelTypes: unique(raw.fuel_types.map(normalizeFuelType).filter(present)),
    features: unique(raw.features.map(normalizeFreeText).filter(Boolean)),
    budgetMax: raw.budget_max !== null && raw.budget_max > 0 ? raw.budget_max : null,
    statuses: unique(raw.customer_statuses),
    excludePurchased: raw.exclude_purchased,
    purchaseIntent: raw.purchase_intent,
    minDaysSinceContact: raw.min_days_since_contact !== null && raw.min_days_since_contact > 0 ? Math.round(raw.min_days_since_contact) : null,
    parsedBy: "ai",
  };
}

const STOPWORDS = new Set(
  "a an and are as at be been but by customer customers did do find for from had has have who whom how i in interested interest into is it its looking me never not of on or our previously show that the their them they this to wanted want wants was were what when which with would under over below above than less more up us we any all current currently match matches matching identify list give get expressed express purchased purchase buy bought vehicle vehicles car cars inventory".split(" "),
);

/**
 * Rule-based interpretation of a question, used when the AI model cannot be
 * reached. It recognizes brands, models, body types, drivetrains, fuel types,
 * budgets and common phrases, so search keeps working without the model.
 */
export function parseQueryWithRules(query: string, vocabulary: Vocabulary): SearchCriteria {
  const text = ` ${cleanText(query)} `;
  const has = (pattern: RegExp) => pattern.test(query.toLowerCase());

  const makes = vocabulary.makes.filter((make) => text.includes(` ${cleanText(make)} `));
  const models = vocabulary.models
    .map(normalizeFreeText)
    .filter((model) => model.length > 1 && (text.includes(` ${model} `) || text.includes(` ${model}s `)));

  const budgetMatch = query.match(/(?:under|below|less than|up to|max(?:imum)?(?: of)?|at most|within)\s*\$?\s*([\d.,]+\s*k?)/i);
  const daysMatch = query.match(/(\d+)\s*\+?\s*days?/i);

  let intent: SearchIntent = "customer_search";
  if (has(/postpon|delay|put off|hold(?:ing)? off|pushed back|wait(?:ing)? (?:until|for)/)) intent = "postponed";
  else if (has(/(highest|most|greatest|strongest).*(demand|interest)|demand gap|potential customer demand/)) intent = "vehicle_demand";
  else if (has(/(dormant|inactive|forgotten).*(match|inventory|in stock)/)) intent = "dormant_matches";

  const statuses: SearchCriteria["statuses"] = [];
  if (has(/dormant|inactive|gone quiet|forgotten/)) statuses.push("dormant");
  if (has(/\blost\b/)) statuses.push("lost");

  const recognized = new Set([...makes.map(cleanText), ...models].flatMap((value) => value.split(" ")));
  const keywords = unique(
    cleanText(query).split(" ").filter((word) => word.length > 2 && !STOPWORDS.has(word) && !recognized.has(word) && !/^\d+$/.test(word)),
  ).slice(0, 5);

  return {
    intent,
    semanticQuery: query.trim(),
    keywords: unique([...models, ...keywords]).slice(0, 6),
    makes: unique(makes.map(normalizeMake)),
    models: unique(models),
    bodyTypes: scanBodyTypes(query),
    drivetrains: scanDrivetrains(query),
    fuelTypes: scanFuelTypes(query),
    features: [],
    budgetMax: budgetMatch ? parseAmount(budgetMatch[1]) : null,
    statuses,
    excludePurchased: has(/never (purchased|bought)|(did not|didn t|didn't|have not|haven't|has not|hasn't|not yet) (purchase|buy|bought|purchased)|without (purchasing|buying)|no purchase/),
    purchaseIntent: has(/high[- ]intent|strong (purchase )?intent|ready to buy/) ? "high" : null,
    minDaysSinceContact: daysMatch && has(/contact|touch|reach|follow/) ? Number(daysMatch[1]) : null,
    parsedBy: "rules",
  };
}

/** True when at least one database filter applies; otherwise search relies on text relevance alone. */
export function hasStructuredFilters(criteria: SearchCriteria): boolean {
  return (
    criteria.makes.length + criteria.models.length + criteria.bodyTypes.length + criteria.drivetrains.length +
      criteria.fuelTypes.length + criteria.statuses.length > 0 ||
    criteria.budgetMax !== null || criteria.excludePurchased || criteria.purchaseIntent !== null ||
    criteria.minDaysSinceContact !== null || criteria.intent === "postponed"
  );
}

/** Plain-language list of how the question was understood, shown to the user. */
export function describeCriteria(criteria: SearchCriteria): string[] {
  const parts: string[] = [];
  if (criteria.makes.length) parts.push(`Brand: ${criteria.makes.join(" or ")}`);
  if (criteria.models.length) parts.push(`Model: ${criteria.models.join(" or ")}`);
  if (criteria.bodyTypes.length) parts.push(`Type: ${criteria.bodyTypes.map((type) => (type === "suv" ? "SUV" : type)).join(" or ")}`);
  if (criteria.drivetrains.length) parts.push(`Drivetrain: ${criteria.drivetrains.join(" or ")}`);
  if (criteria.fuelTypes.length) parts.push(`Fuel: ${criteria.fuelTypes.join(" or ")}`);
  if (criteria.features.length) parts.push(`Features: ${criteria.features.join(", ")}`);
  if (criteria.budgetMax !== null) parts.push(`Budget up to $${criteria.budgetMax.toLocaleString("en-US")}`);
  if (criteria.statuses.length) parts.push(`Status: ${criteria.statuses.join(" or ")}`);
  if (criteria.excludePurchased) parts.push("Has not purchased");
  if (criteria.purchaseIntent) parts.push(`${criteria.purchaseIntent[0].toUpperCase()}${criteria.purchaseIntent.slice(1)} purchase intent`);
  if (criteria.minDaysSinceContact !== null) parts.push(`No contact for ${criteria.minDaysSinceContact}+ days`);
  if (criteria.intent === "postponed") parts.push("Postponed their purchase");
  return parts;
}
