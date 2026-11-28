import type { SeedOpportunity } from "./types";

/** Opportunities that exist before the matching engine runs, so the UI has real data from day one. */
export const seedOpportunities: SeedOpportunity[] = [
  { customer: "james", vehicle: "m340i", score: 93 },
  { customer: "priya", vehicle: "es350", score: 90 },
  { customer: "tunde", vehicle: "odyssey", score: 92, status: "contacted" },
  { customer: "tunde", vehicle: "sienna", score: 84 },
  { customer: "marcus", vehicle: "911", score: 91 },
  { customer: "greg", vehicle: "tacoma", score: 82 },
  { customer: "aisha", vehicle: "ioniq5", score: 89 },
  { customer: "olivia-bennett", vehicle: "rav4", score: 88 },
  { customer: "chloe-dubois", vehicle: "rav4", score: 90 },
  { customer: "sarah-oconnor", vehicle: "camry", score: 91 },
  { customer: "diego-fernandez", vehicle: "civic", score: 90 },
  { customer: "emma-lawson", vehicle: "c300", score: 92 },
  { customer: "thomas-reid", vehicle: "outback", score: 89, status: "interested" },
];
