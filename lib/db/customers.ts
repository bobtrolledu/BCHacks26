import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { LEAD_STAGES } from "@/lib/leads";
import type { Database, Enums } from "@/types/database";

type Db = SupabaseClient<Database>;

export const CUSTOMER_PAGE_SIZE = 15;

/** Filters come from the URL, so every field tolerates junk by falling back to "not set". */
export const customerFiltersSchema = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  stage: z.enum(LEAD_STAGES).optional().catch(undefined),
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
  lead_status: Enums<"lead_status">;
  last_contacted_at: string | null;
  users: { full_name: string } | null;
  customer_profiles: { summary: string | null } | null;
}

/** Strips characters that have special meaning in a PostgREST `or` filter. */
function sanitizeSearch(value: string): string {
  return value.replace(/[%,()*\\]/g, " ").trim();
}

/** One page of customers matching the filters, most recently contacted first, with the total count. All filtering runs in Postgres. */
export async function listCustomers(db: Db, filters: CustomerFilters): Promise<{ rows: CustomerListRow[]; total: number }> {
  let query = db
    .from("customers")
    .select("id, first_name, last_name, email, phone, lead_status, last_contacted_at, users(full_name), customer_profiles(summary)", { count: "exact" });

  const search = filters.q ? sanitizeSearch(filters.q) : "";
  if (search) {
    const pattern = `%${search}%`;
    query = query.or(`first_name.ilike.${pattern},last_name.ilike.${pattern},email.ilike.${pattern},phone.ilike.${pattern}`);
  }
  if (filters.stage) query = query.eq("lead_status", filters.stage);
  if (filters.assigned) query = query.eq("assigned_user_id", filters.assigned);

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
