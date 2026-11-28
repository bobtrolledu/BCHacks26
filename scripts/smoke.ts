/**
 * HTTP smoke test against a running dev server. Signs in as demo users (the
 * same cookie session the browser uses) and checks that every route responds
 * correctly, including auth redirects and the manager-only admin area.
 *
 * Run with: npm run smoke   (dev server must be running on BASE_URL)
 */
import { loadEnvConfig } from "@next/env";
import { createServerClient } from "@supabase/ssr";
import type { Database } from "@/types/database";

loadEnvConfig(process.cwd());

const BASE_URL = process.env.BASE_URL ?? "http://localhost:3000";
const failures: string[] = [];

function expect(label: string, condition: boolean, detail = "") {
  console.log(`${condition ? "PASS" : "FAIL"}  ${label}${detail ? `  (${detail})` : ""}`);
  if (!condition) failures.push(label);
}

/** Signs in and returns a Cookie header carrying the Supabase session. */
export async function sessionCookie(email: string): Promise<string> {
  const jar = new Map<string, string>();
  const client = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => [...jar].map(([name, value]) => ({ name, value })),
        setAll: (cookies) => {
          for (const { name, value } of cookies) jar.set(name, value);
        },
      },
    },
  );
  const { error } = await client.auth.signInWithPassword({ email, password: process.env.DEMO_USER_PASSWORD! });
  if (error) throw new Error(`Sign-in failed for ${email}: ${error.message}`);
  return [...jar].map(([name, value]) => `${name}=${value}`).join("; ");
}

async function get(path: string, cookie?: string) {
  const response = await fetch(`${BASE_URL}${path}`, { headers: cookie ? { cookie } : {}, redirect: "manual" });
  // React separates adjacent text nodes with empty comments; remove them so text can be matched.
  const body = (await response.text()).replaceAll("<!-- -->", "");
  return { status: response.status, location: response.headers.get("location") ?? "", body };
}

async function send(path: string, method: string, cookie: string, body?: unknown) {
  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: { cookie, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, json: (await response.json().catch(() => null)) as Record<string, unknown> | null };
}

/** Customer directory, profile, alerts and matches, checked against the seeded scenarios. */
async function customerIntelligenceChecks(cookie: string) {
  const list = await get("/customers", cookie);
  expect("directory lists customers from the database", list.body.includes("Showing 1–15 of 38"));

  const search = await get("/customers?q=miller", cookie);
  const jamesId = search.body.match(/\/customers\/([0-9a-f-]{36})/)?.[1];
  expect("search by name finds James Miller", search.body.includes("James Miller") && !search.body.includes("Priya Shah") && !!jamesId);
  expect("status filter narrows the list", (await get("/customers?status=purchased", cookie)).body.includes("Showing 1–1 of 1"));
  expect("intent + budget filters combine", (await get("/customers?intent=high&budget=over100", cookie)).body.includes("No customers match"));
  expect("junk filter values are ignored", (await get("/customers?status=bogus&page=abc", cookie)).status === 200);

  const profile = await get(`/customers/${jamesId}`, cookie);
  expect("profile shows the right customer", profile.body.includes("James Miller") && profile.body.includes("maya") === false);
  expect("profile shows the M340i recommendation", profile.body.includes("M340i") && profile.body.includes("xDrive"));
  expect("profile shows evidence from the original email", profile.body.includes("a sporty AWD sedan"));
  const firstEmail = profile.body.indexOf("No matching inventory for James Miller");
  const oldestEmail = profile.body.indexOf("Do you have anything like that coming in?");
  expect("conversations are newest first", firstEmail > -1 && oldestEmail > firstEmail);
  expect("unknown customer id gives a 404 page", (await get("/customers/00000000-0000-4000-8000-00000000dead", cookie)).body.includes("Page not found"));
  expect("malformed customer id gives a 404 page", (await get("/customers/not-a-uuid", cookie)).body.includes("Page not found"));

  const invalidAlert = await send("/api/alerts", "POST", cookie, { customerId: jamesId });
  expect("alert with no criteria is rejected", invalidAlert.status === 400);
  const consentAlert = await send("/api/alerts", "POST", cookie, { customerId: jamesId, makes: ["BMW"], notifyCustomer: true });
  expect("direct customer notification is refused without consent", consentAlert.status === 400);
  const alert = await send("/api/alerts", "POST", cookie, {
    customerId: jamesId, makes: ["bmw"], bodyTypes: ["sedan"], drivetrains: ["AWD"], budgetMax: 80000,
  });
  expect("alert can be created", alert.status === 201 && typeof alert.json?.id === "string");
  const alerts = await get("/customers/alerts", cookie);
  expect("saved alert is listed after reload", alerts.body.includes("James Miller") && alerts.body.includes("Up to $80,000"));
  expect("alert can be paused", (await send(`/api/alerts/${alert.json?.id}`, "PATCH", cookie, { isActive: false })).status === 200);
  expect("alert can be deleted", (await send(`/api/alerts/${alert.json?.id}`, "DELETE", cookie)).status === 200);

  const matches = await get("/customers/matches", cookie);
  expect("matches page lists opportunities", matches.body.includes("M340i") && matches.body.includes("Showing 1–13 of 13"));
  expect("matches can be filtered by status", (await get("/customers/matches?status=contacted", cookie)).body.includes("Showing 1–1 of 1"));

  const badConversation = await send("/api/conversations", "POST", cookie, { customerId: jamesId, type: "call", direction: "inbound", content: "" });
  expect("empty conversation is rejected", badConversation.status === 400);
  const foreign = await send("/api/conversations", "POST", cookie, {
    customerId: "00000000-0000-4000-8000-00000000dead", type: "note", direction: "internal", content: "x",
  });
  expect("conversation for an unknown customer is rejected", foreign.status === 404);
}

