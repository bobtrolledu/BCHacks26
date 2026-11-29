import {
  BODY_TYPES, cleanText, makeAliases, normalizeFreeText, normalizePreferenceValue, scanBodyTypes, scanDrivetrains, scanFuelTypes,
  type PreferenceCategory,
} from "./normalize";
import { VEHICLE_AGE_WORDS } from "./weights";

/**
 * Reads plain text a customer typed (a portal note, a shop description, an
 * Insights question) into preferences, each with how firmly it was stated and
 * the clause it came from. Rules only: no AI, so the same words always give
 * the same reading. Used whenever no AI extraction is available.
 */

export type Strength = "required" | "preferred" | "flexible";

export interface TextPreference {
  category: PreferenceCategory;
  valueText: string | null;
  valueNumber: number | null;
  normalizedValue: string | null;
  strength: Strength;
  /** The clause of the text this was read from. */
  quote: string;
}

export interface Vocabulary {
  makes: string[];
  models: string[];
}

/** Categories that already ruled vehicles out before strengths existed. They stay required unless the words say otherwise. */
const REQUIRED_BY_DEFAULT = new Set<PreferenceCategory>(["body_type", "year_min", "year_max", "mileage_max"]);

const FIRM = /\b(must|only|has to|have to|require[sd]?|hard limit|firm|non ?negotiable|absolutely|no more than|not a dollar more|at most|max(imum)?)\b/;
const FLEXIBLE = /\b(open to|flexible|or similar|either way|doesn ?t matter|not fussy|could stretch|can stretch|stretch|negotiable|roughly|around|about|ish|approximately)\b/;
const PREFERRED = /\b(prefer|preferably|ideally|would like|i d like|like|love|nice to have|hoping|if possible|maybe|perhaps|keen on)\b/;
const WANT = /\b(looking for|i want|want an?|i need|need an?|i m after|after an?|shopping for|in the market for|budget is|my budget)\b/;

/** How firmly a clause states something. Firm words beat soft ones; with no signal, the category decides. */
export function strengthOf(clause: string, category: PreferenceCategory): Strength {
  const text = ` ${cleanText(clause)} `;
  if (FIRM.test(text)) return "required";
  if (FLEXIBLE.test(text)) return "flexible";
  if (PREFERRED.test(text)) return "preferred";
  if (WANT.test(text)) return "required";
  return REQUIRED_BY_DEFAULT.has(category) ? "required" : "preferred";
}

/**
 * Strength for a preference that comes with its own quote (seed data, AI
 * extraction without a strength): read from the quote, except that a budget
 * follows the customer's stated budget flexibility when there is one.
 */
export function strengthForQuote(category: PreferenceCategory, quote: string, budgetFlexibility: "strict" | "flexible" | null = null): Strength {
  if (category === "budget_max" && budgetFlexibility) return budgetFlexibility === "strict" ? "required" : "flexible";
  return strengthOf(quote, category);
}

/** The text split into clauses, so "a McLaren, preferably newer than 2020" gives two separately weighted statements. */
function clauses(text: string): string[] {
  // Commas and points inside numbers ("$100,000", "2.5") do not end a clause.
  return text.split(/[.;!?\n](?!\d)|,(?!\d)|\bbut\b/i).map((part) => part.trim()).filter(Boolean);
}

/** A money amount such as "$60,000", "60k" or "60 000". */
export function parseMoney(value: string): number | null {
  const match = value.replace(/[$,\s]/g, "").match(/^(\d+(?:\.\d+)?)(k)?/i);
  if (!match) return null;
  const amount = Number(match[1]) * (match[2] ? 1000 : 1);
  return Number.isFinite(amount) && amount >= 1000 ? amount : null;
}

const MONEY = String.raw`\$?\s*\d[\d,]*(?:\.\d+)?\s*k?`;
const BUDGET_PATTERNS = [
  new RegExp(String.raw`(?:under|below|less than|up to|max(?:imum)?(?: of)?|at most|within|no more than|around|about|roughly|approximately|budget(?: is| of)?(?: around| about)?)\s*(${MONEY})`, "i"),
  new RegExp(String.raw`(${MONEY})\s*(?:is my|max|maximum|limit|tops|budget|or less|hard limit)`, "i"),
];

/** The highest price the text names, if any ("around $200,000", "$60,000 is my hard limit", "under 80k"). */
export function parseBudget(text: string): number | null {
  for (const pattern of BUDGET_PATTERNS) {
    const match = text.match(pattern);
    const amount = match ? parseMoney(match[1]) : null;
    if (amount !== null) return amount;
  }
  return null;
}

