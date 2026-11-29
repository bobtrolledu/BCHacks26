import "server-only";
import { z } from "zod";
import type { PortalCustomer } from "@/lib/auth/session";
import { profileEmbeddingText, storeEmbeddings } from "@/lib/ai/embed";
import { AiError } from "@/lib/ai/openai";
import { BODY_TYPES } from "@/lib/matching/normalize";
import { computeMatches, saveOpportunity, type MatchRecord } from "@/lib/matching/run";
import { rebuildCustomerProfile } from "@/lib/profile/rebuild";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Tables } from "@/types/database";
import { EMPTY_PREFERENCES, TIMELINES, portalPreferencesSchema, type PortalPreferences } from "./preferences-form";
import { resolveTypedText } from "@/lib/matching/resolve-terms";
import { restoreOriginalWords } from "@/lib/matching/terms";
import { buildPreferenceStatements } from "./statements";

/**
 * Data access for the customer portal. Portal logins have no table access under
 * RLS, so these functions use the service-role client. Every query here MUST be
 * filtered by the signed-in customer's id or dealership id; never accept either
 * from the browser.
 */

/** Marks extraction rows that came from the portal form rather than from an AI model. */
const PORTAL_MODEL = "portal-form";
const PORTAL_VERSION = "portal-v1";
/** Portal matches use a lower bar than the staff follow-up list: a customer browsing wants to see reasonable fits too. */
const PORTAL_MIN_SCORE = 50;
export const PORTAL_PAGE_SIZE = 12;
/** A vehicle counts as newly arrived for this many days. */
export const NEW_ARRIVAL_DAYS = 14;

export const portalVehicleFiltersSchema = z.object({
  body: z.enum(BODY_TYPES).optional().catch(undefined),
  max: z.coerce.number().int().positive().optional().catch(undefined),
  page: z.coerce.number().int().min(1).catch(1),
});

export type PortalVehicleFilters = z.infer<typeof portalVehicleFiltersSchema>;

const interestKey = (customerId: string, vehicleId: string) => `portal-interest:${customerId}:${vehicleId}`;

/** Dealerships a new customer can sign up with. Names only; shown before anyone is signed in. */
export async function listDealershipsForSignUp(): Promise<{ id: string; name: string }[]> {
  const { data, error } = await createAdminClient().from("dealerships").select("id, name").order("name");
  if (error) throw new Error(`Could not load dealerships: ${error.message}`);
  return data;
}

/** One page of the dealership's vehicles that are for sale, newest arrivals first. */
export async function listPortalVehicles(customer: PortalCustomer, filters: PortalVehicleFilters): Promise<{ rows: Tables<"vehicles">[]; total: number }> {
  let query = createAdminClient().from("vehicles").select("*", { count: "exact" })
    .eq("dealership_id", customer.dealershipId).eq("status", "available");
  if (filters.body) query = query.eq("body_type", filters.body);
  if (filters.max) query = query.lte("price", filters.max);

  const from = (filters.page - 1) * PORTAL_PAGE_SIZE;
  const { data, count, error } = await query.order("acquired_at", { ascending: false }).order("id").range(from, from + PORTAL_PAGE_SIZE - 1);
  if (error) throw new Error(`Could not load vehicles: ${error.message}`);
  return { rows: data, total: count ?? 0 };
}

/** Vehicles in stock that fit what this customer asked for, best fit first. */
export async function getPortalMatches(customer: PortalCustomer): Promise<MatchRecord[]> {
  return computeMatches(createAdminClient(), { customerId: customer.id, dealershipId: customer.dealershipId, minScore: PORTAL_MIN_SCORE });
}

/** Ids of vehicles this customer has already asked to be contacted about. */
export async function listRequestedVehicleIds(customer: PortalCustomer): Promise<Set<string>> {
  const prefix = interestKey(customer.id, "");
  const { data, error } = await createAdminClient().from("tasks").select("dedupe_key")
    .eq("customer_id", customer.id).eq("status", "open").like("dedupe_key", `${prefix}%`);
  if (error) throw new Error(`Could not load contact requests: ${error.message}`);
  return new Set(data.map((task) => (task.dedupe_key ?? "").slice(prefix.length)));
}

/** The customer's most recent portal answers, or an empty form. */
export async function getPortalPreferences(customer: PortalCustomer): Promise<PortalPreferences> {
  const { data, error } = await createAdminClient().from("conversation_extractions")
    .select("raw_output, conversations!inner(customer_id)")
    .eq("model", PORTAL_MODEL).eq("conversations.customer_id", customer.id)
    .order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (error) throw new Error(`Could not load your preferences: ${error.message}`);
  const parsed = portalPreferencesSchema.safeParse(data?.raw_output);
  return parsed.success ? parsed.data : EMPTY_PREFERENCES;
}

