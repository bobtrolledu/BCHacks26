import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { daysSince, formatMoney } from "@/lib/format";
import { computeMatches, type MatchRecord } from "@/lib/matching/run";
import { describeCriteria, hasVehicleFilters, vehicleFits, type SearchCriteria } from "@/lib/search/criteria";
import { interpretQuery, runCustomerSearch } from "@/lib/search/hybrid";
import type { Database } from "@/types/database";
import type { InsightQueryResponse, InsightResult } from "./types";

type Db = SupabaseClient<Database>;

const MAX_LISTED = 15;

/** "Which vehicles have the most interested customers?" answered from live matches. */
function vehicleDemandResult(matches: MatchRecord[], pairs: Set<string>, query: string): InsightResult {
  const buyersByVehicle = new Map<string, MatchRecord[]>();
  for (const match of matches) buyersByVehicle.set(match.vehicle.id, [...(buyersByVehicle.get(match.vehicle.id) ?? []), match]);
  const ranked = [...buyersByVehicle.values()].sort((a, b) => b.length - a.length).slice(0, 5);
  const topBuyers = ranked.flatMap((buyers) => buyers.slice(0, 3));
  const customerIds = new Set(ranked.flat().map((match) => match.customer.id));

  return {
    category: "query",
    title: query,
    about: "vehicles",
    summary: ranked.length === 0
      ? "No vehicle in stock that fits this question currently matches a customer's stated preferences."
      : `The ${ranked[0][0].vehicle.label} has the most demand, with ${ranked[0].length} matching ${ranked[0].length === 1 ? "customer" : "customers"}. The top ${ranked.length} vehicles are matched by ${customerIds.size} customers in total.`,
    count: customerIds.size,
    vehicles: ranked.map((buyers) => ({
      id: buyers[0].vehicle.id,
      label: buyers[0].vehicle.label,
      detail: `${buyers.length} matching ${buyers.length === 1 ? "customer" : "customers"} · ${formatMoney(buyers[0].vehicle.price)} · ${daysSince(buyers[0].vehicle.acquiredAt)} days in stock`,
    })),
    customers: [...new Map(topBuyers.map((match) => [match.customer.id, match])).values()].slice(0, MAX_LISTED).map((match) => ({
      id: match.customer.id,
      name: match.customer.name,
      detail: match.customer.assignedTo ?? "Unassigned",
      bestMatch: {
        vehicleId: match.vehicle.id, label: match.vehicle.label, score: match.result.score,
        hasOpportunity: pairs.has(`${match.customer.id}:${match.vehicle.id}`),
      },
    })),
    evidence: topBuyers.flatMap((match) => {
      const reason = match.result.reasons.find((item) => item.excerpt && item.conversationId);
      return reason ? [{ customerId: match.customer.id, customerName: match.customer.name, quote: reason.excerpt!, conversationId: reason.conversationId! }] : [];
    }).slice(0, 5),
    suggestedAction: ranked.length === 0
      ? "Review what customers are asking for on the Insights page and source matching inventory."
      : `Start with the ${ranked[0][0].vehicle.label}: contact its ${ranked[0].length} matching ${ranked[0].length === 1 ? "customer" : "customers"} in score order.`,
  };
}

/**
 * Answers a manager's question with a structured result. The question is
 * interpreted once (AI, or rules as a fallback); everything after that is
 * database queries and the deterministic matcher.
 */
