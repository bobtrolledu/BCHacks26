import { describe, expect, it } from "vitest";
import { EMPTY_PREFERENCES, buildPreferenceStatements, portalPreferencesSchema } from "./preferences-form";

describe("portal preferences form", () => {
  it("rejects a form with nothing filled in", () => {
    expect(portalPreferencesSchema.safeParse(EMPTY_PREFERENCES).success).toBe(false);
    expect(portalPreferencesSchema.safeParse({ ...EMPTY_PREFERENCES, needsAwd: true }).success).toBe(true);
  });

  it("rejects values outside the allowed lists and ranges", () => {
    expect(portalPreferencesSchema.safeParse({ ...EMPTY_PREFERENCES, bodyTypes: ["spaceship"] }).success).toBe(false);
    expect(portalPreferencesSchema.safeParse({ ...EMPTY_PREFERENCES, budgetMax: 5 }).success).toBe(false);
    expect(portalPreferencesSchema.safeParse({ ...EMPTY_PREFERENCES, timeline: "someday" }).success).toBe(false);
  });

  it("turns each answer into a preference that quotes a sentence of the saved message", () => {
    const { content, statements } = buildPreferenceStatements({
      ...EMPTY_PREFERENCES, bodyTypes: ["sedan", "suv"], makes: ["bmw"], budgetMax: 80000, needsAwd: true, timeline: "this_month", notes: "Prefer blue.",
    });
    expect(statements.map((statement) => `${statement.category}:${statement.normalizedValue ?? statement.valueNumber}`)).toEqual([
      "body_type:sedan", "body_type:suv", "make:BMW", "drivetrain:AWD", "budget_max:80000",
    ]);
    for (const statement of statements) expect(content).toContain(statement.quote);
    expect(content).toContain("My budget is up to $80,000.");
    expect(content).toContain("Prefer blue.");
  });

  it("does not invent preferences for answers that were left blank", () => {
    const { statements } = buildPreferenceStatements({ ...EMPTY_PREFERENCES, notes: "Just looking." });
    expect(statements).toEqual([]);
  });
});
