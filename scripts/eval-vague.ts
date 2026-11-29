/**
 * Checks how vague questions are read against the traits in stock. Each
 * phrase lists traits the reading must include (at least one from each group)
 * and traits it must not include. The reading comes from the AI model, so
 * this is run by hand rather than in `npm test`.
 *
 * Run with: npm run eval:vague
 */
import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

interface Case {
  phrase: string;
  /** Each inner list is a group: the reading must include at least one trait from it. */
  mustInclude: string[][];
  mustNotInclude: string[];
}

const CASES: Case[] = [
  { phrase: "track car", mustInclude: [["performance_trim", "twin_turbo", "supercharged", "manual"]], mustNotInclude: ["body_suv", "body_truck", "diesel", "automatic"] },
  { phrase: "a work truck", mustInclude: [["body_truck"]], mustNotInclude: ["body_convertible", "body_coupe"] },
  { phrase: "collector car", mustInclude: [["classic", "restored"]], mustNotInclude: ["modern", "high_mileage"] },
  { phrase: "an off-road rig", mustInclude: [["drive_4wd", "drive_awd", "off_road_package"]], mustNotInclude: ["body_convertible", "body_coupe", "body_sedan"] },
  { phrase: "a weekend cruiser with the top down", mustInclude: [["body_convertible"]], mustNotInclude: ["body_truck", "diesel"] },
  { phrase: "a daily driver that's cheap to run", mustInclude: [["price_under_50k", "regular_fuel", "hybrid", "electric", "four_cyl"]], mustNotInclude: ["price_over_500k", "v12"] },
];

async function main() {
  const { createClientForUser } = await import("@/lib/supabase/impersonate");
  const { interpretQuery } = await import("@/lib/search/hybrid");
  const { describeReading } = await import("@/lib/matching/traits");
  // A signed-in manager's client, so the catalogue is limited to their dealership by RLS.
  const db = await createClientForUser("manager@icarus.demo");

  let failures = 0;
  for (const test of CASES) {
    const { criteria, note } = await interpretQuery(db, test.phrase);
    const picked = new Set(criteria.reading.map((pick) => pick.trait));
    const missing = test.mustInclude.filter((group) => !group.some((trait) => picked.has(trait)));
    const wrong = test.mustNotInclude.filter((trait) => picked.has(trait));
    const passed = missing.length === 0 && wrong.length === 0 && criteria.parsedBy === "ai";
    if (!passed) failures += 1;
    console.log(`${passed ? "PASS" : "FAIL"}  "${test.phrase}" → ${describeReading(criteria.reading) || "(no reading)"}`);
    if (criteria.ungrounded.length) console.log(`      not recorded: ${criteria.ungrounded.join(", ")}`);
    if (missing.length) console.log(`      needs one of: ${missing.map((group) => group.join(" / ")).join("; ")}`);
    if (wrong.length) console.log(`      should not read as: ${wrong.join(", ")}`);
    if (note) console.log(`      ${note}`);
  }
  console.log(failures === 0 ? "\nAll vague readings passed." : `\n${failures} reading(s) failed.`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
