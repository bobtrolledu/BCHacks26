/**
 * Grades the AI extraction against the hand-written ground truth in the seed
 * data. Run after `npm run seed` and `npm run process:all`.
 *
 * Structured categories (brand, body type, drivetrain, fuel, budget…) must
 * match exactly. Free-text categories (model, feature, use case) are matched
 * loosely and reported for information only.
 *
 * Run with: npm run eval:extraction
 */
import { loadEnvConfig } from "@next/env";
import { cleanText, normalizePreferenceValue, type PreferenceCategory } from "@/lib/matching/normalize";
import { backgroundCustomers } from "./seed/data/background";
import { designedCustomers } from "./seed/data/customers";
import { DEMO_DEALERSHIP } from "./seed/data/users";

loadEnvConfig(process.cwd());

const LOOSE = new Set<PreferenceCategory>(["model", "feature", "use_case", "transmission"]);
const STRICT_PRECISION_TARGET = 0.9;
const STRICT_RECALL_TARGET = 0.85;

interface Item { category: PreferenceCategory; polarity: string; value: string }

function looseMatch(a: string, b: string): boolean {
  if (a.includes(b) || b.includes(a)) return true;
  const tokensA = new Set(a.split(" "));
  const tokensB = b.split(" ");
  const shared = tokensB.filter((token) => tokensA.has(token)).length;
  return shared / Math.max(tokensA.size, tokensB.length) >= 0.5;
}

function matches(expected: Item, actual: Item): boolean {
  if (expected.category !== actual.category || expected.polarity !== actual.polarity) return false;
  return LOOSE.has(expected.category) ? looseMatch(expected.value, actual.value) : expected.value === actual.value;
}