/** Year limits from phrases like "newer than 2020", "2018 or newer", "before 2000", "between 2015 and 2020". */
export function parseYears(text: string): { min: number | null; max: number | null } {
  const lower = text.toLowerCase();
  const year = String.raw`((?:19|20)\d{2})`;
  const between = lower.match(new RegExp(String.raw`between\s+${year}\s+and\s+${year}`));
  if (between) return { min: Number(between[1]), max: Number(between[2]) };
  const after = lower.match(new RegExp(String.raw`(?:newer than|after|later than|more recent than)\s+${year}`));
  const orNewer = lower.match(new RegExp(String.raw`${year}\s*(?:\+|or newer|or later|and newer|and up)|(?:from|at least)\s+${year}`));
  const before = lower.match(new RegExp(String.raw`(?:older than|before|earlier than)\s+${year}`));
  const orOlder = lower.match(new RegExp(String.raw`${year}\s*(?:or older|or earlier|and older)`));
  return {
    min: after ? Number(after[1]) + 1 : orNewer ? Number(orNewer[1] ?? orNewer[2]) : null,
    max: before ? Number(before[1]) - 1 : orOlder ? Number(orOlder[1]) : null,
  };
}

/**
 * The model years a question asks about, from explicit years ("before 1990",
 * "2020 or newer"), decades ("1960s", "the 70s") and age words ("vintage",
 * "classic"). Returns nulls when the text says nothing about age.
 */