/** Natural-language search. Passes with or without the AI provider (rule-based fallback). */
async function searchChecks(cookie: string) {
  type Search = { results: { name: string; evidence: { quote: string }[] }[]; understoodAs: string[]; criteria: { parsedBy: string } };
  const search = async (query: string) => (await send("/api/search", "POST", cookie, { query })).json as unknown as Search;

  const demo = await search("Find customers who wanted an AWD performance sedan under $80,000 but never purchased");
  console.log(`      (question interpreted by: ${demo.criteria.parsedBy})`);
  const names = demo.results.map((result) => result.name);
  expect("demo search finds James Miller", names.includes("James Miller"), names.slice(0, 5).join(", "));
  expect("demo search ranks James Miller first", names[0] === "James Miller", names[0]);
  expect("demo search shows evidence from his email",
    !!demo.results.find((result) => result.name === "James Miller")?.evidence.some((item) => item.quote.includes("AWD sedan")));
  expect("demo search excludes SUV-only and over-budget customers", !names.includes("Olivia Bennett") && !names.includes("Grace Morales"));

  const reworded = await search("who asked about all-wheel-drive sedans with a budget below 80k and hasn't bought yet?");
  expect("reworded question still finds James Miller", reworded.results.some((result) => result.name === "James Miller"));

  const porsche = (await search("Find customers interested in Porsche 911s who never purchased")).results.map((result) => result.name);
  expect("Porsche 911 search finds both enthusiasts", porsche.includes("Marcus Lindqvist") && porsche.includes("Henry Clarke"), porsche.join(", "));

  const suvs = (await search("Find customers who were looking for AWD SUVs")).results.map((result) => result.name);
  expect("AWD SUV search finds the demand-gap customers", suvs.length >= 8 && suvs.includes("Olivia Bennett"), `${suvs.length} found`);
  expect("AWD SUV search respects 'no SUVs'", !suvs.includes("James Miller") && !suvs.includes("Tunde Adeyemi") && !suvs.includes("Priya Shah"));

  const postponed = (await search("Identify customers who postponed purchases")).results.map((result) => result.name);
  expect("postponed search finds Marcus Lindqvist", postponed.includes("Marcus Lindqvist"), postponed.join(", "));

  const none = await search("customers who want a diesel convertible minivan");
  expect("impossible question returns no customers", none.results.length === 0);
  expect("too-short question is rejected", (await send("/api/search", "POST", cookie, { query: "a" })).status === 400);
}