/** Brands the dealership currently has for sale, for the preferences form. */
export async function listPortalMakes(customer: PortalCustomer): Promise<string[]> {
  const { data, error } = await createAdminClient().from("vehicles").select("make")
    .eq("dealership_id", customer.dealershipId).eq("status", "available");
  if (error) throw new Error(`Could not load brands: ${error.message}`);
  return [...new Set(data.map((vehicle) => vehicle.make))].sort();
}

/**
 * Saves the portal form as an inbound message from the customer, with one
 * preference per answer (ticked or written in their own words), then rebuilds
 * their profile and its embedding. Reports whether this was the customer's first
 * answer, which the caller uses to announce a new customer. The message is kept
 * forever like any conversation; the customer's earlier portal answers are
 * replaced, while anything staff recorded from other conversations is untouched.
 */
export async function savePortalPreferences(customer: PortalCustomer, form: PortalPreferences): Promise<{ firstSave: boolean }> {
  const db = createAdminClient();
  const stock = await db.from("vehicles").select("make, model").eq("dealership_id", customer.dealershipId);
  if (stock.error) throw new Error(`Could not load the inventory: ${stock.error.message}`);
  // Brands and models in stock let the free-text part be read for names like "Boxster".
  const vocabulary = { makes: [...new Set(stock.data.map((row) => row.make))], models: [...new Set(stock.data.map((row) => row.model))] };
  // Misspelled brands and models in the note are understood, but every quote is kept in the customer's own spelling.
  const resolved = form.notes ? await resolveTypedText(db, customer.dealershipId, form.notes, vocabulary) : { text: form.notes, replaced: [] };
  const read = buildPreferenceStatements({ ...form, notes: resolved.text }, vocabulary);
  const content = buildPreferenceStatements(form, vocabulary).content;
  const statements = read.statements.map((statement) => ({ ...statement, quote: restoreOriginalWords(statement.quote, resolved.replaced) }));
  const now = new Date().toISOString();

  const previous = await db.from("conversation_extractions").select("id, conversations!inner(customer_id)")
    .eq("model", PORTAL_MODEL).eq("conversations.customer_id", customer.id);
  if (previous.error) throw new Error(`Could not load earlier answers: ${previous.error.message}`);

  const conversation = await db.from("conversations").insert({
    dealership_id: customer.dealershipId, customer_id: customer.id, type: "note", direction: "inbound",
    subject: "Customer portal: what I am looking for", content, occurred_at: now, source: "manual",
  }).select("id").single();
  if (conversation.error) throw new Error(`Could not save your message: ${conversation.error.message}`);

  const extraction = await db.from("conversation_extractions").insert({
    dealership_id: customer.dealershipId, conversation_id: conversation.data.id, model: PORTAL_MODEL, prompt_version: PORTAL_VERSION,
    raw_output: form, summary: content, confidence: 1,
    purchase_intent: form.timeline ? TIMELINES[form.timeline].intent : null,
    purchase_timeline: form.timeline ? TIMELINES[form.timeline].label.toLowerCase() : null,
    trade_in: form.tradeIn ? true : null,
  }).select("id").single();
  if (extraction.error) throw new Error(`Could not save your answers: ${extraction.error.message}`);

  if (previous.data.length > 0) {
    const removed = await db.from("customer_preferences").delete()
      .eq("customer_id", customer.id).in("extraction_id", previous.data.map((row) => row.id));
    if (removed.error) throw new Error(`Could not replace earlier answers: ${removed.error.message}`);
  }
  if (statements.length > 0) {
    const inserted = await db.from("customer_preferences").insert(statements.map((statement) => ({
      dealership_id: customer.dealershipId, customer_id: customer.id, conversation_id: conversation.data.id,
      extraction_id: extraction.data.id, category: statement.category, polarity: "include" as const,
      value_text: statement.valueText, value_number: statement.valueNumber, normalized_value: statement.normalizedValue, strength: statement.strength,
      confidence: 1, evidence_quote: statement.quote, stated_at: now, source: "manual" as const,
    })));
    if (inserted.error) throw new Error(`Could not save your preferences: ${inserted.error.message}`);
  }

  const { row } = await rebuildCustomerProfile(db, customer.id, { source: "manual" });

  // Store the profile's embedding so matching can also weigh meaning. Best effort: without the AI provider, matching uses the stated facts alone.
  try {
    await storeEmbeddings(db, [{ type: "customer_profile", sourceId: customer.id, dealershipId: customer.dealershipId, text: profileEmbeddingText(row) }]);
  } catch (error) {
    if (!(error instanceof AiError)) throw error;
    console.error("[portal.embed]", error.message);
  }
  return { firstSave: previous.data.length === 0 };
}

