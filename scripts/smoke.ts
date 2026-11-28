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
  const body = await response.text();
  return { status: response.status, location: response.headers.get("location") ?? "", body };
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
