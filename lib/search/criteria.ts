import {
  cleanText, normalizeBodyType, normalizeDrivetrain, normalizeFreeText, normalizeFuelType, normalizeMake,
  sameMake, scanBodyTypes, scanDrivetrains, scanFuelTypes,
} from "@/lib/matching/normalize";
import { parseBudget, parseVehicleYears, readPreferences } from "@/lib/matching/read-text";
import type { RawSearchCriteria } from "@/lib/ai/schemas";
import { describeReading, type ReadingTrait } from "@/lib/matching/traits";

export type SearchIntent = RawSearchCriteria["intent"];

/** Search criteria in standard form, ready to be applied as database filters. */
export interface SearchCriteria {
  intent: SearchIntent;
  semanticQuery: string;
  /** A vague question ("track car") read as traits the dealership's cars actually have. It ranks vehicles; it never filters customers on its own. */
  reading: ReadingTrait[];
  /** Words of a vague question that no recorded trait captures ("lightweight"). */
  ungrounded: string[];
  keywords: string[];
  makes: string[];
  models: string[];
  bodyTypes: string[];
  drivetrains: string[];
  fuelTypes: string[];
  features: string[];
  budgetMax: number | null;
  /** Model years the question asks about ("vintage", "1960s", "newer than 2020"). */
  yearMin: number | null;
  yearMax: number | null;
  statuses: ("active" | "dormant" | "purchased" | "lost")[];
  excludePurchased: boolean;
  purchaseIntent: "low" | "medium" | "high" | null;
  minDaysSinceContact: number | null;
  /** How the question was interpreted: by the AI model, or by built-in rules when the model is unavailable. */
  parsedBy: "ai" | "rules";
}

export type { Vocabulary } from "@/lib/matching/read-text";

const validYear = (year: number | null) => (year !== null && year >= 1900 && year <= 2100 ? Math.round(year) : null);
/** The distinctive words of a question: four letters or more, not a stopword. */
const questionWords = (query: string) => cleanText(query).split(" ").filter((word) => word.length > 3 && !STOPWORDS.has(word));
const unique = <T,>(values: T[]) => [...new Set(values)];
const present = <T,>(value: T | null): value is T => value !== null;

/** Converts raw model output into standard values, dropping anything unrecognized. */
export function normalizeCriteria(raw: RawSearchCriteria, query: string, allowedTraits: ReadonlySet<string> = new Set()): SearchCriteria {
  return {
    intent: raw.intent,
    semanticQuery: raw.semantic_query.trim() || query,
    // Only traits that exist in stock survive: anything else the model returned is dropped, never guessed at.
    reading: [...new Map(raw.reading.filter((pick) => allowedTraits.has(pick.trait)).map((pick) => [pick.trait, pick])).values()].slice(0, 8),
    ungrounded: unique(raw.ungrounded.map((word) => word.trim()).filter(Boolean)).slice(0, 5),
    keywords: unique([
      ...raw.keywords.map((keyword) => keyword.trim()).filter((keyword) => keyword.length > 1),
      // A vague question's own words are searched too, so "track car" always finds "It's mainly for track days".
      ...(raw.reading.some((pick) => allowedTraits.has(pick.trait)) ? questionWords(query) : []),
    ]).slice(0, 8),
    makes: unique(raw.makes.map(normalizeMake)),
    models: unique(raw.models.map(normalizeFreeText).filter(Boolean)),
    bodyTypes: unique(raw.body_types.map(normalizeBodyType).filter(present)),
    drivetrains: unique(raw.drivetrains.map(normalizeDrivetrain).filter(present)),
    fuelTypes: unique(raw.fuel_types.map(normalizeFuelType).filter(present)),
    features: unique(raw.features.map(normalizeFreeText).filter(Boolean)),
    budgetMax: raw.budget_max !== null && raw.budget_max > 0 ? raw.budget_max : null,
    // Age words are read by rules even when the model answered, so "vintage" always means the same years.
    yearMin: validYear(raw.year_min) ?? parseVehicleYears(query).min,
    yearMax: validYear(raw.year_max) ?? parseVehicleYears(query).max,
    statuses: unique(raw.customer_statuses),
    excludePurchased: raw.exclude_purchased,
    purchaseIntent: raw.purchase_intent,
    minDaysSinceContact: raw.min_days_since_contact !== null && raw.min_days_since_contact > 0 ? Math.round(raw.min_days_since_contact) : null,
    parsedBy: "ai",
  };
}

const STOPWORDS = new Set(
  "classic classics vintage antique collector a an and are as at be been but by customer customers did do find for from had has have who whom how i in interested interest into is it its looking me never not of on or our previously show that the their them they this to wanted want wants was were what when which with would under over below above than less more up us we any all current currently match matches matching identify list give get expressed express purchased purchase buy bought vehicle vehicles car cars inventory".split(" "),
);

/**
 * Rule-based interpretation of a question, used when the AI model cannot be
 * reached. It recognizes brands, models, body types, drivetrains, fuel types,
 * budgets and common phrases, so search keeps working without the model.
 */