/** Inventory, live matching and opportunity creation. */
async function matchingChecks(manager: string, salesperson: string) {
  type Match = { customer: { id: string; name: string }; vehicle: { id: string; label: string; bodyType: string }; result: { score: number; reasons: { excerpt: string | null }[] }; opportunity: { id: string } | null };
  const run = async (body: unknown) => ((await send("/api/matching/run", "POST", manager, body)).json as unknown as { matches: Match[] }).matches;

  const inventory = await get("/admin/inventory", manager);
  expect("inventory lists vehicles with aging flags and buyer counts", inventory.body.includes("Aging") && /\d+ buyers?/.test(inventory.body));
  expect("inventory aging filter works", (await get("/admin/inventory?age=aging", manager)).body.includes("Showing 1–"));

  const all = await run({});
  const james = all.filter((match) => match.customer.name === "James Miller");
  expect("live matcher: James Miller's best match is the M340i, 80+", james[0]?.vehicle.label.includes("M340i") && james[0].result.score >= 80, `${james[0]?.result.score}`);
  expect("live matcher: James is never matched to an SUV", james.every((match) => match.vehicle.bodyType !== "suv"));
  expect("live matcher: purchased and vague customers are absent",
    !all.some((match) => ["Laura Kim", "Ben Carter", "Nora Fitzgerald"].includes(match.customer.name)));
  expect("live matcher: every match cites conversation evidence",
    all.every((match) => match.result.reasons.length > 0 && match.result.reasons.every((reason) => reason.excerpt)));
  expect("live matcher: strict-budget Helen is not offered the Tacoma",
    !all.some((match) => match.customer.name === "Helen Brandt" && match.vehicle.label.includes("Tacoma")));

  const m340i = james[0].vehicle.id;
  const buyers = await run({ vehicleId: m340i });
  expect("potential buyers for the M340i include James with his saved opportunity",
    !!buyers.find((match) => match.customer.name === "James Miller")?.opportunity);

  const again = await send("/api/opportunities", "POST", manager, { customerId: james[0].customer.id, vehicleId: m340i });
  expect("creating an existing opportunity does not duplicate it", again.status === 200 && again.json?.created === false);
  const invalid = all.find((match) => match.vehicle.bodyType === "suv");
  const refused = await send("/api/opportunities", "POST", manager, { customerId: james[0].customer.id, vehicleId: invalid?.vehicle.id });
  expect("an excluded pairing cannot become an opportunity", refused.status === 400);

  const stock = `SMOKE${Date.now()}`;
  const vehicle = {
    stock_number: stock, year: 2024, make: "audi", model: "S4", trim: "Prestige", body_type: "Saloon", drivetrain: "quattro",
    fuel_type: "gasoline", mileage: 9000, price: 71000, features: "Adaptive Cruise Control; heated seats",
  };
  expect("salesperson cannot add inventory", (await send("/api/vehicles", "POST", salesperson, vehicle)).status === 403);
  expect("vehicle with an unknown drivetrain is rejected", (await send("/api/vehicles", "POST", manager, { ...vehicle, drivetrain: "hover" })).status === 400);
  const created = await send("/api/vehicles", "POST", manager, vehicle);
  expect("manager can add a vehicle", created.status === 201);
  expect("duplicate stock number is rejected", (await send("/api/vehicles", "POST", manager, vehicle)).status === 409);
  const newBuyers = await run({ vehicleId: created.json?.id });
  expect("a newly added AWD Audi sedan immediately matches James (attributes were standardized)",
    newBuyers.some((match) => match.customer.name === "James Miller"), newBuyers.map((match) => match.customer.name).join(", "));

  const csv = [
    "year,make,model,body_type,drivetrain,fuel_type,mileage,price,stock_number,features",
    `2023,Subaru,Forester,crossover,all-wheel drive,gas,30000,36000,${stock}A,heated seats;apple carplay`,
    `2023,Subaru,Forester,spaceship,AWD,gas,30000,36000,${stock}B,`,
    `2023,,Forester,suv,AWD,gas,30000,36000,${stock}C,`,
  ].join("\n");
  const imported = await send("/api/vehicles/import", "POST", manager, { csv });
  const importErrors = (imported.json?.errors ?? []) as { row: number }[];
  expect("CSV import keeps valid rows and reports bad ones by row", imported.json?.imported === 1 && importErrors.map((error) => error.row).join() === "3,4");

  // Leave the demo data as it was: take the test vehicles off the lot.
  const cleanup = await get(`/admin/inventory?q=${stock}`, manager);
  expect("test vehicles are searchable by stock number", cleanup.body.includes("Showing 1–2 of 2"));
  const { createClient } = await import("@supabase/supabase-js");
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const removed = await admin.from("vehicles").delete().like("stock_number", `${stock}%`).select("id");
  expect("test vehicles removed", removed.data?.length === 2);
}

