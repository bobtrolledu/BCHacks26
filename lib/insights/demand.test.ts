import { describe, expect, it } from "vitest";
import { demandGaps, demandSegments } from "./demand";

const vehicles = [
  { id: "rav4", bodyType: "suv", drivetrain: "AWD" },
  { id: "x5", bodyType: "suv", drivetrain: "AWD" },
  { id: "crv", bodyType: "suv", drivetrain: "FWD" },
  { id: "tacoma", bodyType: "truck", drivetrain: "4WD" },
  { id: "camry", bodyType: "sedan", drivetrain: "FWD" },
];
const wantsAwdSuv = (id: string) => ({ customerId: id, bodyTypes: ["suv"], drivetrains: ["AWD"] });

describe("demandSegments", () => {
  it("counts customers and matching supply per segment", () => {
    const segments = demandSegments(
      [wantsAwdSuv("a"), wantsAwdSuv("b"), { customerId: "c", bodyTypes: ["truck"], drivetrains: ["4WD"] }, { customerId: "d", bodyTypes: ["sedan"], drivetrains: [] }],
      vehicles,
    );
    const awdSuv = segments.find((segment) => segment.key === "AWD:suv")!;
    expect(awdSuv.customerIds).toEqual(["a", "b"]);
    expect(awdSuv.vehicleIds).toEqual(["rav4", "x5"]);
    expect(awdSuv.label).toBe("AWD/4WD SUVs");
    // A 4x4 request is satisfied by 4WD supply and grouped with AWD demand.
    expect(segments.find((segment) => segment.key === "AWD:truck")!.vehicleIds).toEqual(["tacoma"]);
    expect(segments.find((segment) => segment.key === "any:sedan")!.vehicleIds).toEqual(["camry"]);
  });
});

describe("demandGaps", () => {
  it("flags segments with at least three customers per vehicle", () => {
    const profiles = ["a", "b", "c", "d", "e", "f"].map(wantsAwdSuv);
    const gaps = demandGaps(demandSegments([...profiles, { customerId: "z", bodyTypes: ["sedan"], drivetrains: [] }], vehicles));
    expect(gaps.map((gap) => gap.key)).toEqual(["AWD:suv"]);
  });

  it("does not flag small or well-supplied segments", () => {
    expect(demandGaps(demandSegments([wantsAwdSuv("a"), wantsAwdSuv("b")], vehicles))).toEqual([]);
    expect(demandGaps(demandSegments(["a", "b", "c", "d"].map(wantsAwdSuv), vehicles))).toEqual([]);
  });
});
