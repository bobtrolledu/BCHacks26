/**
 * Checks the seeded database through the same access path the app uses:
 * a signed-in demo user with the anon key, so RLS applies.
 *
 * Run with: npm run verify:db
 */
import { loadEnvConfig } from "@next/env";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

loadEnvConfig(process.cwd());

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const password = process.env.DEMO_USER_PASSWORD!;

const failures: string[] = [];
function expect(label: string, condition: boolean, detail = "") {
  console.log(`${condition ? "PASS" : "FAIL"}  ${label}${detail ? `  (${detail})` : ""}`);
  if (!condition) failures.push(label);
}

async function signedIn(email: string) {
  const client = createClient<Database>(url, anonKey, { auth: { persistSession: false } });
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw new Error(`Sign-in failed for ${email}: ${error.message}`);
  return client;
}

async function count(client: ReturnType<typeof createClient<Database>>, table: keyof Database["public"]["Tables"]) {
  const { count: total, error } = await client.from(table).select("*", { count: "exact", head: true });
  if (error) throw new Error(`${table}: ${error.message}`);
  return total ?? 0;
}

async function main() {
  const anon = createClient<Database>(url, anonKey, { auth: { persistSession: false } });
  const anonCustomers = await anon.from("customers").select("id");
  expect("signed-out request sees no customers", (anonCustomers.data ?? []).length === 0);

  const manager = await signedIn("manager@deadstock.demo");
  const customers = await count(manager, "customers");
  const vehicles = await count(manager, "vehicles");
  const conversations = await count(manager, "conversations");
  const opportunities = await count(manager, "opportunities");
  expect("customers in range 30-50", customers >= 30 && customers <= 50, String(customers));
  expect("vehicles in range 40-100", vehicles >= 40 && vehicles <= 100, String(vehicles));
  expect("conversations in range 100-150", conversations >= 100 && conversations <= 150, String(conversations));
  expect("opportunities in range 10-15", opportunities >= 10 && opportunities <= 15, String(opportunities));
  expect("users visible to manager = 4", (await count(manager, "users")) === 4);

  const tenantLeak = await manager.from("customers").select("id").eq("last_name", "Tenant");
  expect("other dealership's customer is invisible", (tenantLeak.data ?? []).length === 0);

  const james = await manager.from("customers")
    .select("id, status, customer_profiles(summary, budget_max, preferred_makes, preferred_body_types, preferred_drivetrains, excluded_body_types, trade_in, purchase_timeline), conversations(id, occurred_at), customer_preferences(id, evidence_quote, conversation_id)")
    .eq("first_name", "James").eq("last_name", "Miller").single();
  if (james.error) throw new Error(`James: ${james.error.message}`);
  const profile = Array.isArray(james.data.customer_profiles) ? james.data.customer_profiles[0] : james.data.customer_profiles;
  expect("James has 4 conversations", james.data.conversations.length === 4);
  expect("James profile: budget 100000", profile?.budget_max === 100000);
  expect("James profile: BMW and Mercedes-Benz", ["BMW", "Mercedes-Benz"].every((make) => profile?.preferred_makes.includes(make)));
  expect("James profile: AWD sedan, no SUV",
    !!profile?.preferred_drivetrains.includes("AWD") && !!profile?.preferred_body_types.includes("sedan") && !!profile?.excluded_body_types.includes("suv"));
  expect("James profile: trade-in and timeline", profile?.trade_in === true && profile?.purchase_timeline === "3-6 months");
  expect("every James preference has a source conversation and quote",
    james.data.customer_preferences.every((pref) => pref.conversation_id && pref.evidence_quote));

  const priya = await manager.from("customer_profiles")
    .select("preferred_body_types, excluded_body_types, budget_max, conflicts, customers!inner(first_name)")
    .eq("customers.first_name", "Priya").single();
  expect("Priya (contradiction): convertible preferred, SUV excluded, latest budget",
    !!priya.data && priya.data.preferred_body_types.join() === "convertible" && priya.data.excluded_body_types.includes("suv") && priya.data.budget_max === 60000);
  expect("Priya: conflicts recorded", Array.isArray(priya.data?.conflicts) && priya.data.conflicts.length >= 2);

  const ben = await manager.from("customer_profiles")
    .select("preferred_makes, budget_max, purchase_intent, customers!inner(first_name, last_name)")
    .eq("customers.last_name", "Carter").single();
  expect("Ben (vague): no invented preferences, low intent",
    !!ben.data && ben.data.preferred_makes.length === 0 && ben.data.budget_max === null && ben.data.purchase_intent === "low");

  const jamesOpp = await manager.from("opportunities")
    .select("score, reasons, vehicles!inner(model), opportunity_evidence(excerpt)")
    .eq("customer_id", james.data.id).single();
  expect("James → AMG C-Class opportunity with evidence",
    jamesOpp.data?.vehicles.model === "C-Class" && (jamesOpp.data?.opportunity_evidence.length ?? 0) >= 3, `${jamesOpp.data?.reasons.length} reasons`);

  const firstConversation = james.data.conversations[0];
  const update = await manager.from("conversations").update({ content: "tampered" }).eq("id", firstConversation.id);
  expect("conversations cannot be edited", update.error !== null, update.error?.message ?? "no error");

  const salesperson = await signedIn("maya@deadstock.demo");
  const automationWrite = await salesperson.from("automations").update({ is_enabled: false }).neq("name", "").select();
  expect("salesperson cannot change automations", (automationWrite.data ?? []).length === 0);
  expect("automations exist (3)", (await count(manager, "automations")) === 3);

  const otherTenant = await signedIn("manager@northside.demo");
  const otherCustomers = await otherTenant.from("customers").select("last_name");
  expect("the other dealership sees only its own customer", otherCustomers.data?.length === 1 && otherCustomers.data[0].last_name === "Tenant");
  expect("the other dealership sees none of this dealership's conversations, vehicles or opportunities",
    (await count(otherTenant, "conversations")) === 1 && (await count(otherTenant, "vehicles")) === 1 && (await count(otherTenant, "opportunities")) === 0);
  const crossWrite = await otherTenant.from("customers").update({ first_name: "Hacked" }).eq("id", james.data.id).select("id");
  expect("the other dealership cannot modify this dealership's customers", (crossWrite.data ?? []).length === 0);

  if (failures.length > 0) {
    console.error(`\n${failures.length} check(s) failed.`);
    process.exit(1);
  }
  console.log("\nAll database checks passed.");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
