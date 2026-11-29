import { cleanText, makeAliases, scanBodyTypes, scanDrivetrains, scanFuelTypes } from "./normalize";
import type { Vocabulary } from "./read-text";

/**
 * Fuzzy vehicle names, the pure half. Picks the words in a customer's text
 * that might be misspelled brands or models, and rewrites the text once the
 * database (pg_trgm, see lib/matching/resolve-terms.ts) has said what each
 * word was meant to be.
 */

export interface TermResolution {
  term: string;
  value: string;
}

/**
 * Words that are never sent for fuzzy matching: ordinary words in car talk,
 * some of which sit close to a model name ("escalate" and Escalade, "range"
 * and Range Rover).
 */
const ORDINARY_WORDS = new Set(
  ("about around after also anything automatic back before best better between big budget cabin camping could daily drive driving "
  + "engine escalate family fast fine from fun good have hard ideally interested just kids kind lake like limit long looking love "
  + "lots manual maybe miles model money more must need newer nice older only open power powerful prefer preferably range really "
  + "road safe seats should something soon sport sports sporty spend stretch summer than that their them these they this town "
  + "track trip trips under used very want wants weekend weekends what when winter with within would year years").split(" "),
);

/** Candidate words for fuzzy matching: 4+ letters, not ordinary, and not already a known brand, model word, body type, drivetrain or fuel. */
export function candidateTerms(text: string, vocabulary: Vocabulary): string[] {
  const known = new Set<string>([
    ...Object.keys(makeAliases()).flatMap((alias) => alias.split(" ")),
    ...vocabulary.makes.flatMap((make) => cleanText(make).split(" ")),
    ...vocabulary.models.flatMap((model) => cleanText(model).split(" ")),
  ]);
  const words = cleanText(text).split(" ");
  return [...new Set(words.filter((word) =>
    word.length >= 4 && !/\d/.test(word) && !ORDINARY_WORDS.has(word) && !known.has(word)
    && scanBodyTypes(word).length === 0 && scanDrivetrains(word).length === 0 && scanFuelTypes(word).length === 0,
  ))];
}

/** The text with each resolved word replaced by what it was taken to mean, plus a note per replacement for the reader. */
export function applyTermResolutions(text: string, resolutions: TermResolution[]): { text: string; readAs: string[]; replaced: { original: string; value: string }[] } {
  let result = text;
  const readAs: string[] = [];
  const replaced: { original: string; value: string }[] = [];
  for (const { term, value } of resolutions) {
    const pattern = new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "gi");
    const original = result.match(pattern)?.[0];
    if (!original) continue;
    result = result.replace(pattern, value);
    readAs.push(`Read "${original}" as ${value}`);
    replaced.push({ original, value });
  }
  return { text: result, readAs, replaced };
}

/** A quote taken from rewritten text, put back into the customer's own spelling, so evidence stays verbatim. */
export function restoreOriginalWords(quote: string, replaced: { original: string; value: string }[]): string {
  return replaced.reduce((text, { original, value }) => text.split(value).join(original), quote);
}
