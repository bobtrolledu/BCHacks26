import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { AGING_DAYS, agingCutoff } from "@/lib/db/vehicles";
import { daysSince, formatMoney } from "@/lib/format";
import { computeMatches, type MatchRecord } from "@/lib/matching/run";
import type { Database } from "@/types/database";
import { demandGaps, demandSegments } from "./demand";
import type { InsightCustomer, InsightEvidence, InsightResult } from "./types";

type Db = SupabaseClient<Database>;

/** High-intent customers count as neglected after this many days without contact. */
export const ATTENTION_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_LISTED = 12;

function evidenceFrom(matches: MatchRecord[]): InsightEvidence[] {
  const seen = new Set<string>();
  const evidence: InsightEvidence[] = [];
  for (const match of matches) {
    const reason = match.result.reasons.find((item) => item.excerpt && item.conversationId);
    if (!reason || seen.has(match.customer.id)) continue;
    seen.add(match.customer.id);
    evidence.push({ customerId: match.customer.id, customerName: match.customer.name, quote: reason.excerpt!, conversationId: reason.conversationId! });
  }
  return evidence.slice(0, 5);
}

/** Customers whose stated preferences fit vehicles that have sat on the lot. */
function agingInventoryInsight(matches: MatchRecord[], opportunityPairs: Set<string>): InsightResult {
  const cutoff = agingCutoff();
  const aging = matches.filter((match) => match.vehicle.acquiredAt <= cutoff);

  const bestByCustomer = new Map<string, MatchRecord>();
  for (const match of aging) if (!bestByCustomer.has(match.customer.id)) bestByCustomer.set(match.customer.id, match);
  const buyersByVehicle = new Map<string, MatchRecord[]>();
  for (const match of aging) buyersByVehicle.set(match.vehicle.id, [...(buyersByVehicle.get(match.vehicle.id) ?? []), match]);

  const customers: InsightCustomer[] = [...bestByCustomer.values()].slice(0, MAX_LISTED).map((match) => ({
    id: match.customer.id,
    name: match.customer.name,
    detail: `${match.customer.assignedTo ?? "Unassigned"} · last contact ${daysSince(match.customer.lastContactedAt) ?? "?"} days ago`,
    bestMatch: {
      vehicleId: match.vehicle.id, label: match.vehicle.label, score: match.result.score,
      hasOpportunity: opportunityPairs.has(`${match.customer.id}:${match.vehicle.id}`),
    },
  }));
  const count = bestByCustomer.size;
  const withoutOpportunity = [...bestByCustomer.values()].filter((match) => !opportunityPairs.has(`${match.customer.id}:${match.vehicle.id}`)).length;

  return {
    category: "opportunity",
    title: "Customers matching aging inventory",
    summary: count === 0
      ? `No customers currently match vehicles that have been in stock ${AGING_DAYS}+ days.`
      : `${count} ${count === 1 ? "customer has" : "customers have"} asked for vehicles like the ${buyersByVehicle.size} aging ${buyersByVehicle.size === 1 ? "vehicle" : "vehicles"} sitting in inventory.`,
    count,
    customers,
    vehicles: [...buyersByVehicle.values()]
      .sort((a, b) => b.length - a.length)
      .map((buyers) => ({
        id: buyers[0].vehicle.id,
        label: buyers[0].vehicle.label,
        detail: `${daysSince(buyers[0].vehicle.acquiredAt)} days in stock · ${formatMoney(buyers[0].vehicle.price)} · ${buyers.length} interested`,
      })),
    evidence: evidenceFrom([...bestByCustomer.values()]),
    suggestedAction: count === 0
      ? "Nothing to do right now."
      : withoutOpportunity > 0
        ? `Create opportunities for the ${withoutOpportunity} matching ${withoutOpportunity === 1 ? "customer" : "customers"} not yet being worked, starting with the oldest vehicle.`
        : "Every matching customer already has an opportunity. Check that the open ones have been contacted.",
  };
}

