import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { agingCutoff } from "@/lib/db/vehicles";
import { computeMatches, type MatchRecord } from "./run";
import type { MatchScore } from "./score";
import { MATCH_THRESHOLDS } from "./weights";
import type { Database, Enums } from "@/types/database";

type Db = SupabaseClient<Database>;

/**
 * The one source of customer–vehicle matches for every manager screen:
 * Insights cards and all three Match map views read from here, so they always
 * show the same pairs, explanations and opportunity links.
 */

export const MATCH_CARD_PAGE_SIZE = 12;
/** A ready-to-buy customer counts as waiting after this many days without contact. */
const ATTENTION_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;
const OPEN_STATUSES: Enums<"opportunity_status">[] = ["new", "contacted", "interested"];

const idList = z.string().max(4000).transform((value) => value.split(",").filter((id) => z.uuid().safeParse(id).success)).optional().catch(undefined);

/** Match filters, read from the URL (Insights and Match map share them). Junk values fall back to "not set". */
export const matchFiltersSchema = z.object({
  customer: z.string().trim().max(100).optional().catch(undefined),
  vehicle: z.string().trim().max(100).optional().catch(undefined),
  relevance: z.enum(["good", "strong"]).catch("good"),
  budget: z.enum(["any", "within"]).catch("any"),
  /** "open": pairs with a live opportunity. "new": pairs nobody has acted on. */
  show: z.enum(["all", "open", "new"]).catch("all"),
  /** Quick focus: matches for vehicles on the lot 60+ days, or ready-to-buy customers not contacted lately. */
  focus: z.enum(["aging", "ready"]).optional().catch(undefined),
  /** Set by an answered question: only these customers or vehicles. */
  ids: idList,
  vehicles: idList,
  page: z.coerce.number().int().min(1).catch(1),
});
export type MatchFilters = z.infer<typeof matchFiltersSchema>;

/** One customer–vehicle pair, ready to show. */
export interface MatchPair {
  customer: { id: string; name: string; lastContactedAt: string | null };
  vehicle: {
    id: string; label: string; trim: string | null; price: number; mileage: number; bodyType: string; drivetrain: string;
    imageUrl: string | null; stockNumber: string | null;
  };
  score: number;
  tier: MatchScore["tier"];
  /** One plain sentence for cards and map lines. */
  summary: string;
  result: Pick<MatchScore, "reasons" | "cautions" | "tier" | "intent" | "semanticUsed">;
  opportunity: { id: string; status: Enums<"opportunity_status"> } | null;
}

const contains = (text: string, query: string | undefined) => !query || text.toLowerCase().includes(query.toLowerCase());

function toVehicle(vehicle: MatchRecord["vehicle"]): MatchPair["vehicle"] {
  return {
    id: vehicle.id, label: vehicle.label, trim: vehicle.trim, price: vehicle.price, mileage: vehicle.mileage,
    bodyType: vehicle.bodyType, drivetrain: vehicle.drivetrain, imageUrl: vehicle.imageUrl, stockNumber: vehicle.stockNumber,
  };
}

function toPair(match: MatchRecord, opportunity: { id: string; status: Enums<"opportunity_status"> } | null): MatchPair {
  return {
    customer: { id: match.customer.id, name: match.customer.name, lastContactedAt: match.customer.lastContactedAt },
    vehicle: toVehicle(match.vehicle),
    score: match.result.score,
    tier: match.result.tier,
    summary: match.result.summary,
    result: { reasons: match.result.reasons, cautions: match.result.cautions, tier: match.result.tier, intent: match.result.intent, semanticUsed: match.result.semanticUsed },
    opportunity,
  };
}

async function opportunityLookup(db: Db) {
  const opportunities = await db.from("opportunities").select("id, customer_id, vehicle_id, status");
  if (opportunities.error) throw new Error(`Could not load opportunities: ${opportunities.error.message}`);
  const byPair = new Map(opportunities.data.map((row) => [`${row.customer_id}:${row.vehicle_id}`, { id: row.id, status: row.status }]));
  return (customerId: string, vehicleId: string) => byPair.get(`${customerId}:${vehicleId}`) ?? null;
}

