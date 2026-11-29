import { cleanText, normalizeMake, normalizePreferenceValue, type PreferenceCategory } from "@/lib/matching/normalize";
import { parseQueryWithRules, type Vocabulary } from "@/lib/search/criteria";
import { BODY_TYPE_LABELS, FUEL_LABELS, TIMELINES, type PortalPreferences } from "./preferences-form";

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
 * Turns what a customer told us into their own message plus one preference per
 * answer. Each preference quotes the sentence it came from, so these answers
 * carry evidence exactly like preferences found in an email or call.
 *
 * Ticked answers come first. The free-text part ("notes") is then read with the
 * same built-in rules as staff search, so "an AWD sedan under $60k" in plain
 * words counts too; `vocabulary` lets it recognize brands and models in stock.
 */
export function buildPreferenceStatements(
  form: PortalPreferences,
  vocabulary: Vocabulary = { makes: [], models: [] },
): { content: string; statements: PreferenceStatement[] } {
  const sentences: string[] = [];
  const statements: PreferenceStatement[] = [];
  const seen = new Set<string>();
  const add = (quote: string, category: PreferenceCategory, values: (string | number)[]) => {
    for (const value of values) {
      const statement: PreferenceStatement = typeof value === "number"
        ? { category, valueText: null, valueNumber: value, normalizedValue: null, quote }
        : { category, valueText: value, valueNumber: null, normalizedValue: normalizePreferenceValue(category, value), quote };
      const key = `${category}:${statement.normalizedValue ?? statement.valueText ?? ""}`;
      // A budget is a single figure, and a value that was ticked is not repeated when the text also mentions it.
      if (seen.has(typeof value === "number" ? category : key)) continue;
      seen.add(typeof value === "number" ? category : key);
      statements.push(statement);
    }
  };
  const say = (sentence: string, category: PreferenceCategory, values: (string | number)[]) => {
    sentences.push(sentence);
    add(sentence, category, values);
  };

  if (form.bodyTypes.length > 0) {
    say(`Vehicle type I am looking for: ${joinWords(form.bodyTypes.map((type) => BODY_TYPE_LABELS[type]))}.`, "body_type", form.bodyTypes);
  }
  if (form.makes.length > 0) say(`Brands I like: ${joinWords(form.makes)}.`, "make", form.makes);
  if (form.fuelTypes.length > 0) {
    say(`Fuel type I would like: ${joinWords(form.fuelTypes.map((fuel) => FUEL_LABELS[fuel].toLowerCase()))}.`, "fuel_type", form.fuelTypes);
  }
  if (form.needsAwd) say("I need all-wheel drive.", "drivetrain", ["AWD"]);
  if (form.budgetMax !== null) say(`My budget is up to $${form.budgetMax.toLocaleString("en-US")}.`, "budget_max", [form.budgetMax]);
  if (form.timeline) sentences.push(`When I plan to buy: ${TIMELINES[form.timeline].label.toLowerCase()}.`);
  if (form.tradeIn) sentences.push("I have a vehicle to trade in.");

  if (form.notes) {
    sentences.push(form.notes);
    const found = parseQueryWithRules(form.notes, vocabulary);
    add(form.notes, "body_type", found.bodyTypes);
    add(form.notes, "make", found.makes);
    // Everyday brand names ("Mercedes", "Chevy") for brands that are in stock.
    add(form.notes, "make", cleanText(form.notes).split(" ").map(normalizeMake).filter((make) => vocabulary.makes.includes(make)));
    add(form.notes, "model", found.models);
    add(form.notes, "drivetrain", found.drivetrains);
    add(form.notes, "fuel_type", found.fuelTypes);
    if (found.budgetMax !== null) add(form.notes, "budget_max", [found.budgetMax]);
  }

  return { content: sentences.join(" "), statements };
}
