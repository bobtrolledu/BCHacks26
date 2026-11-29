# Hybrid matching and Match map: implementation plan

**Goal:** customer–vehicle matching that respects what customers explicitly ask for, tolerates misspellings, uses meaning where facts run out, explains itself in plain words, and is shown the same way on Insights and on a new Match map page. Match map has three views: one customer against the full inventory, all customers against all inventory, and a visualization of the vector (embeddings) database.

**Branch:** `phase-12-hybrid-matching`, cut from `phase-11-crm-simplification`. One commit per phase.

**Status (2026-11-28):** phases 1–7 built. Migrations 11 and 12 are applied to the hosted database. Unit tests, lint, typecheck, build, `verify:db` and the end-to-end smoke test pass; `compare:matching` shows the before/after table. Not verified: matching by meaning and the vector map with real points, because there are no embeddings yet (no OpenAI credits). Changes from this plan are recorded as D38–D41 in `docs/IMPLEMENTATION_PLAN.md`; the main one is that `embed:missing` is a flag on `process:all`, not a separate script.

**Rules for every step**

- One matching service. Insights, Match map, the customer page, the inventory buyers panel, the portal, the shop and automations all read from it. Nothing computes matches on its own.
- Reuse the existing embeddings table, `storeEmbeddings`, `embedTexts` and `match_embeddings`. No new embeddings table, no second generation pipeline.
- Customer messages, preferences, profiles and vehicles are never rewritten or deleted. Derived values may be recomputed.
- An accuracy claim is made only from a test that was actually run.

---

## What the audit already found

A first pass, run against the live database and the current code (branch `phase-11-crm-simplification`, commit `5bf0fcf`). Phase 1 finishes it.

### The McLaren problem: root cause, reproduced

| Request (shop page, live data) | Result today |
|---|---|
| "I want a McLaren, ideally newer than 2020, budget around $200,000" | **No vehicles** (3 McLarens are in stock) |
| "A HUMMER EV for the family" | **No vehicles** (one is in stock) |
| "Something like a Mclaran or a Porshe" | **No vehicles** |
| "Looking for a BMW sedan" | BMW M3 first (works) |

1. **Brand names are re-cased and then compared exactly.** `normalizeMake()` in `lib/matching/normalize.ts` lowercases and title-cases anything not in its alias list. "McLaren" becomes "Mclaren" and "HUMMER" becomes "Hummer". `scorePair()` in `lib/matching/score.ts` then compares the stored value to `vehicle.make` with `===`. "Mclaren" never equals "McLaren", so a McLaren request scores **against** McLaren cars ("Customer asked about Mclaren, not McLaren") and falls below the display threshold. BMW, GMC and Land Rover work only because they happen to be in the alias list. The same mismatch affects the portal form, the shop, customer search filters and Insights questions, because they all go through `normalizeMake()`.
2. **No fuzzy matching.** Misspellings ("Mclaran", "Porshe") are not recognized at all.
3. **"Around $200,000" and "newer than 2020" are not understood** by the rule-based reader (`parseQueryWithRules` in `lib/search/criteria.ts`). It knows "under", "up to" and similar, has no year handling, and the brand still fails because of cause 1.
4. **Semantic similarity is not involved.** The brief assumes matching relies heavily on cosine similarity. It does not: `scorePair()` is a deterministic scorer, and similarity is one 20-point factor. That factor is currently **always neutral**, because the embeddings table is **empty**: 0 vehicle, 0 customer-profile and 0 conversation rows. The code to create embeddings exists (`lib/ai/embed.ts`, `npm run process:all`), but it has never completed, because the OpenAI account has no credits.

### Embedding infrastructure, as it stands

