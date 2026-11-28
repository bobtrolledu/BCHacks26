import { describe, expect, it } from "vitest";
import { describeCriteria, hasStructuredFilters, normalizeCriteria, parseQueryWithRules } from "./criteria";

const vocabulary = { makes: ["BMW", "Audi", "Porsche", "Toyota"], models: ["911", "M340i", "RAV4", "Ioniq 5"] };

describe("parseQueryWithRules", () => {
  it("understands the core demo question", () => {
    const criteria = parseQueryWithRules(
      "Find customers who wanted an AWD performance sedan under $80,000 but never purchased.", vocabulary,
    );
    expect(criteria).toMatchObject({
      intent: "customer_search", drivetrains: ["AWD"], bodyTypes: ["sedan"], budgetMax: 80000, excludePurchased: true, parsedBy: "rules",
    });
    expect(criteria.keywords).toContain("performance");
  });

  it("recognizes brands, models and plurals", () => {
    const criteria = parseQueryWithRules("Find customers interested in Porsche 911s who never purchased", vocabulary);
    expect(criteria.makes).toEqual(["Porsche"]);
    expect(criteria.models).toEqual(["911"]);
    expect(criteria.excludePurchased).toBe(true);
  });

  it("detects the question type", () => {
    expect(parseQueryWithRules("Identify customers who postponed purchases", vocabulary).intent).toBe("postponed");
    expect(parseQueryWithRules("Find vehicles with the highest potential customer demand", vocabulary).intent).toBe("vehicle_demand");
    expect(parseQueryWithRules("Find dormant customers who match current inventory", vocabulary)).toMatchObject({
      intent: "dormant_matches", statuses: ["dormant"],
    });
  });

  it("reads budgets written with k and contact gaps", () => {
    const criteria = parseQueryWithRules("high-intent leads up to 45k not contacted in 30 days", vocabulary);
    expect(criteria).toMatchObject({ budgetMax: 45000, purchaseIntent: "high", minDaysSinceContact: 30 });
  });

  it("has no structured filters for a purely descriptive question", () => {
    const criteria = parseQueryWithRules("people who go camping with dogs", vocabulary);
    expect(hasStructuredFilters(criteria)).toBe(false);
    expect(criteria.keywords).toEqual(expect.arrayContaining(["camping", "dogs"]));
  });
});

describe("normalizeCriteria", () => {
  it("standardizes model output and drops unknown values", () => {
    const criteria = normalizeCriteria({
      intent: "customer_search", semantic_query: "", keywords: ["x", "M340i"], makes: ["bmw"], models: ["M340i"],
      body_types: ["Crossover", "hovercraft"], drivetrains: ["all-wheel drive"], fuel_types: ["EV"], features: ["Heated Seats"],
      budget_max: 0, customer_statuses: ["dormant", "dormant"], exclude_purchased: true, purchase_intent: null, min_days_since_contact: 60.4,
    }, "original question");
    expect(criteria).toMatchObject({
      semanticQuery: "original question", makes: ["BMW"], models: ["m340i"], bodyTypes: ["suv"], drivetrains: ["AWD"],
      fuelTypes: ["electric"], features: ["heated seats"], budgetMax: null, statuses: ["dormant"], minDaysSinceContact: 60, parsedBy: "ai",
    });
    expect(describeCriteria(criteria)).toEqual(expect.arrayContaining(["Brand: BMW", "Type: SUV", "Has not purchased"]));
  });
});