export async function answerInsightQuery(db: Db, query: string, presetCriteria?: SearchCriteria): Promise<InsightQueryResponse> {
  const interpreted = presetCriteria ? { criteria: presetCriteria, note: null } : await interpretQuery(db, query);
  const criteria: SearchCriteria = { ...interpreted.criteria };
  const notes = interpreted.note ? [interpreted.note] : [];

  const [allMatches, opportunities] = await Promise.all([
    computeMatches(db),
    db.from("opportunities").select("customer_id, vehicle_id"),
  ]);
  if (opportunities.error) throw new Error(`Could not load opportunities: ${opportunities.error.message}`);
  const pairs = new Set(opportunities.data.map((row) => `${row.customer_id}:${row.vehicle_id}`));
  // Only vehicles the question is about count: "vintage cars with the most matches" ranks vintage cars.
  const matches = allMatches.filter((match) => vehicleFits(criteria, match.vehicle));

  if (criteria.intent === "vehicle_demand") {
    return { query, criteria, understoodAs: [...describeCriteria(criteria), "Vehicles ranked by number of matching customers"], notes, result: vehicleDemandResult(matches, pairs, query) };
  }

  if (criteria.intent === "dormant_matches" && !criteria.statuses.includes("dormant")) criteria.statuses = [...criteria.statuses, "dormant"];
  const search = await runCustomerSearch(db, criteria, query, notes);

  const bestMatch = new Map<string, MatchRecord>();
  for (const match of matches) if (!bestMatch.has(match.customer.id)) bestMatch.set(match.customer.id, match);

  // "Who matches current inventory" only makes sense for customers with a live match.
  const found = criteria.intent === "dormant_matches" ? search.results.filter((result) => bestMatch.has(result.customerId)) : search.results;
  const withMatch = found.filter((result) => bestMatch.has(result.customerId));
  const unworked = withMatch.filter((result) => {
    const match = bestMatch.get(result.customerId)!;
    return !pairs.has(`${match.customer.id}:${match.vehicle.id}`);
  });

  const relatedVehicles = new Map<string, { match: MatchRecord; count: number }>();
  for (const result of withMatch) {
    const match = bestMatch.get(result.customerId)!;
    const entry = relatedVehicles.get(match.vehicle.id);
    relatedVehicles.set(match.vehicle.id, { match, count: (entry?.count ?? 0) + 1 });
  }

  const understoodAs = [...describeCriteria(criteria), ...(criteria.intent === "dormant_matches" ? ["Matches a vehicle in stock"] : [])];
  const people = (count: number) => `${count} ${count === 1 ? "customer" : "customers"}`;

  const result: InsightResult = {
    category: "query",
    title: query,
    about: "customers",
    cardVehicleIds: hasVehicleFilters(criteria) ? [...new Set(matches.map((match) => match.vehicle.id))] : undefined,
    summary: found.length === 0
      ? "No customers on record match this question."
      : `${people(found.length)} ${found.length === 1 ? "matches" : "match"}. ${withMatch.length === 0 ? "None of them match a vehicle in stock right now." : `${withMatch.length} of them ${withMatch.length === 1 ? "matches" : "match"} a vehicle in stock right now.`}`,
    count: found.length,
    customers: found.slice(0, MAX_LISTED).map((item) => {
      const match = bestMatch.get(item.customerId);
      const contact = daysSince(item.lastContactedAt);
      return {
        id: item.customerId,
        name: item.name,
        detail: [
          item.assignedTo ?? "Unassigned",
          contact === null ? "never contacted" : `last contact ${contact} days ago`,
          item.purchaseIntent ? `${item.purchaseIntent} intent` : null,
          item.purchaseTimeline,
        ].filter(Boolean).join(" · "),
        bestMatch: match
          ? { vehicleId: match.vehicle.id, label: match.vehicle.label, score: match.result.score, hasOpportunity: pairs.has(`${match.customer.id}:${match.vehicle.id}`) }
          : null,
      };
    }),
    vehicles: [...relatedVehicles.values()].sort((a, b) => b.count - a.count).slice(0, 6).map(({ match, count }) => ({
      id: match.vehicle.id,
      label: match.vehicle.label,
      detail: `${formatMoney(match.vehicle.price)} · best match for ${people(count)} here`,
    })),
    evidence: found.flatMap((item) => item.evidence.slice(0, 1).map((evidence) => ({
      customerId: item.customerId, customerName: item.name, quote: evidence.quote, conversationId: evidence.conversationId,
    }))).slice(0, 6),
    suggestedAction: found.length === 0
      ? "Try a broader question, or check that conversations for these customers have been logged."
      : unworked.length > 0
        ? `Create opportunities for the ${people(unworked.length)} who match inventory but are not being worked yet.`
        : withMatch.length > 0
          ? "All matching customers already have opportunities. Follow up on the ones still marked new."
          : "No current inventory fits these customers. Save this insight to be reminded when that changes.",
  };

  return { query, criteria, understoodAs, notes: search.notes, result };
}
