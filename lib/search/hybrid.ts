import "server-only";
import { resolveTypedText } from "@/lib/matching/resolve-terms";
import type { SupabaseClient } from "@supabase/supabase-js";
import { AiError, embedTexts, generateStructured } from "@/lib/ai/openai";
import { searchCriteriaPrompt } from "@/lib/ai/prompts";
import { searchCriteriaSchema } from "@/lib/ai/schemas";
import { normalizeFreeText } from "@/lib/matching/normalize";
import { catalogueText, type CatalogueEntry } from "@/lib/matching/traits";
import { loadTraitCatalogue } from "./catalogue";
import type { Database, Enums } from "@/types/database";
import {
  describeCriteria, hasStructuredFilters, normalizeCriteria, parseQueryWithRules, type SearchCriteria, type Vocabulary,
} from "./criteria";
import { closeToBest, excerptAround, reciprocalRankFusion } from "./fusion";

type Db = SupabaseClient<Database>;

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_RESULTS = 25;
/** Similarity below this is never a hit. */
const MIN_SIMILARITY = 0.3;
/** How far below the best hit a result may score and still count (see closeToBest). */
const SIMILARITY_MARGIN = 0.04;
const POSTPONED_TERMS = ["postpon", "delay", "put off", "hold off", "holding off", "waiting until", "bonus"];

export interface SearchEvidence {
  quote: string;
  conversationId: string;
  occurredAt: string;
  /** "preference": the customer's words behind a matched filter. "conversation": a relevant excerpt. */
  kind: "preference" | "conversation";
}

export interface CustomerSearchResult {
  customerId: string;
  name: string;
  status: Enums<"customer_status">;
  leadStatus: Enums<"lead_status">;
  assignedTo: string | null;
  lastContactedAt: string | null;
  purchaseIntent: Enums<"intent_level"> | null;
  purchaseTimeline: string | null;
  budgetMax: number | null;
  summary: string | null;
  evidence: SearchEvidence[];
  relevance: number;
}

export interface SearchResponse {
  query: string;
  criteria: SearchCriteria;
  understoodAs: string[];
  results: CustomerSearchResult[];
  /** Anything the user should know about how the search ran (for example a degraded mode). */
  notes: string[];
}

interface CandidateRow {
  customer_id: string;
  summary: string | null;
  purchase_intent: Enums<"intent_level"> | null;
  purchase_timeline: string | null;
  budget_max: number | null;
  customers: {
    id: string; first_name: string; last_name: string; status: Enums<"customer_status">; lead_status: Enums<"lead_status">;
    last_contacted_at: string | null; users: { full_name: string } | null;
  };
}

async function loadVocabulary(db: Db): Promise<Vocabulary> {
  const [vehicles, preferences] = await Promise.all([
    db.from("vehicles").select("make, model"),
    db.from("customer_preferences").select("category, normalized_value").in("category", ["make", "model"]).not("normalized_value", "is", null),
  ]);
  const makes = new Set<string>();
  const models = new Set<string>();
  for (const row of vehicles.data ?? []) {
    makes.add(row.make);
    models.add(row.model);
  }
  for (const row of preferences.data ?? []) (row.category === "make" ? makes : models).add(row.normalized_value!);
  return { makes: [...makes], models: [...models] };
}

/**
 * Interprets the question with the AI model, falling back to built-in rules if
 * the model is unavailable. Vague questions are read against the traits in
 * stock; pass the catalogue when it is already loaded.
 */
export async function interpretQuery(db: Db, query: string, catalogue?: CatalogueEntry[]): Promise<{ criteria: SearchCriteria; note: string | null }> {
  try {
    const traits = catalogue ?? await loadTraitCatalogue(db);
    const raw = await generateStructured({
      schema: searchCriteriaSchema, name: "search_criteria", system: searchCriteriaPrompt(catalogueText(traits)), user: query,
    });
    return { criteria: normalizeCriteria(raw, query, new Set(traits.map((entry) => entry.id))), note: null };
  } catch (error) {
    if (!(error instanceof AiError)) throw error;
    console.error("[search.interpret] using rule-based parsing:", error.message);
    const vocabulary = await loadVocabulary(db);
    const resolved = await resolveTypedText(db, null, query, vocabulary);
    return {
      criteria: parseQueryWithRules(resolved.text, vocabulary),
      note: ["The AI model was unavailable, so the question was interpreted with built-in rules.", ...resolved.readAs.map((item) => `${item}.`)].join(" "),
    };
  }
}

