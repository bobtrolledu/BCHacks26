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

  it("S4: the Porsche 911 enthusiast is shown only the 911 within his budget", () => {
    expect(scored("marcus", GT3).score).toBeGreaterThanOrEqual(MATCH_THRESHOLDS.good);
    expect(shownTo("marcus")).toEqual([GT3]);
  });

  it("S5: a flexible budget is penalized, a firm budget excludes", () => {
    const flexible = scored("greg", TRX);
    expect(flexible.tier).toBe("good");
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

  it("factor points add up to the total and stay within their weights", () => {
    const result = scored("james", C63);
    const total = Object.values(result.breakdown).reduce((sum, factor) => sum + factor.points, 0);
    expect(Math.round(total)).toBe(result.score);
    for (const factor of Object.values(result.breakdown)) {
      expect(factor.points).toBeGreaterThanOrEqual(0);
      expect(factor.points).toBeLessThanOrEqual(factor.max);
    }
  });

  it("keeps suitability separate from purchase intent", () => {
    const base = customer("james");
    const low = scorePair({ ...base, purchaseIntent: "low" }, vehicle(C63), null) as MatchScore;
    const high = scorePair({ ...base, purchaseIntent: "high" }, vehicle(C63), null) as MatchScore;
    expect(low.suitability).toBe(high.suitability);
    expect(high.intent).toBeGreaterThan(low.intent);
    expect(high.score).toBeGreaterThan(low.score);
  });

  it("semantic similarity adjusts the score but is neutral when unavailable", () => {
    const neutral = scored("james", C63);
    const similar = match("james", C63, 0.7) as MatchScore;
    const dissimilar = match("james", C63, 0.1) as MatchScore;
    expect(neutral.breakdown.semantic.points).toBe(10);
    expect(similar.score).toBeGreaterThan(neutral.score);
    expect(dissimilar.score).toBeLessThan(neutral.score);
  });

  it("treats 4x4 and AWD as satisfying each other", () => {
    expect(scored("greg", TRX).reasons.some((reason) => reason.text.includes("4WD"))).toBe(true);
  });
});