| Item | Finding |
|---|---|
| Table | `public.embeddings`: `content_type` (`conversation`, `customer_profile`, `vehicle`), `source_id` (the entity's UUID), `chunk_index`, `content`, `embedding vector(1536)`, HNSW cosine index |
| Model | `OPENAI_EMBEDDING_MODEL`, default `text-embedding-3-small`, 1536 dimensions (`lib/ai/openai.ts`) |
| Writers | `storeEmbeddings()` (`lib/ai/embed.ts`), called by `process:all`, conversation ingest, the portal's "What I want" save, and new vehicles (`lib/matching/vehicle-events.ts`) |
| Text builders | `vehicleEmbeddingText()`, `profileEmbeddingText()` |
| Search functions | `match_embeddings` (vector search, RLS-scoped) and `search_conversations` (keyword search). The marketplace branch's `search_marketplace_vehicles` reads embeddings too, but nothing calls it |
| Rows today | **0** of every type |

So the brief's "vehicle embedding generation has already been implemented" is true of the code, not of the data. Nothing semantic can be validated until embeddings exist, which needs OpenAI credits.

### The matching pipeline today

1. **Preferences** come from AI extraction (`lib/ai/extraction.ts`; unverified, no credits) or from seed data, the portal form and the rule-based reader. Each preference has a category, include/exclude, a normalized value, confidence and a quote. There is **no required/preferred/flexible strength**; only the budget has a "flexible" flag.
2. **Profile:** `aggregateProfile()` collapses preferences, with the latest statement winning.
3. **Scoring:** `scorePair()`:
   - Hard exclusions: sold or pending vehicle, an excluded make, body type or fuel, a stated body type, a firm budget, or a customer who bought or stated nothing.
   - Then 100 points: budget 25, preferences 25, semantic 20, specs 15, purchase intent 15.
   - Tiers: strong 80+, good 65+.
4. **Running:** `computeMatches()` scores every customer against every available vehicle, in memory.
5. **Explaining:** a list of reason sentences, each with the quote it came from, plus cautions.
6. **Shown with a raw number:** "86 / 100" badges on Insights and the customer page, "x / 100 fit" on the shop page.

### Other findings

- **Reciprocal Rank Fusion already exists** in `lib/search/fusion.ts`, used by customer search. Reuse it; don't rebuild it.
- **`pg_trgm` is not enabled.** Only `vector` is.
- **Vehicles have no equipment lists.** `features` is empty for all 68 cars, so feature matching can only use engine, trim and description text, or meaning.
- **There is no vehicle detail page.** "Open its inventory record" needs a decision (below).
- **The brief conflicts with your last request.** It says to keep evidence "behind a details action" on Insights, but you just had the Details button removed because "Open opportunity" shows it. This plan keeps it removed (decision 4).

---

## Open decisions

Building proceeds on the recommended default for each.

1. **Preference strength.** Recommended: add a `strength` column (`required` / `preferred` / `flexible`) to `customer_preferences`. Existing rows become `preferred`, except firm budgets (`required`) and flexible budgets (`flexible`). Alternative: keep strength in the extraction output only. That would lose it on every profile rebuild.
2. **Fuzzy matching.** Recommended:
   - Enable `pg_trgm`, add trigram indexes on `vehicles.make` and `vehicles.model`, and add one function, `resolve_vehicle_terms(terms text[])`, that maps a typed word to the closest make or model in the signed-in dealership's stock.
   - Only accept a mapping when the similarity is at least 0.45 and clearly ahead of the runner-up. Never map words shorter than 4 letters.
   - A hand-written alias list handles abbreviations ("merc", "chevy", "vw", "beemer").
   - Alternative: trigram matching in TypeScript. It avoids a migration, but the brief asks for `pg_trgm`.
3. **Weights.** Recommended: adopt the brief's table for the fit score (brand/model 35, semantic 30, budget 15, year 10, features and drivetrain 10). Purchase readiness, today 15 points of the same score, becomes a separate readiness label used only to break ties. A customer's eagerness should not make a car fit better. This changes current scores, so the scenario tests are re-baselined, not just re-run.
4. **Evidence on Insights.** Recommended: keep it in the "Open opportunity" sheet, as you asked last time. For pairs with no opportunity yet, the card shows its one-line explanation, and the full evidence appears once the opportunity is created. Alternative: bring back a Details button, as the brief says.
5. **Scores shown to managers.** Recommended: replace "86 / 100" with a label ("Strong match", "Good match", "Possible match") plus the top reasons. The number moves into the opportunity sheet's breakdown, as the brief asks. Alternative: keep the numbers.
6. **Vehicle "record".** Recommended: clicking a vehicle on the Match map opens Inventory filtered to that stock number, with its buyers panel. No new page. Alternative: build a vehicle detail page.
7. **Phone layout of the Match map.** Recommended: below 768 px, Per customer and All matches become lists (customer → their vehicles, with reasons), since two columns joined by lines are unreadable at 375 px; the Vector map stays a zoomable map. Same data, same selection.
9. **Vector map projection.** Recommended: PCA, computed in TypeScript on the server, no new library. Quick, deterministic (the same data always gives the same picture), but it flattens a lot. Alternative: UMAP via a library, which separates clusters better but needs a dependency and is slower and less stable between runs.
10. **One page or two.** Recommended: the vector visualization is a view on the Match map page, not a separate sidebar item, so the sidebar stays short and all views share filters and selection. Alternative: its own "Vector map" page after Match map.
8. **Embeddings.** Recommended: add `npm run embed:missing`. It embeds only vehicles and customer profiles that have no row yet, using the existing `storeEmbeddings()`, and never re-embeds existing rows. It needs OpenAI credits. Until then the app runs and is tested without semantic scoring, and says so.

---

## Phase 1: Repository and matching audit

1. Create `phase-12-hybrid-matching`.
2. Confirm every row above against the code and database.
3. **Embeddings:** confirm the dimensions in the column type, the HNSW index and the `match_embeddings` signature, and that profile and vehicle text use the same model.
4. **Trace the pipeline end to end** for one request in each place: the shop, the portal form, customer search, an Insights question, the customer page and the inventory buyers panel. Record which normalizer each one calls.
5. **Keep the McLaren reproduction as a regression test** (`lib/matching/regressions.test.ts`), written to fail today:
   - a "McLaren" preference must match the 2016 McLaren 570S;
   - a "HUMMER" preference must match the 2024 GMC HUMMER EV;
   - "Mclaran" must resolve to McLaren.
6. **Baseline:** save today's top-5 results for the ten Phase 7 scenarios to `docs/matching-baseline.json`, so the before/after comparison uses real output.
7. **Write the audit** as decisions D38 onward in `docs/IMPLEMENTATION_PLAN.md`: root cause, pipeline map, what is reused, what changes.

**Done when:** the regression test fails for the stated reason, and the baseline is saved.

---

## Phase 2: Preference extraction

1. **Migration** `2026…_preference_strength.sql`:
   - enum `preference_strength` (`required`, `preferred`, `flexible`);
   - column `customer_preferences.strength`, default `preferred`;
   - fill existing rows from their category, as decision 1 describes;
   - add `year_max` and `performance` to `pref_category`.

   Nothing else changes; every row keeps its quote.
2. **AI extraction** (`lib/ai/schemas.ts`, `lib/ai/prompts.ts`, `lib/ai/extraction.ts`):
   - add `strength` and the two new categories to the output schema;
   - instruct: "must / only / need / has to" → required; "prefer / ideally / would like" → preferred; "open to / or similar / flexible" → flexible;
   - "newer than 2020" → `year_min` 2021, required;
   - keep the rule that every preference needs a verbatim quote;
   - bump the prompt version, so existing extractions are kept and new ones are stored alongside them.
3. **Rule-based reader** (`lib/search/criteria.ts`, `lib/portal/statements.ts`). Teach it:
   - budgets with "around", "about", "roughly" (flexible) and "max", "no more than", "hard limit" (required);
   - years: "newer than", "after", "2020 or newer", "between 2018 and 2022";
   - strength words, as above;
   - performance phrases ("powerful engine", "V8", "fast", "track") → `performance`, preferred.

   This keeps the shop, the portal and search working without OpenAI.
4. **Profile aggregation** (`lib/profile/aggregate.ts`): carry the strength of the latest statement per category, add `yearMax` and `performance`, and keep superseded statements visible ("Changed over time").
5. **Brand names** (`lib/matching/normalize.ts`):
   - `normalizeMake()` returns the canonical spelling from a brand list (McLaren, HUMMER, BMW, GMC, Mercedes-Benz…) instead of title-casing;
   - every comparison uses one helper, `sameMake(a, b)`, that ignores case and punctuation;
   - preferences already stored as "Mclaren" therefore match with no data rewrite.
6. **Tests:**
   - the McLaren example from the brief, extracted to exactly the five preferences listed with the right strengths;
   - strength words; year phrases; budget phrases;
   - a conflict, where a newer statement wins and the older one is kept as superseded.

---

## Phase 3: Hybrid matching

All of this changes `lib/matching/` only. Callers keep calling `computeMatches()`.

### 3.1 Exact attribute matching (`lib/matching/score.ts`)

- **Make:** canonical, case-insensitive. Model: all words of the stated model appear in the vehicle's model or trim.
- **Year:** `year_min` / `year_max`. Budget: `budget_min` / `budget_max`. Also body type, drivetrain (AWD and 4WD count as each other, as now), fuel.
- **Features and performance:** word match against the vehicle's engine, trim and description text, since equipment lists are empty.
- **Required preferences are constraints.** A required make, model, year, budget, body type or drivetrain that the vehicle misses excludes it, with the reason shown ("Customer requires a McLaren"). Semantic similarity can never override that. Preferred ones score; flexible ones score lightly and never add a caution.

### 3.2 Fuzzy matching

1. **Migration** `2026…_vehicle_trigram_search.sql`:
   - `create extension if not exists pg_trgm`;
   - GIN trigram indexes on `vehicles(make)` and `vehicles(model)`;
   - `resolve_vehicle_terms(terms text[])`, a security-invoker function, so RLS limits it to the caller's dealership. It returns the term, the matched make or model, and the similarity.
2. **Alias list** in `normalize.ts` (merc, benz, chevy, vw, beemer, bimmer, rover…). Each alias is checked against a list of known wrong mappings in tests.
3. **The rule-based reader** calls the alias list first, then `resolve_vehicle_terms` for words it doesn't recognize. Both thresholds are in `lib/matching/weights.ts`.
4. **Safety:**
   - a word that resolves to two brands within 0.05 of each other is not mapped;
   - common English words and words under 4 letters are never mapped;
   - the matched term is shown as "Read 'Mclaran' as McLaren" in the answer, so a wrong guess is visible.

### 3.3 Semantic matching

- Unchanged sources: vehicle and profile embeddings from the existing table, compared with `cosine()`.
- **Used only for preferences that facts can't capture** (sporty, family, comfort, winter, luxury, performance). It contributes to the semantic factor only, and can never satisfy or override a required constraint.
- **When either embedding is missing,** the factor is left out and the other weights are scaled up to fill the 100 points, rather than awarding a neutral half score. The match records "meaning not used", and the interface says so.

### 3.4 Combined ranking (`lib/matching/weights.ts`)

1. Fit score from 0 to 100, using the brief's weights (decision 3), each part normalized to 0–1 before weighting:
   - brand/model relevance 35;
   - semantic similarity 30, rescaled from the useful cosine range in `SIMILARITY_RANGE`;
   - budget 15, full when within budget and tapering for flexible overruns;
   - year 10;
   - features and drivetrain 10.
2. Readiness (high / medium / low intent) is a separate field, used only to order equal fits.
3. **Reciprocal Rank Fusion:** run a side-by-side comparison of the weighted sum against RRF of the three rankings (exact, fuzzy, semantic) on the ten scenarios, using the existing `lib/search/fusion.ts`. Record the result in the decisions table. Expected outcome: keep the weighted sum for pairs, because Insights and the Match map need an absolute "is this a match" threshold, and RRF only gives positions. Keep RRF where it already is, for customer search lists.
4. Tiers stay configurable in `MATCH_THRESHOLDS`. Re-baseline them on the scenario fixtures so a correct McLaren pair is "strong".

---

## Phase 4: Explainable results

1. **One result structure** (`MatchScore` in `lib/matching/score.ts`), extended with:
   - `met`: what matched, each with its quote. For example "Exact brand match: McLaren", "Within budget: $161,990 of $200,000", "Meets minimum year: 2016 vs 2021 required".
   - `unmet`: preferred items not met, for example "Wanted newer than 2020; this is a 2016".
   - `excludedBy`: why a pair is ruled out, used by the "why not" checks in tests.
   - `semantic`: whether meaning was used, and a plain sentence when it was ("Close to the performance and track use described").
   - `tier`, and the score breakdown kept for the details view.
2. **One summary sentence** per pair for cards and map lines, built from the strongest met item and at most one unmet item: "McLaren within budget; older than the 2021 they wanted."
3. **Never** show a raw similarity value. Fit numbers appear only in the opportunity sheet's breakdown (decision 5).
4. **Explanations stay template-built,** in plain code. No AI-written explanations, consistent with "the AI extracts; plain code decides".
5. Update `components/inventory/match-details.tsx` (used by the opportunity sheet and the customer page) to show met, unmet and the quotes.

---

## Phase 5: Match map

One new page, **Match map**, third in the sidebar: Board, Insights, Match map, Customers, Inventory, Alerts, Automations. It has three views, switched with tabs at the top and kept in the URL (`?view=…`):

| View | Question it answers | Layout |
|---|---|---|
| **Per customer** (default) | "What in stock fits this customer, and why not the rest?" | One customer on the left; the **full available inventory** on the right; lines to the vehicles that match |
| **All matches** | "Across the whole dealership, who fits what?" | Every customer with a stated preference on the left; every available vehicle on the right; lines for every match |
| **Vector map** | "What does the embeddings database look like?" | Every customer profile and vehicle as a dot, placed by its embedding, so similar meaning sits close together; real matches drawn as lines on top |

All three views share one data source, the same filters, and the same selection panel.

### 5.1 One shared match source (checkpoint: Insights and Match map agree)

1. Extract `lib/matching/service.ts`, `getDealershipMatches(db, filters)`. It holds what `listMatchCards()` does today:
   - run `computeMatches()`;
   - join existing opportunities by `(customer_id, vehicle_id)`;
   - return one record per pair, with the Phase 4 summary, met and unmet items, tier and opportunity, so a pair can never appear twice.
2. Add `getCustomerVehicleView(db, customerId)` to the same file. For one customer it returns **every available vehicle**: the matches, and for each non-match the single reason it was ruled out (`excludedBy`) or how far it fell short. It calls the same `scorePair()` through `computeMatches()` with no score floor, then applies the same thresholds. Nothing is scored differently.
3. Insights (`lib/insights/match-cards.ts`) becomes a thin wrapper over `getDealershipMatches()`. All three Match map views call the same functions.
4. **Checkpoint check**, end to end: for the same filters, Insights and the Match map list identical pairs, summaries, tiers and opportunity links. For one customer, the "Per customer" view's matches equal that customer's cards on Insights.
5. Only `available` vehicles are ever drawn or matched; a check keeps it that way.

### 5.2 Per customer view (the default)

1. **Left:** a searchable list of customers, sorted by how many matches they have; customers with no stated preferences sit at the bottom, marked "nothing stated". Selecting one makes it the focus.
2. **Right:** the full available inventory (68 cars today), in three groups:
   - **Matches**, best first, each joined to the customer by a line (gold for strong, grey for good) and labelled with the one-line summary;
   - **Close but not quite:** scored, but below the threshold, with what fell short ("Over budget by 8%");
   - **Ruled out:** collapsed by default, each with the single reason ("Customer requires a McLaren"; "Sold").
3. **Selecting a line or a matched vehicle** opens the side panel: met and unmet items with the customer's quotes, the opportunity status, or the existing "Create opportunity" button.
4. **Header:** links to the customer's page and to their cards on Insights.

### 5.3 All matches view

1. **Left:** customers with at least one match. **Right:** available vehicles with at least one match. Lines for every pair from `getDealershipMatches()`.
2. **Default size:** the 12 customers and 12 vehicles with the most strong matches, and only the lines between them. "Show more" adds 12 at a time, and counts of what is hidden are always shown. Customers and vehicles with no match are listed in a footer count ("6 customers and 41 vehicles have no match"), not drawn.
3. **Readability:**
   - plain SVG, no chart library;
   - fixed row height, labels truncated with the full name on hover, columns ordered to keep lines short (each customer's matches sorted so lines cross as little as possible);
   - selecting anything fades everything unrelated.

### 5.4 Vector map view

1. **Data:** the stored rows in the existing `embeddings` table, `content_type` `customer_profile` and `vehicle`, `chunk_index` 0, read through the signed-in manager's RLS client. No new table, no re-embedding.
2. **Projection:** reduce the 1536 dimensions to 2 with principal component analysis (PCA), computed on the server in `lib/matching/projection.ts`, with no new library. It is cached per dealership and recomputed when the set of embedded items changes. If PCA's layout turns out unreadable on real data, UMAP (a library) is the fallback, decided then and recorded.
3. **Drawing** (`components/match-map/vector-map.tsx`):
   - customers as circles, vehicles as squares, coloured by body type;
   - match lines from `getDealershipMatches()` overlaid, hidden until something is selected so the cloud stays readable;
   - zoom and pan; hovering shows the name.
4. **Honesty in the interface:** a note on the view: "Position shows similarity of meaning, roughly; a flattened view of 1536 dimensions. Matches are decided by the scored rules, shown as lines." Distances are never shown as numbers.
5. **Without embeddings** (today: 0 rows), the view shows how many items are embedded (0 of 18 customers, 0 of 68 vehicles) and the command to fill them (`npm run embed:missing`). No made-up positions. When only some items are embedded, the missing ones are listed beside the map.

### 5.5 Interaction (all views)

| Action | Result |
|---|---|
| Select a customer | Their lines and vehicles highlight; the rest fades; the side panel lists their matches |
| Select a vehicle | The same for that vehicle's buyers |
| Select a line | The side panel shows the summary, met and unmet items with quotes, and the opportunity status or "Create opportunity" (the existing `OpportunityAction`) |
| "Focus" on a customer or vehicle | Shows only it and its connections; in All matches and the Vector map this also switches the selection panel to it |
| Click a customer's name | Opens `/customers/[id]` |
| Click a vehicle's name | Opens Inventory filtered to that stock number (decision 6) |
| Keyboard | Every customer, vehicle and line is focusable; arrow keys move within a column; Escape clears the selection |

The selection and focus are kept in the URL, so a view can be shared or reloaded.

### 5.6 Filters

The same URL filters as Insights (customer, vehicle, fit, budget, aging stock, ready-to-buy, acted-on), applied identically in every view, plus body type and price range for the inventory side.

### 5.7 Phone layout (decision 7)

- **Per customer:** the customer picker becomes a dropdown at the top; the vehicles follow as a list with the match summary instead of lines.
- **All matches:** a list of customers, each expanding to their matched vehicles.
- **Vector map:** shown full width with pinch-zoom; selection opens the side panel as a bottom sheet.

### 5.8 Empty states

| Case | Message |
|---|---|
| No available vehicles | "Nothing is in stock to match. Add vehicles in Inventory." |
| No matching inventory for anyone | "No customer's stated preferences fit current stock", plus how many customers have stated nothing |
| No customers with preferences | "No customer has said what they want yet. Preferences come from their conversations or the portal." |
| Filters exclude everything | Clear-filters action |
| Selected customer has no matches | "Nothing in stock meets Priya's requirements", with the closest vehicles and why each fell short |
| Selected vehicle has no buyers | "No customer's stated preferences fit this vehicle." |
| No embeddings (Vector map) | Counts embedded vs not, and `npm run embed:missing` |
| Meaning not used in scoring | A notice on every view: "Matching by meaning is off until embeddings are generated. Matches use stated facts only." |

## Phase 6: Integration with Insights and the rest

1. Insights cards read from `getDealershipMatches()` and show buyer, vehicle, price and the new one-line summary, with a tier label instead of a number. The question-first behaviour and the single Open/Create action stay.
2. The same service feeds:
   - the customer page's recommendations;
   - the inventory buyers panel (`/api/matching/run`);
   - the portal's "For you";
   - the shop page (`lib/marketplace/recommend.ts`, which today scores separately through `scorePair`);
   - the new-inventory automation.
3. Opportunity creation stays in one place: `saveOpportunity()` and `POST /api/opportunities`, plus the database's one-per-pair rule.
4. The portal and shop show tier labels and "You asked for…" sentences from the same summary builder.

---

## Phase 7: Testing and validation

### 7.1 Matching accuracy (unit tests on real inventory fixtures, plus live end-to-end checks)

| # | Scenario | Pass condition |
|---|---|---|
| 1 | Customer requires a McLaren | Only McLarens are shown, best first; no Chevrolet, however similar |
| 2 | Customer asks for a BMW | BMWs first; others only when the brand was preferred, not required |
| 3 | "Mclaran", "Porshe", "Merc" | Resolved to McLaren, Porsche, Mercedes-Benz; shown as "Read … as …" |
| 4 | Specific model ("911 GT3") | That model first; other 911s next; no other models |
| 5 | Strict budget | Nothing over budget |
| 6 | Flexible budget | Up to the stretch limit, with a caution |
| 7 | "Sporty and fun for summer" with no brand | With embeddings: ranked by meaning within stated facts. Without: convertibles and coupes by facts, with the "meaning off" notice |
| 8 | Conflicting statements | The newest wins; the older one is shown as changed |
| 9 | No eligible vehicles | An empty state with the reason, not a weaker match |
| 10 | Almost nothing stated | No invented matches; asks for more |

**Before and after:** `scripts/compare-matching.ts` prints today's baseline (Phase 1) against the new results for all ten scenarios.

**A true cosine-only comparison needs embeddings**, so it runs only after `npm run embed:missing`. If OpenAI still has no credits at that point, the report says so; it does not claim a semantic improvement.

### 7.2 Embedding validation (`npm run verify:db`)

- Row counts and `vector_dims = 1536` for both vehicle and profile rows.
- No duplicate rows per `(content_type, source_id, chunk_index)`, which the existing unique index already enforces.
- Running `embed:missing` twice adds nothing the second time.
- Cosine similarity of a vector with itself is 1. Unrelated test texts score lower than related ones.

### 7.3 Match map (end-to-end and in the browser)

**Checkpoint:** the same buyer–vehicle relationships appear on Insights and the Match map, for the same filters, checked automatically (pairs, summaries, tiers, opportunity links).

- **Per customer:**
  - the right side lists every available vehicle, split into matches, close and ruled out, with no sold or pending cars;
  - the matches equal that customer's cards on Insights;
  - every ruled-out car shows one correct reason (for example "requires a McLaren" for a McLaren-only customer).
- **All matches:** customers on the left and available vehicles on the right; lines only for real pairs, never twice; the default shows at most 12 + 12; "Show more" and the hidden counts work.
- **Vector map:**
  - with embeddings, one dot per embedded customer and vehicle, and the projection is the same on reload;
  - match lines appear on selection and equal the pairs from the shared service;
  - without embeddings, the counts and the instruction appear, with no dots.
- **Interaction:** selecting a customer, a vehicle and a line gives the right highlight and explanation; Focus works; customer and vehicle links open the right records; the selection survives a reload.
- **Empty states:** each one in 5.8 appears when its condition is set up (a test dealership with no stock; a filter that excludes all; a customer with nothing stated).
- **Layouts:** 1440 px and 375 px, light and dark, for all three views.

### 7.4 Integration

- Match map is the third sidebar item.
- The Board and Insights still work.
- Opportunity creation still works, and three quick clicks still make one row.
- Desktop at 1440 px and phone at 375 px; light and dark.
- Typecheck, lint, unit tests, build, `verify:db` and `test:e2e` against a production build.

---

## Phase 8: Final report

Written from what was run:

1. Root cause of the McLaren issue (above, confirmed by the regression test going from failing to passing).
2. Extraction changes.
3. Matching and ranking changes, including the weighted-sum vs RRF result.
4. Embedding infrastructure reused, and whether embeddings were generated.
5. New migrations and functions:
   - preference strength and two new categories;
   - `pg_trgm`, the trigram indexes and `resolve_vehicle_terms`.
6. Match map implementation: the three views, the shared service, the projection method used, and what the Vector map showed (or that it was empty for lack of embeddings).
7. Files changed.
8. Tests and results, including the before/after table.
9. Known limitations. Expected: semantic results and the Vector map unverified without OpenAI credits; feature matching limited by empty equipment lists; in-memory matching per request; a 2D projection only approximates similarity.
10. Manual steps: the two migrations need your approval before they go to the hosted database, and `npm run embed:missing` needs OpenAI credits.