/**
 * Customers that satisfy every structured filter. Runs entirely in Postgres.
 * With scope "customer", only filters about the customer apply (status,
 * intent, contact, purchased), not what they asked for in a vehicle.
 */
async function structuredCandidates(db: Db, criteria: SearchCriteria, scope: "all" | "customer" = "all"): Promise<CandidateRow[]> {
  let query = db
    .from("customer_profiles")
    .select(
      "customer_id, summary, purchase_intent, purchase_timeline, budget_max, customers!inner(id, first_name, last_name, status, lead_status, last_contacted_at, users(full_name))",
    );

  if (scope === "all") {
    // A named model is more specific than its brand, so it replaces the brand filter.
    if (criteria.models.length) query = query.overlaps("preferred_models", criteria.models);
    else if (criteria.makes.length) query = query.overlaps("preferred_makes", criteria.makes);
    if (criteria.bodyTypes.length) {
      query = query.overlaps("preferred_body_types", criteria.bodyTypes)
        // An explicit "no SUVs" always wins over an older or looser interest.
        .not("excluded_body_types", "ov", `{${criteria.bodyTypes.join(",")}}`);
    }
    if (criteria.drivetrains.length) {
      const allWheel = criteria.drivetrains.some((value) => value === "AWD" || value === "4WD");
      query = query.overlaps("preferred_drivetrains", allWheel ? [...new Set([...criteria.drivetrains, "AWD", "4WD"])] : criteria.drivetrains);
    }
    if (criteria.fuelTypes.length) query = query.overlaps("preferred_fuel_types", criteria.fuelTypes);
    if (criteria.budgetMax !== null) query = query.or(`budget_max.lte.${criteria.budgetMax},budget_max.is.null`);
  }
  if (criteria.purchaseIntent) query = query.eq("purchase_intent", criteria.purchaseIntent);
  if (criteria.intent === "postponed") {
    query = query.or(POSTPONED_TERMS.map((term) => `purchase_timeline.ilike.%${term}%`).join(","));
  }
  if (criteria.statuses.length) query = query.in("customers.status", criteria.statuses);
  if (criteria.excludePurchased) query = query.neq("customers.status", "purchased");
  if (criteria.minDaysSinceContact !== null) {
    query = query.lt("customers.last_contacted_at", new Date(Date.now() - criteria.minDaysSinceContact * DAY_MS).toISOString());
  }

  const { data, error } = await query.limit(500).overrideTypes<CandidateRow[], { merge: false }>();
  if (error) throw new Error(`Structured search failed: ${error.message}`);
  return data ?? [];
}

interface TextHit {
  customerId: string;
  conversationId: string | null;
  content: string;
}

/** Conversations and profiles closest in meaning to the question. Empty if embeddings are unavailable. */
async function semanticHits(db: Db, criteria: SearchCriteria, notes: string[]): Promise<TextHit[]> {
  let vector: number[];
  try {
    [vector] = await embedTexts([criteria.semanticQuery]);
  } catch (error) {
    if (!(error instanceof AiError)) throw error;
    console.error("[search.semantic]", error.message);
    notes.push("Search by meaning was unavailable, so results rely on filters and keywords.");
    return [];
  }

  const { data, error } = await db.rpc("match_embeddings", {
    query_embedding: JSON.stringify(vector),
    match_types: ["conversation", "customer_profile"],
    match_count: 60,
    min_similarity: MIN_SIMILARITY,
  });
  if (error) throw new Error(`Semantic search failed: ${error.message}`);
  const close = closeToBest(data, MIN_SIMILARITY, SIMILARITY_MARGIN);
  if (close.length === 0) return [];

  const conversationIds = close.filter((row) => row.content_type === "conversation").map((row) => row.source_id);
  const owners = new Map<string, string>();
  if (conversationIds.length) {
    const { data: rows, error: ownerError } = await db.from("conversations").select("id, customer_id").in("id", conversationIds);
    if (ownerError) throw new Error(`Semantic search failed: ${ownerError.message}`);
    for (const row of rows) owners.set(row.id, row.customer_id);
  }

  return close.flatMap((row): TextHit[] => {
    if (row.content_type === "customer_profile") return [{ customerId: row.source_id, conversationId: null, content: row.content }];
    const customerId = owners.get(row.source_id);
    return customerId ? [{ customerId, conversationId: row.source_id, content: row.content }] : [];
  });
}

