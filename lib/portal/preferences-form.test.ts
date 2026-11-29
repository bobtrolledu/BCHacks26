import { describe, expect, it } from "vitest";
import { EMPTY_PREFERENCES, portalPreferencesSchema } from "./preferences-form";
import { buildPreferenceStatements } from "./statements";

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

  it("reads the free-text part with the same rules as search, without repeating ticked answers", () => {
    const vocabulary = { makes: ["Porsche", "BMW"], models: ["Boxster", "M3"] };
    const { statements } = buildPreferenceStatements({
      ...EMPTY_PREFERENCES, bodyTypes: ["convertible"], notes: "A Porsche Boxster convertible with AWD, under $60k.",
    }, vocabulary);
    expect(statements.map((statement) => `${statement.category}:${statement.normalizedValue ?? statement.valueNumber}`)).toEqual([
      "body_type:convertible", "make:Porsche", "model:boxster", "drivetrain:AWD", "budget_max:60000", "budget_flexibility:flexible",
    ]);
    expect(statements.find((statement) => statement.category === "budget_max")?.quote).toBe("under $60k");
  });

  it("recognizes everyday brand names, in stock or not", () => {
    const { statements } = buildPreferenceStatements(
      { ...EMPTY_PREFERENCES, notes: "I like Mercedes-AMG and BMW, maybe a Chevy." }, { makes: ["Mercedes-Benz", "BMW"], models: [] },
    );
    expect(statements.map((statement) => statement.normalizedValue).sort()).toEqual(["BMW", "Chevrolet", "Mercedes-Benz"]);
  });

  it("keeps the ticked budget when the text mentions another figure", () => {
    const { statements } = buildPreferenceStatements({ ...EMPTY_PREFERENCES, budgetMax: 80000, notes: "Ideally under $50,000." });
    expect(statements.filter((statement) => statement.category === "budget_max").map((statement) => statement.valueNumber)).toEqual([80000]);
  });

  it("does not invent preferences for answers that were left blank", () => {
    const { statements } = buildPreferenceStatements({ ...EMPTY_PREFERENCES, notes: "Just looking." });
    expect(statements).toEqual([]);
  });
});
