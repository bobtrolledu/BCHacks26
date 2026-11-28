import type { SeedOpportunity } from "./types";

/**
 * Pairs saved as opportunities at seed time. Scores and evidence come from the
 * matching engine. Vehicles are named by stock number (see vehicles.ts).
 */
export const seedOpportunities: SeedOpportunity[] = [
  { customer: "james", vehicle: "au-2400" }, // Mercedes-AMG C 63 S
  { customer: "priya", vehicle: "au-2374" }, // Porsche Boxster
  { customer: "tunde", vehicle: "au-2337", status: "contacted" }, // Ford F-350 Platinum
  { customer: "tunde", vehicle: "au-2322" }, // Ram 1500 TRX
  { customer: "marcus", vehicle: "au-2399" }, // Porsche 911 GT3
  { customer: "greg", vehicle: "au-2322" }, // Ram 1500 TRX
  { customer: "aisha", vehicle: "au-2432" }, // GMC Hummer EV
  { customer: "olivia-bennett", vehicle: "au-2414" }, // Mercedes-AMG C 43
  { customer: "chloe-dubois", vehicle: "au-2400" }, // Mercedes-AMG C 63 S
  { customer: "sarah-oconnor", vehicle: "aco-2499" }, // Chevrolet Corvette convertible
  { customer: "diego-fernandez", vehicle: "aco-2516" }, // Dodge Challenger R/T
  { customer: "emma-lawson", vehicle: "au-2400" }, // Mercedes-AMG C 63 S
  { customer: "thomas-reid", vehicle: "aco-2493", status: "interested" }, // Mercedes-AMG G 63
];
