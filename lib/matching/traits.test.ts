import { describe, expect, it } from "vitest";
import inventory from "@/scripts/seed/data/inventory.json";
import type { ScrapedVehicle } from "@/scripts/seed/data/types";
import {
  buildCatalogue, deriveVehicleTraits, describeReading, explainFit, fitsReading, readingFromParam, readingToParam, traitFit, traitLabel, type TraitVehicle,
} from "./traits";

const YEAR = 2026;
const car = (overrides: Partial<TraitVehicle>): TraitVehicle => ({
  year: 2020, model: "Test", trim: null, engine: null, bodyType: "coupe", drivetrain: "RWD", fuelType: "gas",
  transmission: "automatic", price: 90000, mileage: 20000, ...overrides,
});
const ids = (vehicle: TraitVehicle) => [...deriveVehicleTraits(vehicle, YEAR).traits.keys()];
const fleet = (inventory.vehicles as ScrapedVehicle[]).map((vehicle) => deriveVehicleTraits({ ...vehicle, trim: vehicle.trim || null, engine: vehicle.engine || null }, YEAR));

describe("deriveVehicleTraits", () => {
  it("reads aspiration, layout and fuel grade from modern engine text", () => {
    expect(ids(car({ engine: "Twin Turbo Premium Gasoline V-8 4.0 L/243" }))).toEqual(expect.arrayContaining(["twin_turbo", "turbo", "v8", "premium_fuel"]));
    expect(ids(car({ engine: "Intercooled Supercharger Premium Unleaded V-8 5.0 L/305" }))).toEqual(expect.arrayContaining(["supercharged", "v8", "premium_fuel"]));
    expect(ids(car({ engine: "Intercooled Turbo Diesel V-8 6.7 L/406", fuelType: "diesel" }))).toEqual(expect.arrayContaining(["turbo", "v8", "diesel"]));
    expect(ids(car({ engine: "Premium Unleaded H-6 4.0 L/244" }))).toEqual(expect.arrayContaining(["six_cyl", "naturally_aspirated", "premium_fuel"]));
  });

  it("reads classic engine descriptions as V8s without inventing a fuel grade", () => {
    for (const engine of ["427 V8", "350ci V8 Small Block", "Rebuilt 454 Big Block", "528 Hemi", "Chevrolet 502ci V8"]) {
      const derived = deriveVehicleTraits(car({ engine, year: 1967 }), YEAR);
      expect(derived.traits.has("v8"), engine).toBe(true);
      expect(derived.known.has("fuel_grade"), engine).toBe(false);
    }
  });

  it("treats an empty engine as unknown, not naturally aspirated", () => {
    const derived = deriveVehicleTraits(car({ engine: null }), YEAR);
    expect(derived.traits.has("naturally_aspirated")).toBe(false);
    expect(derived.known.has("aspiration")).toBe(false);
  });

  it("reads performance, restoration and off-road trims", () => {
    expect(ids(car({ trim: "Z06/Z07 3LZ Convertible" }))).toContain("performance_trim");
    expect(ids(car({ trim: "LP 750-4 Superveloce" }))).toContain("performance_trim");
    expect(ids(car({ trim: "R/T Shaker" }))).toContain("performance_trim");
    expect(ids(car({ trim: "Scout II Resto-Mod" }))).toEqual(expect.arrayContaining(["resto_mod", "off_road_package"]));
    expect(ids(car({ trim: "Frame Off Restoration" }))).toContain("restored");
    expect(ids(car({ trim: "Lariat" }))).not.toContain("performance_trim");
  });

  it("reads era, price and mileage bands", () => {
    expect(ids(car({ year: 1970, price: 30000, mileage: 150000 }))).toEqual(expect.arrayContaining(["classic", "price_under_50k", "high_mileage"]));
    expect(ids(car({ year: 2024, price: 600000, mileage: 500 }))).toEqual(expect.arrayContaining(["modern", "price_over_500k", "low_mileage"]));
  });

  it("derives traits for every vehicle in the demo inventory", () => {
    const has = (id: string) => fleet.filter((item) => item.traits.has(id)).length;
    expect(has("twin_turbo")).toBeGreaterThanOrEqual(10);
    expect(has("premium_fuel")).toBeGreaterThanOrEqual(15);
    expect(has("manual")).toBe(19);
    expect(has("performance_trim")).toBeGreaterThanOrEqual(10);
    expect(fleet.every((item) => item.traits.size >= 5)).toBe(true);
  });
});

