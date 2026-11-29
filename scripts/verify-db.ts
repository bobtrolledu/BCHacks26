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

/**
 * Manager-only staff: former salespeople cannot sign in or read anything, their
 * records moved to the manager (one-manager dealership) or were listed for a
 * manager to assign (two-manager dealership), and history kept its authors.
 */
async function ownershipChecks() {
  const admin = createClient<Database>(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const demo = "00000000-0000-4000-8000-000000000001";
  const northside = "00000000-0000-4000-8000-000000000002";

  const former = createClient<Database>(url, anonKey, { auth: { persistSession: false } });
  const refused = await former.auth.signInWithPassword({ email: "maya@icarus.demo", password });
  expect("a former salesperson cannot sign in", refused.error !== null, refused.error?.code ?? "signed in");

  // A salesperson who still holds a session: RLS must show them nothing. Made here, removed at the end.
  const email = `rls-check-${Date.now()}@icarus.demo`;
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error) throw new Error(`create test salesperson: ${created.error.message}`);
  try {
    const inserted = await admin.from("users").insert({ id: created.data.user.id, dealership_id: demo, full_name: "RLS Check", email, role: "salesperson" });
    if (inserted.error) throw new Error(`insert test salesperson: ${inserted.error.message}`);
    const session = await signedIn(email);
    expect("a salesperson session sees no customers, vehicles or users",
      (await count(session, "customers")) === 0 && (await count(session, "vehicles")) === 0 && (await count(session, "users")) === 0);
    const write = await session.from("customers").update({ first_name: "Hacked" }).eq("dealership_id", demo).select("id");
    expect("a salesperson session cannot change customers", (write.data ?? []).length === 0);
  } finally {
    await admin.auth.admin.deleteUser(created.data.user.id);
  }

  const salespeople = await admin.from("users").select("id, dealership_id").eq("role", "salesperson");
  const demoSales = (salespeople.data ?? []).filter((row) => row.dealership_id === demo).map((row) => row.id);
  const owned = async (table: "customers" | "opportunities" | "tasks") => {
    let query = admin.from(table).select("*", { count: "exact", head: true }).eq("dealership_id", demo).in("assigned_user_id", demoSales);
    if (table === "tasks") query = query.eq("status", "open");
    return (await query).count ?? -1;
  };
  expect("one-manager dealership: no customer, opportunity or open task is still owned by a salesperson",
    (await owned("customers")) === 0 && (await owned("opportunities")) === 0 && (await owned("tasks")) === 0);
  const unowned = await admin.from("customers").select("id, dealership_id").eq("dealership_id", demo).is("assigned_user_id", null);
  expect("one-manager dealership: every seeded customer has an owner", (unowned.data ?? []).length === 0);

  const authored = await admin.from("conversations").select("*", { count: "exact", head: true }).eq("dealership_id", demo).in("user_id", demoSales);
  expect("conversation authors are unchanged", (authored.count ?? 0) > 0, `${authored.count} written by former salespeople`);

  const needsOwner = await admin.from("customers").select("id, assigned_user_id, users(role)").eq("dealership_id", northside).eq("last_name", "Owner").single();
  const review = await admin.from("ownership_reviews").select("id, reason").eq("record_id", needsOwner.data?.id ?? "").is("resolved_at", null);
  expect("two-manager dealership: the former salesperson's customer is listed for a manager, not reassigned",
    needsOwner.data?.users?.role === "salesperson" && review.data?.length === 1 && review.data[0].reason === "Several managers could own this");

  const again = await Promise.all([demo, northside].map((id) => admin.rpc("reassign_salesperson_records", { target_dealership: id })));
  const results = again.map((result) => result.data as Record<string, number>);
  expect("running the reassignment again changes nothing",
    results.every((result) => result.customers + result.opportunities + result.tasks + result.notifications + result.flagged === 0), JSON.stringify(results));
}

async function main() {
  const anon = createClient<Database>(url, anonKey, { auth: { persistSession: false } });
  const anonCustomers = await anon.from("customers").select("id");
  expect("signed-out request sees no customers", (anonCustomers.data ?? []).length === 0);

  const manager = await signedIn("manager@icarus.demo");
  const customers = await count(manager, "customers");
  const vehicles = await count(manager, "vehicles");
  const conversations = await count(manager, "conversations");
  const opportunities = await count(manager, "opportunities");
  expect("customers in range 40-60", customers >= 40 && customers <= 60, String(customers));
  expect("vehicles in range 40-100", vehicles >= 40 && vehicles <= 100, String(vehicles));
  expect("conversations in range 100-180", conversations >= 100 && conversations <= 180, String(conversations));
  expect("opportunities in range 10-15", opportunities >= 10 && opportunities <= 15, String(opportunities));
  expect("users visible to manager = 4", (await count(manager, "users")) === 4);

  const tenantLeak = await manager.from("customers").select("id").eq("last_name", "Tenant");
  expect("other dealership's customer is invisible", (tenantLeak.data ?? []).length === 0);

  const james = await manager.from("customers")
    .select("id, dealership_id, status, customer_profiles(summary, budget_max, preferred_makes, preferred_body_types, preferred_drivetrains, excluded_body_types, trade_in, purchase_timeline), conversations(id, occurred_at), customer_preferences(id, evidence_quote, conversation_id)")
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

  expect("automations exist (3)", (await count(manager, "automations")) === 3);

  await ownershipChecks();

  const otherTenant = await signedIn("manager@northside.demo");
  const otherCustomers = await otherTenant.from("customers").select("last_name");
  expect("the other dealership sees only its own customers",
    otherCustomers.data?.length === 2 && otherCustomers.data.every((row) => ["Tenant", "Owner"].includes(row.last_name)));
  expect("the other dealership sees none of this dealership's conversations, vehicles or opportunities",
    (await count(otherTenant, "conversations")) === 1 && (await count(otherTenant, "vehicles")) === 1 && (await count(otherTenant, "opportunities")) === 0);
  const crossWrite = await otherTenant.from("customers").update({ first_name: "Hacked" }).eq("id", james.data.id).select("id");
  expect("the other dealership cannot modify this dealership's customers", (crossWrite.data ?? []).length === 0);

  // Match events (the New matches feed) and each manager's "last seen" marker stay inside their dealership.
  const someVehicle = await manager.from("vehicles").select("id").limit(1).single();
  const probe = await manager.from("match_events").insert({
    dealership_id: james.data.dealership_id, customer_id: james.data.id, vehicle_id: someVehicle.data!.id, trigger: "preferences_updated", score: 70,
  }).select("id").single();
  expect("a manager can record a match event for their dealership", !probe.error, probe.error?.message);
  expect("the other dealership sees none of this dealership's match events", (await count(otherTenant, "match_events")) === 0);
  const crossEvent = await otherTenant.from("match_events").insert({
    dealership_id: james.data.dealership_id, customer_id: james.data.id, vehicle_id: someVehicle.data!.id, trigger: "customer_signed_up", score: 90,
  });
  expect("the other dealership cannot add match events to this dealership", !!crossEvent.error);
  if (probe.data) await manager.from("match_events").delete().eq("id", probe.data.id);
  const managerUser = (await manager.auth.getUser()).data.user!;
  await manager.from("match_feed_reads").upsert({ user_id: managerUser.id, dealership_id: james.data.dealership_id, seen_at: new Date().toISOString() });
  expect("another dealership cannot read a manager's last-seen marker", (await count(otherTenant, "match_feed_reads")) === 0);
  await manager.from("match_feed_reads").delete().eq("user_id", managerUser.id);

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