/** Conversations containing the question's distinctive words (Postgres full-text search). */
async function keywordHits(db: Db, criteria: SearchCriteria): Promise<TextHit[]> {
  const terms = criteria.intent === "postponed"
    ? [...criteria.keywords, "postponing", "postponed", "delay", "hold off"]
    : criteria.keywords;
  const cleaned = [...new Set(terms.map((term) => term.replace(/["()|&!:*<>]/g, " ").trim()).filter(Boolean))];
  if (cleaned.length === 0) return [];

  const { data, error } = await db.rpc("search_conversations", {
    search_query: cleaned.map((term) => (term.includes(" ") ? `"${term}"` : term)).join(" or "),
    match_count: 60,
  });
  if (error) throw new Error(`Keyword search failed: ${error.message}`);
  return data.map((row) => ({ customerId: row.customer_id, conversationId: row.conversation_id, content: row.content }));
}

/** The customer's own words behind each structured filter they matched. */
async function preferenceEvidence(db: Db, criteria: SearchCriteria, customerIds: string[]): Promise<Map<string, SearchEvidence[]>> {
  const evidence = new Map<string, SearchEvidence[]>();
  if (customerIds.length === 0) return evidence;

  const wanted = new Map<string, Set<string>>([
    ["make", new Set(criteria.makes)],
    ["model", new Set(criteria.models)],
    ["body_type", new Set(criteria.bodyTypes)],
    ["drivetrain", new Set(criteria.drivetrains.flatMap((value) => (value === "AWD" || value === "4WD" ? ["AWD", "4WD"] : [value])))],
    ["fuel_type", new Set(criteria.fuelTypes)],
    ["feature", new Set(criteria.features)],
  ]);
  const categories = [...wanted].filter(([, values]) => values.size > 0).map(([category]) => category);
  if (criteria.budgetMax !== null) categories.push("budget_max");
  if (categories.length === 0) return evidence;

  const { data, error } = await db
    .from("customer_preferences")
    .select("customer_id, category, normalized_value, value_text, evidence_quote, conversation_id, stated_at")
    .in("customer_id", customerIds)
    .in("category", categories as Enums<"pref_category">[])
    .eq("is_active", true)
    .eq("polarity", "include")
    .not("evidence_quote", "is", null)
    .not("conversation_id", "is", null)
    .order("stated_at", { ascending: false });
  if (error) throw new Error(`Could not load evidence: ${error.message}`);

  for (const row of data) {
    const value = row.normalized_value ?? normalizeFreeText(row.value_text ?? "");
    const relevant = row.category === "budget_max" || wanted.get(row.category)?.has(value);
    if (!relevant) continue;
    const list = evidence.get(row.customer_id) ?? [];
    if (!list.some((item) => item.quote === row.evidence_quote)) {
      list.push({ quote: row.evidence_quote!, conversationId: row.conversation_id!, occurredAt: row.stated_at, kind: "preference" });
    }
    evidence.set(row.customer_id, list);
  }
  return evidence;
}

/**
 * Hybrid customer search: structured filters decide who qualifies, while
 * meaning (vectors) and keywords decide the order and supply evidence.
 */
export async function runCustomerSearch(
  db: Db, criteria: SearchCriteria, query: string, notes: string[] = [],
  /** Customers linked to the question through a car that fits its reading, with that car's fit (0–1). They qualify and rank first. */
  linked: ReadonlyMap<string, number> = new Map(),
): Promise<SearchResponse> {
  const filtered = hasStructuredFilters(criteria);
  const [candidates, customerLevel, semantic, keyword] = await Promise.all([
    structuredCandidates(db, criteria),
    // A car that fits the question already meets its vehicle filters ("RWD under $200,000"), so customers linked
    // through one only need to pass the filters about the customer, even if they never said "RWD" themselves.
    filtered && linked.size ? structuredCandidates(db, criteria, "customer") : Promise.resolve([]),
    semanticHits(db, criteria, notes),
    keywordHits(db, criteria),
  ]);
  const linkedRows = (filtered ? customerLevel : candidates).filter((row) => linked.has(row.customer_id));

  const candidateById = new Map([...candidates, ...linkedRows].map((row) => [row.customer_id, row]));
  const scores = reciprocalRankFusion([semantic.map((hit) => hit.customerId), keyword.map((hit) => hit.customerId)]);

  // With filters: everyone who passes them qualifies, ordered by text relevance.
  // Without filters: only customers the text search actually found qualify.
  // A vague question's reading also qualifies customers who match a car that fits it.
  const qualifying = filtered ? [...candidateById.values()] : candidates.filter((row) => scores.has(row.customer_id) || linked.has(row.customer_id));
  const intentRank = { high: 0, medium: 1, low: 2 } as const;
  const ranked = [...qualifying].sort((a, b) => {
    // Customers who said it in their own words ("It's mainly for track days") come first, in text relevance order;
    // then customers linked through a car that fits the reading, best fit first.
    const difference = (scores.get(b.customer_id) ?? 0) - (scores.get(a.customer_id) ?? 0);
    if (difference !== 0) return difference;
    const byFit = (linked.get(b.customer_id) ?? 0) - (linked.get(a.customer_id) ?? 0);
    if (byFit !== 0) return byFit;
    const byIntent = (a.purchase_intent ? intentRank[a.purchase_intent] : 3) - (b.purchase_intent ? intentRank[b.purchase_intent] : 3);
    if (byIntent !== 0) return byIntent;
    return (b.customers.last_contacted_at ?? "").localeCompare(a.customers.last_contacted_at ?? "");
  }).slice(0, MAX_RESULTS);

  const ids = ranked.map((row) => row.customer_id);
  const fromPreferences = await preferenceEvidence(db, criteria, ids);

  // Conversation excerpts for customers found by text search.
  const hitConversationIds = [...new Set([...keyword, ...semantic].filter((hit) => hit.conversationId && candidateById.has(hit.customerId)).map((hit) => hit.conversationId!))];
  const occurredAt = new Map<string, string>();
  if (hitConversationIds.length) {
    const { data, error } = await db.from("conversations").select("id, occurred_at").in("id", hitConversationIds);
    if (error) throw new Error(`Could not load evidence dates: ${error.message}`);
    for (const row of data) occurredAt.set(row.id, row.occurred_at);
  }
  const highlight = [...criteria.keywords, ...criteria.models, ...criteria.makes];
  const fromText = new Map<string, SearchEvidence[]>();
  for (const hit of [...keyword, ...semantic]) {
    if (!hit.conversationId || !occurredAt.has(hit.conversationId)) continue;
    const list = fromText.get(hit.customerId) ?? [];
    if (!list.some((item) => item.conversationId === hit.conversationId)) {
      list.push({
        quote: excerptAround(hit.content, highlight), conversationId: hit.conversationId,
        occurredAt: occurredAt.get(hit.conversationId)!, kind: "conversation",
      });
    }
    fromText.set(hit.customerId, list);
  }

  const results: CustomerSearchResult[] = ranked.map((row) => {
    const preferenceItems = fromPreferences.get(row.customer_id) ?? [];
    const textItems = (fromText.get(row.customer_id) ?? []).filter(
      (item) => !preferenceItems.some((preference) => preference.conversationId === item.conversationId),
    );
    return {
      customerId: row.customer_id,
      name: `${row.customers.first_name} ${row.customers.last_name}`,
      status: row.customers.status,
      leadStatus: row.customers.lead_status,
      assignedTo: row.customers.users?.full_name ?? null,
      lastContactedAt: row.customers.last_contacted_at,
      purchaseIntent: row.purchase_intent,
      purchaseTimeline: row.purchase_timeline,
      budgetMax: row.budget_max,
      summary: row.summary,
      evidence: [...preferenceItems, ...textItems].slice(0, 3),
      relevance: scores.get(row.customer_id) ?? 0,
    };
  });

  return { query, criteria, understoodAs: describeCriteria(criteria), results, notes };
}

/** Interprets a natural-language question and runs the hybrid search. */
export async function searchCustomers(db: Db, query: string): Promise<SearchResponse> {
  const { criteria, note } = await interpretQuery(db, query);
  return runCustomerSearch(db, criteria, query, note ? [note] : []);
}