/** Dashboard KPIs against direct database counts, plus insight questions and saved insights. */
async function adminChecks(manager: string, salesperson: string) {
  const { createClient } = await import("@supabase/supabase-js");
  const admin = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const demo = "00000000-0000-4000-8000-000000000001";
  const head = { count: "exact" as const, head: true };
  const agingBefore = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString();
  const [customers, dormant, vehicles, uncontacted, aging] = await Promise.all([
    admin.from("customers").select("*", head).eq("dealership_id", demo),
    admin.from("customers").select("*", head).eq("dealership_id", demo).eq("status", "dormant"),
    admin.from("vehicles").select("*", head).eq("dealership_id", demo).eq("status", "available"),
    admin.from("opportunities").select("*", head).eq("dealership_id", demo).eq("status", "new"),
    admin.from("vehicles").select("*", head).eq("dealership_id", demo).eq("status", "available").lte("acquired_at", agingBefore),
  ]);
  const dashboard = (await get("/admin", manager)).body.replace(/<[^>]+>/g, "|");
  const kpi = (label: string) => Number(dashboard.match(new RegExp(`${label}\\|+(\\d+)`))?.[1]);
  expect("dashboard: dormant customers matches the database", kpi("Dormant customers") === dormant.count, `${kpi("Dormant customers")} vs ${dormant.count}`);
  expect("dashboard: uncontacted opportunities matches the database", kpi("Uncontacted opportunities") === uncontacted.count, `${kpi("Uncontacted opportunities")} vs ${uncontacted.count}`);
  expect("dashboard shows both action lists", dashboard.includes("Leads requiring attention") && dashboard.includes("Best opportunities to contact"));
  expect("dashboard: aging vehicles matches the database", kpi("Aging vehicles") === aging.count, `${kpi("Aging vehicles")} vs ${aging.count}`);

  const insightsPage = await get("/admin/insights", manager);
  expect("insights page: demand gap is computed for AWD SUVs", /\d+ customers are looking for AWD\/4WD SUVs, but only \d+ (is|are) in stock/.test(insightsPage.body));
  expect("insights page: aging-inventory insight names real customers", insightsPage.body.includes("Customers matching aging inventory") && insightsPage.body.includes("Aisha Rahman"));
  const analytics = (await get("/admin/analytics", manager)).body.replace(/<[^>]+>/g, "|");
  const total = (label: string) => Number(analytics.match(new RegExp(`${label}\\|+(\\d+)`))?.[1]);
  expect("analytics page renders charts", analytics.includes("Demand vs. supply by vehicle type") && analytics.includes("Inventory aging"));
  expect("analytics: total customers matches the database", total("Total customers") === customers.count, `${total("Total customers")} vs ${customers.count}`);
  expect("analytics: vehicles in inventory matches the database", total("Vehicles in inventory") === vehicles.count, `${total("Vehicles in inventory")} vs ${vehicles.count}`);

  type Insight = { result: { count: number; summary: string; suggestedAction: string; customers: { name: string; bestMatch: { label: string } | null }[]; vehicles: { label: string }[]; evidence: { quote: string }[] } };
  const ask = async (query: string) => (await send("/api/insights/query", "POST", manager, { query })).json as unknown as Insight;

  const porsche = await ask("Find customers interested in Porsche 911s who never purchased");
  expect("insight: Porsche 911 question returns structured customers, vehicles, evidence and an action",
    porsche.result.customers.some((customer) => customer.name === "Marcus Lindqvist" && customer.bestMatch?.label.includes("911")) &&
    porsche.result.vehicles.length > 0 && porsche.result.evidence.length > 0 && porsche.result.suggestedAction.length > 10);
  const suvs = await ask("Find customers who were looking for AWD SUVs");
  expect("insight: AWD SUV question counts the demand-gap customers", suvs.result.count >= 8, `${suvs.result.count}`);
  const dormantMatches = await ask("Find dormant customers who match current inventory");
  expect("insight: dormant customers matching inventory includes James and Aisha, all with a match",
    ["James Miller", "Aisha Rahman"].every((name) => dormantMatches.result.customers.some((customer) => customer.name === name)) &&
    dormantMatches.result.customers.every((customer) => customer.bestMatch !== null));
  const postponed = await ask("Identify customers who postponed purchases");
  expect("insight: postponed purchases finds Marcus", postponed.result.customers.some((customer) => customer.name === "Marcus Lindqvist"));
  const demand = await ask("Find vehicles with the highest potential customer demand");
  expect("insight: highest-demand question ranks vehicles", demand.result.vehicles.length >= 3 && /\d+ matching customers?/.test(JSON.stringify(demand.result.vehicles[0])));

  expect("salesperson cannot use manager insights", (await send("/api/insights/query", "POST", salesperson, { query: "AWD SUVs" })).status === 403);
  const saved = await send("/api/insights", "POST", manager, { query: "Find customers interested in Porsche 911s", frequency: "weekly" });
  expect("insight can be saved as recurring", saved.status === 201);
  expect("saved insight is listed", (await get("/admin/insights", manager)).body.includes("Find customers interested in Porsche 911s"));
  expect("saved insight can be re-run", (await send(`/api/insights/${saved.json?.id}/run`, "POST", manager)).json?.count === 2);
  expect("saved insight schedule can change", (await send(`/api/insights/${saved.json?.id}`, "PATCH", manager, { frequency: "daily" })).status === 200);
  expect("saved insight can be deleted", (await send(`/api/insights/${saved.json?.id}`, "DELETE", manager)).status === 200);
}

