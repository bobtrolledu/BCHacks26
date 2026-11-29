import { describe, expect, it } from "vitest";
import { vehicleSatisfiesAlert, type AlertCriteria } from "./match";

const any: AlertCriteria = { makes: [], models: [], body_types: [], drivetrains: [], budget_min: null, budget_max: null, mileage_max: null, year_min: null };
const gt3 = { year: 2022, make: "Porsche", model: "911", body_type: "coupe", drivetrain: "RWD", mileage: 9775, price: 309990 };
const trx = { year: 2022, make: "Ram", model: "1500", body_type: "truck", drivetrain: "4WD", mileage: 46130, price: 106990 };

describe("vehicleSatisfiesAlert", () => {
  it("matches on every criterion that is set", () => {
    expect(vehicleSatisfiesAlert({ ...any, makes: ["porsche"], models: ["911"], budget_max: 320000, year_min: 2020 }, gt3)).toBe(true);
  });

  it("fails when any one criterion is not met", () => {
    expect(vehicleSatisfiesAlert({ ...any, makes: ["Porsche"], budget_max: 300000 }, gt3)).toBe(false);
    expect(vehicleSatisfiesAlert({ ...any, body_types: ["convertible"] }, gt3)).toBe(false);
    expect(vehicleSatisfiesAlert({ ...any, mileage_max: 5000 }, gt3)).toBe(false);
    expect(vehicleSatisfiesAlert({ ...any, models: ["boxster"] }, gt3)).toBe(false);
  });

  it("treats AWD and 4WD as satisfying each other", () => {
    expect(vehicleSatisfiesAlert({ ...any, drivetrains: ["AWD"] }, trx)).toBe(true);
    expect(vehicleSatisfiesAlert({ ...any, drivetrains: ["FWD"] }, trx)).toBe(false);
  });
});
