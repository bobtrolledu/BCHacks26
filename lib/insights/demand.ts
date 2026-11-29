import { drivetrainSatisfies } from "@/lib/matching/normalize";

export interface DemandProfile {
  customerId: string;
  bodyTypes: string[];
  drivetrains: string[];
}

export interface SupplyVehicle {
  id: string;
  bodyType: string;
  drivetrain: string;
}

export interface DemandSegment {
  key: string;
  label: string;
  bodyType: string;
  drivetrain: string | null;
  customerIds: string[];
  vehicleIds: string[];
}

const bodyLabel = (bodyType: string) => (bodyType === "suv" ? "SUVs" : `${bodyType}s`);

/**
 * Groups what customers asked for into segments (for example "AWD SUVs") and
 * counts how many available vehicles satisfy each. Pure function.
 */
export function demandSegments(profiles: DemandProfile[], vehicles: SupplyVehicle[]): DemandSegment[] {
  const segments = new Map<string, DemandSegment>();

  for (const profile of profiles) {
    for (const bodyType of profile.bodyTypes) {
      // AWD and 4WD are one kind of demand.
      const allWheel = profile.drivetrains.some((value) => value === "AWD" || value === "4WD");
      const drivetrain = allWheel ? "AWD" : (profile.drivetrains[0] ?? null);
      const key = `${drivetrain ?? "any"}:${bodyType}`;
      if (!segments.has(key)) {
        segments.set(key, {
          key, bodyType, drivetrain,
          label: `${drivetrain ? `${drivetrain === "AWD" ? "AWD/4WD" : drivetrain} ` : ""}${bodyLabel(bodyType)}`,
          customerIds: [],
          vehicleIds: vehicles
            .filter((vehicle) => vehicle.bodyType === bodyType && (!drivetrain || drivetrainSatisfies(vehicle.drivetrain, drivetrain)))
            .map((vehicle) => vehicle.id),
        });
      }
      const segment = segments.get(key)!;
      if (!segment.customerIds.includes(profile.customerId)) segment.customerIds.push(profile.customerId);
    }
  }

  return [...segments.values()];
}

/**
 * Segments where demand clearly outstrips supply: at least `minCustomers`
 * interested customers and at least three customers per available vehicle.
 * Largest shortfall first.
 */
export function demandGaps(segments: DemandSegment[], minCustomers = 3): DemandSegment[] {
  return segments
    .filter((segment) => segment.customerIds.length >= minCustomers && segment.customerIds.length >= segment.vehicleIds.length * 3)
    .sort((a, b) => (b.customerIds.length - b.vehicleIds.length) - (a.customerIds.length - a.vehicleIds.length));
}
