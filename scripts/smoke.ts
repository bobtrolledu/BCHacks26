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

/** Customer directory, profile and follow-ups, checked against the seeded scenarios. */
async function customerIntelligenceChecks(cookie: string) {
  const list = await get("/customers", cookie);
  expect("directory lists customers from the database", list.body.includes("Showing 1–15 of 38"));

  const search = await get("/customers?q=miller", cookie);
  const jamesId = search.body.match(/\/customers\/([0-9a-f-]{36})/)?.[1];
  expect("search by name finds James Miller", search.body.includes("James Miller") && !search.body.includes("Priya Shah") && !!jamesId);
  expect("stage filter narrows the list", (await get("/customers?stage=converted", cookie)).body.includes("Showing 1–1 of 1"));
  expect("stage and search combine", (await get("/customers?stage=new&q=miller", cookie)).body.includes("No customers match"));
  expect("junk filter values are ignored", (await get("/customers?stage=bogus&page=abc", cookie)).status === 200);
  expect("list shows what each customer is looking for and their stage", list.body.includes("Looking for") && list.body.includes("Lead stage for"));

  const profile = await get(`/customers/${jamesId}`, cookie);
  expect("profile shows the right customer", profile.body.includes("James Miller") && profile.body.includes("maya") === false);
  expect("profile shows the AMG C-Class recommendation", profile.body.includes("C-Class") && profile.body.includes("AMG C 63"));
  expect("profile shows evidence from the original email", profile.body.includes("a sporty AWD sedan"));
  const firstEmail = profile.body.indexOf("No matching inventory for James Miller");
  const oldestEmail = profile.body.indexOf("Do you have anything like that coming in?");
  expect("conversations are newest first", firstEmail > -1 && oldestEmail > firstEmail);
  expect("unknown customer id gives a 404 page", (await get("/customers/00000000-0000-4000-8000-00000000dead", cookie)).body.includes("Page not found"));
  expect("malformed customer id gives a 404 page", (await get("/customers/not-a-uuid", cookie)).body.includes("Page not found"));

  const matches = await get("/customers/matches", cookie);
  expect("follow-ups page lists open opportunities", matches.body.includes("C-Class") && matches.body.includes("Showing 1–13 of 13"));
  expect("follow-ups can be filtered by status", (await get("/customers/matches?status=contacted", cookie)).body.includes("Showing 1–1 of 1"));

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

  const demo = await search("Find customers who wanted an AWD performance sedan under $100,000 but never purchased");
  console.log(`      (question interpreted by: ${demo.criteria.parsedBy})`);
  const names = demo.results.map((result) => result.name);
  expect("demo search finds James Miller", names.includes("James Miller"), names.slice(0, 5).join(", "));
  expect("demo search ranks James Miller first", names[0] === "James Miller", names[0]);
  expect("demo search shows evidence from his email",
    !!demo.results.find((result) => result.name === "James Miller")?.evidence.some((item) => item.quote.includes("AWD sedan")));
  expect("demo search excludes SUV-only and over-budget customers", !names.includes("Thomas Reid") && !names.includes("Grace Morales"));

  const reworded = await search("who asked about all-wheel-drive sedans with a budget below 100k and hasn't bought yet?");
  expect("reworded question still finds James Miller", reworded.results.some((result) => result.name === "James Miller"));

  const porsche = (await search("Find customers interested in Porsche 911s who never purchased")).results.map((result) => result.name);
  expect("Porsche 911 search finds both enthusiasts", porsche.includes("Marcus Lindqvist") && porsche.includes("Henry Clarke"), porsche.join(", "));

  const sedans = (await search("Find customers who were looking for AWD sedans")).results.map((result) => result.name);
  expect("AWD sedan search finds the demand-gap customers", sedans.length >= 8 && sedans.includes("Olivia Bennett"), `${sedans.length} found`);
  expect("AWD sedan search leaves out truck and SUV buyers", !sedans.includes("Tunde Adeyemi") && !sedans.includes("Thomas Reid"));

  const suvs = (await search("Find customers who were looking for SUVs")).results.map((result) => result.name);
  expect("SUV search respects 'no SUVs'", !suvs.includes("James Miller") && !suvs.includes("Tunde Adeyemi") && !suvs.includes("Priya Shah"), suvs.join(", "));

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
  expect("live matcher: James Miller's best match is an AMG C-Class, 80+", james[0]?.vehicle.label.includes("C-Class") && james[0].result.score >= 80, `${james[0]?.result.score}`);
  expect("live matcher: James is never matched to an SUV", james.every((match) => match.vehicle.bodyType !== "suv"));
  expect("live matcher: purchased and vague customers are absent",
    !all.some((match) => ["Laura Kim", "Ben Carter", "Nora Fitzgerald"].includes(match.customer.name)));
  expect("live matcher: every match cites conversation evidence",
    all.every((match) => match.result.reasons.length > 0 && match.result.reasons.every((reason) => reason.excerpt)));
  expect("live matcher: strict-budget Helen is not offered the Ram 1500 TRX",
    !all.some((match) => match.customer.name === "Helen Brandt" && match.vehicle.label.includes("Ram 1500")));

  // James's saved opportunity is for the C 63; his other C-Class match has none.
  const c63 = all.find((match) => match.customer.name === "James Miller" && match.opportunity)!.vehicle.id;
  const buyers = await run({ vehicleId: c63 });
  expect("potential buyers for the AMG C 63 include James with his saved opportunity",
    !!buyers.find((match) => match.customer.name === "James Miller")?.opportunity);

  const again = await send("/api/opportunities", "POST", manager, { customerId: james[0].customer.id, vehicleId: c63 });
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
  const [dormant, uncontacted, aging] = await Promise.all([
    admin.from("customers").select("*", head).eq("dealership_id", demo).eq("lead_status", "dormant"),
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
  expect("insights page: demand gap is computed for AWD sedans", /\d+ customers are looking for AWD\/4WD sedans, but only \d+ (is|are) in stock/.test(insightsPage.body));
  expect("insights page: aging-inventory insight names real customers", insightsPage.body.includes("Customers matching aging inventory") && insightsPage.body.includes("Thomas Reid"));
  expect("insights page shows the two trend charts",
    insightsPage.body.includes("What customers want against what is in stock") && insightsPage.body.includes("How long stock has been on the lot"));

  type Insight = { result: { count: number; summary: string; suggestedAction: string; customers: { name: string; bestMatch: { label: string } | null }[]; vehicles: { label: string }[]; evidence: { quote: string }[] } };
  const ask = async (query: string) => (await send("/api/insights/query", "POST", manager, { query })).json as unknown as Insight;

  const porsche = await ask("Find customers interested in Porsche 911s who never purchased");
  expect("insight: Porsche 911 question returns structured customers, vehicles, evidence and an action",
    porsche.result.customers.some((customer) => customer.name === "Marcus Lindqvist" && customer.bestMatch?.label.includes("911")) &&
    porsche.result.vehicles.length > 0 && porsche.result.evidence.length > 0 && porsche.result.suggestedAction.length > 10);
  const sedans = await ask("Find customers who were looking for AWD sedans");
  expect("insight: AWD sedan question counts the demand-gap customers", sedans.result.count >= 8, `${sedans.result.count}`);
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
  expect("saved insight can be re-run", Number((await send(`/api/insights/${saved.json?.id}/run`, "POST", manager)).json?.count) >= 2);
  expect("saved insight schedule can change", (await send(`/api/insights/${saved.json?.id}`, "PATCH", manager, { frequency: "daily" })).status === 200);
  expect("saved insight can be deleted", (await send(`/api/insights/${saved.json?.id}`, "DELETE", manager)).status === 200);
}

/** The public shop page: anyone can get recommendations from the live inventory; saving needs an account. */
async function shopChecks(manager: string) {
  type Shop = { vehicles: { title: string; bodyType: string; price: number; score: number | null; reasons: string[]; imageUrl: string | null; dealershipName: string }[]; usedSemantic: boolean };
  const search = async (body: unknown) => await send("/api/marketplace/search", "POST", "", body);

  const page = await get("/shop");
  expect("signed-out visitor can open the shop page", page.status === 200 && page.body.includes("What are you looking for?"));
  expect("shop page offers an account instead of anonymous saving", page.body.includes("Create account") && !page.body.includes("No account or sign-in required"));

  const sedan = await search({ needs: "A sporty AWD sedan with real performance. I like Mercedes and BMW.", maxPrice: 100000, bodyType: "sedan", drivetrain: "AWD" });
  const sedans = (sedan.json as unknown as Shop).vehicles;
  expect("shop recommends real inventory for a described need", sedan.status === 200 && sedans.length > 0 && sedans[0].title.includes("C-Class"), sedans[0]?.title);
  expect("shop results respect the stated type and budget", sedans.every((vehicle) => vehicle.bodyType === "sedan" && vehicle.price <= 110000));
  expect("shop results carry a score, reasons, a photo and the dealership",
    sedans[0].score !== null && sedans[0].reasons.some((reason) => reason.startsWith("You asked")) && sedans.some((vehicle) => vehicle.imageUrl)
      && sedans[0].dealershipName === "Cascade Auto Group");

  const words = (await search({ needs: "Something fun for summer, a Porsche Boxster convertible under $60k would be ideal.", maxPrice: null, bodyType: null, drivetrain: null })).json as unknown as Shop;
  expect("shop reads brand, model, type and budget from plain words",
    words.vehicles[0]?.title.includes("Boxster") && words.vehicles.every((vehicle) => vehicle.bodyType === "convertible"), words.vehicles[0]?.title);

  expect("too-short description is rejected", (await search({ needs: "car", maxPrice: null, bodyType: null, drivetrain: null })).status === 400);
  expect("unknown body style is rejected", (await search({ needs: "A nice family vehicle please", maxPrice: null, bodyType: "spaceship", drivetrain: null })).status === 400);
  expect("saving preferences without an account is refused",
    (await send("/api/portal/preferences", "POST", "", { bodyTypes: ["sedan"], makes: [], fuelTypes: [], budgetMax: null, needsAwd: false, timeline: null, tradeIn: false, notes: "" })).status === 401);
  expect("signed-in staff are sent away from the shop page", (await get("/shop", manager)).status === 307);

  let limited = false;
  for (let attempt = 0; attempt < 14 && !limited; attempt += 1) {
    limited = (await search({ needs: "Any reasonable convertible", maxPrice: null, bodyType: null, drivetrain: null })).status === 429;
  }
  expect("public search is rate limited", limited);
}

/** The customer portal: what a signed-in customer can see and do, and what they cannot reach. */
async function portalChecks(manager: string) {
  const { createClient } = await import("@supabase/supabase-js");
  const admin = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const demo = "00000000-0000-4000-8000-000000000001";
  const customer = await sessionCookie("james@deadstock.demo");
  const james = (await admin.from("customers").select("id").eq("dealership_id", demo).eq("last_name", "Miller").single()).data!;

  expect("signed-out visitor can open the sign-up page", (await get("/signup")).body.includes("Create account"));
  const home = await get("/portal", customer);
  expect("customer sees vehicles that fit them", home.status === 200 && home.body.includes("C-Class") && home.body.includes("You asked"));
  expect("customer is never shown an SUV they ruled out", !home.body.includes("Range Rover") && !home.body.includes("G-Class"));
  expect("customer can browse all vehicles", /Showing 1–12 of \d+/.test((await get("/portal/vehicles", customer)).body));
  const sedansOnly = (await get("/portal/vehicles?body=sedan", customer)).body;
  expect("vehicle filters work", sedansOnly.includes("C-Class") && !sedansOnly.includes("Corvette") && !sedansOnly.includes("G-Class"));
  expect("preferences form loads", (await get("/portal/preferences", customer)).body.includes("What kind of vehicle?"));

  for (const path of ["/customers", "/admin", "/customers/matches", "/"]) {
    const response = await get(path, customer);
    expect(`customer is kept out of ${path}`, response.status === 307 && response.location.endsWith("/portal"), `status ${response.status}`);
  }
  expect("staff are kept out of the portal", (await get("/portal", manager)).status === 307);
  expect("customer cannot call staff APIs", (await send("/api/search", "POST", customer, { query: "AWD sedans" })).status === 401);
  expect("customer cannot read another customer's profile data", (await send("/api/matching/run", "POST", customer, {})).status === 401);
  expect("staff cannot call portal APIs", (await send("/api/portal/interest", "POST", manager, { vehicleId: james.id })).status === 401);

  const blank = { bodyTypes: [], makes: [], fuelTypes: [], budgetMax: null, needsAwd: false, timeline: null, tradeIn: false, notes: "" };
  expect("empty preferences are rejected", (await send("/api/portal/preferences", "POST", customer, blank)).status === 400);
  const wanted = { ...blank, bodyTypes: ["sedan"], makes: ["Mercedes-Benz"], budgetMax: 100000, needsAwd: true, timeline: "this_month", notes: "Ideally a C-Class with a hybrid drivetrain." };
  expect("customer can save what they want", (await send("/api/portal/preferences", "POST", customer, wanted)).status === 200);
  expect("saving again replaces the earlier answers", (await send("/api/portal/preferences", "POST", customer, { ...wanted, budgetMax: 110000 })).status === 200);
  const portalPreferences = await admin.from("customer_preferences").select("category, value_number, conversations!inner(subject)")
    .eq("customer_id", james.id).eq("conversations.subject", "Customer portal: what I am looking for");
  expect("portal answers are stored once, with the latest budget and what the free text names",
    portalPreferences.data?.length === 6 && portalPreferences.data.some((row) => row.category === "budget_max" && row.value_number === 110000)
      && portalPreferences.data.some((row) => row.category === "model") && portalPreferences.data.some((row) => row.category === "fuel_type"),
    `${portalPreferences.data?.length} rows`);
  const profile = await admin.from("customer_profiles").select("purchase_intent, budget_max").eq("customer_id", james.id).single();
  expect("the customer's profile reflects their portal answers", profile.data?.purchase_intent === "high" && profile.data.budget_max === 110000);
  expect("staff see the portal message in the conversation history",
    (await get(`/customers/${james.id}`, manager)).body.includes("Customer portal: what I am looking for"));

  const c63 = (await admin.from("vehicles").select("id").eq("dealership_id", demo).eq("stock_number", "AU-2400").single()).data!;
  const first = await send("/api/portal/interest", "POST", customer, { vehicleId: c63.id });
  expect("customer can ask to be contacted about a vehicle", first.status === 200 && first.json?.alreadyRequested === false);
  const second = await send("/api/portal/interest", "POST", customer, { vehicleId: c63.id });
  expect("asking twice does not duplicate the request", second.status === 200 && second.json?.alreadyRequested === true);
  const tasks = await admin.from("tasks").select("title, is_priority").eq("customer_id", james.id).like("dedupe_key", "portal-interest:%");
  expect("the request becomes one priority task for staff", tasks.data?.length === 1 && tasks.data[0].is_priority && tasks.data[0].title.includes("C-Class"));
  const opportunity = await admin.from("opportunities").select("status").eq("customer_id", james.id).eq("vehicle_id", c63.id).single();
  expect("the opportunity is marked interested", opportunity.data?.status === "interested");
  expect("the portal shows the request as received", (await get("/portal", customer)).body.includes("We&#x27;ll be in touch"));

  const foreign = (await admin.from("vehicles").select("id").neq("dealership_id", demo).limit(1).single()).data!;
  expect("a vehicle from another dealership cannot be requested", (await send("/api/portal/interest", "POST", customer, { vehicleId: foreign.id })).status === 404);
}

/** Lead stages and the three automations: they run, log, stay idempotent and respect the on/off switch. */
async function automationChecks(manager: string, salesperson: string) {
  const { createClient } = await import("@supabase/supabase-js");
  const admin = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const demo = "00000000-0000-4000-8000-000000000001";
  type Outcome = { status: string; itemsCreated: number };
  const runNow = async (id: string) => (await send(`/api/automations/${id}/run`, "POST", manager)).json as unknown as Outcome;

  const ben = await admin.from("customers").select("id").eq("dealership_id", demo).eq("last_name", "Carter").single();
  expect("salesperson can move a lead to Converted", (await send(`/api/customers/${ben.data!.id}/lead-status`, "PATCH", salesperson, { leadStatus: "converted" })).status === 200);
  const converted = await admin.from("customers").select("status, purchased_at").eq("id", ben.data!.id).single();
  expect("a converted lead becomes a purchased customer", converted.data?.status === "purchased" && converted.data.purchased_at !== null);
  expect("invalid lead stage is rejected", (await send(`/api/customers/${ben.data!.id}/lead-status`, "PATCH", manager, { leadStatus: "maybe" })).status === 400);

  const automations = await admin.from("automations").select("id, template").eq("dealership_id", demo);
  const idOf = (template: string) => automations.data!.find((row) => row.template === template)!.id;
  expect("automations page lists the three templates",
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
    stock_number: stock, year: 2023, make: "Mercedes-Benz", model: "C-Class", trim: "AMG C 43", body_type: "sedan", drivetrain: "AWD",
    fuel_type: "gas", mileage: 5000, price: 76000,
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

const CUSTOMER_ROUTES = ["/customers", "/customers/search", "/customers/matches"];
const ADMIN_ROUTES = ["/admin", "/admin/insights", "/admin/inventory", "/admin/automations"];

async function main() {
  const signedOut = await get("/customers");
  expect("signed-out visitor is redirected to /login", signedOut.status === 307 && signedOut.location.endsWith("/login"));
  expect("login page renders", (await get("/login")).body.includes("Sign in as dealership staff or as a customer"));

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
    blocked.status === 307 && blocked.location.endsWith("/customers/matches"), `status ${blocked.status}`);
  expect("salesperson nav hides manager pages", !(await get("/customers", salesperson)).body.includes('href="/admin/inventory"'));
  expect("manager nav shows manager pages", (await get("/customers", manager)).body.includes('href="/admin/inventory"'));
  const salespersonHome = await get("/", salesperson);
  expect("salesperson home redirects to follow-ups", salespersonHome.status === 307 && salespersonHome.location.endsWith("/customers/matches"));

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
  await portalChecks(manager);
  await shopChecks(manager);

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