/** Customers who said they are ready to buy but have not heard from the dealership lately. */
async function neglectedHighIntentInsight(db: Db, matches: MatchRecord[], opportunityPairs: Set<string>): Promise<InsightResult> {
  const cutoff = new Date(Date.now() - ATTENTION_DAYS * DAY_MS).toISOString();
  const { data, error } = await db
    .from("customer_profiles")
    .select("customer_id, purchase_timeline, customers!inner(id, first_name, last_name, status, last_contacted_at, users(full_name))")
    .eq("purchase_intent", "high")
    .in("customers.status", ["active", "dormant"])
    .lt("customers.last_contacted_at", cutoff);
  if (error) throw new Error(`Could not compute high-intent insight: ${error.message}`);

  const rows = [...data].sort((a, b) => (a.customers.last_contacted_at ?? "").localeCompare(b.customers.last_contacted_at ?? ""));
  const ids = rows.map((row) => row.customer_id);
  const bestMatch = new Map<string, MatchRecord>();
  for (const match of matches) if (!bestMatch.has(match.customer.id)) bestMatch.set(match.customer.id, match);

  const evidence = ids.length
    ? await db.from("customer_preferences")
        .select("customer_id, evidence_quote, conversation_id")
        .in("customer_id", ids).eq("is_active", true).not("evidence_quote", "is", null).not("conversation_id", "is", null)
        .order("stated_at", { ascending: false })
    : { data: [], error: null };
  if (evidence.error) throw new Error(`Could not load evidence: ${evidence.error.message}`);
  const quoteByCustomer = new Map<string, { quote: string; conversationId: string }>();
  for (const row of evidence.data) {
    if (!quoteByCustomer.has(row.customer_id)) quoteByCustomer.set(row.customer_id, { quote: row.evidence_quote!, conversationId: row.conversation_id! });
  }

  const withMatch = rows.filter((row) => bestMatch.has(row.customer_id)).length;
  return {
    category: "attention",
    title: "High-intent leads going quiet",
    summary: rows.length === 0
      ? `Every high-intent customer has been contacted in the last ${ATTENTION_DAYS} days.`
      : `${rows.length} ${rows.length === 1 ? "customer" : "customers"} with strong purchase intent ${rows.length === 1 ? "has" : "have"} not been contacted in over ${ATTENTION_DAYS} days.`,
    count: rows.length,
    customers: rows.slice(0, MAX_LISTED).map((row) => {
      const match = bestMatch.get(row.customer_id);
      return {
        id: row.customer_id,
        name: `${row.customers.first_name} ${row.customers.last_name}`,
        detail: `${row.customers.users?.full_name ?? "Unassigned"} · last contact ${daysSince(row.customers.last_contacted_at)} days ago${row.purchase_timeline ? ` · wants to buy ${row.purchase_timeline}` : ""}`,
        bestMatch: match
          ? { vehicleId: match.vehicle.id, label: match.vehicle.label, score: match.result.score, hasOpportunity: opportunityPairs.has(`${match.customer.id}:${match.vehicle.id}`) }
          : null,
      };
    }),
    vehicles: [],
    evidence: rows.flatMap((row) => {
      const quote = quoteByCustomer.get(row.customer_id);
      return quote ? [{ customerId: row.customer_id, customerName: `${row.customers.first_name} ${row.customers.last_name}`, ...quote }] : [];
    }).slice(0, 5),
    suggestedAction: rows.length === 0
      ? "Nothing to do right now."
      : `Have each salesperson call their high-intent customers today.${withMatch > 0 ? ` ${withMatch} of them match a vehicle in stock right now.` : ""}`,
  };
}

