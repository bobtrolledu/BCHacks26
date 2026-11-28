import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database, Enums } from "@/types/database";

type Db = SupabaseClient<Database>;

export const CUSTOMER_PAGE_SIZE = 15;
const DAY_MS = 24 * 60 * 60 * 1000;

const BUDGET_RANGES = {
  under40: [0, 40_000],
  "40to60": [40_000, 60_000],
  "60to100": [60_000, 100_000],
  over100: [100_000, null],
} as const;

/** Filters come from the URL, so every field tolerates junk by falling back to "not set". */
export const customerFiltersSchema = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  status: z.enum(["active", "dormant", "purchased", "lost"]).optional().catch(undefined),
  intent: z.enum(["low", "medium", "high"]).optional().catch(undefined),
  budget: z.enum(["under40", "40to60", "60to100", "over100"]).optional().catch(undefined),
  contact: z.enum(["7", "30", "60plus"]).optional().catch(undefined),
  assigned: z.uuid().optional().catch(undefined),
  page: z.coerce.number().int().min(1).catch(1),
});
export type CustomerFilters = z.infer<typeof customerFiltersSchema>;

export interface CustomerListRow {
  id: string;
  first_name: string;
  last_name: string;
  email: string | null;
  phone: string | null;
  status: Enums<"customer_status">;
  last_contacted_at: string | null;
  users: { full_name: string } | null;
  customer_profiles: { purchase_intent: Enums<"intent_level"> | null; budget_max: number | null } | null;
  opportunities: { count: number }[];
}

/** Strips characters that have special meaning in a PostgREST `or` filter. */
function sanitizeSearch(value: string): string {
  return value.replace(/[%,()*\\]/g, " ").trim();
}

/** One page of customers matching the filters, with the total count. All filtering runs in Postgres. */
export async function listCustomers(db: Db, filters: CustomerFilters): Promise<{ rows: CustomerListRow[]; total: number }> {
  // An inner join is needed only when filtering on profile columns; otherwise customers without a profile still show.
  const profileJoin = filters.intent || filters.budget ? "customer_profiles!inner" : "customer_profiles";
  let query = db
    .from("customers")
    .select(
      `id, first_name, last_name, email, phone, status, last_contacted_at, users(full_name), ${profileJoin}(purchase_intent, budget_max), opportunities(count)`,
      { count: "exact" },
    );

  const search = filters.q ? sanitizeSearch(filters.q) : "";
  if (search) {
    const pattern = `%${search}%`;
    query = query.or(`first_name.ilike.${pattern},last_name.ilike.${pattern},email.ilike.${pattern},phone.ilike.${pattern}`);
  }
  if (filters.status) query = query.eq("status", filters.status);
  if (filters.assigned) query = query.eq("assigned_user_id", filters.assigned);
  if (filters.intent) query = query.eq("customer_profiles.purchase_intent", filters.intent);
  if (filters.budget) {
    const [min, max] = BUDGET_RANGES[filters.budget];
    query = query.gte("customer_profiles.budget_max", min);
    if (max !== null) query = query.lt("customer_profiles.budget_max", max);
  }
  if (filters.contact === "60plus") {
    query = query.lt("last_contacted_at", new Date(Date.now() - 60 * DAY_MS).toISOString());
  } else if (filters.contact) {
    query = query.gte("last_contacted_at", new Date(Date.now() - Number(filters.contact) * DAY_MS).toISOString());
  }

  const from = (filters.page - 1) * CUSTOMER_PAGE_SIZE;
  const { data, count, error } = await query
    .order("last_contacted_at", { ascending: false, nullsFirst: false })
    .order("id")
    .range(from, from + CUSTOMER_PAGE_SIZE - 1)
    .overrideTypes<CustomerListRow[], { merge: false }>();
  if (error) throw new Error(`Could not load customers: ${error.message}`);

  return { rows: data ?? [], total: count ?? 0 };
}

/** Salespeople for filter dropdowns and assignment. */
export async function listSalespeople(db: Db): Promise<{ id: string; full_name: string }[]> {
  const { data, error } = await db.from("users").select("id, full_name").order("full_name");
  if (error) throw new Error(`Could not load users: ${error.message}`);
  return data;
}

/** Everything the customer profile page shows, or null when the customer does not exist (or belongs to another dealership). */
export async function getCustomerDetail(db: Db, customerId: string) {
  const { data, error } = await db
    .from("customers")
    .select(
      `id, first_name, last_name, email, phone, status, lead_status, last_contacted_at, purchased_at, contact_consent, created_at,
       users(full_name),
       customer_profiles(*),
       conversations(id, type, direction, subject, content, occurred_at, source, users(full_name)),
       customer_preferences(id, category, polarity, value_text, value_number, normalized_value, confidence, evidence_quote, stated_at, source, is_active, conversation_id),
       tasks(id, title, description, due_at, status, users(full_name)),
       opportunities(id, score, status, reasons, vehicles(id, year, make, model, trim, price, mileage, body_type, drivetrain, status), opportunity_evidence(id, excerpt, conversation_id))`,
    )
    .eq("id", customerId)
    .order("occurred_at", { referencedTable: "conversations", ascending: false })
    .order("stated_at", { referencedTable: "customer_preferences", ascending: true })
    .order("score", { referencedTable: "opportunities", ascending: false })
    .maybeSingle();
  if (error) throw new Error(`Could not load customer: ${error.message}`);
  return data;
}

export type CustomerDetail = NonNullable<Awaited<ReturnType<typeof getCustomerDetail>>>;
