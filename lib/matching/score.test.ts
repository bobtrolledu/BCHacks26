import { describe, expect, it } from "vitest";
import { backgroundCustomers } from "@/scripts/seed/data/background";
import { designedCustomers } from "@/scripts/seed/data/customers";
import { vehicles as seedVehicles } from "@/scripts/seed/data/vehicles";
import { customerFromSeed, vehicleFromSeed } from "./fixtures";
import { explainMatch, scorePair, type MatchScore } from "./score";
import { MATCH_THRESHOLDS, MATCH_WEIGHTS } from "./weights";

const customers = new Map([...designedCustomers, ...backgroundCustomers].map((seed) => [seed.key, customerFromSeed(seed)]));
const vehicles = new Map(seedVehicles.map((seed) => [seed.key, vehicleFromSeed(seed)]));

const customer = (key: string) => customers.get(key)!;
const vehicle = (key: string) => vehicles.get(key)!;
const match = (customerKey: string, vehicleKey: string, similarity: number | null = null) =>
  scorePair(customer(customerKey), vehicle(vehicleKey), similarity);
const scored = (customerKey: string, vehicleKey: string): MatchScore => {
  const result = match(customerKey, vehicleKey);
  if (result.excluded) throw new Error(`Expected a score but ${customerKey} → ${vehicleKey} was excluded: ${result.reason}`);
  return result;
};
/** Every vehicle the matcher would show this customer (good or strong), best first. */
const shownTo = (customerKey: string) =>
  [...vehicles.keys()]
    .map((key) => ({ key, result: match(customerKey, key) }))
    .filter((entry) => !entry.result.excluded && entry.result.score >= MATCH_THRESHOLDS.good)
    .sort((a, b) => (b.result as MatchScore).score - (a.result as MatchScore).score)
    .map((entry) => entry.key);

// Vehicle keys are the stock numbers of real listings in scripts/seed/data/inventory.json.
const C63 = "au-2400"; // 2024 Mercedes-Benz C-Class AMG C 63 S, AWD sedan
const RANGE_ROVER = "au-2364"; // 2018 Land Rover Range Rover, AWD SUV
const BOXSTER = "au-2374"; // 2002 Porsche Boxster, convertible
const GT3 = "au-2399"; // 2022 Porsche 911 GT3, coupe
const TRX = "au-2322"; // 2022 Ram 1500 TRX, 4x4 truck
const HUMMER_EV = "au-2432"; // 2024 GMC Hummer EV SUV

