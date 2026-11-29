# Icarus Implementation Plan

This plan turns the Icarus roadmap into concrete build steps. It settles the architecture questions up front, so each phase can be built and checked without stopping to redesign anything.

**Core demo:** a dormant customer (James Miller) who wanted an AWD performance sedan three months ago is found with a natural-language search, matched to a newly arrived BMW M340i xDrive, shown with evidence quoted from his original conversation, and turned into a follow-up opportunity for a salesperson.

---

## Build status

All nine phases (0–8) are built, each on its own branch (`phase-1-database` … `phase-8-polish`), stacked in order.

| Phase | Status |
|-------|--------|
| 0–3, 5–8 | Built and verified by unit tests, `verify:db` and the smoke test |
| 4 (AI) | Built. The rule-based fallbacks are verified. The live OpenAI paths are **not yet verified** because the account had no credits; run `npm run check:ai`, `npm run process:all` and `npm run eval:extraction` once credits are added |

Decisions made during the build that differ from the original plan below:

- **D21:** The automation engine runs with the signed-in user's database client, not the service role. Scheduled runs sign in as a manager of each dealership (`lib/supabase/impersonate.ts`), so RLS still isolates tenants.
- **D22:** Proactive insights are computed live on each page load and are not stored. Only saved manager questions are stored in `insights`.
- **D23:** When the AI model is unavailable, questions are interpreted by a rule-based parser (`lib/search/criteria.ts`) so search and insights keep working.
- **D24:** A stated body type is a hard requirement in matching unless the customer asked for that exact model by name.
- **D25:** Seeded opportunities are scored by the matching engine at seed time, not hand-written.
- **D26:** `/customers/matches` lists saved opportunities, with a "Find new matches" button. Live, unsaved matches appear on the customer profile and in the inventory "buyers" panel.
- **D27:** Light and dark themes sharing a gold accent and condensed uppercase headings, defined as tokens in `app/globals.css`; charts and badges read the tokens. Dark is the default. A toggle in the top-right corner switches the `dark` class on `<html>` and saves the choice in the browser; a small script in the root layout applies it before first paint. Each page has one job: Overview is the manager's action list (four counts that link to where the work is done, plus two lists), and totals, the aging chart and trends live on Analytics. Insight cards appear only on Insights and run history only on Automations.
- **D28:** Customer portal. Customers sign up themselves and get an auth user marked `account_type: customer` in app metadata, linked from `customers.auth_user_id`. They have no row in `users`, so RLS denies them everything; the portal goes through `lib/portal/data.ts` with the service-role client, scoped to the signed-in customer. Portal answers are stored as an inbound conversation plus preferences that quote it, so they flow through the same profile and matching code. Sign-up never links to an existing customer record.
- **D29:** The staff app is cut to five pages (Today, Follow-ups, Customers, Inventory, Insights; salespeople see two). Leads merged into Customers (stage is a column), Analytics into Insights (two charts), plain-language search sits behind one button on Customers, Automations moved to the account menu, and the saved-alerts feature was removed because nothing acted on it.
- **D30:** The demo inventory is real, captured from August Luxury Motorcars' public listing by `scripts/scrape-inventory.ts` (robots-allowed pages only, facts only). Demo customers were rewritten so their stories fit those vehicles; the dealership name and people stay fictional. Days on the lot are estimated and equipment lists are empty. The model-year floor moved from 1980 to 1900. The portal shows each listing's main photo by linking to it (`vehicles.image_url`); photos are never copied or proxied.
- **D31:** The `phase-10-customer-marketplace` branch is merged. Its public `/shop` page is kept as the front door for buyers, with three changes: no anonymous sign-in (saving a profile needs a customer account, and the unsaved draft is carried into sign-up), recommendations come from the `vehicles` table rather than opt-in listings, and scoring uses the shared matching engine with embedding similarity as one factor when the AI provider is available. Its `marketplace_listings`, `shopper_profiles` and rate-limit tables stay in the schema unused.
- **D32:** Managers are the only staff who sign in (CRM simplification, `docs/CRM_SIMPLIFICATION_PLAN.md`). `current_dealership_id()` returns a dealership for managers only, so RLS hides everything from any other staff role; the proxy and the sign-in action also end such sessions. The `salesperson` enum value and rows stay so history keeps its authors.
- **D33:** Former salespeople's records are moved by `reassign_salesperson_records()`: to the manager when the dealership has exactly one, otherwise listed in `ownership_reviews` for a manager to assign from the Board. Unread notifications move; read ones, completed tasks and authorship never do. Sign-in is disabled with Supabase's reversible ban. Run by the seed and by `npm run retire:salespeople`.
- **D34:** The Board (the Phase 7 board view of `/admin/leads`, removed in Phase 10, restored from git) is the manager's home at `/admin/board`; Today is gone and `/admin` redirects there. Drag-and-drop uses `@dnd-kit/core` for keyboard and touch support; the stage dropdown stays as a fallback.
- **D35:** Insights shows one card per customer–vehicle pair from the unchanged matching engine, with open/create opportunity as the only action. Questions narrow the cards through the URL. The Follow-ups page, the proactive insight panels, the demand-gap insight and the trend charts were removed (and Recharts with them); `/customers/matches` redirects to Insights' open-opportunity filter. Inventory is cards.
- **D36:** Saved alerts are back (removed in Phase 10), without the options that never did anything (frequency, notifying the customer, features). The new-inventory automation now notifies the customer's manager once per alert and matching vehicle.
- **D37:** Board columns are Dormant, New, Interested, Follow-up Required and In talks (new `in_talks` enum value). "Sold" is the existing `converted` stage, relabelled: it marks the customer purchased and takes them off the board. Lost and Re-engaged are no longer offered (the values stay for history). Insights shows nothing until a question is asked, and cards have no Details button: the opportunity sheet holds the reasons and evidence. The demo is cut to 20 customers (18 open leads) so the board is readable.
- **D38:** Phase 12 audit (`docs/MATCHING_AND_MATCH_MAP_PLAN.md`): a McLaren request showed Chevrolets because brand names were title-cased ("McLaren" became "Mclaren") and compared exactly, typos were never corrected, and "around $X" / "newer than YEAR" were not read. Brands now normalize to one canonical spelling with aliases, and misspellings are corrected against the dealership's own stock with pg_trgm (`resolve_vehicle_terms`, migration 12), only when one name is clearly closest.
- **D39:** Every preference has a strength (required, preferred, flexible; migration 11). Required ones exclude vehicles; the others are scored. Brands and models a customer only mentioned are preferred, so a request for a McLaren shows McLarens and not other sports cars, and a buyer who named BMW and Mercedes is not shown an Audi as a good match. Body type, minimum year and maximum mileage default to required.
- **D40:** Matching stays a weighted sum (relevance 35, meaning 30, budget 15, year 10, specs 10; readiness is a separate tie-break, not part of the fit). Reciprocal rank fusion was considered and kept only for search, where it merges ranked lists; matching scores pairs, and a weighted sum explains itself factor by factor. When there are no embeddings the meaning factor is left out and the rest rescaled, never guessed. Screens show tier words (Strong, Good, Possible match), not numbers.
- **D41:** The Match map is one page with three views (per customer, all matches, vector map) reading the same `lib/matching/service.ts` as Insights, so the two never disagree. The vector map projects the existing embeddings with PCA (deterministic, no new library). The plan's separate `embed:missing` script became a `--missing-only` flag on `process:all`, so there is one embedding pipeline.
- **D42:** Insights questions read vehicle age: explicit years, decades ("1960s") and age words ("classic", "vintage": 30+ years old; "antique": 45+; set in `VEHICLE_AGE_WORDS`). Whatever a question says about vehicles (brand, model, type, drivetrain, fuel, price, years) now limits the answer: a demand question ranks only those vehicles, a customer question's best matches are only those vehicles, and the cards below follow the same filter. Before, "vintage cars with the most customer matches" ranked every match and answered with a 2020 C-Class.
- **D43:** Every vehicle in the demo inventory has at least one matching customer. 25 background customers were added (45 in total, replacing D37's 20; 47 after D46), each asking about vehicles no one else wanted, so the Match map and Insights have no unmatched stock. `verify:db` and the smoke test check the new counts.
- **D44:** Vague questions ("track car") are read by the AI into a plain interpretation, a concrete search text, keywords, and hinted body types and drivetrains, shown as "Read as" in Understood as. Hints only order results; filters come solely from what the question states. Meaning matches must also score within 0.04 of the best hit (0.05 on the shop page), because every car conversation is somewhat similar to every car question and the fixed 0.3 floor let in about half the customers.
- **D45:** Vague questions are read as vehicle traits instead of the AI's own words (replacing D44's free-text interpretation and hints). `lib/matching/traits.ts` derives traits (aspiration, engine layout, fuel grade, transmission, trim character, body, drivetrain, era, price and mileage bands) from the listing columns; facets a listing doesn't describe are unknown, not "no". The AI picks from the traits in the dealership's stock and code drops anything else. Cars fit when they meet 60% of the checkable reading; customers qualify through their own words or a strong match on a fitting car. Linked customers only need to pass the question's customer filters (status, purchased, intent, contact), since a fitting car already meets its vehicle filters. The reading travels in the answer link (`reading=`), so each card says which traits its car has. Traits are derived per question with no migration; see `docs/GROUNDED_QUESTIONS_PLAN.md`. D44's close-to-best similarity rule stays.
- **D46:** Live demo of "the right car arrives for a forgotten customer" (scenario S12). Two dormant background customers, Rachel Cohen and Mei Lin, were added (47 in total), each asking for a car not in stock. Inventory has a **Demo arrivals** button, shown only when `DEMO_ARRIVALS=true`, that adds a prepared, invented vehicle (`lib/demo/arrivals.ts`) through the same insert path as **Add vehicle**, so embedding and the new-inventory automation run unchanged. A unit test checks that neither customer has a strong match in seeded stock and that each arrival is a strong match. Saving the portal form now also saves the customer's strong matches as opportunities (scoped to that customer and dealership), so a new sign-up shows up with matches on the manager's side without anyone pressing "Find new matches".
- **D47:** Matches are recorded as they happen. A new `match_events` table (migration 13, RLS, unique per customer, vehicle and cause) logs each good-or-better match with its cause: a vehicle added, a customer's first portal answers (`customer_signed_up`) or later ones (`preferences_updated`). `lib/matching/record.ts` writes the events and saves strong ones as opportunities without overwriting existing ones. Only event-triggered runs record events; **Run now** and scheduled runs re-check everything and keep the old behaviour (strong matches become opportunities), so the feed never shows a re-check as something new.
- **D48:** Customers are matched when they save the portal form, through the same new-match automation as vehicles. Portal logins have no RLS access, so the run signs in as the dealership's longest-serving manager (`createClientForUser`, as the cron job does) after the response is sent. The manager gets one message per customer summarizing their matches from a good match up (`customerMinScore`, default 65), because a brand-only request ("Porsche") scores about 75 and never reached the 80 bar for an opportunity. Sign-up itself also notifies ("New customer: … signed up"). Notifications use tier words, not scores. Plural brand names ("Porsches") are now read as the brand.
- **D49:** A **New matches** page (`/admin/matches`, third in the sidebar) shows the events newest first, filtered and paginated in Postgres by cause, tier and "new since my last visit". It refreshes itself every 10 seconds while visible (polling, not Supabase Realtime, so no publication change is needed); "last seen" is stored per manager in `match_feed_reads` when they leave the page, which drives the highlight and the sidebar count (polled every 20 seconds). Insights answers questions and the Match map shows the current state; neither shows when or why a match appeared, which is the reason for the page.

