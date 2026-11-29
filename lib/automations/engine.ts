import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { vehicleSatisfiesAlert } from "@/lib/alerts/match";
import { recordMatches, type RecordedMatch } from "@/lib/matching/record";
import { computeMatches, saveStrongMatches } from "@/lib/matching/run";
import { MATCH_THRESHOLDS } from "@/lib/matching/weights";
import type { Database, Enums } from "@/types/database";
import { customerMatchesMessage, vehicleArrivalMessage } from "./match-messages";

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
  /** Limit a run to these customers (a high-intent check, or matching after a customer saves what they want). */
  customerIds?: string[];
  /** What caused a new-match run, recorded on each match event. Defaults to a vehicle being added. */
  matchTrigger?: Enums<"match_trigger">;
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
  /** The dealership's manager when it has exactly one, for records with no owner. Null otherwise. */
  soleManagerId: string | null;
}

/**
 * Who should hear about a customer: their owner, or the dealership's manager
 * when it has exactly one. With several managers an unowned customer is left
 * for a manager to pick up rather than guessed.
 */
function recipientFor(context: Context, ownerId: string | null): string | null {
  return ownerId ?? context.soleManagerId;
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

/**
 * New matches: runs when vehicles are added (scoped to them) or when a customer
 * signs up or changes what they want (scoped to them). Every good-or-better
 * match is recorded as a match event for the New matches page; strong ones also
 * become opportunities. Settings (automation config): `minScore` for an
 * opportunity and a vehicle-arrival notification, `feedMinScore` for the feed,
 * and `customerMinScore` for telling the manager about a customer's matches.
 */
async function newInventoryMatch(context: Context): Promise<AutomationOutcome> {
  const minScore = numberSetting(context.config, "minScore", MATCH_THRESHOLDS.strong);
  const feedMinScore = numberSetting(context.config, "feedMinScore", MATCH_THRESHOLDS.good);
  const customerMinScore = numberSetting(context.config, "customerMinScore", MATCH_THRESHOLDS.good);
  const trigger = context.trigger.matchTrigger ?? "vehicle_added";
  const scopes = context.trigger.vehicleIds?.length ? context.trigger.vehicleIds.map((vehicleId) => ({ vehicleId }))
    : context.trigger.customerIds?.length ? context.trigger.customerIds.map((customerId) => ({ customerId }))
    : [{}];

  // Only something that happened (a vehicle added, a customer's answers) is a new match for the feed. A run by hand
  // or on a schedule re-checks everything, so it only saves strong matches as opportunities, as before (D47).
  const recordEvents = context.trigger.type === "event";
  const recorded: RecordedMatch[] = [];
  for (const scope of scopes) {
    if (recordEvents) {
      const matches = await computeMatches(context.db, { ...scope, dealershipId: context.dealershipId, minScore: Math.min(feedMinScore, minScore) });
      recorded.push(...await recordMatches(context.db, context.dealershipId, matches, trigger, minScore));
    } else {
      const result = await saveStrongMatches(context.db, context.dealershipId, scope, "automation", minScore);
      recorded.push(...result.created.map((match) => ({ match, eventId: null, opportunityId: null, opportunityCreated: true })));
    }
  }

  let notifications = 0;
  if (trigger === "vehicle_added") {
    // One message per strong match: the right car arriving for a waiting customer is worth a message each time.
    for (const { match } of recorded.filter((entry) => entry.match.result.score >= minScore)) {
      const recipient = recipientFor(context, match.customer.assignedUserId);
      if (!recipient) continue;
      const created = await notify(context, {
        userId: recipient, type: "new_match", ...vehicleArrivalMessage(match.customer.name, match.vehicle.label, match.result.score, recordEvents),
        link: recordEvents ? "/admin/matches" : `/customers/${match.customer.id}`, dedupeKey: `match:${match.customer.id}:${match.vehicle.id}`,
      });
      if (created) notifications += 1;
    }
  } else {
    // One message per customer, summarizing their new matches; a new buyer is worth hearing about from a good match up.
    const byCustomer = new Map<string, RecordedMatch[]>();
    for (const entry of recorded.filter((item) => item.match.result.score >= customerMinScore)) {
      byCustomer.set(entry.match.customer.id, [...(byCustomer.get(entry.match.customer.id) ?? []), entry]);
    }
    for (const [customerId, entries] of byCustomer) {
      const { customer } = entries[0].match;
      const recipient = recipientFor(context, customer.assignedUserId);
      if (!recipient) continue;
      const ranked = entries.map(({ match }) => ({ vehicleLabel: match.vehicle.label, score: match.result.score })).sort((a, b) => b.score - a.score);
      const created = await notify(context, {
        userId: recipient, type: "new_match", ...customerMatchesMessage(customer.name, trigger, ranked),
        // Keyed on an event from this run, so a later change that finds more matches is announced again.
        link: "/admin/matches", dedupeKey: `matches:${customerId}:${entries[0].eventId ?? "run"}`,
      });
      if (created) notifications += 1;
    }
  }

  const alertNotifications = trigger === "vehicle_added" ? await notifyMatchingAlerts(context) : 0;
  const opportunities = recorded.filter((entry) => entry.opportunityCreated).length;
  return {
    status: "success", itemsCreated: recorded.length + alertNotifications,
    details: { trigger, matchEvents: recordEvents ? recorded.length : 0, opportunities, notifications, minScore, feedMinScore, alertNotifications },
  };
}

/**
 * Customer alerts: when an available vehicle satisfies an active alert, the
 * customer's manager is told once per alert and vehicle. Scoped to the
 * triggering vehicles when there are any, otherwise all available stock.
 */
async function notifyMatchingAlerts(context: Context): Promise<number> {
  let vehicles = context.db.from("vehicles").select("id, year, make, model, body_type, drivetrain, mileage, price")
    .eq("dealership_id", context.dealershipId).eq("status", "available");
  if (context.trigger.vehicleIds?.length) vehicles = vehicles.in("id", context.trigger.vehicleIds);
  const [stock, alerts] = await Promise.all([
    vehicles,
    context.db.from("customer_alerts")
      .select("id, created_by, makes, models, body_types, drivetrains, budget_min, budget_max, mileage_max, year_min, customers!inner(id, first_name, last_name, assigned_user_id, status)")
      .eq("dealership_id", context.dealershipId).eq("is_active", true).in("customers.status", ["active", "dormant"]),
  ]);
  if (stock.error) throw new Error(`Could not load vehicles for alerts: ${stock.error.message}`);
  if (alerts.error) throw new Error(`Could not load alerts: ${alerts.error.message}`);

  let created = 0;
  for (const alert of alerts.data) {
    const recipient = recipientFor(context, alert.customers.assigned_user_id) ?? alert.created_by;
    if (!recipient) continue;
    let triggered = false;
    for (const vehicle of stock.data.filter((candidate) => vehicleSatisfiesAlert(alert, candidate))) {
      const label = `${vehicle.year} ${vehicle.make} ${vehicle.model}`;
      const notified = await notify(context, {
        userId: recipient, type: "alert_match",
        title: `${alert.customers.first_name} ${alert.customers.last_name}'s alert: ${label}`,
        body: "A vehicle in stock fits what this customer is waiting for.",
        link: `/customers/${alert.customers.id}`, dedupeKey: `alert:${alert.id}:${vehicle.id}`,
      });
      if (notified) {
        created += 1;
        triggered = true;
      }
    }
    if (triggered) {
      const updated = await context.db.from("customer_alerts").update({ last_triggered_at: new Date().toISOString() }).eq("id", alert.id);
      if (updated.error) throw new Error(`Could not update alert: ${updated.error.message}`);
    }
  }
  return created;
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
      dealership_id: context.dealershipId, customer_id: customer.id, assigned_user_id: recipientFor(context, customer.assigned_user_id),
      type: "follow_up", title: `Follow up with ${customer.first_name} ${customer.last_name}`,
      description: `No contact for ${days} days and no purchase on record. ${customer.customer_profiles?.summary ?? ""}`.trim(),
      due_at: new Date(Date.now() + 2 * DAY_MS).toISOString(), dedupe_key: keyFor(customer.id),
    });
    if (inserted.error) {
      if (inserted.error.code === UNIQUE_VIOLATION) continue;
      throw new Error(`Could not create follow-up task: ${inserted.error.message}`);
    }
    tasks += 1;
    const recipient = recipientFor(context, customer.assigned_user_id);
    if (recipient) tasksPerUser.set(recipient, (tasksPerUser.get(recipient) ?? 0) + 1);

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

/** High-intent customer: tell the customer's owner and mark their open opportunities as priority. */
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

    const recipient = recipientFor(context, customer.assigned_user_id);
    if (!recipient) continue;
    const created = await notify(context, {
      userId: recipient, type: "high_intent",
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
      const managers = await db.from("users").select("id").eq("dealership_id", dealershipId).eq("role", "manager");
      if (managers.error) throw new Error(`Could not load managers: ${managers.error.message}`);
      const soleManagerId = managers.data.length === 1 ? managers.data[0].id : null;
      outcome = await TEMPLATES[template]({ db, dealershipId, config, trigger, soleManagerId });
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