async function main() {
  const { createAdminClient } = await import("@/lib/supabase/admin");
  const db = createAdminClient();

  const conversations = await db.from("conversations").select("id, content, customer_id").eq("dealership_id", DEMO_DEALERSHIP.id);
  const preferences = await db.from("customer_preferences")
    .select("conversation_id, category, polarity, value_text, value_number, normalized_value")
    .eq("dealership_id", DEMO_DEALERSHIP.id).eq("source", "ai");
  const extractions = await db.from("conversation_extractions")
    .select("conversation_id, purchase_intent, trade_in").eq("dealership_id", DEMO_DEALERSHIP.id).neq("model", "seed");
  if (conversations.error || preferences.error || extractions.error) throw new Error("Could not load data for evaluation.");
  if (extractions.data.length === 0) throw new Error("No AI extractions found. Run `npm run process:all` first.");

  const idByContent = new Map(conversations.data.map((row) => [row.content, row.id]));
  const actualByConversation = new Map<string, Item[]>();
  for (const row of preferences.data) {
    if (!row.conversation_id) continue;
    const value = row.value_number !== null ? String(row.value_number) : (row.normalized_value ?? cleanText(row.value_text ?? ""));
    const list = actualByConversation.get(row.conversation_id) ?? [];
    list.push({ category: row.category, polarity: row.polarity, value: LOOSE.has(row.category) ? cleanText(value) : value });
    actualByConversation.set(row.conversation_id, list);
  }
  const signalByConversation = new Map(extractions.data.map((row) => [row.conversation_id, row]));

  const stats = new Map<string, { expected: number; actual: number; matched: number }>();
  const stat = (category: string) => {
    if (!stats.has(category)) stats.set(category, { expected: 0, actual: 0, matched: 0 });
    return stats.get(category)!;
  };
  const misses: string[] = [];
  const extras: string[] = [];
  let inventedInEmpty = 0;
  let intentTotal = 0;
  let intentCorrect = 0;

  for (const customer of [...designedCustomers, ...backgroundCustomers]) {
    for (const conversation of customer.conversations) {
      if (conversation.direction === "outbound") continue;
      const id = idByContent.get(conversation.content);
      if (!id) throw new Error(`Seed conversation not found in database for ${customer.key}. Re-run the seed.`);

      const expected: Item[] = (conversation.preferences ?? []).map((pref) => ({
        category: pref.category,
        polarity: pref.polarity ?? "include",
        value: typeof pref.value === "number"
          ? String(pref.value)
          : LOOSE.has(pref.category) ? cleanText(pref.value) : (normalizePreferenceValue(pref.category, pref.value) ?? cleanText(pref.value)),
      }));
      const actual = [...(actualByConversation.get(id) ?? [])];
      if (expected.length === 0) inventedInEmpty += actual.length;

      for (const item of actual) stat(item.category).actual += 1;
      for (const item of expected) {
        stat(item.category).expected += 1;
        const index = actual.findIndex((candidate) => matches(item, candidate));
        if (index === -1) {
          misses.push(`${customer.key}: missed ${item.polarity} ${item.category}=${item.value}`);
        } else {
          stat(item.category).matched += 1;
          actual.splice(index, 1);
        }
      }
      for (const item of actual) extras.push(`${customer.key}: extra ${item.polarity} ${item.category}=${item.value}`);

      if (conversation.intent) {
        intentTotal += 1;
        if (signalByConversation.get(id)?.purchase_intent === conversation.intent) intentCorrect += 1;
      }
    }
  }

  console.log("Category              expected  found  matched  precision  recall");
  const totals = { strict: { expected: 0, actual: 0, matched: 0 }, loose: { expected: 0, actual: 0, matched: 0 } };
  for (const [category, value] of [...stats].sort()) {
    const bucket = LOOSE.has(category as PreferenceCategory) ? totals.loose : totals.strict;
    bucket.expected += value.expected; bucket.actual += value.actual; bucket.matched += value.matched;
    const precision = value.actual ? value.matched / value.actual : 1;
    const recall = value.expected ? value.matched / value.expected : 1;
    console.log(
      `${category.padEnd(22)}${String(value.expected).padStart(8)}${String(value.actual).padStart(7)}${String(value.matched).padStart(9)}${precision.toFixed(2).padStart(11)}${recall.toFixed(2).padStart(8)}`,
    );
  }

  const strictPrecision = totals.strict.actual ? totals.strict.matched / totals.strict.actual : 1;
  const strictRecall = totals.strict.expected ? totals.strict.matched / totals.strict.expected : 1;
  const loosePrecision = totals.loose.actual ? totals.loose.matched / totals.loose.actual : 1;
  const looseRecall = totals.loose.expected ? totals.loose.matched / totals.loose.expected : 1;
  console.log(`\nStructured categories: precision ${strictPrecision.toFixed(2)}, recall ${strictRecall.toFixed(2)}`);
  console.log(`Free-text categories:  precision ${loosePrecision.toFixed(2)}, recall ${looseRecall.toFixed(2)} (informational)`);
  console.log(`Purchase intent agreement: ${intentCorrect}/${intentTotal}`);
  console.log(`Preferences invented for conversations that state none: ${inventedInEmpty}`);

  const structuredMisses = misses.filter((line) => !/(model|feature|use_case|transmission)=/.test(line));
  const structuredExtras = extras.filter((line) => !/(model|feature|use_case|transmission)=/.test(line));
  if (structuredMisses.length) console.log(`\nStructured misses:\n  ${structuredMisses.join("\n  ")}`);
  if (structuredExtras.length) console.log(`\nStructured extras:\n  ${structuredExtras.join("\n  ")}`);

  const problems: string[] = [];
  if (strictPrecision < STRICT_PRECISION_TARGET) problems.push(`structured precision below ${STRICT_PRECISION_TARGET}`);
  if (strictRecall < STRICT_RECALL_TARGET) problems.push(`structured recall below ${STRICT_RECALL_TARGET}`);

  // Scenario checks on the resulting profiles.
  const profiles = await db.from("customer_profiles")
    .select("preferred_makes, preferred_body_types, preferred_drivetrains, excluded_body_types, budget_max, budget_flexible, customers!inner(first_name, last_name)")
    .eq("dealership_id", DEMO_DEALERSHIP.id);
  if (profiles.error) throw new Error(profiles.error.message);
  const profileOf = (first: string, last: string) =>
    profiles.data.find((row) => row.customers.first_name === first && row.customers.last_name === last);
  const scenario = (label: string, ok: boolean | undefined) => {
    console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
    if (!ok) problems.push(label);
  };
  console.log("");
  const james = profileOf("James", "Miller");
  scenario("S1 James: AWD sedan, BMW + Audi, $80,000, no SUV",
    james && james.preferred_drivetrains.includes("AWD") && james.preferred_body_types.includes("sedan") &&
    james.preferred_makes.includes("BMW") && james.preferred_makes.includes("Audi") && james.budget_max === 80000 &&
    james.excluded_body_types.includes("suv"));
  const priya = profileOf("Priya", "Shah");
  scenario("S2 Priya: latest statement wins (sedan only, SUV excluded, $52,000)",
    priya && priya.preferred_body_types.join() === "sedan" && priya.excluded_body_types.includes("suv") && priya.budget_max === 52000);
  const tunde = profileOf("Tunde", "Adeyemi");
  scenario("S3 Tunde: minivan wanted, SUV excluded",
    tunde && tunde.preferred_body_types.includes("minivan") && tunde.excluded_body_types.includes("suv"));
  scenario("S5 Greg flexible budget, Helen strict budget",
    profileOf("Greg", "Novak")?.budget_flexible === true && profileOf("Helen", "Brandt")?.budget_flexible === false);
  const ben = profileOf("Ben", "Carter");
  scenario("S10 Ben: nothing invented for a vague message",
    ben && ben.preferred_makes.length === 0 && ben.preferred_body_types.length === 0 && ben.budget_max === null);

  if (problems.length > 0) {
    console.error(`\nEvaluation failed: ${problems.join("; ")}`);
    process.exit(1);
  }
  console.log("\nExtraction evaluation passed.");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