export function parseQueryWithRules(query: string, vocabulary: { makes: string[]; models: string[] }): SearchCriteria {
  const text = ` ${cleanText(query)} `;
  const has = (pattern: RegExp) => pattern.test(query.toLowerCase());

  const makes = [...vocabulary.makes.filter((make) => text.includes(` ${cleanText(make)} `) || text.includes(` ${cleanText(make)}s `)), ...readPreferences(query, vocabulary).filter((preference) => preference.category === "make").map((preference) => preference.valueText!)];
  const models = vocabulary.models
    .map(normalizeFreeText)
    .filter((model) => model.length > 1 && (text.includes(` ${model} `) || text.includes(` ${model}s `)));

  const years = parseVehicleYears(query);
  const daysMatch = query.match(/(\d+)\s*\+?\s*days?/i);

  let intent: SearchIntent = "customer_search";
  if (has(/postpon|delay|put off|hold(?:ing)? off|pushed back|wait(?:ing)? (?:until|for)/)) intent = "postponed";
  else if (has(/(highest|most|greatest|strongest).*(demand|interest)|demand gap|potential customer demand/)
    || has(/\b(cars?|vehicles?|models?|stock|inventory|trucks?|suvs?|sedans?|coupes?|convertibles?)\b.*\b(most|highest|top|biggest)\b.*\b(match|matches|matching|buyers?|customers?)\b/)) intent = "vehicle_demand";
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
    reading: [],
    ungrounded: [],
    keywords: unique([...models, ...keywords]).slice(0, 6),
    makes: unique(makes.map(normalizeMake)),
    models: unique(models),
    bodyTypes: scanBodyTypes(query),
    drivetrains: scanDrivetrains(query),
    fuelTypes: scanFuelTypes(query),
    features: [],
    budgetMax: parseBudget(query),
    yearMin: years.min,
    yearMax: years.max,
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
    criteria.budgetMax !== null || criteria.yearMin !== null || criteria.yearMax !== null || criteria.excludePurchased || criteria.purchaseIntent !== null ||
    criteria.minDaysSinceContact !== null || criteria.intent === "postponed"
  );
}

/** Plain-language list of how the question was understood, shown to the user. */
export function describeCriteria(criteria: SearchCriteria): string[] {
  const parts: string[] = [];
  // Saved questions from before readings existed have no such field.
  if (criteria.reading?.length) parts.push(`Read as: ${describeReading(criteria.reading)}`);
  if (criteria.makes.length) parts.push(`Brand: ${criteria.makes.join(" or ")}`);
  if (criteria.models.length) parts.push(`Model: ${criteria.models.join(" or ")}`);
  if (criteria.bodyTypes.length) parts.push(`Type: ${criteria.bodyTypes.map((type) => (type === "suv" ? "SUV" : type)).join(" or ")}`);
  if (criteria.drivetrains.length) parts.push(`Drivetrain: ${criteria.drivetrains.join(" or ")}`);
  if (criteria.fuelTypes.length) parts.push(`Fuel: ${criteria.fuelTypes.join(" or ")}`);
  if (criteria.features.length) parts.push(`Features: ${criteria.features.join(", ")}`);
  if (criteria.budgetMax !== null) parts.push(`Budget up to $${criteria.budgetMax.toLocaleString("en-US")}`);
  if (criteria.yearMin !== null && criteria.yearMax !== null) parts.push(criteria.yearMin === criteria.yearMax ? `Year: ${criteria.yearMin}` : `Years: ${criteria.yearMin}–${criteria.yearMax}`);
  else if (criteria.yearMax !== null) parts.push(`Year: ${criteria.yearMax} or older`);
  else if (criteria.yearMin !== null) parts.push(`Year: ${criteria.yearMin} or newer`);
  if (criteria.statuses.length) parts.push(`Status: ${criteria.statuses.join(" or ")}`);
  if (criteria.excludePurchased) parts.push("Has not purchased");
  if (criteria.purchaseIntent) parts.push(`${criteria.purchaseIntent[0].toUpperCase()}${criteria.purchaseIntent.slice(1)} purchase intent`);
  if (criteria.minDaysSinceContact !== null) parts.push(`No contact for ${criteria.minDaysSinceContact}+ days`);
  if (criteria.intent === "postponed") parts.push("Postponed their purchase");
  return parts;
}

/** The vehicle side of a question: brand, model, type, drivetrain, fuel, price and model year. */
export interface VehicleFacts {
  year: number;
  make: string;
  model: string;
  bodyType: string;
  drivetrain: string;
  fuelType: string;
  price: number;
}

/**
 * Whether a vehicle fits what the question says about vehicles. A question
 * that says nothing about vehicles fits every vehicle. Used to limit answers
 * such as "vintage cars with the most matches" to the vehicles asked about.
 * Saved questions from before year filters existed have no year fields.
 */
export function vehicleFits(criteria: SearchCriteria, vehicle: VehicleFacts): boolean {
  const model = normalizeFreeText(vehicle.model);
  const yearMin = criteria.yearMin ?? null;
  const yearMax = criteria.yearMax ?? null;
  return (criteria.makes.length === 0 || criteria.makes.some((make) => sameMake(make, vehicle.make)))
    && (criteria.models.length === 0 || criteria.models.some((wanted) => model === wanted || model.startsWith(`${wanted} `)))
    && (criteria.bodyTypes.length === 0 || criteria.bodyTypes.includes(vehicle.bodyType))
    && (criteria.drivetrains.length === 0 || criteria.drivetrains.includes(vehicle.drivetrain))
    && (criteria.fuelTypes.length === 0 || criteria.fuelTypes.includes(vehicle.fuelType))
    && (criteria.budgetMax === null || vehicle.price <= criteria.budgetMax)
    && (yearMin === null || vehicle.year >= yearMin)
    && (yearMax === null || vehicle.year <= yearMax);
}

/** True when the question says anything about the vehicles themselves. */
export function hasVehicleFilters(criteria: SearchCriteria): boolean {
  return criteria.makes.length + criteria.models.length + criteria.bodyTypes.length + criteria.drivetrains.length + criteria.fuelTypes.length > 0
    || criteria.budgetMax !== null || (criteria.yearMin ?? null) !== null || (criteria.yearMax ?? null) !== null;
}
