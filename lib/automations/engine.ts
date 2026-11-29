import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { saveStrongMatches } from "@/lib/matching/run";
import { MATCH_THRESHOLDS } from "@/lib/matching/weights";
import type { Database, Enums } from "@/types/database";

type Db = SupabaseClient<Database>;
type Template = Enums<"automation_template">;

const DAY_MS = 24 * 60 * 60 * 1000;
const UNIQUE_VIOLATION = "23505";

export interface AutomationTrigger {
  type: Enums<"automation_trigger">;
  /** What caused the run, for the log (for example a vehicle or customer id). */
  ref?: string;
  /** Limit a new-inventory run to these vehicles. Omit to check all inventory. */
  vehicleIds?: string[];
  /** Limit a high-intent run to these customers. Omit to check all customers. */
  customerIds?: string[];
}

export interface AutomationOutcome {
  status: Enums<"run_status">;
  itemsCreated: number;
  details: Record<string, string | number>;
}

interface Context {
  db: Db;
  dealershipId: string;
  config: Record<string, unknown>;
  trigger: AutomationTrigger;
}

function numberSetting(config: Record<string, unknown>, key: string, fallback: number): number {
  const value = config[key];
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

/**
 * Creates an in-app notification for a staff member. The dedupe key makes it
 * idempotent: a repeat with the same key is ignored. Returns true if created.
 * Notifications go to staff only; nothing is ever sent to a customer.
 */
async function notify(
  context: Context,
  notification: { userId: string; type: string; title: string; body: string; link: string; dedupeKey: string },
): Promise<boolean> {
  const { error } = await context.db.from("notifications").insert({
    dealership_id: context.dealershipId, user_id: notification.userId, type: notification.type, title: notification.title,
    body: notification.body, link: notification.link, dedupe_key: notification.dedupeKey,
  });
  if (!error) return true;
  if (error.code === UNIQUE_VIOLATION) return false;
  throw new Error(`Could not create notification: ${error.message}`);
}

/** New inventory match: strong matches for new vehicles become opportunities, and the salesperson is told. */
async function newInventoryMatch(context: Context): Promise<AutomationOutcome> {
  const minScore = numberSetting(context.config, "minScore", MATCH_THRESHOLDS.strong);
  const scopes = context.trigger.vehicleIds?.length ? context.trigger.vehicleIds.map((vehicleId) => ({ vehicleId })) : [{}];

  let opportunities = 0;
  let notifications = 0;
  let alreadyExisting = 0;
  for (const scope of scopes) {
    const result = await saveStrongMatches(context.db, context.dealershipId, scope, "automation", minScore);
    alreadyExisting += result.alreadyExisting;
    for (const match of result.created) {
      opportunities += 1;
      if (!match.customer.assignedUserId) continue;
      const created = await notify(context, {
        userId: match.customer.assignedUserId, type: "new_match",
        title: `New match for ${match.customer.name}`,
        body: `The ${match.vehicle.label} scores ${match.result.score}/100 against what they asked for.`,
        link: `/customers/${match.customer.id}`,
        dedupeKey: `match:${match.customer.id}:${match.vehicle.id}`,
      });
      if (created) notifications += 1;
    }
  }
  return { status: "success", itemsCreated: opportunities, details: { opportunities, notifications, alreadyExisting, minScore } };
}

/** Dormant lead recovery: customers with no recent contact and no purchase get a follow-up task. */
async function dormantLeadRecovery(context: Context): Promise<AutomationOutcome> {
  const dormantDays = numberSetting(context.config, "dormantDays", 60);
  const cutoff = new Date(Date.now() - dormantDays * DAY_MS).toISOString();
  const { data: customers, error } = await context.db
    .from("customers")
    .select("id, first_name, last_name, status, assigned_user_id, last_contacted_at, customer_profiles(summary)")
    .eq("dealership_id", context.dealershipId)
    .in("status", ["active", "dormant"])
    .is("purchased_at", null)
    .lt("last_contacted_at", cutoff);
  if (error) throw new Error(`Could not load dormant customers: ${error.message}`);
  if (customers.length === 0) return { status: "success", itemsCreated: 0, details: { eligible: 0, tasks: 0, dormantDays } };

  // One task per customer per calendar month, whether or not the earlier task is still open.
  const month = new Date().toISOString().slice(0, 7);
  const keyFor = (customerId: string) => `dormant:${customerId}:${month}`;
  const existing = await context.db.from("tasks").select("dedupe_key")
    .eq("dealership_id", context.dealershipId).in("dedupe_key", customers.map((customer) => keyFor(customer.id)));
  if (existing.error) throw new Error(`Could not check existing tasks: ${existing.error.message}`);
  const taken = new Set(existing.data.map((row) => row.dedupe_key));

  let tasks = 0;
  let flagged = 0;
  const tasksPerUser = new Map<string, number>();
  for (const customer of customers) {
    if (taken.has(keyFor(customer.id))) continue;
    const days = Math.floor((Date.now() - new Date(customer.last_contacted_at!).getTime()) / DAY_MS);
    const inserted = await context.db.from("tasks").insert({
      dealership_id: context.dealershipId, customer_id: customer.id, assigned_user_id: customer.assigned_user_id,
      type: "follow_up", title: `Follow up with ${customer.first_name} ${customer.last_name}`,
      description: `No contact for ${days} days and no purchase on record. ${customer.customer_profiles?.summary ?? ""}`.trim(),
      due_at: new Date(Date.now() + 2 * DAY_MS).toISOString(), dedupe_key: keyFor(customer.id),
    });
    if (inserted.error) {
      if (inserted.error.code === UNIQUE_VIOLATION) continue;
      throw new Error(`Could not create follow-up task: ${inserted.error.message}`);
    }
    tasks += 1;
    if (customer.assigned_user_id) tasksPerUser.set(customer.assigned_user_id, (tasksPerUser.get(customer.assigned_user_id) ?? 0) + 1);

    if (customer.status === "active") {
      const updated = await context.db.from("customers").update({ status: "dormant", lead_status: "dormant" }).eq("id", customer.id);
      if (updated.error) throw new Error(`Could not flag customer for review: ${updated.error.message}`);
      flagged += 1;
    }
  }

  const today = new Date().toISOString().slice(0, 10);
  for (const [userId, count] of tasksPerUser) {
    await notify(context, {
      userId, type: "dormant_leads",
      title: `${count} dormant ${count === 1 ? "customer needs" : "customers need"} a follow-up`,
      body: `No contact in ${dormantDays}+ days. Follow-up tasks have been added to their profiles.`,
      link: "/customers?contact=60plus", dedupeKey: `dormant:${today}`,
    });
  }
  return { status: "success", itemsCreated: tasks, details: { eligible: customers.length, tasks, flaggedForReview: flagged, dormantDays } };
}

/** High-intent customer: tell the salesperson and mark the customer's open opportunities as priority. */
async function highIntentCustomer(context: Context): Promise<AutomationOutcome> {
  let query = context.db
    .from("customer_profiles")
    .select("customer_id, purchase_timeline, customers!inner(id, first_name, last_name, status, assigned_user_id)")
    .eq("dealership_id", context.dealershipId)
    .eq("purchase_intent", "high")
    .in("customers.status", ["active", "dormant"]);
  if (context.trigger.customerIds?.length) query = query.in("customer_id", context.trigger.customerIds);
  const { data: profiles, error } = await query;
  if (error) throw new Error(`Could not load high-intent customers: ${error.message}`);

  let notifications = 0;
  let prioritized = 0;
  for (const profile of profiles) {
    const customer = profile.customers;
    const flagged = await context.db.from("opportunities")
      .update({ is_priority: true })
      .eq("customer_id", customer.id).eq("is_priority", false).in("status", ["new", "contacted", "interested"])
      .select("id");
    if (flagged.error) throw new Error(`Could not prioritize opportunities: ${flagged.error.message}`);
    prioritized += flagged.data.length;

    if (!customer.assigned_user_id) continue;
    const created = await notify(context, {
      userId: customer.assigned_user_id, type: "high_intent",
      title: `${customer.first_name} ${customer.last_name} is ready to buy`,
      body: profile.purchase_timeline ? `Stated timeline: ${profile.purchase_timeline}. Prioritize this follow-up.` : "Their latest conversation shows high purchase intent.",
      link: `/customers/${customer.id}`, dedupeKey: `high-intent:${customer.id}`,
    });
    if (created) notifications += 1;
  }
  return { status: "success", itemsCreated: notifications + prioritized, details: { highIntentCustomers: profiles.length, notifications, opportunitiesPrioritized: prioritized } };
}

const TEMPLATES: Record<Template, (context: Context) => Promise<AutomationOutcome>> = {
  new_inventory_match: newInventoryMatch,
  dormant_lead_recovery: dormantLeadRecovery,
  high_intent_customer: highIntentCustomer,
};

/**
 * Runs one automation template for a dealership and records the run.
 * - Disabled automations are logged as "skipped" and do nothing.
 * - Failures are logged as "failed" and returned, never thrown, so a broken
 *   automation cannot take down the request that triggered it.
 * - Every template is idempotent: repeat runs create nothing new.
 * `db` must be scoped to the dealership (a signed-in member's client).
 */
export async function runAutomation(db: Db, dealershipId: string, template: Template, trigger: AutomationTrigger): Promise<AutomationOutcome> {
  const startedAt = new Date().toISOString();
  const { data: automation, error } = await db
    .from("automations").select("id, is_enabled, config").eq("dealership_id", dealershipId).eq("template", template).maybeSingle();
  if (error || !automation) {
    console.error(`[automation.${template}] not configured:`, error?.message ?? "no automation row");
    return { status: "failed", itemsCreated: 0, details: { error: "Automation is not configured for this dealership." } };
  }

  let outcome: AutomationOutcome;
  if (!automation.is_enabled) {
    outcome = { status: "skipped", itemsCreated: 0, details: { reason: "Automation is turned off." } };
  } else {
    try {
      const config = automation.config && typeof automation.config === "object" && !Array.isArray(automation.config)
        ? (automation.config as Record<string, unknown>) : {};
      outcome = await TEMPLATES[template]({ db, dealershipId, config, trigger });
    } catch (runError) {
      console.error(`[automation.${template}]`, runError instanceof Error ? runError.message : runError);
      outcome = { status: "failed", itemsCreated: 0, details: { error: runError instanceof Error ? runError.message : "Unknown error" } };
    }
  }

  const logged = await db.from("automation_runs").insert({
    dealership_id: dealershipId, automation_id: automation.id, trigger: trigger.type, trigger_ref: trigger.ref ?? null,
    status: outcome.status, items_created: outcome.itemsCreated, details: outcome.details,
    started_at: startedAt, finished_at: new Date().toISOString(),
  });
  if (logged.error) console.error(`[automation.${template}] could not log run:`, logged.error.message);
  return outcome;
}