/** What customers keep asking for that the lot cannot supply. */
async function demandGapInsight(db: Db): Promise<InsightResult> {
  const [profiles, vehicles] = await Promise.all([
    db.from("customer_profiles")
      .select("customer_id, preferred_body_types, preferred_drivetrains, customers!inner(first_name, last_name, status, users(full_name))")
      .in("customers.status", ["active", "dormant"]),
    db.from("vehicles").select("id, year, make, model, body_type, drivetrain, price").eq("status", "available"),
  ]);
  if (profiles.error) throw new Error(`Could not compute demand gap: ${profiles.error.message}`);
  if (vehicles.error) throw new Error(`Could not compute demand gap: ${vehicles.error.message}`);

  const gaps = demandGaps(demandSegments(
    profiles.data.map((row) => ({ customerId: row.customer_id, bodyTypes: row.preferred_body_types, drivetrains: row.preferred_drivetrains })),
    vehicles.data.map((row) => ({ id: row.id, bodyType: row.body_type, drivetrain: row.drivetrain })),
  ));
  const top = gaps[0];
  if (!top) {
    return {
      category: "inventory", title: "Inventory demand gap", count: 0, customers: [], vehicles: [], evidence: [],
      summary: "Current inventory covers what customers are asking for. No segment has three or more customers per available vehicle.",
      suggestedAction: "Nothing to do right now.",
    };
  }

  const profileById = new Map(profiles.data.map((row) => [row.customer_id, row]));
  const vehicleById = new Map(vehicles.data.map((row) => [row.id, row]));
  const quotes = await db.from("customer_preferences")
    .select("customer_id, evidence_quote, conversation_id")
    .in("customer_id", top.customerIds).eq("category", "body_type").eq("normalized_value", top.bodyType)
    .eq("is_active", true).eq("polarity", "include").not("evidence_quote", "is", null).not("conversation_id", "is", null);
  if (quotes.error) throw new Error(`Could not load evidence: ${quotes.error.message}`);

  const others = gaps.slice(1, 3).map((gap) => `${gap.label} (${gap.customerIds.length} customers, ${gap.vehicleIds.length} in stock)`);
  return {
    category: "inventory",
    title: "Inventory demand gap",
    summary: `${top.customerIds.length} customers are looking for ${top.label}, but only ${top.vehicleIds.length} ${top.vehicleIds.length === 1 ? "is" : "are"} in stock.${others.length ? ` Also short: ${others.join("; ")}.` : ""}`,
    count: top.customerIds.length,
    customers: top.customerIds.slice(0, MAX_LISTED).map((id) => {
      const row = profileById.get(id)!;
      return { id, name: `${row.customers.first_name} ${row.customers.last_name}`, detail: row.customers.users?.full_name ?? "Unassigned", bestMatch: null };
    }),
    vehicles: top.vehicleIds.map((id) => {
      const row = vehicleById.get(id)!;
      return { id, label: `${row.year} ${row.make} ${row.model}`, detail: `${formatMoney(row.price)} · in stock` };
    }),
    evidence: quotes.data.slice(0, 5).map((row) => {
      const profile = profileById.get(row.customer_id)!;
      return {
        customerId: row.customer_id, customerName: `${profile.customers.first_name} ${profile.customers.last_name}`,
        quote: row.evidence_quote!, conversationId: row.conversation_id!,
      };
    }),
    suggestedAction: `Source more ${top.label} at auction or trade. ${top.customerIds.length - top.vehicleIds.length} or more interested customers cannot be served from current stock.`,
  };
}

/**
 * The three standing insights, computed fresh from the database on every call
 * so the numbers are never stale or hard-coded.
 */
export async function generateProactiveInsights(db: Db): Promise<InsightResult[]> {
  const [matches, opportunities] = await Promise.all([
    computeMatches(db),
    db.from("opportunities").select("customer_id, vehicle_id"),
  ]);
  if (opportunities.error) throw new Error(`Could not load opportunities: ${opportunities.error.message}`);
  const pairs = new Set(opportunities.data.map((row) => `${row.customer_id}:${row.vehicle_id}`));

  return Promise.all([
    agingInventoryInsight(matches, pairs),
    neglectedHighIntentInsight(db, matches, pairs),
    demandGapInsight(db),
  ]);
}