/** Who hears about a portal customer: their owner, or every manager when nobody owns the customer yet. */
async function staffRecipients(dealershipId: string, assignedUserId: string | null): Promise<string[]> {
  if (assignedUserId) return [assignedUserId];
  const managers = await createAdminClient().from("users").select("id").eq("dealership_id", dealershipId).eq("role", "manager");
  if (managers.error) throw new Error(`Could not notify staff: ${managers.error.message}`);
  return managers.data.map((manager) => manager.id);
}

/**
 * Tells staff that a customer created a portal account. Sent once per customer;
 * their matches follow in a separate message once they say what they want.
 */
export async function notifyNewCustomer(customer: { id: string; dealershipId: string; name: string; assignedUserId: string | null }): Promise<void> {
  const recipients = await staffRecipients(customer.dealershipId, customer.assignedUserId);
  if (recipients.length === 0) return;
  const { error } = await createAdminClient().from("notifications").insert(recipients.map((userId) => ({
    dealership_id: customer.dealershipId, user_id: userId, type: "new_customer",
    title: `New customer: ${customer.name} signed up`,
    body: "They created an account in the customer portal. Their matches appear on New matches once they say what they want.",
    link: `/customers/${customer.id}`, dedupe_key: `signup:${customer.id}`,
  })));
  if (error && error.code !== "23505") throw new Error(`Could not notify staff: ${error.message}`);
}

export type ContactRequestResult = { ok: true; alreadyRequested: boolean } | { ok: false; reason: "not_found" };

/**
 * Records that the customer wants to hear about a vehicle: an inbound message on
 * their record, a priority task and a notification for staff, and an
 * opportunity marked "interested". Nothing is sent to anyone outside the
 * dealership. Asking twice about the same vehicle changes nothing.
 */
export async function requestContact(customer: PortalCustomer, vehicleId: string): Promise<ContactRequestResult> {
  const db = createAdminClient();
  const vehicle = await db.from("vehicles").select("id, year, make, model, trim, stock_number")
    .eq("id", vehicleId).eq("dealership_id", customer.dealershipId).eq("status", "available").maybeSingle();
  if (vehicle.error) throw new Error(`Could not load the vehicle: ${vehicle.error.message}`);
  if (!vehicle.data) return { ok: false, reason: "not_found" };

  const name = `${customer.firstName} ${customer.lastName}`;
  const label = `${vehicle.data.year} ${vehicle.data.make} ${vehicle.data.model}`;
  const task = await db.from("tasks").insert({
    dealership_id: customer.dealershipId, customer_id: customer.id, assigned_user_id: customer.assignedUserId,
    type: "follow_up", title: `Contact ${name} about the ${label}`,
    description: `${name} asked in the customer portal to be contacted about the ${label}${vehicle.data.stock_number ? ` (stock ${vehicle.data.stock_number})` : ""}.`,
    is_priority: true, dedupe_key: interestKey(customer.id, vehicleId),
  });
  // Unique violation on the dedupe key: an open request for this vehicle already exists.
  if (task.error?.code === "23505") return { ok: true, alreadyRequested: true };
  if (task.error) throw new Error(`Could not record your request: ${task.error.message}`);

  const message = await db.from("conversations").insert({
    dealership_id: customer.dealershipId, customer_id: customer.id, type: "note", direction: "inbound",
    subject: "Customer portal: interested in a vehicle",
    content: `I am interested in the ${label}${vehicle.data.trim ? ` ${vehicle.data.trim}` : ""}. Please contact me.`,
    occurred_at: new Date().toISOString(), source: "manual",
  });
  if (message.error) throw new Error(`Could not record your request: ${message.error.message}`);

  const recipients = await staffRecipients(customer.dealershipId, customer.assignedUserId);
  if (recipients.length > 0) {
    const notified = await db.from("notifications").insert(recipients.map((userId) => ({
      dealership_id: customer.dealershipId, user_id: userId, type: "portal_interest",
      title: `${name} is interested in the ${label}`, body: "They asked to be contacted through the customer portal.",
      link: `/customers/${customer.id}`, dedupe_key: interestKey(customer.id, vehicleId),
    })));
    if (notified.error && notified.error.code !== "23505") throw new Error(`Could not notify staff: ${notified.error.message}`);
  }

  // Put it on the staff follow-up list. A vehicle the matcher rules out (for example over budget) still gets the task above.
  const [match] = await computeMatches(db, { customerId: customer.id, vehicleId, dealershipId: customer.dealershipId, minScore: 0 });
  if (match) {
    const saved = await saveOpportunity(db, customer.dealershipId, match, "manual");
    const updated = await db.from("opportunities").update({ status: "interested" }).eq("id", saved.id).in("status", ["new", "contacted"]);
    if (updated.error) throw new Error(`Could not update the opportunity: ${updated.error.message}`);
  }
  return { ok: true, alreadyRequested: false };
}