describe("matching scenarios", () => {
  it("S1: James Miller is a strong match for the AMG C-Class, with evidence", () => {
    const result = scored("james", C63);
    expect(result.score).toBeGreaterThanOrEqual(MATCH_THRESHOLDS.strong);
    expect(result.tier).toBe("strong");
    expect(vehicle(shownTo("james")[0]).model).toBe("C-Class");
    expect(result.reasons.map((reason) => reason.excerpt)).toEqual(
      expect.arrayContaining(["a sporty AWD sedan", "the Mercedes-AMG C 63", "My budget is around $100,000 all in", "He'd take an AMG C-Class over anything else"]),
    );
    expect(explainMatch("James Miller", "2024 Mercedes-Benz C-Class", result)).toContain("strong match");
  });

  it("S1: James is never shown an SUV, however similar", () => {
    const result = match("james", RANGE_ROVER, 0.99);
    expect(result).toEqual({ excluded: true, reason: "Customer said they do not want an SUV." });
    expect(shownTo("james").map((key) => vehicle(key).bodyType)).not.toContain("suv");
  });

  it("S2: Priya's later 'convertibles only' overrides her earlier SUV interest", () => {
    expect(match("priya", RANGE_ROVER).excluded).toBe(true);
    expect(shownTo("priya")[0]).toBe(BOXSTER);
    // Her budget went from $55,000 to $60,000; the newer figure applies.
    expect(scored("priya", BOXSTER).reasons.some((reason) => reason.text.includes("$60,000"))).toBe(true);
  });

  it("S3: the buyer who said 'no SUVs' is offered trucks only", () => {
    const shown = shownTo("tunde").map((key) => vehicle(key).bodyType);
    expect(shown.length).toBeGreaterThan(0);
    expect(new Set(shown)).toEqual(new Set(["truck"]));
  });

  it("S4: the Porsche 911 enthusiast is shown only 911s, the one within budget first", () => {
    expect(scored("marcus", GT3).score).toBeGreaterThanOrEqual(MATCH_THRESHOLDS.good);
    const shown = shownTo("marcus");
    expect(shown[0]).toBe(GT3);
    expect(shown.every((key) => vehicle(key).model === "911")).toBe(true);
    // A preferred budget allows a 10% stretch, with a caution.
    for (const key of shown.slice(1)) expect(scored("marcus", key).cautions.some((caution) => caution.includes("above the stated budget"))).toBe(true);
  });

  it("S5: a flexible budget is penalized, a firm budget excludes", () => {
    const flexible = scored("greg", TRX);
    expect(flexible.tier).not.toBe("weak");
    expect(flexible.breakdown.budget.points).toBeLessThan(MATCH_WEIGHTS.budget);
    expect(flexible.cautions.some((caution) => caution.includes("above"))).toBe(true);

    const strict = match("helen", TRX);
    expect(strict.excluded).toBe(true);
    expect(strict.excluded && strict.reason).toContain("firm limit of $100,000");
  });

  it("S6: the EV buyer matches the Hummer EV", () => {
    expect(scored("aisha", HUMMER_EV).tier).toBe("strong");
  });

  it("S9: a customer who already purchased is never matched", () => {
    for (const key of vehicles.keys()) expect(match("laura", key).excluded).toBe(true);
  });

  it("S10: a customer who stated nothing is never matched", () => {
    for (const key of vehicles.keys()) expect(match("ben", key).excluded).toBe(true);
  });

  it("never matches vehicles that are sold or pending", () => {
    expect(scorePair(customer("james"), { ...vehicle(C63), status: "sold" }, null)).toEqual({ excluded: true, reason: "Vehicle is not available." });
    expect(scorePair(customer("james"), { ...vehicle(C63), status: "pending" }, null)).toEqual({ excluded: true, reason: "Vehicle is not available." });
  });
});

describe("scoring rules", () => {
  it("every reason cites a stated preference", () => {
    for (const customerKey of customers.keys()) {
      for (const vehicleKey of vehicles.keys()) {
        const result = match(customerKey, vehicleKey);
        if (result.excluded) continue;
        for (const reason of result.reasons) {
          expect(reason.preferenceId, `${customerKey} → ${vehicleKey}: ${reason.text}`).not.toBeNull();
          expect(reason.excerpt).toBeTruthy();
        }
      }
    }
  });

  it("factor points, scaled to the factors that could be judged, give the total", () => {
    const result = scored("james", C63);
    const earned = Object.values(result.breakdown).reduce((sum, factor) => sum + factor.points, 0);
    const available = Object.values(result.breakdown).reduce((sum, factor) => sum + factor.max, 0);
    expect(Math.round((earned / available) * 100)).toBe(result.score);
    for (const factor of Object.values(result.breakdown)) {
      expect(factor.points).toBeGreaterThanOrEqual(0);
      expect(factor.points).toBeLessThanOrEqual(factor.max);
    }
  });

  it("keeps the fit score separate from purchase readiness", () => {
    const base = customer("james");
    const low = scorePair({ ...base, purchaseIntent: "low" }, vehicle(C63), null) as MatchScore;
    const high = scorePair({ ...base, purchaseIntent: "high" }, vehicle(C63), null) as MatchScore;
    expect(low.score).toBe(high.score);
    expect(high.intent).toBeGreaterThan(low.intent);
  });

  it("meaning adjusts the score, and is left out (not half-counted) when there are no embeddings", () => {
    const factsOnly = scored("james", C63);
    const similar = match("james", C63, 0.7) as MatchScore;
    const dissimilar = match("james", C63, 0.1) as MatchScore;
    expect(factsOnly.semanticUsed).toBe(false);
    expect(factsOnly.breakdown.semantic.max).toBe(0);
    expect(similar.semanticUsed).toBe(true);
    expect(similar.score).toBeGreaterThan(dissimilar.score);
  });

  it("meaning can never bring back a vehicle a requirement ruled out", () => {
    expect(match("tunde", RANGE_ROVER, 1).excluded).toBe(true);
  });

  it("treats 4x4 and AWD as satisfying each other", () => {
    expect(scored("greg", TRX).reasons.some((reason) => reason.text.includes("4WD"))).toBe(true);
  });
});