describe("traitFit", () => {
  const trackReading = [
    { trait: "twin_turbo", importance: "core" as const }, { trait: "supercharged", importance: "core" as const },
    { trait: "performance_trim", importance: "core" as const }, { trait: "manual", importance: "nice" as const },
    { trait: "body_coupe", importance: "nice" as const },
  ];

  it("counts alternatives in one facet once and weighs core above nice", () => {
    const fit = traitFit(deriveVehicleTraits(car({ engine: "5.0L Supercharged V8", trim: "Dark Horse SC", transmission: "manual" }), YEAR), trackReading);
    expect(fit.fit).toBe(1);
    expect(fitsReading(fit)).toBe(true);
    const slow = traitFit(deriveVehicleTraits(car({ engine: "Gas I4 1.8L/110", trim: "Base", bodyType: "sedan" }), YEAR), trackReading);
    expect(slow.fit).toBe(0);
  });

  it("leaves out facets the listing says nothing about", () => {
    // No engine text: only trim, transmission and body can be checked.
    const fit = traitFit(deriveVehicleTraits(car({ engine: null, trim: "Z06", transmission: "manual" }), YEAR), trackReading);
    expect(fit.fit).toBe(1);
    expect(traitFit(deriveVehicleTraits(car({}), YEAR), []).fit).toBeNull();
  });

  it("explains a fit with the listing words", () => {
    const fit = traitFit(deriveVehicleTraits(car({ engine: "Twin Turbo Premium Gasoline V-8 4.0 L/243", trim: "Speciale" }), YEAR),
      [{ trait: "twin_turbo", importance: "core" }, { trait: "premium_fuel", importance: "nice" }, { trait: "performance_trim", importance: "core" }]);
    expect(explainFit(fit)).toBe('Twin-turbo engine, Premium fuel ("Twin Turbo Premium Gasoline V-8 4.0 L/243"); Performance trim ("Speciale")');
  });

  it("describes a reading by facet", () => {
    expect(describeReading(trackReading)).toBe("Twin-turbo engine or Supercharged engine · Performance trim · Manual transmission · Coupe");
    expect(traitLabel("made_up")).toBeNull();
  });
});

describe("buildCatalogue", () => {
  it("lists only traits some vehicle has, with counts and examples", () => {
    const catalogue = buildCatalogue(fleet);
    const manual = catalogue.find((entry) => entry.id === "manual");
    expect(manual?.count).toBe(19);
    expect(catalogue.find((entry) => entry.id === "body_minivan")).toBeUndefined();
    expect(catalogue.find((entry) => entry.id === "twin_turbo")?.examples.length).toBeGreaterThan(0);
  });
});

describe("reading in the URL", () => {
  it("round-trips and drops anything unknown or malformed", () => {
    const reading = [{ trait: "performance_trim", importance: "core" as const }, { trait: "drive_rwd", importance: "nice" as const }];
    expect(readingToParam(reading)).toBe("performance_trim:core,drive_rwd:nice");
    expect(readingFromParam(readingToParam(reading))).toEqual(reading);
    expect(readingFromParam("made_up:core,manual:maybe,manual,body_coupe:nice")).toEqual([{ trait: "body_coupe", importance: "nice" }]);
    expect(readingFromParam(undefined)).toEqual([]);
  });
});
