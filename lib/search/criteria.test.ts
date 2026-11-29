import { describe, expect, it } from "vitest";
import { describeCriteria, hasStructuredFilters, hasVehicleFilters, normalizeCriteria, parseQueryWithRules, vehicleFits } from "./criteria";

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
      intent: "customer_search", semantic_query: "", reading: [{ trait: "made_up", importance: "core" }], ungrounded: [], keywords: ["x", "M340i"], makes: ["bmw"], models: ["M340i"],
      body_types: ["Crossover", "hovercraft"], drivetrains: ["all-wheel drive"], fuel_types: ["EV"], features: ["Heated Seats"],
      budget_max: 0, year_min: null, year_max: null, customer_statuses: ["dormant", "dormant"], exclude_purchased: true, purchase_intent: null, min_days_since_contact: 60.4,
    }, "original question");
    expect(criteria).toMatchObject({
      semanticQuery: "original question", makes: ["BMW"], models: ["m340i"], bodyTypes: ["suv"], drivetrains: ["AWD"],
      fuelTypes: ["electric"], features: ["heated seats"], budgetMax: null, statuses: ["dormant"], minDaysSinceContact: 60, parsedBy: "ai",
    });
    expect(describeCriteria(criteria)).toEqual(expect.arrayContaining(["Brand: BMW", "Type: SUV", "Has not purchased"]));
  });
});

describe("vague questions", () => {
  const raw = {
    intent: "customer_search" as const, semantic_query: "I want something quick for track days", keywords: ["track days"],
    reading: [
      { trait: "twin_turbo", importance: "core" as const }, { trait: "supercharged", importance: "core" as const },
      { trait: "manual", importance: "nice" as const }, { trait: "lightweight_chassis", importance: "core" as const },
      { trait: "manual", importance: "nice" as const },
    ],
    ungrounded: ["lightweight", " "],
    makes: [], models: [], body_types: [], drivetrains: [], fuel_types: [], features: [], budget_max: null, year_min: null, year_max: null,
    customer_statuses: [], exclude_purchased: false, purchase_intent: null, min_days_since_contact: null,
  };
  const inStock = new Set(["twin_turbo", "supercharged", "manual", "body_coupe"]);

  it("keeps only traits that exist in stock and adds no filters", () => {
    const criteria = normalizeCriteria(raw, "track car", inStock);
    expect(criteria.reading.map((pick) => pick.trait)).toEqual(["twin_turbo", "supercharged", "manual"]);
    expect(criteria.ungrounded).toEqual(["lightweight"]);
    expect(criteria.keywords).toEqual(["track days", "track"]);
    expect(hasStructuredFilters(criteria)).toBe(false);
    expect(describeCriteria(criteria)).toEqual(["Read as: Twin-turbo engine or Supercharged engine · Manual transmission"]);
  });

  it("reads nothing when no catalogue is given, and the built-in rules never read", () => {
    expect(normalizeCriteria(raw, "track car").reading).toEqual([]);
    expect(parseQueryWithRules("track car", { makes: [], models: [] }).reading).toEqual([]);
  });
});

describe("vehicle age in questions", () => {
  const vocabulary = { makes: ["Chevrolet", "Mercedes-Benz", "Porsche"], models: ["Corvette", "C-Class", "911"] };
  const car = (year: number, make = "Chevrolet", model = "Corvette") =>
    ({ year, make, model, bodyType: "coupe", drivetrain: "RWD", fuelType: "gasoline", price: 90000 });

  it("reads vintage and classic as 30 or more years old", () => {
    const criteria = parseQueryWithRules("vintage cars with the most customer matches", vocabulary);
    expect(criteria.intent).toBe("vehicle_demand");
    expect(criteria.yearMax).toBe(new Date().getFullYear() - 30);
    expect(criteria.keywords).not.toContain("vintage");
    expect(vehicleFits(criteria, car(1967))).toBe(true);
    expect(vehicleFits(criteria, car(2020, "Mercedes-Benz", "C-Class"))).toBe(false);
    expect(parseQueryWithRules("classic cars", vocabulary).yearMax).toBe(new Date().getFullYear() - 30);
  });

  it("reads decades and explicit years", () => {
    expect(parseQueryWithRules("cars from the 1960s", vocabulary)).toMatchObject({ yearMin: 1960, yearMax: 1969 });
    expect(parseQueryWithRules("anything from the '70s", vocabulary)).toMatchObject({ yearMin: 1970, yearMax: 1979 });
    expect(parseQueryWithRules("vehicles newer than 2020", vocabulary)).toMatchObject({ yearMin: 2021, yearMax: null });
    expect(parseQueryWithRules("Corvettes before 1980", vocabulary)).toMatchObject({ yearMin: null, yearMax: 1979 });
    expect(parseQueryWithRules("BMW under $60k", vocabulary)).toMatchObject({ yearMin: null, yearMax: null });
  });

  it("an explicit year wins over an age word", () => {
    expect(parseQueryWithRules("classic cars older than 1970", vocabulary).yearMax).toBe(1969);
  });

  it("applies brand, price and year together, and fits everything when nothing is said about vehicles", () => {
    const criteria = parseQueryWithRules("vintage Chevrolets under $100k", vocabulary);
    expect(hasVehicleFilters(criteria)).toBe(true);
    expect(vehicleFits(criteria, car(1967))).toBe(true);
    expect(vehicleFits(criteria, car(1989, "Porsche", "911"))).toBe(false);
    expect(vehicleFits(criteria, { ...car(1967), price: 150000 })).toBe(false);
    const open = parseQueryWithRules("dormant customers who match current inventory", vocabulary);
    expect(hasVehicleFilters(open)).toBe(false);
    expect(vehicleFits(open, car(2024))).toBe(true);
  });

  it("describes the years it understood", () => {
    expect(describeCriteria(parseQueryWithRules("cars from the 1960s", vocabulary))).toContain("Years: 1960–1969");
    expect(describeCriteria(parseQueryWithRules("vehicles newer than 2020", vocabulary))).toContain("Year: 2021 or newer");
  });

  it("uses the model's years, and age words when the model gives none", () => {
    const raw = {
      intent: "vehicle_demand" as const, semantic_query: "", reading: [], ungrounded: [], keywords: [], makes: [], models: [], body_types: [], drivetrains: [], fuel_types: [],
      features: [], budget_max: null, customer_statuses: [], exclude_purchased: false, purchase_intent: null, min_days_since_contact: null,
    };
    expect(normalizeCriteria({ ...raw, year_min: 1960, year_max: 1969 }, "sixties cars")).toMatchObject({ yearMin: 1960, yearMax: 1969 });
    expect(normalizeCriteria({ ...raw, year_min: null, year_max: null }, "vintage cars").yearMax).toBe(new Date().getFullYear() - 30);
  });
});
