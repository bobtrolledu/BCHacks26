import { describe, expect, it } from "vitest";
import { aggregateProfile, buildFactualSummary, type PreferenceInput } from "./aggregate";

let counter = 0;
function pref(partial: Partial<PreferenceInput> & Pick<PreferenceInput, "category" | "statedAt">): PreferenceInput {
  counter += 1;
  return {
    id: `p${counter}`, polarity: "include", valueText: null, valueNumber: null, normalizedValue: null, ...partial,
  };
}

describe("aggregateProfile", () => {
  it("combines repeated preferences without duplicates", () => {
    const { profile, superseded } = aggregateProfile(
      [
        pref({ category: "make", normalizedValue: "BMW", statedAt: "2026-01-01" }),
        pref({ category: "make", normalizedValue: "BMW", statedAt: "2026-02-01" }),
        pref({ category: "make", normalizedValue: "Audi", statedAt: "2026-02-01" }),
      ],
      [],
    );
    expect(profile.preferredMakes).toEqual(["BMW", "Audi"]);
    expect(superseded).toEqual([]);
  });

  it("lets a later explicit exclusion override an earlier preference", () => {
    const suv = pref({ category: "body_type", normalizedValue: "suv", statedAt: "2026-01-01" });
    const noSuv = pref({ category: "body_type", normalizedValue: "suv", polarity: "exclude", statedAt: "2026-03-01" });
    const sedan = pref({ category: "body_type", normalizedValue: "sedan", statedAt: "2026-03-01" });
    const { profile, superseded, activeIds } = aggregateProfile([sedan, noSuv, suv], []);

    expect(profile.preferredBodyTypes).toEqual(["sedan"]);
    expect(profile.excludedBodyTypes).toEqual(["suv"]);
    expect(superseded).toEqual([{ id: suv.id, supersededBy: noSuv.id }]);
    expect(activeIds).not.toContain(suv.id);
    expect(profile.conflicts).toHaveLength(1);
    expect(profile.conflicts[0]).toMatchObject({ kind: "reversed", olderValue: "suv", newerValue: "not suv" });
  });

  it("uses the latest budget and records the change", () => {
    const { profile } = aggregateProfile(
      [
        pref({ category: "budget_max", valueNumber: 60000, statedAt: "2026-01-01" }),
        pref({ category: "budget_max", valueNumber: 75000, statedAt: "2026-02-01" }),
        pref({ category: "budget_flexibility", normalizedValue: "strict", statedAt: "2026-02-01" }),
      ],
      [],
    );
    expect(profile.budgetMax).toBe(75000);
    expect(profile.budgetFlexible).toBe(false);
    expect(profile.conflicts[0]).toMatchObject({ kind: "changed", olderValue: "60000", newerValue: "75000" });
  });

  it("takes intent, timeline and trade-in from the most recent signal that states them", () => {
    const { profile } = aggregateProfile([], [
      { occurredAt: "2026-01-01", purchaseIntent: "low", purchaseTimeline: "next year", tradeIn: true },
      { occurredAt: "2026-03-01", purchaseIntent: "high", purchaseTimeline: null, tradeIn: null },
    ]);
    expect(profile.purchaseIntent).toBe("high");
    expect(profile.purchaseTimeline).toBe("next year");
    expect(profile.tradeIn).toBe(true);
  });

  it("returns an empty profile and honest summary when nothing was stated", () => {
    const { profile } = aggregateProfile([], []);
    expect(profile.preferredMakes).toEqual([]);
    expect(profile.budgetMax).toBeNull();
    expect(buildFactualSummary(profile)).toBe("No specific vehicle preferences stated yet.");
  });
});
