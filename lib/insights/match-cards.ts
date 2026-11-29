import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { agingCutoff } from "@/lib/db/vehicles";
import { computeMatches } from "@/lib/matching/run";
import type { MatchScore } from "@/lib/matching/score";
import { MATCH_THRESHOLDS } from "@/lib/matching/weights";
import type { Database, Enums } from "@/types/database";

type Db = SupabaseClient<Database>;

export const MATCH_CARD_PAGE_SIZE = 12;
/** A ready-to-buy customer counts as waiting after this many days without contact. */
const ATTENTION_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;
const OPEN_STATUSES: Enums<"opportunity_status">[] = ["new", "contacted", "interested"];

const idList = z.string().max(4000).transform((value) => value.split(",").filter((id) => z.uuid().safeParse(id).success)).optional().catch(undefined);

/** Insights filters, read from the URL. Junk values fall back to "not set". */
export const matchCardFiltersSchema = z.object({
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
export type MatchCardFilters = z.infer<typeof matchCardFiltersSchema>;

export interface MatchCard {
  customer: { id: string; name: string; lastContactedAt: string | null };
  vehicle: { id: string; label: string; trim: string | null; price: number; mileage: number; bodyType: string; drivetrain: string; imageUrl: string | null };
  score: number;
  /** One sentence for the card; the rest is behind "Details". */
  explanation: string;
  result: Pick<MatchScore, "reasons" | "cautions" | "suitability" | "intent">;
  opportunity: { id: string; status: Enums<"opportunity_status"> } | null;
}

const contains = (text: string, query: string | undefined) => !query || text.toLowerCase().includes(query.toLowerCase());

/**
 * Customer–vehicle pairs for the Insights page, from the existing matching
 * engine (unchanged), joined with any opportunity already saved for the pair.
 * Best score first, then most recently contacted. Matching runs in memory over
 * one dealership, so filtering and paging happen here too.
 */
export async function listMatchCards(db: Db, filters: MatchCardFilters): Promise<{ cards: MatchCard[]; total: number }> {
  const minScore = filters.relevance === "strong" ? MATCH_THRESHOLDS.strong : MATCH_THRESHOLDS.good;
  const [matches, opportunities] = await Promise.all([
    computeMatches(db, { minScore }),
    db.from("opportunities").select("id, customer_id, vehicle_id, status"),
  ]);
  if (opportunities.error) throw new Error(`Could not load opportunities: ${opportunities.error.message}`);
  const opportunityFor = new Map(opportunities.data.map((row) => [`${row.customer_id}:${row.vehicle_id}`, row]));

  let readyCustomers: Set<string> | null = null;
  if (filters.focus === "ready") {
    const profiles = await db.from("customer_profiles").select("customer_id").eq("purchase_intent", "high");
    if (profiles.error) throw new Error(`Could not load purchase intent: ${profiles.error.message}`);
    readyCustomers = new Set(profiles.data.map((row) => row.customer_id));
  }
  const attentionCutoff = Date.now() - ATTENTION_DAYS * DAY_MS;
  const aging = agingCutoff();

  const cards = matches.flatMap((match): MatchCard[] => {
    const opportunity = opportunityFor.get(`${match.customer.id}:${match.vehicle.id}`) ?? null;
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
    if (!keep) return [];
    return [{
      customer: { id: match.customer.id, name: match.customer.name, lastContactedAt: match.customer.lastContactedAt },
      vehicle: {
        id: match.vehicle.id, label: match.vehicle.label, trim: match.vehicle.trim, price: match.vehicle.price, mileage: match.vehicle.mileage,
        bodyType: match.vehicle.bodyType, drivetrain: match.vehicle.drivetrain, imageUrl: match.vehicle.imageUrl,
      },
      score: match.result.score,
      explanation: match.result.reasons[0]?.text ?? "Fits what this customer asked for.",
      result: { reasons: match.result.reasons, cautions: match.result.cautions, suitability: match.result.suitability, intent: match.result.intent },
      opportunity: opportunity ? { id: opportunity.id, status: opportunity.status } : null,
    }];
  });

  cards.sort((a, b) => b.score - a.score || (b.customer.lastContactedAt ?? "").localeCompare(a.customer.lastContactedAt ?? ""));
  const from = (filters.page - 1) * MATCH_CARD_PAGE_SIZE;
  return { cards: cards.slice(from, from + MATCH_CARD_PAGE_SIZE), total: cards.length };
}
