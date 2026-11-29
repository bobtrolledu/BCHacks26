/**
 * Runs the ten matching scenarios from docs/MATCHING_AND_MATCH_MAP_PLAN.md
 * against the real inventory and prints the top results, so matching changes
 * can be compared with a saved baseline. Scoring is pure (no AI); the one
 * misspelling scenario first runs its text through the database's fuzzy name
 * lookup, as the shop and portal do, so it needs the Supabase env vars.
 *
 * Run with: npm run compare:matching              (print, and compare with the baseline when one is saved)
 *           npm run compare:matching -- --save    (save the current results as docs/matching-baseline.json)
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { loadEnvConfig } from "@next/env";
import { customerFromSeed, customerFromWords, vehicleFromSeed } from "@/lib/matching/fixtures";
import { scorePair, type MatchCustomer } from "@/lib/matching/score";
import type { PortalPreferences } from "@/lib/portal/preferences-form";
import { designedCustomers } from "./seed/data/customers";
import { DEMO_DEALERSHIP } from "./seed/data/users";
import { vehicles as seedVehicles } from "./seed/data/vehicles";

const BASELINE = path.join(process.cwd(), "docs/matching-baseline.json");
const TOP = 5;

const vehicles = seedVehicles.map(vehicleFromSeed);
const vocabulary = { makes: [...new Set(vehicles.map((vehicle) => vehicle.make))], models: [...new Set(vehicles.map((vehicle) => vehicle.model))] };

const fromWords = (form: Partial<PortalPreferences>) => customerFromWords(form, vocabulary);

loadEnvConfig(process.cwd());
const MISSPELLED = "I'd love a Porshe or a Mclaran.";
/** The misspelled text as the shop reads it, after the database's fuzzy name lookup. */
async function resolvedMisspelling(): Promise<string> {
  const { createAdminClient } = await import("@/lib/supabase/admin");
  const { resolveTypedText } = await import("@/lib/matching/resolve-terms");
  return (await resolveTypedText(createAdminClient(), DEMO_DEALERSHIP.id, MISSPELLED, vocabulary)).text;
}
let misspelledAs = MISSPELLED;

const SCENARIOS: { key: string; title: string; customer: () => MatchCustomer }[] = [
  { key: "mclaren", title: "1. Requires a McLaren", customer: () => fromWords({ notes: "I'm looking for a McLaren, preferably something newer than 2020. I like sports cars and want something with a powerful engine. My budget is around $200,000." }) },
  { key: "bmw", title: "2. Asks for a BMW", customer: () => fromWords({ notes: "Looking for a BMW." }) },
  { key: "misspelled", title: "3. Misspelled brands", customer: () => fromWords({ notes: misspelledAs }) },
  { key: "model", title: "4. A specific model", customer: () => fromWords({ notes: "I want a Porsche 911 GT3." }) },
  { key: "strict-budget", title: "5. Strict budget", customer: () => fromWords({ notes: "A convertible. $60,000 is my hard limit." }) },
  { key: "flexible-budget", title: "6. Flexible budget", customer: () => fromWords({ notes: "A convertible, budget around $60,000 but I can stretch a bit." }) },
  { key: "experience", title: "7. Driving experience, no brand", customer: () => fromWords({ notes: "Something sporty and fun for summer weekends." }) },
  { key: "conflict", title: "8. Conflicting statements (Priya: SUV, then convertibles only)", customer: () => customerFromSeed(designedCustomers.find((seed) => seed.key === "priya")!) },
  { key: "none-eligible", title: "9. No eligible vehicle", customer: () => fromWords({ notes: "A minivan under $20,000." }) },
  { key: "incomplete", title: "10. Almost nothing stated", customer: () => fromWords({ notes: "Just browsing for now." }) },
];

type Result = Record<string, string[]>;

function run(): Result {
  const result: Result = {};
  for (const scenario of SCENARIOS) {
    const customer = scenario.customer();
    result[scenario.key] = vehicles
      .map((vehicle) => ({ vehicle, scored: scorePair(customer, vehicle, null) }))
      .filter((entry) => !entry.scored.excluded && entry.scored.score >= 50)
      .sort((a, b) => (b.scored.excluded ? 0 : b.scored.score) - (a.scored.excluded ? 0 : a.scored.score))
      .slice(0, TOP)
      .map((entry) => `${entry.vehicle.year} ${entry.vehicle.make} ${entry.vehicle.model} (${entry.scored.excluded ? "-" : entry.scored.score})`);
  }
  return result;
}

async function main() {
  misspelledAs = await resolvedMisspelling();
  const current = run();
  console.log(`Misspelled text read as: "${misspelledAs}"`);
  const baseline: Result | null = existsSync(BASELINE) ? JSON.parse(readFileSync(BASELINE, "utf8")) : null;
  for (const scenario of SCENARIOS) {
    console.log(`\n${scenario.title}`);
    if (baseline && !process.argv.includes("--save")) console.log(`  before: ${baseline[scenario.key]?.join(" | ") || "nothing"}`);
    console.log(`  ${baseline && !process.argv.includes("--save") ? "after: " : "now:   "} ${current[scenario.key].join(" | ") || "nothing"}`);
  }
  if (process.argv.includes("--save")) {
    writeFileSync(BASELINE, `${JSON.stringify(current, null, 2)}\n`);
    console.log(`\nSaved ${path.relative(process.cwd(), BASELINE)}.`);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
