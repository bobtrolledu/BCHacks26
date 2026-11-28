import { describe, expect, it } from "vitest";
import { backgroundCustomers } from "@/scripts/seed/data/background";
import { designedCustomers } from "@/scripts/seed/data/customers";
import { vehicles as seedVehicles } from "@/scripts/seed/data/vehicles";
import { customerFromSeed, vehicleFromSeed } from "./fixtures";
import { explainMatch, scorePair, type MatchScore } from "./score";
import { MATCH_THRESHOLDS } from "./weights";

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

describe("matching scenarios", () => {
  it("S1: James Miller is a strong match for the BMW M340i xDrive, with evidence", () => {
    const result = scored("james", "m340i");
    expect(result.score).toBeGreaterThanOrEqual(MATCH_THRESHOLDS.strong);
    expect(result.tier).toBe("strong");
    expect(shownTo("james")[0]).toBe("m340i");
    expect(result.reasons.map((reason) => reason.excerpt)).toEqual(
      expect.arrayContaining(["a sporty AWD sedan", "the BMW 3 Series", "My budget is around $80,000 all in", "He'd take an M340i over anything else"]),
    );
    expect(explainMatch("James Miller", "2025 BMW M340i", result)).toContain("strong match");
  });

  it("S1: James is never shown an SUV, however similar", () => {
    const result = match("james", "x5", 0.99);
    expect(result).toEqual({ excluded: true, reason: "Customer said they do not want an SUV." });
    expect(shownTo("james").map((key) => vehicle(key).bodyType)).not.toContain("suv");
  });

  it("S2: Priya's later 'sedans only' overrides her earlier SUV interest", () => {
    expect(match("priya", "crv").excluded).toBe(true);
    expect(match("priya", "rav4").excluded).toBe(true);
    expect(shownTo("priya")[0]).toBe("es350");
    // Her budget went from $45,000 to $52,000; the newer figure applies.
    expect(scored("priya", "es350").reasons.some((reason) => reason.text.includes("$52,000"))).toBe(true);
  });

  it("S3: the family that said 'no SUVs' is offered minivans only", () => {
    expect(scored("tunde", "odyssey").tier).toBe("strong");
    const shown = shownTo("tunde").map((key) => vehicle(key).bodyType);
    expect(shown.length).toBeGreaterThan(0);
    expect(new Set(shown)).toEqual(new Set(["minivan"]));
  });

  it("S4: the Porsche 911 enthusiast matches the 911", () => {
    expect(scored("marcus", "911").tier).toBe("strong");
    expect(shownTo("marcus")).toEqual(["911"]);
  });

  it("S5: a flexible budget is penalized, a firm budget excludes", () => {
    const flexible = scored("greg", "tacoma");
    expect(flexible.tier).toBe("good");
    expect(flexible.breakdown.budget.points).toBeLessThan(15);
    expect(flexible.cautions.some((caution) => caution.includes("8% above"))).toBe(true);

    const strict = match("helen", "tacoma");
    expect(strict.excluded).toBe(true);
    expect(strict.excluded && strict.reason).toContain("firm limit of $45,000");
  });

  it("S6: the EV buyer matches the aging Ioniq 5", () => {
    expect(scored("aisha", "ioniq5").tier).toBe("strong");
  });

  it("S9: a customer who already purchased is never matched", () => {
    for (const key of vehicles.keys()) expect(match("laura", key).excluded).toBe(true);
  });

  it("S10: a customer who stated nothing is never matched", () => {
    for (const key of vehicles.keys()) expect(match("ben", key).excluded).toBe(true);
  });

  it("never matches vehicles that are sold or pending", () => {
    expect(match("laura", "rav4sold").excluded).toBe(true);
    expect(match("james", "is350")).toEqual({ excluded: true, reason: "Vehicle is not available." });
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
    const result = scored("james", "m340i");
    const total = Object.values(result.breakdown).reduce((sum, factor) => sum + factor.points, 0);
    expect(Math.round(total)).toBe(result.score);
    for (const factor of Object.values(result.breakdown)) {
      expect(factor.points).toBeGreaterThanOrEqual(0);
      expect(factor.points).toBeLessThanOrEqual(factor.max);
    }
  });

  it("keeps suitability separate from purchase intent", () => {
    const base = customer("james");
    const low = scorePair({ ...base, purchaseIntent: "low" }, vehicle("m340i"), null) as MatchScore;
    const high = scorePair({ ...base, purchaseIntent: "high" }, vehicle("m340i"), null) as MatchScore;
    expect(low.suitability).toBe(high.suitability);
    expect(high.intent).toBeGreaterThan(low.intent);
    expect(high.score).toBeGreaterThan(low.score);
  });

  it("semantic similarity adjusts the score but is neutral when unavailable", () => {
    const neutral = scored("james", "m340i");
    const similar = match("james", "m340i", 0.7) as MatchScore;
    const dissimilar = match("james", "m340i", 0.1) as MatchScore;
    expect(neutral.breakdown.semantic.points).toBe(10);
    expect(similar.score).toBeGreaterThan(neutral.score);
    expect(dissimilar.score).toBeLessThan(neutral.score);
  });

  it("treats 4x4 and AWD as satisfying each other", () => {
    expect(scored("greg", "tacoma").reasons.some((reason) => reason.text.includes("4WD"))).toBe(true);
  });
});
