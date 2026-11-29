import { normalizePreferenceValue, type PreferenceCategory } from "@/lib/matching/normalize";
import { readPreferences, type Strength, type Vocabulary } from "@/lib/matching/read-text";
import { BODY_TYPE_LABELS, FUEL_LABELS, TIMELINES, type PortalPreferences } from "./preferences-form";

export interface PreferenceStatement {
  category: PreferenceCategory;
  valueText: string | null;
  valueNumber: number | null;
  normalizedValue: string | null;
  /** How firmly it was stated: required preferences rule vehicles out, preferred and flexible ones are scored. */
  strength: Strength;
  /** The sentence or clause in the saved message that this preference came from. */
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
 * Ticked answers come first, with fixed strengths: a ticked vehicle type, the
 * all-wheel-drive switch and "most you want to spend" are requirements;
 * ticked brands and fuels are preferences. The free-text part ("notes") is
 * read by the shared text reader, clause by clause, so "a McLaren, preferably
 * newer than 2020" gives a required brand and a preferred year. `vocabulary`
 * lets it recognize the brands and models in stock.
 */
export function buildPreferenceStatements(
  form: PortalPreferences,
  vocabulary: Vocabulary = { makes: [], models: [] },
): { content: string; statements: PreferenceStatement[] } {
  const sentences: string[] = [];
  const statements: PreferenceStatement[] = [];
  const seen = new Set<string>();
  const push = (statement: PreferenceStatement) => {
    // A budget is a single figure, and a value that was ticked is not repeated when the text also mentions it.
    const key = statement.valueNumber !== null ? statement.category : `${statement.category}:${statement.normalizedValue ?? statement.valueText ?? ""}`;
    if (seen.has(key)) return;
    seen.add(key);
    statements.push(statement);
  };
  const say = (sentence: string, category: PreferenceCategory, values: (string | number)[], strength: Strength) => {
    sentences.push(sentence);
    for (const value of values) {
      push(typeof value === "number"
        ? { category, valueText: null, valueNumber: value, normalizedValue: null, strength, quote: sentence }
        : { category, valueText: value, valueNumber: null, normalizedValue: normalizePreferenceValue(category, value), strength, quote: sentence });
    }
  };

  if (form.bodyTypes.length > 0) {
    say(`Vehicle type I am looking for: ${joinWords(form.bodyTypes.map((type) => BODY_TYPE_LABELS[type]))}.`, "body_type", form.bodyTypes, "required");
  }
  if (form.makes.length > 0) say(`Brands I like: ${joinWords(form.makes)}.`, "make", form.makes, "preferred");
  if (form.fuelTypes.length > 0) {
    say(`Fuel type I would like: ${joinWords(form.fuelTypes.map((fuel) => FUEL_LABELS[fuel].toLowerCase()))}.`, "fuel_type", form.fuelTypes, "preferred");
  }
  if (form.needsAwd) say("I need all-wheel drive.", "drivetrain", ["AWD"], "required");
  if (form.budgetMax !== null) say(`My budget is up to $${form.budgetMax.toLocaleString("en-US")}.`, "budget_max", [form.budgetMax], "required");
  if (form.timeline) sentences.push(`When I plan to buy: ${TIMELINES[form.timeline].label.toLowerCase()}.`);
  if (form.tradeIn) sentences.push("I have a vehicle to trade in.");

  if (form.notes) {
    sentences.push(form.notes);
    for (const preference of readPreferences(form.notes, vocabulary)) push(preference);
  }

  return { content: sentences.join(" "), statements };
}