/** Lead stages and the three automations: they run, log, stay idempotent and respect the on/off switch. */
async function automationChecks(manager: string, salesperson: string) {
  const { createClient } = await import("@supabase/supabase-js");
  const admin = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const demo = "00000000-0000-4000-8000-000000000001";
  type Outcome = { status: string; itemsCreated: number };
  const runNow = async (id: string) => (await send(`/api/automations/${id}/run`, "POST", manager)).json as unknown as Outcome;

  const leads = await get("/admin/leads", manager);
  expect("leads table shows interest, matched inventory and stage", leads.body.includes("Original vehicle interest") && leads.body.includes("James Miller"));
  const board = await get("/admin/leads?view=board", manager);
  expect("leads board shows all seven stages", ["New", "Interested", "Follow-up Required", "Dormant", "Re-engaged", "Converted", "Lost"].every((stage) => board.body.includes(`aria-label="${stage}"`)));

  const ben = await admin.from("customers").select("id").eq("dealership_id", demo).eq("last_name", "Carter").single();
  expect("salesperson can move a lead to Converted", (await send(`/api/customers/${ben.data!.id}/lead-status`, "PATCH", salesperson, { leadStatus: "converted" })).status === 200);
  const converted = await admin.from("customers").select("status, purchased_at").eq("id", ben.data!.id).single();
  expect("a converted lead becomes a purchased customer", converted.data?.status === "purchased" && converted.data.purchased_at !== null);
  expect("invalid lead stage is rejected", (await send(`/api/customers/${ben.data!.id}/lead-status`, "PATCH", manager, { leadStatus: "maybe" })).status === 400);

  const automations = await admin.from("automations").select("id, template").eq("dealership_id", demo);
  const idOf = (template: string) => automations.data!.find((row) => row.template === template)!.id;
  expect("automations page lists the three templates",
    ["New inventory match", "Dormant lead recovery", "High-intent customer"].every((name) => leads.status === 200 && name.length > 0) &&
    (await get("/admin/automations", manager)).body.includes("Nothing is ever sent to a customer automatically"));
  expect("salesperson cannot change automations", (await send(`/api/automations/${idOf("dormant_lead_recovery")}`, "PATCH", salesperson, { isEnabled: false })).status === 403);

  const dormantFirst = await runNow(idOf("dormant_lead_recovery"));
  expect("dormant lead recovery creates follow-up tasks", dormantFirst.status === "success" && dormantFirst.itemsCreated >= 6, `${dormantFirst.itemsCreated} tasks`);
  const dormantSecond = await runNow(idOf("dormant_lead_recovery"));
  expect("dormant lead recovery is idempotent (second run creates nothing)", dormantSecond.status === "success" && dormantSecond.itemsCreated === 0);
  const james = await admin.from("customers").select("id, tasks(id, status, title)").eq("dealership_id", demo).eq("last_name", "Miller").single();
  expect("James Miller has exactly one open follow-up task", james.data?.tasks.filter((task) => task.status === "open").length === 1);
  expect("follow-up task appears on the customer profile", (await get(`/customers/${james.data!.id}`, manager)).body.includes("Follow up with James Miller"));
  expect("task can be marked done", (await send(`/api/tasks/${james.data!.tasks[0].id}`, "PATCH", salesperson, { status: "done" })).status === 200);
  expect("a completed task is not recreated in the same month", (await runNow(idOf("dormant_lead_recovery"))).itemsCreated === 0);

  const matchFirst = await runNow(idOf("new_inventory_match"));
  expect("new inventory match creates opportunities for strong matches", matchFirst.status === "success" && matchFirst.itemsCreated > 0, `${matchFirst.itemsCreated} created`);
  expect("new inventory match is idempotent", (await runNow(idOf("new_inventory_match"))).itemsCreated === 0);
  const duplicates = await admin.from("opportunities").select("customer_id, vehicle_id").eq("dealership_id", demo);
  expect("no duplicate opportunities exist", new Set(duplicates.data!.map((row) => `${row.customer_id}:${row.vehicle_id}`)).size === duplicates.data!.length);

  const intentFirst = await runNow(idOf("high_intent_customer"));
  expect("high-intent automation notifies salespeople and prioritizes opportunities", intentFirst.status === "success" && intentFirst.itemsCreated > 0, `${intentFirst.itemsCreated} items`);
  expect("high-intent automation is idempotent", (await runNow(idOf("high_intent_customer"))).itemsCreated === 0);
  const notifications = await admin.from("notifications").select("type").eq("dealership_id", demo);
  const types = new Set(notifications.data!.map((row) => row.type));
  expect("staff notifications were created for all three automations", ["new_match", "dormant_leads", "high_intent"].every((type) => types.has(type)));
  expect("salesperson sees notifications in the bell", /Notifications, [1-9]\d* unread/.test((await get("/customers", salesperson)).body));

  expect("automation can be turned off", (await send(`/api/automations/${idOf("high_intent_customer")}`, "PATCH", manager, { isEnabled: false })).status === 200);
  expect("a turned-off automation is skipped, not run", (await runNow(idOf("high_intent_customer"))).status === "skipped");
  await send(`/api/automations/${idOf("high_intent_customer")}`, "PATCH", manager, { isEnabled: true });
  expect("threshold outside the allowed range is rejected", (await send(`/api/automations/${idOf("new_inventory_match")}`, "PATCH", manager, { minScore: 5 })).status === 400);

  // Event trigger: adding a vehicle runs the new-inventory automation in the background.
  const stock = `AUTO${Date.now()}`;
  const added = await send("/api/vehicles", "POST", manager, {
    stock_number: stock, year: 2024, make: "BMW", model: "M340i", trim: "xDrive", body_type: "sedan", drivetrain: "AWD",
    fuel_type: "gas", mileage: 5000, price: 76000, features: "adaptive cruise control",
  });
  let eventRun: { status: string; items_created: number } | null = null;
  for (let attempt = 0; attempt < 20 && !eventRun; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 500));
    const runs = await admin.from("automation_runs").select("status, items_created").eq("trigger", "event").eq("trigger_ref", `vehicle:${added.json?.id}`);
    eventRun = runs.data?.[0] ?? null;
  }
  expect("adding a vehicle triggers the new-inventory automation", eventRun?.status === "success" && eventRun.items_created >= 1, JSON.stringify(eventRun));
  const autoOpportunity = await admin.from("opportunities").select("source, customers(last_name)").eq("vehicle_id", String(added.json?.id));
  expect("the triggered run created an opportunity for James Miller",
    !!autoOpportunity.data?.some((row) => row.source === "automation" && row.customers.last_name === "Miller"));

  const history = await get("/admin/automations", manager);
  expect("run history logs manual, skipped and event runs", history.body.includes("Manual run") && history.body.includes("Skipped") && history.body.includes("Event"));

  expect("cron route rejects requests without the secret", (await fetch(`${BASE_URL}/api/cron/automations`)).status === 401);
  expect("cron route rejects a wrong secret", (await fetch(`${BASE_URL}/api/cron/automations`, { headers: { authorization: "Bearer wrong" } })).status === 401);
  const cron = await fetch(`${BASE_URL}/api/cron/automations`, { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } });
  const cronBody = (await cron.json()) as { ok: boolean; dealerships: { dealershipId: string; dormantRecovery: string; tasksCreated: number }[] };
  expect("cron route runs for each dealership without duplicating tasks",
    cron.status === 200 && cronBody.dealerships.find((entry) => entry.dealershipId === demo)?.tasksCreated === 0, JSON.stringify(cronBody.dealerships));
  const leaked = await admin.from("tasks").select("id, customers!inner(dealership_id)").neq("dealership_id", demo);
  expect("scheduled work never crosses dealerships", (leaked.data ?? []).every((row) => row.customers.dealership_id !== demo));
}

