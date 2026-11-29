import { describe, expect, it } from "vitest";
import { locateQuote, parseAmount, validateExtraction } from "./extraction";
import type { RawExtraction } from "./schemas";

const content = "Hi, I'm looking for a sporty AWD sedan.\nMy budget is around $80,000 all in. No SUVs please.";

function raw(preferences: RawExtraction["preferences"]): RawExtraction {
  return { preferences, purchase_intent: "medium", purchase_timeline: "  ", trade_in: null, summary: " Wants a sedan. " };
}

describe("locateQuote", () => {
  it("matches despite case and whitespace differences and returns the original wording", () => {
    expect(locateQuote(content, "a SPORTY awd   sedan")).toBe("a sporty AWD sedan");
    expect(locateQuote(content, "“No SUVs please.”")).toBe("No SUVs please");
  });
  it("returns null for text that is not in the conversation", () => {
    expect(locateQuote(content, "wants a pickup truck")).toBeNull();
  });
});

describe("parseAmount", () => {
  it("parses common money formats", () => {
    expect(parseAmount("$80,000")).toBe(80000);
    expect(parseAmount("80k")).toBe(80000);
    expect(parseAmount("about eighty")).toBeNull();
  });
});

describe("validateExtraction", () => {
  it("keeps supported preferences and normalizes them", () => {
    const result = validateExtraction(raw([
      { category: "drivetrain", polarity: "include", strength: "preferred", value: "all-wheel drive", evidence_quote: "a sporty AWD sedan", confidence: 0.95 },
      { category: "budget_max", polarity: "include", strength: "preferred", value: "$80,000", evidence_quote: "My budget is around $80,000", confidence: 0.9 },
      { category: "body_type", polarity: "exclude", strength: "required", value: "SUVs", evidence_quote: "No SUVs", confidence: 0.95 },
    ]), content);
    expect(result.preferences).toHaveLength(3);
    expect(result.preferences[0]).toMatchObject({ normalizedValue: "AWD", evidenceQuote: "a sporty AWD sedan" });
    expect(result.preferences[1]).toMatchObject({ valueNumber: 80000, valueText: null });
    expect(result.preferences[2]).toMatchObject({ normalizedValue: "suv", polarity: "exclude" });
    expect(result.purchaseTimeline).toBeNull();
    expect(result.summary).toBe("Wants a sedan.");
  });

  it("drops invented preferences whose quote is not in the conversation", () => {
    const result = validateExtraction(raw([
      { category: "make", polarity: "include", strength: "preferred", value: "BMW", evidence_quote: "I love BMWs", confidence: 0.9 },
    ]), content);
    expect(result.preferences).toEqual([]);
    expect(result.rejected[0].reason).toBe("quote not found in conversation");
  });

  it("drops unusable values, low confidence and duplicates", () => {
    const result = validateExtraction(raw([
      { category: "body_type", polarity: "include", strength: "preferred", value: "spaceship", evidence_quote: "a sporty AWD sedan", confidence: 0.9 },
      { category: "budget_max", polarity: "include", strength: "preferred", value: "lots", evidence_quote: "My budget", confidence: 0.9 },
      { category: "body_type", polarity: "include", strength: "preferred", value: "sedan", evidence_quote: "AWD sedan", confidence: 0.2 },
      { category: "body_type", polarity: "include", strength: "preferred", value: "sedan", evidence_quote: "AWD sedan", confidence: 0.9 },
      { category: "body_type", polarity: "include", strength: "preferred", value: "Sedans", evidence_quote: "AWD sedan", confidence: 0.9 },
    ]), content);
    expect(result.preferences).toHaveLength(1);
    expect(result.rejected.map((item) => item.reason)).toEqual(["unrecognized value", "not a number", "confidence too low"]);
  });
});