export function parseVehicleYears(text: string, currentYear: number = new Date().getFullYear()): { min: number | null; max: number | null; ageWord: string | null } {
  const explicit = parseYears(text);
  const lower = text.toLowerCase();
  const decade = lower.match(/(?:\b(19|20)(\d)0|(?:^|[\s'])(\d)0)'?s\b/);
  if (decade && explicit.min === null && explicit.max === null) {
    const start = decade[1] ? Number(`${decade[1]}${decade[2]}0`) : 1900 + Number(decade[3]) * 10;
    return { min: start, max: start + 9, ageWord: null };
  }
  const word = (Object.keys(VEHICLE_AGE_WORDS) as (keyof typeof VEHICLE_AGE_WORDS)[]).find((key) => new RegExp(String.raw`\b${key}s?\b`).test(lower));
  const ageMax = word ? currentYear - VEHICLE_AGE_WORDS[word] : null;
  return {
    min: explicit.min,
    max: explicit.max ?? ageMax,
    ageWord: word && explicit.max === null ? word : null,
  };
}

/** Phrases that ask for performance. Matched against engine, trim and model words in scoring. */
const PERFORMANCE = /\b(powerful|power|fast|quick|performance|track|v8|v10|v12|supercharged|twin turbo|horsepower|hp|sporty|speed)\b/;

/** Brand nicknames that are also ordinary words are left to context-free matching only when unambiguous. */
const AMBIGUOUS_BRAND_WORDS = new Set(["international", "mini", "genesis", "lincoln"]);

function findMakes(text: string, vocabulary: Vocabulary): { make: string; phrase: string }[] {
  const padded = ` ${cleanText(text)} `;
  const found = new Map<string, string>();
  for (const [alias, make] of Object.entries(makeAliases())) {
    if (AMBIGUOUS_BRAND_WORDS.has(alias)) continue;
    // A plural ("Porsches", "BMWs") names the brand too; the phrase keeps the customer's spelling for the quote.
    if (padded.includes(` ${alias} `)) found.set(make, alias);
    else if (padded.includes(` ${alias}s `)) found.set(make, `${alias}s`);
  }
  // Brands in stock that are not in the alias list (for example a regional make).
  for (const make of vocabulary.makes) {
    const cleaned = cleanText(make);
    const phrase = padded.includes(` ${cleaned} `) ? cleaned : padded.includes(` ${cleaned}s `) ? `${cleaned}s` : null;
    if (!AMBIGUOUS_BRAND_WORDS.has(cleaned) && phrase && ![...found.keys()].some((known) => cleanText(known) === cleaned)) {
      found.set(make, phrase);
    }
  }
  return [...found].map(([make, phrase]) => ({ make, phrase }));
}

function findModels(text: string, vocabulary: Vocabulary): { model: string; phrase: string }[] {
  const padded = ` ${cleanText(text)} `;
  const found: { model: string; phrase: string }[] = [];
  for (const model of vocabulary.models) {
    const cleaned = normalizeFreeText(model);
    if (cleaned.length < 2 || /^\d{1,3}$/.test(cleaned)) continue;
    if (padded.includes(` ${cleaned} `) || padded.includes(` ${cleaned}s `)) found.push({ model, phrase: cleaned });
  }
  // A named model followed by trim words ("911 GT3") keeps the trim, so the exact car ranks first.
  return found.map(({ model, phrase }) => {
    const after = padded.slice(padded.indexOf(` ${phrase} `) + phrase.length + 2).split(" ").filter(Boolean);
    const trim = after.slice(0, 2).filter((word) => /\d|^(gt|rs|amg|ss|svr|trx|z06|zr1|gts|turbo|spider|spyder|speciale)/i.test(word));
    return { model, phrase: [phrase, ...trim].join(" ") };
  });
}

/** Short numeric model names ("911", "458", "570S") are only read when written with their brand or clearly as a model. */
function findNumericModels(text: string, vocabulary: Vocabulary): { model: string; phrase: string }[] {
  const padded = ` ${cleanText(text)} `;
  return vocabulary.models
    .map((model) => ({ model, phrase: normalizeFreeText(model) }))
    .filter(({ phrase }) => /^\d{1,3}$/.test(phrase) && padded.includes(` ${phrase} `))
    .map(({ model, phrase }) => {
      const after = padded.slice(padded.indexOf(` ${phrase} `) + phrase.length + 2).split(" ").filter(Boolean);
      const trim = after.slice(0, 2).filter((word) => /\d|^(gt|rs|turbo|carrera|targa|gts|spyder|speciale)/i.test(word));
      return { model, phrase: [phrase, ...trim].join(" ") };
    });
}

/** Every preference the text states, one per value, each with its strength and source clause. */
export function readPreferences(text: string, vocabulary: Vocabulary): TextPreference[] {
  const parts = clauses(text);
  const clauseFor = (phrase: string) => parts.find((part) => ` ${cleanText(part)} `.includes(` ${phrase} `)) ?? text.trim();
  const result: TextPreference[] = [];
  const add = (category: PreferenceCategory, value: string | number, quote: string, strength?: Strength) => {
    const isNumber = typeof value === "number";
    result.push({
      category,
      valueText: isNumber ? null : value,
      valueNumber: isNumber ? value : null,
      normalizedValue: isNumber ? null : normalizePreferenceValue(category, value),
      strength: strength ?? strengthOf(quote, category),
      quote,
    });
  };

  for (const { make, phrase } of findMakes(text, vocabulary)) add("make", make, clauseFor(phrase));
  for (const { model, phrase } of [...findModels(text, vocabulary), ...findNumericModels(text, vocabulary)]) {
    add("model", phrase === normalizeFreeText(model) ? model : phrase, clauseFor(phrase.split(" ")[0]));
  }
  for (const part of parts) {
    for (const bodyType of scanBodyTypes(part)) if (BODY_TYPES.includes(bodyType)) add("body_type", bodyType, part);
    for (const drivetrain of scanDrivetrains(part)) add("drivetrain", drivetrain, part);
    for (const fuel of scanFuelTypes(part)) add("fuel_type", fuel, part);
    if (PERFORMANCE.test(` ${cleanText(part)} `)) add("performance", cleanText(part).match(PERFORMANCE)![0], part);
  }

  const budgetClause = parts.find((part) => parseBudget(part) !== null);
  if (budgetClause) {
    const strength = strengthOf(budgetClause, "budget_max");
    add("budget_max", parseBudget(budgetClause)!, budgetClause, strength);
    // Keep the old flexibility flag in step, so profiles built before strengths existed read the same way.
    add("budget_flexibility", strength === "required" ? "strict" : "flexible", budgetClause, strength);
  }
  const yearClause = parts.find((part) => parseYears(part).min !== null || parseYears(part).max !== null);
  if (yearClause) {
    const { min, max } = parseYears(yearClause);
    if (min !== null) add("year_min", min, yearClause);
    if (max !== null) add("year_max", max, yearClause);
  }

  // One preference per category and value; the first (firmest-sounding clause comes first in text) wins.
  const seen = new Set<string>();
  return result.filter((preference) => {
    const key = `${preference.category}:${preference.normalizedValue ?? preference.valueText ?? preference.valueNumber}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
