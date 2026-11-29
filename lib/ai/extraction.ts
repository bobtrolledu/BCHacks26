import { normalizePreferenceValue, type PreferenceCategory } from "@/lib/matching/normalize";
import type { Strength } from "@/lib/matching/read-text";
import type { RawExtraction } from "./schemas";

/**
 * Deterministic checks applied to raw model output before anything is stored.
 * The model proposes; this code decides what is trustworthy enough to keep.
 */

export interface ValidatedPreference {
  category: PreferenceCategory;
  polarity: "include" | "exclude";
  strength: Strength;
  valueText: string | null;
  valueNumber: number | null;
  normalizedValue: string | null;
  evidenceQuote: string;
  confidence: number;
}

export interface ValidatedExtraction {
  preferences: ValidatedPreference[];
  /** Why each rejected preference was dropped, for logging and evaluation. */
  rejected: { category: string; value: string; reason: string }[];
  purchaseIntent: RawExtraction["purchase_intent"];
  purchaseTimeline: string | null;
  tradeIn: boolean | null;
  summary: string;
}

const NUMERIC_CATEGORIES = new Set<PreferenceCategory>(["budget_min", "budget_max", "mileage_max", "year_min", "year_max"]);
const ENUM_CATEGORIES = new Set<PreferenceCategory>(["body_type", "drivetrain", "fuel_type"]);
const MIN_CONFIDENCE = 0.4;

const collapse = (text: string) => text.replace(/\s+/g, " ").trim();

/**
 * Finds the quote inside the conversation, ignoring case and whitespace
 * differences, and returns the conversation's own wording. Null if absent.
 */
export function locateQuote(content: string, quote: string): string | null {
  const haystack = collapse(content);
  const needle = collapse(quote).replace(/^["'“”‘’]+|["'“”‘’.,]+$/g, "");
  if (needle.length < 3) return null;
  const index = haystack.toLowerCase().indexOf(needle.toLowerCase());
  return index === -1 ? null : haystack.slice(index, index + needle.length);
}

/** Parses "80000", "$80,000" or "80k" into a number. */
export function parseAmount(value: string): number | null {
  const match = value.replace(/[$,\s]/g, "").match(/^(\d+(?:\.\d+)?)(k)?/i);
  if (!match) return null;
  const amount = Number(match[1]) * (match[2] ? 1000 : 1);
  return Number.isFinite(amount) && amount > 0 ? amount : null;
}

/** Keeps only preferences that are backed by a real quote and have a usable value. */
export function validateExtraction(raw: RawExtraction, conversationContent: string): ValidatedExtraction {
  const preferences: ValidatedPreference[] = [];
  const rejected: ValidatedExtraction["rejected"] = [];
  const seen = new Set<string>();

  for (const item of raw.preferences) {
    const reject = (reason: string) => rejected.push({ category: item.category, value: item.value, reason });
    const value = item.value.trim();
    if (!value) { reject("empty value"); continue; }

    const quote = locateQuote(conversationContent, item.evidence_quote);
    if (!quote) { reject("quote not found in conversation"); continue; }

    const confidence = Math.min(1, Math.max(0, item.confidence));
    if (confidence < MIN_CONFIDENCE) { reject("confidence too low"); continue; }

    let valueText: string | null = value;
    let valueNumber: number | null = null;
    let normalizedValue: string | null = null;

    if (NUMERIC_CATEGORIES.has(item.category)) {
      valueNumber = parseAmount(value);
      valueText = null;
      if (valueNumber === null) { reject("not a number"); continue; }
    } else {
      normalizedValue = normalizePreferenceValue(item.category, value);
      if (ENUM_CATEGORIES.has(item.category) && normalizedValue === null) { reject("unrecognized value"); continue; }
    }

    const key = `${item.category}:${item.polarity}:${normalizedValue ?? valueNumber ?? value.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);

    preferences.push({
      category: item.category, polarity: item.polarity, strength: item.strength, valueText, valueNumber, normalizedValue, evidenceQuote: quote, confidence,
    });
  }

  return {
    preferences,
    rejected,
    purchaseIntent: raw.purchase_intent,
    purchaseTimeline: raw.purchase_timeline?.trim() || null,
    tradeIn: raw.trade_in,
    summary: raw.summary.trim(),
  };
}
