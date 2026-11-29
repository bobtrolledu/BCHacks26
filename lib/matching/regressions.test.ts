import { describe, expect, it } from "vitest";
import { vehicles as seedVehicles } from "@/scripts/seed/data/vehicles";
import { customerFromWords, vehicleFromSeed } from "./fixtures";
import { applyTermResolutions, candidateTerms } from "./terms";
import { scorePair, type MatchScore } from "./score";
import { MATCH_THRESHOLDS } from "./weights";

/**
 * Regressions found by the hybrid-matching audit, run against the real
 * inventory. Each one failed before the fix it describes.
 */
const vehicles = seedVehicles.map(vehicleFromSeed);
const vocabulary = { makes: [...new Set(vehicles.map((vehicle) => vehicle.make))], models: [...new Set(vehicles.map((vehicle) => vehicle.model))] };

/** Vehicles the customer would be shown, best first. */
function shown(notes: string): { make: string; model: string; year: number; price: number; score: number }[] {
  const customer = customerFromWords({ notes }, vocabulary);
  return vehicles
    .map((vehicle) => ({ vehicle, result: scorePair(customer, vehicle, null) }))
    .filter((entry): entry is { vehicle: typeof entry.vehicle; result: MatchScore } => !entry.result.excluded && entry.result.score >= MATCH_THRESHOLDS.good)
    .sort((a, b) => b.result.score - a.result.score)
    .map(({ vehicle, result }) => ({ make: vehicle.make, model: vehicle.model, year: vehicle.year, price: vehicle.price, score: result.score }));
}

describe("brand names", () => {
  it("a McLaren request is shown McLarens, and only McLarens", () => {
    const results = shown("I'm looking for a McLaren. My budget is around $500,000.");
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((vehicle) => vehicle.make === "McLaren")).toBe(true);
  });

  it("a HUMMER request is shown both HUMMERs, including the GMC HUMMER EV", () => {
    const models = shown("I want a HUMMER, budget up to $100,000.").map((vehicle) => vehicle.model);
    expect(models.sort()).toEqual(["H2", "HUMMER EV SUV"]);
  });

  it("misspelled brands are sent for fuzzy matching, and understood once resolved", () => {
    // The fuzzy lookup itself runs in Postgres (pg_trgm) and is checked end to end; here, the words it is given and what is done with its answer.
    const text = "I'd love a Porshe or a Mclaran, money is no object. Range is not an issue.";
    expect(candidateTerms(text, vocabulary)).toEqual(["porshe", "mclaran", "object", "issue"]);
    const resolved = applyTermResolutions(text, [{ term: "porshe", value: "Porsche" }, { term: "mclaran", value: "McLaren" }]);
    expect(resolved.readAs).toEqual(['Read "Porshe" as Porsche', 'Read "Mclaran" as McLaren']);
    const makes = new Set(shown(resolved.text).map((vehicle) => vehicle.make));
    expect(makes.has("Porsche") && makes.has("McLaren")).toBe(true);
  });
});

describe("plural brand names", () => {
  it("'I love Porsches' asks for a Porsche and is shown Porsches", () => {
    const results = shown("I love Porsches. My budget is around $200,000.");
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((vehicle) => vehicle.make === "Porsche")).toBe(true);
  });

  it("the quote keeps the customer's own word", () => {
    const customer = customerFromWords({ notes: "I love Porsches" }, vocabulary);
    const make = customer.preferences.find((preference) => preference.category === "make");
    expect(make?.normalizedValue).toBe("Porsche");
    expect(make?.evidenceQuote).toContain("Porsches");
  });
});

describe("budgets and years in plain words", () => {
  it("a hard limit is never exceeded", () => {
    const results = shown("A convertible. $60,000 is my hard limit.");
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((vehicle) => vehicle.price <= 60000)).toBe(true);
  });

  it("'around' a budget is understood", () => {
    expect(shown("A convertible, budget around $60,000.").every((vehicle) => vehicle.price <= 66000)).toBe(true);
  });

  it("'newer than 2020' is understood", () => {
    const results = shown("A Porsche newer than 2020.");
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((vehicle) => vehicle.year >= 2021)).toBe(true);
  });
});

describe("models", () => {
  it("a named model and trim ranks that exact car first", () => {
    const results = shown("I want a Porsche 911 GT3.");
    expect(results[0]?.model).toBe("911");
    expect(results[0]?.year).toBe(2022);
  });
});
