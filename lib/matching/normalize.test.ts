import { describe, expect, it } from "vitest";
import {
  drivetrainSatisfies, normalizeBodyType, normalizeDrivetrain, normalizeFuelType, normalizeMake,
  normalizePreferenceValue,
} from "./normalize";

describe("normalize", () => {
  it("maps drivetrain synonyms to one value", () => {
    for (const value of ["AWD", "all-wheel drive", "All Wheel Drive", "xDrive", "quattro", "4MOTION"]) {
      expect(normalizeDrivetrain(value)).toBe("AWD");
    }
    expect(normalizeDrivetrain("4x4")).toBe("4WD");
    expect(normalizeDrivetrain("hover")).toBeNull();
  });

  it("maps body type synonyms and plurals", () => {
    expect(normalizeBodyType("Crossover")).toBe("suv");
    expect(normalizeBodyType("SUVs")).toBe("suv");
    expect(normalizeBodyType("sedans")).toBe("sedan");
    expect(normalizeBodyType("pickup truck")).toBe("truck");
    expect(normalizeBodyType("spaceship")).toBeNull();
  });

  it("maps fuel types and makes", () => {
    expect(normalizeFuelType("EV")).toBe("electric");
    expect(normalizeFuelType("plug-in hybrid")).toBe("phev");
    expect(normalizeMake("bmw")).toBe("BMW");
    expect(normalizeMake("chevy")).toBe("Chevrolet");
    expect(normalizeMake("toyota")).toBe("Toyota");
  });

  it("treats AWD and 4WD as interchangeable", () => {
    expect(drivetrainSatisfies("4WD", "AWD")).toBe(true);
    expect(drivetrainSatisfies("FWD", "AWD")).toBe(false);
  });

  it("normalizes by category", () => {
    expect(normalizePreferenceValue("drivetrain", "all wheel drive")).toBe("AWD");
    expect(normalizePreferenceValue("budget_flexibility", "hard limit")).toBe("strict");
    expect(normalizePreferenceValue("budget_max", "80000")).toBeNull();
  });
});
