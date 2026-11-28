import type { SeedOpportunity } from "./types";

/** Pairs saved as opportunities at seed time. Scores and evidence come from the matching engine. */
export const seedOpportunities: SeedOpportunity[] = [
  { customer: "james", vehicle: "m340i" },
  { customer: "priya", vehicle: "es350" },
  { customer: "tunde", vehicle: "odyssey", status: "contacted" },
  { customer: "tunde", vehicle: "sienna" },
  { customer: "marcus", vehicle: "911" },
  { customer: "greg", vehicle: "tacoma" },
  { customer: "aisha", vehicle: "ioniq5" },
  { customer: "olivia-bennett", vehicle: "rav4" },
  { customer: "chloe-dubois", vehicle: "rav4" },
  { customer: "sarah-oconnor", vehicle: "camry" },
  { customer: "diego-fernandez", vehicle: "civic" },
  { customer: "emma-lawson", vehicle: "c300" },
  { customer: "thomas-reid", vehicle: "outback", status: "interested" },
];
