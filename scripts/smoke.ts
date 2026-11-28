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
    blocked.status === 307 || blocked.body.includes("NEXT_REDIRECT;replace;/customers"), `status ${blocked.status}`);
  expect("salesperson nav hides the admin section", !(await get("/customers", salesperson)).body.includes("Dealership Admin"));
  expect("manager nav shows the admin section", (await get("/customers", manager)).body.includes("Dealership Admin"));

  const home = await get("/", manager);
  expect("manager home redirects to /admin", home.status === 307 || home.body.includes("/admin"));
  expect("signed-in user is redirected away from /login", (await get("/login", manager)).status === 307);

  const unauthApi = await fetch(`${BASE_URL}/api/notifications`, { method: "PATCH" });
  expect("API rejects signed-out requests with 401", unauthApi.status === 401);

  await customerIntelligenceChecks(manager);
  await searchChecks(manager);
  await matchingChecks(manager, salesperson);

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