/**
 * Every customer–vehicle match for the signed-in manager's dealership that
 * passes the filters, from the matching engine, each joined with its saved
 * opportunity. One record per pair, best fit first. Matching runs in memory
 * over one dealership, so filtering happens here too.
 */
export async function getDealershipMatches(db: Db, filters: MatchFilters): Promise<{ pairs: MatchPair[]; semanticUsed: boolean }> {
  const minScore = filters.relevance === "strong" ? MATCH_THRESHOLDS.strong : MATCH_THRESHOLDS.good;
  const [matches, opportunityFor] = await Promise.all([computeMatches(db, { minScore }), opportunityLookup(db)]);

  let readyCustomers: Set<string> | null = null;
  if (filters.focus === "ready") {
    const profiles = await db.from("customer_profiles").select("customer_id").eq("purchase_intent", "high");
    if (profiles.error) throw new Error(`Could not load purchase intent: ${profiles.error.message}`);
    readyCustomers = new Set(profiles.data.map((row) => row.customer_id));
  }
  const attentionCutoff = Date.now() - ATTENTION_DAYS * DAY_MS;
  const aging = agingCutoff();

  const pairs = matches.flatMap((match): MatchPair[] => {
    const opportunity = opportunityFor(match.customer.id, match.vehicle.id);
    const vehicleText = `${match.vehicle.label} ${match.vehicle.trim ?? ""}`;
    const keep =
      contains(match.customer.name, filters.customer) &&
      contains(vehicleText, filters.vehicle) &&
      (filters.budget === "any" || !match.result.cautions.some((caution) => caution.includes("budget"))) &&
      (filters.show === "all" || (filters.show === "open" ? !!opportunity && OPEN_STATUSES.includes(opportunity.status) : !opportunity)) &&
      (!filters.ids || filters.ids.includes(match.customer.id)) &&
      (!filters.vehicles || filters.vehicles.includes(match.vehicle.id)) &&
      (filters.focus !== "aging" || match.vehicle.acquiredAt <= aging) &&
      (filters.focus !== "ready" || (!!readyCustomers?.has(match.customer.id) &&
        (!match.customer.lastContactedAt || new Date(match.customer.lastContactedAt).getTime() < attentionCutoff)));
    return keep ? [toPair(match, opportunity)] : [];
  });

  // computeMatches already orders by fit, then readiness; equal fits from the same readiness keep the more recently contacted customer first.
  return { pairs, semanticUsed: matches.some((match) => match.result.semanticUsed) };
}

/** One page of pairs, for card lists. */
export function pageOf<T>(items: T[], page: number, size: number = MATCH_CARD_PAGE_SIZE): T[] {
  return items.slice((page - 1) * size, page * size);
}

export interface CustomerVehicleView {
  matches: MatchPair[];
  /** Scored but below the "good match" line, with what fell short. */
  close: { vehicle: MatchPair["vehicle"]; score: number; shortfall: string }[];
  /** Ruled out by a constraint, with the reason. */
  excluded: { vehicle: MatchPair["vehicle"]; reason: string }[];
}

/**
 * One customer against the full available inventory: their matches (the same
 * pairs Insights shows), the near misses, and every other vehicle with the
 * one reason it was ruled out. Uses the same scorer, so nothing disagrees.
 */
export async function getCustomerVehicleView(db: Db, customerId: string): Promise<CustomerVehicleView> {
  const excluded: CustomerVehicleView["excluded"] = [];
  const [scored, opportunityFor] = await Promise.all([
    computeMatches(db, {
      customerId, minScore: 0,
      onExcluded: ({ vehicle, reason }) => excluded.push({ vehicle: toVehicle(vehicle), reason }),
    }),
    opportunityLookup(db),
  ]);
  const matches = scored.filter((match) => match.result.score >= MATCH_THRESHOLDS.good)
    .map((match) => toPair(match, opportunityFor(match.customer.id, match.vehicle.id)));
  const close = scored.filter((match) => match.result.score < MATCH_THRESHOLDS.good).map((match) => ({
    vehicle: toVehicle(match.vehicle),
    score: match.result.score,
    shortfall: match.result.cautions.find((caution) => !caution.startsWith("Customer has not stated")) ?? "Fits only part of what they asked for.",
  }));
  excluded.sort((a, b) => a.vehicle.label.localeCompare(b.vehicle.label));
  return { matches, close, excluded };
}
