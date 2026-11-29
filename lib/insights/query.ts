import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { daysSince, formatMoney } from "@/lib/format";
import { computeMatches, type MatchRecord } from "@/lib/matching/run";
import { MATCH_THRESHOLDS } from "@/lib/matching/weights";
import { explainFit, fitsReading, traitFit, type TraitFit } from "@/lib/matching/traits";
import { loadTraitCatalogue, loadVehicleTraits } from "@/lib/search/catalogue";
import { describeCriteria, hasVehicleFilters, vehicleFits, type SearchCriteria } from "@/lib/search/criteria";
import { interpretQuery, runCustomerSearch } from "@/lib/search/hybrid";
import type { Database } from "@/types/database";
import type { InsightQueryResponse, InsightResult } from "./types";

type Db = SupabaseClient<Database>;

const MAX_LISTED = 15;
const MAX_FITS = 8;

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
  const vehicleTraits = await loadVehicleTraits(db);
  const interpreted = presetCriteria
    ? { criteria: presetCriteria, note: null }
    : await interpretQuery(db, query, await loadTraitCatalogue(db, vehicleTraits));
  const criteria: SearchCriteria = { ...interpreted.criteria };
  const notes = interpreted.note ? [interpreted.note] : [];
  const reading = criteria.reading ?? [];
  const ungrounded = (criteria.ungrounded ?? []).map((word) => `"${word}"`);
  if (ungrounded.length) {
    const list = ungrounded.length === 1 ? ungrounded[0] : `${ungrounded.slice(0, -1).join(", ")} and ${ungrounded.at(-1)}`;
    notes.push(`${list} ${ungrounded.length === 1 ? "isn't" : "aren't"} recorded for our cars, so ${ungrounded.length === 1 ? "it was" : "they were"} left out of the reading.`);
  }

  // A vague question read as traits: score every car in stock against the reading.
  const fitByVehicle = new Map<string, TraitFit>();
  if (reading.length) {
    for (const [vehicleId, derived] of vehicleTraits) {
      const fit = traitFit(derived, reading);
      if (fitsReading(fit)) fitByVehicle.set(vehicleId, fit);
    }
  }

  const [allMatches, opportunities] = await Promise.all([
    computeMatches(db),
    db.from("opportunities").select("customer_id, vehicle_id"),
  ]);
  if (opportunities.error) throw new Error(`Could not load opportunities: ${opportunities.error.message}`);
  const pairs = new Set(opportunities.data.map((row) => `${row.customer_id}:${row.vehicle_id}`));
  // Only vehicles the question is about count: "vintage cars with the most matches" ranks vintage cars,
  // and "track car" only the cars whose recorded traits fit the reading.
  const matches = allMatches.filter((match) => vehicleFits(criteria, match.vehicle) && (!reading.length || fitByVehicle.has(match.vehicle.id)));
  const readingParts = reading.length ? [`${fitByVehicle.size} ${fitByVehicle.size === 1 ? "car" : "cars"} in stock fit`] : [];
  const fits = reading.length ? fitList(fitByVehicle, allMatches, matches) : undefined;

  if (criteria.intent === "vehicle_demand") {
    return {
      query, criteria, understoodAs: [...describeCriteria(criteria), ...readingParts, "Vehicles ranked by number of matching customers"],
      notes, result: { ...vehicleDemandResult(matches, pairs, query), reading: reading.length ? reading : undefined }, fits,
    };
  }

  if (criteria.intent === "dormant_matches" && !criteria.statuses.includes("dormant")) criteria.statuses = [...criteria.statuses, "dormant"];
  // Customers with a good match on a car that fits the reading qualify even when their own words never say it.
  const linked = new Map<string, number>();
  if (reading.length) {
    // Only strong matches link: a brand-only "good" match (a Corvette buyer and a Chevrolet truck) says little about what they'd want.
    for (const match of matches) {
      if (match.result.score < MATCH_THRESHOLDS.strong) continue;
      linked.set(match.customer.id, Math.max(linked.get(match.customer.id) ?? 0, fitByVehicle.get(match.vehicle.id)?.fit ?? 0));
    }
  }
  const search = await runCustomerSearch(db, criteria, query, notes, linked);

  const bestMatch = new Map<string, MatchRecord>();
  for (const match of matches) if (!bestMatch.has(match.customer.id)) bestMatch.set(match.customer.id, match);
  // Someone found by their own words ("track days") still shows their best car, even if it doesn't fit the reading.
  if (reading.length) {
    for (const match of allMatches) if (!bestMatch.has(match.customer.id) && vehicleFits(criteria, match.vehicle)) bestMatch.set(match.customer.id, match);
  }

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

  const understoodAs = [...describeCriteria(criteria), ...readingParts, ...(criteria.intent === "dormant_matches" ? ["Matches a vehicle in stock"] : [])];
  const people = (count: number) => `${count} ${count === 1 ? "customer" : "customers"}`;

  const result: InsightResult = {
    category: "query",
    title: query,
    about: "customers",
    reading: reading.length ? reading : undefined,
    cardVehicleIds: hasVehicleFilters(criteria) || reading.length
      ? [...new Set([...matches.map((match) => match.vehicle.id), ...withMatch.map((item) => bestMatch.get(item.customerId)!.vehicle.id)])]
      : undefined,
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

  return { query, criteria, understoodAs, notes: search.notes, result, fits };
}

/** The cars that fit a reading, best fit first and then most matched, each with the listing words that show why. */
function fitList(fitByVehicle: Map<string, TraitFit>, allMatches: MatchRecord[], matches: MatchRecord[]): InsightQueryResponse["fits"] {
  const labels = new Map(allMatches.map((match) => [match.vehicle.id, match.vehicle.label]));
  const buyers = new Map<string, number>();
  for (const match of matches) buyers.set(match.vehicle.id, (buyers.get(match.vehicle.id) ?? 0) + 1);
  return [...fitByVehicle]
    .filter(([vehicleId]) => labels.has(vehicleId))
    .sort(([a, fitA], [b, fitB]) => (fitB.fit ?? 0) - (fitA.fit ?? 0) || (buyers.get(b) ?? 0) - (buyers.get(a) ?? 0))
    .slice(0, MAX_FITS)
    .map(([vehicleId, fit]) => ({ vehicleId, label: labels.get(vehicleId)!, why: explainFit(fit) }));
}
