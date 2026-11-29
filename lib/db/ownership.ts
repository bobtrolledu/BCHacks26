import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

type Db = SupabaseClient<Database>;

export interface OwnershipReview {
  id: string;
  recordType: "customer" | "opportunity" | "task";
  /** What the record is, in words a manager recognizes. */
  label: string;
  /** Customer page that the record belongs to. */
  customerId: string | null;
  previousOwner: string | null;
  reason: string;
}

/**
 * Records left without an owner when salespeople were retired, because the
 * dealership did not have exactly one manager to give them to. RLS limits
 * this to the signed-in manager's dealership.
 */
export async function listOpenOwnershipReviews(db: Db): Promise<OwnershipReview[]> {
  const { data: reviews, error } = await db.from("ownership_reviews")
    .select("id, record_type, record_id, reason, users:previous_owner_id(full_name)")
    .is("resolved_at", null).order("created_at");
  if (error) throw new Error(`Could not load records to assign: ${error.message}`);
  if (reviews.length === 0) return [];

  const idsOf = (type: string) => reviews.filter((review) => review.record_type === type).map((review) => review.record_id);
  const [customers, opportunities, tasks] = await Promise.all([
    db.from("customers").select("id, first_name, last_name").in("id", idsOf("customer")),
    db.from("opportunities").select("id, customer_id, customers(first_name, last_name), vehicles(year, make, model)").in("id", idsOf("opportunity")),
    db.from("tasks").select("id, customer_id, title").in("id", idsOf("task")),
  ]);
  for (const result of [customers, opportunities, tasks]) {
    if (result.error) throw new Error(`Could not load records to assign: ${result.error.message}`);
  }

  return reviews.map((review) => {
    const base = { id: review.id, recordType: review.record_type as OwnershipReview["recordType"], previousOwner: review.users?.full_name ?? null, reason: review.reason };
    if (review.record_type === "customer") {
      const customer = customers.data!.find((row) => row.id === review.record_id);
      return { ...base, label: customer ? `${customer.first_name} ${customer.last_name}` : "A customer that no longer exists", customerId: customer?.id ?? null };
    }
    if (review.record_type === "opportunity") {
      const opportunity = opportunities.data!.find((row) => row.id === review.record_id);
      return {
        ...base, customerId: opportunity?.customer_id ?? null,
        label: opportunity ? `Opportunity: ${opportunity.customers.first_name} ${opportunity.customers.last_name} and the ${opportunity.vehicles.year} ${opportunity.vehicles.make} ${opportunity.vehicles.model}` : "An opportunity that no longer exists",
      };
    }
    const task = tasks.data!.find((row) => row.id === review.record_id);
    return { ...base, label: task ? `Task: ${task.title}` : "A task that no longer exists", customerId: task?.customer_id ?? null };
  });
}

/** Managers of the signed-in manager's dealership, as owner choices. */
export async function listManagers(db: Db): Promise<{ id: string; fullName: string }[]> {
  const { data, error } = await db.from("users").select("id, full_name").eq("role", "manager").order("full_name");
  if (error) throw new Error(`Could not load managers: ${error.message}`);
  return data.map((user) => ({ id: user.id, fullName: user.full_name }));
}
