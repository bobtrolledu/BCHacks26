import { describe, expect, it } from "vitest";
import { vehicleInputSchema } from "@/lib/validation/schemas";
import { toVehicleRow } from "./vehicle-input";

const base = { year: "2024", make: "bmw", model: "M340i", body_type: "Saloon", drivetrain: "xDrive", fuel_type: "Gasoline", mileage: "8200", price: "74900" };

describe("toVehicleRow", () => {
  it("standardizes attributes from CSV-style string input", () => {
    const parsed = vehicleInputSchema.parse({ ...base, features: "Adaptive Cruise Control; Heated Seats;heated seats", trim: " " });
    const result = toVehicleRow(parsed);
    expect(result).toMatchObject({
      ok: true,
      row: { year: 2024, make: "BMW", body_type: "sedan", drivetrain: "AWD", fuel_type: "gas", mileage: 8200, price: 74900, trim: null,
        features: ["adaptive cruise control", "heated seats"] },
    });
  });

  it("explains which attribute is not recognized", () => {
    const result = toVehicleRow(vehicleInputSchema.parse({ ...base, drivetrain: "hover" }));
    expect(result).toMatchObject({ ok: false });
    expect(!result.ok && result.error).toContain('drivetrain "hover"');
  });

  it("rejects impossible values at validation", () => {
    expect(vehicleInputSchema.safeParse({ ...base, price: "-5" }).success).toBe(false);
    expect(vehicleInputSchema.safeParse({ ...base, year: "1899" }).success).toBe(false);
    expect(vehicleInputSchema.safeParse({ ...base, make: "" }).success).toBe(false);
  });
});