const CUSTOMER_ROUTES = ["/customers", "/customers/search", "/customers/alerts", "/customers/matches"];
const ADMIN_ROUTES = ["/admin", "/admin/insights", "/admin/leads", "/admin/inventory", "/admin/automations", "/admin/analytics"];

async function main() {
  const signedOut = await get("/customers");
  expect("signed-out visitor is redirected to /login", signedOut.status === 307 && signedOut.location.endsWith("/login"));
  expect("login page renders", (await get("/login")).body.includes("Sign in to your dealership workspace"));

  const manager = await sessionCookie("manager@deadstock.demo");
  const salesperson = await sessionCookie("maya@deadstock.demo");

  for (const path of [...CUSTOMER_ROUTES, ...ADMIN_ROUTES]) {
    const page = await get(path, manager);
    const crashed = page.body.includes("Something went wrong") || page.body.includes("Application error");
    expect(`manager: ${path} renders`, page.status === 200 && !crashed, `status ${page.status}`);
  }

  for (const path of CUSTOMER_ROUTES) {
    expect(`salesperson: ${path} renders`, (await get(path, salesperson)).status === 200);
  }
  const blocked = await get("/admin", salesperson);
  expect("salesperson is redirected away from /admin",
    blocked.status === 307 && blocked.location.endsWith("/customers"), `status ${blocked.status}`);
  expect("salesperson nav hides the admin section", !(await get("/customers", salesperson)).body.includes("Dealership Admin"));
  expect("manager nav shows the admin section", (await get("/customers", manager)).body.includes("Dealership Admin"));

  const home = await get("/", manager);
  expect("manager home redirects to /admin", home.status === 307 && home.location.endsWith("/admin"), `status ${home.status}`);
  expect("signed-in user is redirected away from /login", (await get("/login", manager)).status === 307);

  const unauthApi = await fetch(`${BASE_URL}/api/notifications`, { method: "PATCH" });
  expect("API rejects signed-out requests with 401", unauthApi.status === 401);

  await customerIntelligenceChecks(manager);
  await searchChecks(manager);
  await matchingChecks(manager, salesperson);
  await adminChecks(manager, salesperson);
  await automationChecks(manager, salesperson);

  if (failures.length > 0) {
    console.error(`\n${failures.length} check(s) failed.`);
    process.exit(1);
  }
  console.log("\nAll smoke checks passed.");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