## 0. Current state and prerequisites

**Repo state (as of 2026-11-27):** `BCHacks26/` holds one commit with a Python `.gitignore`. Remote: `github.com/bobtrolledu/BCHacks26`. There is no application code yet.

**Machine state:** Node.js, Docker, the Supabase CLI and psql are not installed. Homebrew is installed.

**Things to do once, before Phase 0:**

| # | Item | Who |
|---|------|-----|
| 1 | `brew install node` (Node 22 LTS or newer) | You, or Claude with your OK |
| 2 | Create a **hosted** Supabase project at supabase.com. Without Docker, a local Supabase stack isn't an option. | You |
| 3 | Copy the project URL, the anon (publishable) key, the service-role key and the DB password | You |
| 4 | Get an OpenAI API key with access to a chat model and `text-embedding-3-small` | You |
| 5 | Run `npx supabase login` in a terminal; it opens a browser to authenticate | You |

---

## 1. Architecture decisions

These choices fill gaps or resolve conflicts in the roadmap. Each one is final unless something breaks.

| # | Decision | Reason |
|---|----------|--------|
| D1 | The Next.js app lives at the **repo root** (`BCHacks26/`), not in a nested `icarus/` folder | One package, simpler Vercel deploy |
| D2 | Use a **hosted Supabase** project. Apply migrations with `npx supabase db push` and generate types with `npx supabase gen types` | No Docker on this machine |
| D3 | `public.users.id` **is** `auth.users.id` (1:1 foreign key). Roles: `manager`, `salesperson` | Avoids two separate identities |
| D4 | Add **4 tables** to the 13 in the roadmap: `conversation_extractions`, `customer_preferences`, `opportunity_evidence`, `notifications` | Schema rules 5–7 call for preference provenance and evidence stored as rows with foreign keys, and automations need somewhere to put "notify salesperson" |
| D5 | `customer_preferences` is the **source of truth**: one row per preference fact, each linked to its source conversation with a confidence score. `customer_profiles` is a **derived snapshot** (summary plus array columns for fast filtering) that gets rebuilt from those rows | Keeps contradictions and history; filtering stays cheap |
| D6 | Conversations are **immutable**: a trigger blocks any `UPDATE` to `content`, `occurred_at`, `type` or `customer_id` | Schema rule 4 |
| D7 | The seed data includes **hand-written "ground truth" preferences** (`source='seed'`) | Phase 3 can show real profiles before the AI exists, and Phase 4 gets something to grade the AI extraction against |
| D8 | Seed dates are **relative to now** (`daysAgo(92)`) | "Three months ago" stays true on demo day |
| D9 | **Leads are customers**, tracked in `customers.lead_status` with the 7 roadmap statuses. **Opportunities are customer × vehicle pairs**, with their own status | The roadmap mixes the two concepts; this separates them |
| D10 | Matching is a **deterministic TypeScript function**. It scores pairs live, in memory (about 50 × 30 pairs, which is fast). Only strong or accepted matches are saved as `opportunities`, with a unique `(customer_id, vehicle_id)` | No extra "matches" table; idempotent by construction |
| D11 | Match explanations are **built from code**: each scoring factor emits a reason linked to the preference row and conversation excerpt behind it. The LLM may reword the reasons later but never adds facts | Prevents made-up explanations (dev rule 13) |
| D12 | Embeddings use `text-embedding-3-small` with **1536 dimensions**, an HNSW cosine index, and a `match_embeddings` SQL function called through RPC | One model and dimension throughout |
| D13 | The chat model is set by an env var (`OPENAI_CHAT_MODEL`) and called with **Structured Outputs** (JSON schema), then validated a second time with Zod | Model can be swapped without code changes |
| D14 | **Reads** happen in Server Components through the session-bound Supabase client, with RLS enforced. **Writes** go through route handlers under `app/api`. The service-role client is used **only** in seed scripts and the cron/automation runner, inside files marked `import 'server-only'` | Keeps secrets on the server; RLS stays meaningful |
| D15 | Auth is Supabase email + password, with seeded demo accounts (1 manager, 3 salespeople). Middleware protects `/customers` and `/admin`. Only managers can open `/admin` | `/login` is in the route list, but no phase in the roadmap builds it, so it goes in Phase 2 |
| D16 | Automations run from **in-process events** (vehicle created, profile updated), from a **Vercel Cron** route protected by `CRON_SECRET`, and from a **"Run now"** button for the demo | No queue infrastructure needed |
| D17 | Three dependencies are added beyond the roadmap stack: `papaparse` (CSV import), `vitest` (unit tests), `tsx` (running TypeScript scripts). There is **no drag-and-drop library**: the Kanban view changes status through a dropdown | Smallest set that does the job |
| D18 | There are **no hot-linked car photos**. Vehicle cards show an icon for the body type | Avoids licensing problems and broken images |
| D19 | **Next.js 16 with Cache Components** (the scaffold's default) is kept. Request-bound reads go inside `<Suspense>` with skeleton fallbacks. Auth refresh lives in `proxy.ts`, which replaces `middleware.ts` | This is where the framework is heading, and it gives loading states by default |
| D20 | Env vars are validated with Zod in `lib/env/` (`public.ts` and `server.ts`, where `server.ts` is server-only). shadcn's `cn` helper lives in `lib/utils.ts` | Fails fast with key names only; follows shadcn's convention |

---

## 2. Project layout

```
BCHacks26/
├── app/
│   ├── (auth)/login/page.tsx
│   ├── customers/            page, [id], search, alerts, matches
│   ├── admin/                page, insights, leads, inventory, automations, analytics
│   ├── api/                  route handlers (listed per phase below)
│   ├── layout.tsx
│   └── page.tsx              redirects by role
├── components/
│   ├── ui/                   shadcn
│   ├── layout/               Sidebar, TopBar, PageHeader, EmptyState
│   ├── customers/  admin/  inventory/  shared/   (DataTable, StatCard, ScoreBadge, EvidenceQuote)
├── lib/
│   ├── supabase/             client.ts, server.ts, admin.ts (server-only), middleware.ts
│   ├── db/                   typed query helpers per domain
│   ├── ai/                   openai.ts, schemas.ts, prompts.ts, extract.ts, profile.ts, embed.ts, criteria.ts
│   ├── matching/             normalize.ts, weights.ts, score.ts, explain.ts, run.ts
│   ├── search/               hybrid.ts
│   ├── insights/             query.ts, proactive.ts
│   ├── automations/          engine.ts, templates/{newInventoryMatch,dormantRecovery,highIntent}.ts
│   └── utils/
├── types/database.ts         generated by the Supabase CLI
├── scripts/
│   ├── seed/                 data/*.ts (hand-written scenarios), seed.ts, reset.ts
│   ├── process-all.ts        runs AI extraction + embeddings on every conversation
│   └── eval-extraction.ts    compares AI extraction against the seed ground truth
├── supabase/migrations/      0001_extensions.sql, 0002_core.sql, 0003_rls.sql, 0004_functions.sql
├── tests/                    vitest: matching, normalize, profile aggregation, schemas
└── docs/IMPLEMENTATION_PLAN.md
```

**Environment variables** (`.env.local`, git-ignored; `.env.example` is committed):

```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=        # server only
OPENAI_API_KEY=                   # server only
OPENAI_CHAT_MODEL=
OPENAI_EMBEDDING_MODEL=text-embedding-3-small
CRON_SECRET=
DEMO_USER_PASSWORD=               # used by the seed script for demo accounts
```

**npm scripts:** `dev`, `build`, `lint`, `typecheck` (`tsc --noEmit`), `test` (vitest), `db:push`, `db:types`, `seed`, `process:all`, `eval:extraction`.

---

## 3. Database schema

### Enums
`user_role` (manager, salesperson) · `customer_status` (active, dormant, purchased, lost) · `lead_status` (new, interested, follow_up_required, dormant, re_engaged, converted, lost) · `conversation_type` (email, sms, call, note) · `conversation_direction` (inbound, outbound, internal) · `pref_category` (make, model, body_type, drivetrain, fuel_type, transmission, feature, budget_min, budget_max, mileage_max, year_min, use_case) · `pref_polarity` (include, exclude) · `data_source` (seed, ai, manual, csv) · `intent_level` (low, medium, high) · `vehicle_status` (available, pending, sold) · `opportunity_status` (new, contacted, interested, dismissed, won, lost) · `embedding_type` (conversation, customer_profile, vehicle) · `task_status` (open, done, dismissed) · `automation_template` (new_inventory_match, dormant_lead_recovery, high_intent_customer) · `run_status` (success, skipped, failed)

### Tables
Every table has `id uuid pk default gen_random_uuid()`, `created_at`, and `updated_at` where the row can change. Every table except `dealerships` has `dealership_id`.

| Table | Key columns | Notes |
|-------|-------------|-------|
| dealerships | name, timezone | |
| users | id → auth.users, full_name, email, role | |
| customers | first/last_name, email, phone, assigned_user_id, status, lead_status, last_contacted_at, purchased_at, contact_consent, consent_recorded_at | Only `contact_consent` permits notifying the customer directly |
| conversations | customer_id, user_id?, type, direction, subject, content, occurred_at, source | Immutable (trigger); `tsvector` generated column with a GIN index for keyword search |
| conversation_extractions | conversation_id, model, prompt_version, raw_output jsonb, summary, purchase_intent, purchase_timeline, trade_in, confidence | Unique (conversation_id, prompt_version) |
| customer_preferences | customer_id, conversation_id?, extraction_id?, category, polarity, value_text, value_number, normalized_value, confidence, evidence_quote, stated_at, source, is_active, superseded_by? | Source of truth for preferences |
| customer_profiles | customer_id (unique), summary, purchase_intent, purchase_timeline, trade_in, budget_min/max, budget_flexible, preferred_makes[], preferred_body_types[], preferred_drivetrains[], excluded_makes[], excluded_body_types[], desired_features[], conflicts jsonb, generated_at, source | Derived snapshot; GIN indexes on the arrays |
| vehicles | vin, stock_number, year, make, model, trim, body_type, drivetrain, fuel_type, transmission, engine, mileage, price, exterior_color, features[], description, status, acquired_at | "Days in inventory" is computed from `acquired_at` |
| embeddings | content_type, source_id, chunk_index, content, embedding vector(1536), model | Unique (content_type, source_id, chunk_index); HNSW index |
| customer_alerts | customer_id, created_by, makes[], models[], body_types[], drivetrains[], budget_min/max, mileage_max, year_min, features[], frequency (instant/daily/weekly), notify_customer, is_active, last_triggered_at | `notify_customer` is rejected unless the customer has consent recorded |
| opportunities | customer_id, vehicle_id, assigned_user_id, score, suitability_score, intent_score, score_breakdown jsonb, reasons text[], explanation, status, source, priority | Unique (customer_id, vehicle_id) |
| opportunity_evidence | opportunity_id, conversation_id, preference_id?, excerpt | |
| insights | kind (proactive/query), created_by?, title, query?, criteria jsonb, summary, customer_count, result jsonb, suggested_action, category, is_saved, frequency (none/daily/weekly), last_run_at | `result` stores a snapshot of matched IDs and evidence |
| automations | template, name, is_enabled, config jsonb (threshold, days), last_run_at | One row per template per dealership |
| automation_runs | automation_id, trigger (event/schedule/manual), trigger_ref, status, items_created, details jsonb, started_at, finished_at | |
| tasks | customer_id, opportunity_id?, assigned_user_id, automation_run_id?, type, title, description, due_at, status, priority, dedupe_key | Partial unique index on dedupe_key `where status='open'` |
| notifications | user_id, type, title, body, link, read_at, automation_run_id? | Shown in a bell menu in the top bar |

### SQL functions (in `0004_functions.sql`)
- `current_dealership_id()`: `security definer`; looks up the caller's `users.dealership_id`. Every RLS policy uses it.
- `match_embeddings(query vector, types embedding_type[], match_count int, min_similarity float)`: returns source_id, content_type, content and similarity, limited to the caller's dealership.
- A trigger that sets `updated_at`, and the trigger that keeps conversations immutable.

### RLS
RLS is enabled on every table. Policy: `dealership_id = current_dealership_id()` for select, insert and update. Writes to `automations` and `insights` (saving) are allowed only for managers. The service role bypasses RLS, and only seed and cron code uses it.

---

## 4. Seed scenarios (Phase 1)

The data is hand-written in `scripts/seed/data/`, not generated randomly. Target size: 1 dealership, 4 users, about 40 customers, about 28 vehicles, about 120 conversations, about 12 seeded opportunities. Each designed scenario below doubles as a **test case** for matching and search.

| # | Scenario | What it tests | Expected result |
|---|----------|---------------|-----------------|
| S1 | **James Miller**: emailed 92 days ago about a sporty AWD sedan, BMW or Audi, about $80k, with a trade-in; never bought. A **BMW M340i xDrive** arrived 3 days ago | Core demo | Strong match (≥80), with evidence from the email |
| S2 | **Contradiction**: wanted a compact SUV 4 months ago, then said "actually only sedans now" 3 weeks ago | Recent preference wins | Matches a sedan; SUV is not recommended |
| S3 | **Explicit exclusion**: family says "absolutely no SUVs" and wants 7 seats | Exclusion beats similarity | Minivan recommended; no SUVs ever |
| S4 | **Porsche 911 enthusiast**: put off buying until a Q1 bonus. A 911 Carrera is in stock | "Postponed purchase" insight plus a match | Shows up in the 911 query and the postponed query |
| S5 | **Budget stretch vs. strict**: two truck buyers with a $45k cap ("could stretch a bit" vs. "hard limit"). Truck price is $48.5k | Budget flexibility | Flexible buyer: penalized match; strict buyer: excluded |
| S6 | **EV buyer**: asked about range and has a home charger. An Ioniq 5 has sat **97 days** | Aging-inventory insight | Appears under "customers matching aging inventory" |
| S7 | **Demand gap**: 8 customers want AWD SUVs; only 2 are in stock | Demand-gap insight | Insight count is computed from data |
| S8 | **High intent, not contacted**: 4 customers said "ready this month" but haven't been contacted in 20+ days | High-intent automation plus attention insight | Flagged |
| S9 | **Already purchased**: a customer bought a car last month | Negative control | Never matched |
| S10 | **Vague browser**: "just looking, no idea yet" | No made-up preferences | Profile has no preferences and low intent |
| S11 | **Dormant 60+ days**: 6 customers | Dormant-recovery automation | Tasks created, no duplicates on a second run |
| S12 | **New arrival for a dormant buyer**: Rachel Cohen (AWD BMW M5), Mei Lin (electric Porsche Taycan) | Demo arrivals → new-inventory automation | No strong match in seeded stock; the prepared arrival is a strong match and becomes an opportunity |

Other inventory: 5–6 vehicles aged 60–120 days, with a mix of sedans, SUVs, trucks, sports cars, luxury cars and EVs. The rest of the customers fill in realistic background data.

---

## 5. Phases

Every phase ends with this **definition of done**:
1. `npm run typecheck`, `npm run lint` and `npm test` pass.
2. `npm run build` succeeds.
3. The new routes are opened in the in-app browser and checked against real data.
4. A short report: files changed, setup steps needed, anything left unfinished.
5. A commit on a feature branch. Then **stop and wait for the go-ahead** on the next phase.

### Phase 0: Initialization (~45 min)
1. Install Node if it's missing (with your approval).
2. Run `npx create-next-app@latest .` (TypeScript, App Router, Tailwind, ESLint, no `src/`, `@/*` alias).
3. Replace the Python `.gitignore` with a Node/Next one that keeps `.env*` ignored and allows `.env.example`.
4. Install `@supabase/supabase-js`, `@supabase/ssr`, `zod`, `openai`, `recharts`, `papaparse`, `server-only`. Dev dependencies: `vitest`, `tsx`, `@types/papaparse`, `supabase` (CLI).
5. Run `npx shadcn@latest init` and add: button, card, badge, table, input, select, dialog, sheet, dropdown-menu, tabs, textarea, label, separator, skeleton, sonner, tooltip, avatar, popover, command, switch, slider.
6. Create the folder structure, `lib/supabase/{client,server,admin}.ts`, `.env.example` and the npm scripts.
7. Run `npx supabase init` and `npx supabase link --project-ref …`.
8. Build a basic shell layout with placeholder `/customers` and `/admin` pages.
9. Add `/api/health`, which runs a trivial Supabase query to prove the connection works.

**Done when:** `npm run dev` serves both routes; `/api/health` returns ok; no secret appears in the client bundle (grep `.next/static` for the service key name).

### Phase 1: Database and seed data (~1.5 h)
1. Write migrations `0001`–`0004` as specified in section 3, then `npm run db:push` and `npm run db:types`.
2. Write the seed data files covering scenarios S1–S11, plus `seed.ts`. Seeding uses the service role, is idempotent (it wipes the dealership's rows, then inserts), creates the auth users through the admin API, and inserts preferences with `source='seed'` that are linked to their conversations. Customer profiles are built by the deterministic aggregator (`lib/ai/profile.ts`, the non-LLM part, written now).
3. Seed about 12 opportunities, including James → M340i.
4. Run quick checks with a script: row counts, and fetching James's profile, preferences and conversations through RLS as a demo user.

**Done when:** counts are in range; RLS blocks a request with no session; the S1–S11 records exist and are linked correctly.

### Phase 2: Frontend foundation and auth (~1.5 h)
1. Build Sidebar (dark), TopBar (user menu and notification bell), PageHeader, EmptyState, DataTable (sort, filter, paginate), StatCard, ScoreBadge, StatusBadge, EvidenceQuote and a FilterBar.
2. Add a workspace switcher between Customer Intelligence and Dealership Admin; the Admin option is hidden for salespeople.
3. Build `/login`, the auth middleware, the role redirect at `/`, and sign-out.
4. Create every route from section 2, each with a proper empty or loading state (`loading.tsx` and `error.tsx` per segment).
5. Check that the layout works at mobile width: the sidebar collapses into a sheet.

**Done when:** every route renders when signed in; a salesperson is redirected away from `/admin`; there are no dead buttons (anything not built yet is simply absent).

### Phase 3: Customer Intelligence (~2.5 h)
1. **`/customers`**: a server-side query with search (name, email, phone), filters (status, intent, budget range, last interaction), assigned salesperson, last contacted date, and the number of matching vehicles (from opportunities). Filters live in URL search params.
2. **`/customers/[id]`**: an overview card, the AI profile panel (each preference shows its confidence and a "source" popover with the quote and a link to the conversation; contradictions are marked), a conversation timeline (newest first, with a type icon, direction and source), a "Log conversation" dialog (`POST /api/conversations`), and recommended vehicles read from opportunities, each with score, reasons and evidence.
3. **`/customers/alerts`**: a list plus a create/edit dialog (`POST/PATCH/DELETE /api/alerts`) validated with Zod. The "Notify customer" switch is disabled unless the customer has consent recorded, and the server enforces the same rule.
4. **`/customers/matches`**: a table of opportunities with customer, vehicle, score, explanation, last contact, salesperson and status (status can be changed with `PATCH /api/opportunities/[id]`).

**Done when:** all four pages read from Supabase; the timeline order is correct; an alert can be created and survives a page reload; James's profile shows the M340i with evidence.

### Phase 4: AI conversation intelligence (~3 h)
1. **`lib/ai/schemas.ts`**: a Zod `ExtractionSchema`, converted to JSON Schema for Structured Outputs. Every preference includes `category`, `polarity`, `value`, `confidence` and `evidence_quote` (must be a verbatim substring of the conversation; the server checks this and drops any preference whose quote doesn't match). Unknown fields are `null`, never guessed.
2. **`lib/ai/extract.ts`** with `POST /api/ai/process-conversation/[id]`: calls the LLM, validates the result, stores a `conversation_extractions` row and inserts `customer_preferences` rows with `source='ai'`, then rebuilds the profile.
3. **`lib/ai/profile.ts`**: the aggregator, mostly deterministic. It groups preferences by category; when an explicit preference is newer than a conflicting one, the older one is marked `superseded_by` and set inactive. It records `conflicts`, follows budget changes over time, and calculates intent from the latest signals. Only the `summary` sentence comes from the LLM, and it is generated from the active preferences.
4. **`lib/ai/embed.ts`**: embeds each conversation (chunked if long), each profile summary combined with its active preferences, and each vehicle description combined with its attributes. Embeddings are upserted by (type, source_id, chunk).
5. **Ingestion**: manual entry (already built in Phase 3, which now also triggers processing) and CSV import (`POST /api/conversations/import`, parsed with papaparse and validated row by row). `npm run process:all` processes the seeded conversations.
6. **`lib/search/hybrid.ts`** with `POST /api/search`:
   1. The LLM turns the query into a Zod `SearchCriteria`: structured filters, a semantic text, and an intent (`customer_search | vehicle_demand | dormant_matches | postponed`).
   2. SQL filters run on `customer_profiles`.
   3. `match_embeddings` runs over conversations and profiles.
   4. Keyword search runs on the conversations `tsvector` column.
   5. The three result lists are combined with reciprocal rank fusion.
   6. The response returns each customer with evidence excerpts and the criteria that matched.
7. **`/customers/search`**: a search box, with a "How I read your query" panel showing the parsed criteria, and result cards with evidence quotes.
8. **`npm run eval:extraction`**: compares AI output against the seed ground truth (precision and recall per category; check that S2, S3 and S10 behave correctly).

**Done when:** `process:all` completes; embeddings exist for all three types; the query *"AWD performance sedan under $80,000, never purchased"* ranks James first, with a quote from his email; the eval shows no made-up preferences for S10.

### Phase 5: Inventory and matching engine (~2 h)
1. **`lib/matching/normalize.ts`**: maps synonyms to standard values (all-wheel drive/4MOTION/xDrive/quattro → AWD; crossover → SUV; and so on). It is applied to vehicles, preferences and alerts. Unit tests cover it.
2. **`lib/matching/score.ts`**: a pure function `scorePair(profile, prefs, vehicle, similarity) → { score, suitability, intent, breakdown, reasons[], excluded?: reason }`.
   - **Hard exclusions** (no score): the vehicle isn't available; its make or body type is in the customer's exclusions; the customer has purchased; the price is over budget_max (strict budget) or over budget_max × 1.10 (flexible budget).
   - **Weights** (in `weights.ts`, configurable): budget 25, vehicle preferences 25, semantic 20, drivetrain/specs 15, intent/timing 15. A factor with no data scores half its weight and adds a "not stated" note rather than a claim.
   - **Suitability** (the first four factors scaled to 0–100) and **intent** are stored and shown separately.
   - Tiers: strong ≥80, good 65–79; anything below 65 is not shown.
3. **`lib/matching/explain.ts`**: each reason carries `preference_id` → conversation excerpt. A plain-language template turns the reasons into the explanation text.
4. **`lib/matching/run.ts`** with `POST /api/matching/run` (scoped to `{customerId}` or `{vehicleId}` or all): loads profiles, vehicles and embeddings, computes similarity in TypeScript, and returns ranked matches.
5. **Opportunity creation**: `POST /api/opportunities` upserts on (customer_id, vehicle_id), saves the score, reasons and evidence rows, assigns the customer's salesperson, and sets status to `new`.
6. **`/admin/inventory`**: a table with filters, days-in-inventory badges (marked as aging at 60 days or more), an add/edit vehicle dialog, CSV import, and a "Potential buyers" drawer per vehicle (runs the matcher for that vehicle). Phase 3's recommendations and matches pages switch from seeded opportunities to the live matcher.
7. **Vitest tests for S1–S11**: James–M340i ≥80; S3 never gets an SUV; S5 flexible buyer penalized while strict buyer is excluded; S9 never matches; every reason links to a real preference.

**Done when:** all scenario tests pass; a CSV import adds vehicles that match immediately; explanations quote real conversations.

### Phase 6: Admin dashboard and AI insights (~2.5 h)
1. **`/admin`**: live KPIs (total customers, dormant customers, active opportunities, high-intent leads, inventory count, opportunities not yet contacted, leads recovered in the last 30 days), recent opportunities, leads needing attention, an inventory-aging chart (Recharts), the latest insights, and recent automation runs.
2. **`lib/insights/query.ts`** with `POST /api/insights/query`: reuses `SearchCriteria` and the hybrid search. Depending on the intent, it adds vehicle-demand aggregation, matching against current inventory, or postponed-purchase detection. Output is a structured `InsightResult`: title, summary, count, customers, vehicles, evidence and suggested action.
3. **`/admin/insights`**: a query box with example prompts, structured result cards (not a paragraph of text), and a "Create opportunities" action for selected customers.
4. **`lib/insights/proactive.ts`** with `POST /api/insights/generate`: produces three insights computed in SQL plus the matcher: *customers matching aging inventory*, *dormant high-intent leads*, *inventory demand gap*. Every number comes from the database.
5. **Saved insights**: a Save button with frequency; `PATCH /api/insights/[id]`; the cron route re-runs saved insights when they're due and posts the result to the dashboard.

**Done when:** no KPI is hard-coded; all 5 example queries from the roadmap return structured results; proactive insight counts match direct SQL counts.

### Phase 7: Leads and automations (~2 h)
1. **`/admin/leads`**: a table view and a Kanban view (columns are the 7 lead statuses; status changes through a dropdown). Shows original interest, intent, last contact, matched inventory, salesperson and next action (the next open task). `PATCH /api/customers/[id]/lead-status`.
2. **`lib/automations/engine.ts`**: `runAutomation(template, trigger, ref)` checks that the automation is enabled, opens an `automation_runs` row, runs the template, and records the counts or the error.
   - **New inventory match**: called after a vehicle is created or imported. For matches scoring ≥ the threshold (default 80) it upserts an opportunity and notifies the salesperson.
   - **Dormant recovery**: runs on schedule or manually. For customers not contacted in at least 60 days who haven't purchased, it creates a follow-up task (`dedupe_key = dormant:{customer}:{yyyy-mm}`) and sets the customer to `dormant` for review.
   - **High intent**: called after a profile is rebuilt. If intent is high, it notifies the salesperson and sets the opportunity priority.
3. **`/admin/automations`**: three template cards with an enable switch, threshold/days config, "Run now", and a run history table.
4. **`GET /api/cron/automations`**: checks the `CRON_SECRET` bearer token; `vercel.json` schedules it daily.
5. **Safety**: no external messages are ever sent; anything customer-facing is a task or draft that needs a salesperson's approval.

**Done when:** each template runs and is logged; running each template twice creates no duplicates; disabled automations log `skipped`.

### Phase 8: Polish, testing and demo (~2 h)
1. Click through every route at desktop and mobile widths in the in-app browser.
2. Run the extraction eval with missing and contradictory inputs, plus 5 rewordings of the demo query.
3. Review the error, loading and empty states on every page.
4. Security check: grep the client bundle for secrets; confirm RLS by querying with another dealership's user (seed a second, small dealership for this).
5. Add a `seed:demo` reset script that restores a clean demo state in under a minute.
6. Write `docs/DEMO.md` with the script: Dashboard → Insights query → James's profile → M340i match → create opportunity → Automations "Run now".
7. Write the README: setup, env vars, scripts, architecture summary.
8. Deploy to Vercel (needs your approval and account), set the env vars, and add the cron.

---

## 6. Schedule and cut line

| Phase | Est. | Running total | Priority |
|-------|------|---------------|----------|
| 0 Init | 0.75 h | 0.75 | Essential |
| 1 DB + seed | 1.5 h | 2.25 | Essential |
| 2 Shell + auth | 1.5 h | 3.75 | Essential |
| 3 Customer Intelligence | 2.5 h | 6.25 | Essential |
| 4 AI intelligence | 3 h | 9.25 | Essential |
| 5 Matching | 2 h | 11.25 | Essential |
| 6 Admin + insights | 2.5 h | 13.75 | Essential |
| 7 Leads + automations | 2 h | 15.75 | High |
| 8 Polish + demo | 2 h | 17.75 | Essential (demo prep) |

**If time runs short, cut in this order:** `/admin/analytics` (keep only the dashboard chart) → Kanban view (keep the table) → saved/recurring insights → alert frequency scheduling (keep alerts as saved criteria) → CSV import for conversations (keep manual entry) → automation #3. **Never cut:** S1 end-to-end, evidence-backed explanations, hybrid search.

**Splitting work across teammates (optional):** after Phase 1 is merged, the UI (Phase 2 → 3) and the AI work (Phase 4 `lib/ai` + `lib/search`) don't touch the same files and can be built at the same time. Phase 5's `lib/matching` can also start once the schema exists.

---

## 7. Risks

| Risk | Mitigation |
|------|------------|
| LLM extraction is unreliable on demo day | The seed ground-truth preferences mean the demo works even if AI processing isn't rerun; extraction results are stored, not regenerated live |
| OpenAI latency during the live search | Run the demo query once beforehand; show a loading skeleton; cache criteria parsing by query hash |
| Semantic scores are uncalibrated | The semantic factor is only 20% and is clamped; scenario tests lock in the expected rankings |
| RLS slows development | Policies all use the single `current_dealership_id()` helper; scripts use the service role |
| Supabase free-tier project paused | Open the project the day before; `seed:demo` restores the data |
