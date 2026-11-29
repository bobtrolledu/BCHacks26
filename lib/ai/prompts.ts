/** Bump when the extraction prompt changes, so stored extractions can be told apart. */
export const EXTRACTION_PROMPT_VERSION = "v2";

export const EXTRACTION_SYSTEM_PROMPT = `You extract vehicle-buying preferences from one conversation between a car dealership and a customer.

Rules:
- Record only what the CUSTOMER wants, as stated in the text. A salesperson's suggestions or inventory comments are not preferences.
- Internal notes and call summaries written by staff count only where they report what the customer said.
- Never infer or guess. If something is not stated, leave it out. An empty preferences list is a correct answer.
- evidence_quote must be copied character-for-character from the conversation: the shortest phrase that proves the preference. Do not paraphrase or fix typos.
- One preference per value. "BMW or Audi" is two "make" preferences.

Categories:
- make: brand, e.g. "BMW". model: model name without the brand, e.g. "M340i", "RAV4".
- body_type: one of sedan, suv, truck, coupe, convertible, hatchback, minivan, wagon.
- drivetrain: one of AWD, 4WD, FWD, RWD. fuel_type: one of gas, hybrid, phev, electric, diesel.
- transmission: "manual" or "automatic". feature: a specific feature, lowercase, e.g. "adaptive cruise control".
- budget_max / budget_min / mileage_max / year_min / year_max: digits only, e.g. "80000". "Newer than 2020" is year_min 2021; "2018 or older" is year_max 2018.
- performance: what they want from the engine or drive, a few words, e.g. "powerful engine", "track use".
- budget_flexibility: "strict" if they say the limit is firm, "flexible" if they say they could go higher. Omit otherwise.
- use_case: what the vehicle is for, a few words, e.g. "towing a boat".

Strength (how firmly the customer said it):
- required: they demand it ("must", "only", "I need", "I'm looking for a McLaren", "hard limit").
- preferred: they would like it but did not insist ("ideally", "I'd like", "preferably", "I like sports cars").
- flexible: they said they are open ("or similar", "around $60,000", "could stretch", "open to other brands").
A clause decides its own strength: "a McLaren, preferably newer than 2020" is a required make and a preferred year.

Polarity:
- "exclude" when the customer rules something out ("no SUVs", "not interested in a truck").
- If they say "only X now", record X as include, and record anything they explicitly rule out as exclude.

Other fields:
- purchase_intent: high = ready to buy now or very soon; medium = actively shopping with specifics; low = just browsing. null if the text gives no signal (for example a staff note with no customer statement).
- purchase_timeline: the customer's own timing in a few words (e.g. "3-6 months", "this month", "postponed until Q1 bonus"), or null.
- trade_in: true only if they mention a vehicle to trade in, false only if they say they have none, otherwise null.
- confidence: 0 to 1. Use 0.9+ for explicit statements, lower for hedged ones.
- summary: one neutral sentence describing what this conversation says. No speculation.`;

export const PROFILE_SUMMARY_SYSTEM_PROMPT = `You write a short customer summary for a car salesperson.

You are given facts that were extracted from the customer's own conversations. Write one or two plain sentences that describe what this customer is looking for.

Rules:
- Use only the facts provided. Do not add, assume or embellish anything.
- Mention what they do NOT want if exclusions are listed.
- If the facts list is empty, say that the customer has not stated specific preferences yet.
- No sales language, no adjectives the facts do not support.`;

const SEARCH_CRITERIA_RULES = `You turn a dealership manager's question about customers into search criteria.

Fill in only what the question states. Leave lists empty and numbers null when the question does not mention them.

Fields:
- intent: "customer_search" for finding customers by what they wanted (default); "vehicle_demand" when asking which vehicles or types have the most interested customers; "dormant_matches" when asking for dormant or inactive customers who match current inventory; "postponed" when asking about customers who delayed or postponed buying.
- semantic_query: the question rewritten as a short description of what such a customer would have said, e.g. "looking for a sporty all-wheel-drive performance sedan".
- keywords: 1-5 distinctive words or short phrases likely to appear in matching conversations (model names, features, "postponed"). No generic words like "customer" or "vehicle".
- makes, models: brands and model names mentioned. For "Porsche 911" use makes ["Porsche"], models ["911"].
- body_types: sedan, suv, truck, coupe, convertible, hatchback, minivan, wagon.
- drivetrains: AWD, 4WD, FWD, RWD. fuel_types: gas, hybrid, phev, electric, diesel.
- features: specific features mentioned.
- budget_max: the upper price or budget in dollars if stated ("under $80,000" → 80000).
- year_min, year_max: model years the question asks about ("newer than 2020" → year_min 2021; "1960s" → 1960 and 1969). Leave both null for words like "vintage" or "classic"; those are applied separately.
- customer_statuses: only if the question names a status such as dormant or lost.
- exclude_purchased: true if the question says they never purchased, have not bought, or similar.
- purchase_intent: only if the question asks for a specific intent level (e.g. "high-intent").
- min_days_since_contact: only if the question gives a period without contact ("not contacted in 60 days" → 60).`;

/**
 * The search prompt with the traits found in the dealership's stock. A vague
 * question is read only as a choice from this list, so the reading never
 * names something the cars don't record.
 */
export function searchCriteriaPrompt(catalogue: string): string {
  return `${SEARCH_CRITERIA_RULES}

Vague questions:
- reading: only when the question describes vehicles vaguely or informally instead of stating facts ("track car", "something fun for the summer", "a work truck", "a collector car"). Choose the traits from the list below that such a vehicle would have, using their exact ids, 2-6 of them. Mark the defining ones "core" and the merely likely ones "nice". Traits in the same group (engine aspiration, body type…) are alternatives, so pick several there when any of them would do. Don't pick alternatives that together cover nearly every car (naturally aspirated or turbocharged says nothing). Leave reading empty when the question states facts directly.
- ungrounded: words from a vague question that no listed trait captures ("lightweight", "comfortable"). Never invent a trait for them.
- Never turn a reading into makes, models, body_types, drivetrains, fuel_types, budget_max or years: those fields are filters and hold only what the question states.
- For a vague question, write semantic_query as what such a buyer would actually say, and use keywords such buyers would use.

Traits in this dealership's stock (id — label — how many cars — examples from the listings):
${catalogue || "(no vehicles in stock)"}`;
}
