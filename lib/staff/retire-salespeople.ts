import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

type Db = SupabaseClient<Database>;

/** Long enough to mean "until someone lifts it". Supabase bans are reversible (`ban_duration: "none"`). */
const BAN_DURATION = "876000h";

export interface DealershipRetirement {
  dealershipId: string;
  dealershipName: string;
  managers: number;
  /** Records moved to the manager (all zero in a dry run, or when the dealership does not have exactly one manager). */
  moved: { customers: number; opportunities: number; tasks: number; notifications: number };
  /** Records left with their old owner and listed for a manager to decide. */
  flagged: number;
  /** In a dry run: what is currently owned by salespeople. */
  salespersonOwned: { customers: number; opportunities: number; openTasks: number };
  loginsDisabled: string[];
}

async function count(query: PromiseLike<{ count: number | null; error: { message: string } | null }>, label: string): Promise<number> {
  const { count: total, error } = await query;
  if (error) throw new Error(`Could not count ${label}: ${error.message}`);
  return total ?? 0;
}

/**
 * Moves salesperson-owned records to a manager, or flags them, for every
 * dealership, then disables each salesperson's sign-in. Nothing is deleted:
 * user rows stay (so conversation authors are kept) and the sign-in ban can be
 * lifted. Safe to run again. `db` must be the service-role client.
 */
export async function retireSalespeople(db: Db, options: { dryRun?: boolean } = {}): Promise<DealershipRetirement[]> {
  const [dealerships, staff] = await Promise.all([
    db.from("dealerships").select("id, name").order("name"),
    db.from("users").select("id, dealership_id, email, role"),
  ]);
  if (dealerships.error) throw new Error(`Could not load dealerships: ${dealerships.error.message}`);
  if (staff.error) throw new Error(`Could not load staff: ${staff.error.message}`);

  const report: DealershipRetirement[] = [];
  for (const dealership of dealerships.data) {
    const members = staff.data.filter((user) => user.dealership_id === dealership.id);
    const salespeople = members.filter((user) => user.role === "salesperson");
    const managers = members.filter((user) => user.role === "manager").length;
    const ids = salespeople.map((user) => user.id);
    const head = { count: "exact" as const, head: true };
    const owned = ids.length === 0
      ? { customers: 0, opportunities: 0, openTasks: 0 }
      : {
        customers: await count(db.from("customers").select("*", head).eq("dealership_id", dealership.id).in("assigned_user_id", ids), "customers"),
        opportunities: await count(db.from("opportunities").select("*", head).eq("dealership_id", dealership.id).in("assigned_user_id", ids), "opportunities"),
        openTasks: await count(db.from("tasks").select("*", head).eq("dealership_id", dealership.id).eq("status", "open").in("assigned_user_id", ids), "tasks"),
      };

    const entry: DealershipRetirement = {
      dealershipId: dealership.id, dealershipName: dealership.name, managers,
      moved: { customers: 0, opportunities: 0, tasks: 0, notifications: 0 }, flagged: 0,
      salespersonOwned: owned, loginsDisabled: [],
    };

    if (!options.dryRun) {
      const { data, error } = await db.rpc("reassign_salesperson_records", { target_dealership: dealership.id });
      if (error) throw new Error(`Could not reassign records for ${dealership.name}: ${error.message}`);
      const result = data as Record<string, number>;
      entry.moved = { customers: result.customers, opportunities: result.opportunities, tasks: result.tasks, notifications: result.notifications };
      entry.flagged = result.flagged;

      for (const salesperson of salespeople) {
        const banned = await db.auth.admin.updateUserById(salesperson.id, { ban_duration: BAN_DURATION });
        // A users row without a login (for example created by hand) has nothing to disable.
        if (banned.error && banned.error.status !== 404) throw new Error(`Could not disable ${salesperson.email}: ${banned.error.message}`);
        if (!banned.error) entry.loginsDisabled.push(salesperson.email);
      }
    }
    report.push(entry);
  }
  return report;
}
