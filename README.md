# Icarus

Icarus turns forgotten dealership conversations and aging inventory into sales opportunities.

It reads past customer conversations, works out what each customer wanted, matches them to vehicles in stock right now, and creates follow-up opportunities for salespeople. Every claim it makes links back to the customer's own words.

**The core idea:** James emailed three months ago asking for a sporty AWD sedan under $100,000. Nothing fit, and he was forgotten. Now a Mercedes-AMG C 63 is on the lot. Icarus finds James, shows why he matches, quotes his original email, and puts the follow-up in front of his salesperson.

## What it does

The app has two sides, and each is kept deliberately small.

**Staff app** (managers are the only staff who sign in)

- **Board** (home page): every open lead as a card in its stage: Dormant, New, Interested, Follow-up Required, In talks. Choose **Sold** on a card to record the purchase and take it off the board. Drag a card to another column to move it; the change is saved at once and put back if saving fails. Keyboard users pick a card up with space and move it with the arrow keys, or use the stage dropdown on the card.
- **Insights**: ask a question in plain language (or pick an example); nothing is shown until you do. The answer appears as customer–vehicle cards from the matching engine: buyer, vehicle photo, price and one line on why it fits. Each card has one action, "Open opportunity" (status, full reasons and the customer's own words) or "Create opportunity" (repeat clicks never make a second one). Words about the vehicles narrow the answer: "vintage cars with the most matches" ranks only cars 30 or more years old, and "customers interested in Chevrolets" shows only Chevrolet matches. Vague questions ("track car", "a work truck") are read as traits the cars actually record (twin-turbo engine, premium fuel, manual, performance trim, coupe…), worked out from each listing's engine, trim and transmission text. "Understood as" shows the reading and how many cars fit, and "Why these cars fit" and a "Fits your question" line on each card quote the listing words behind each one. Facts about the car in the same question ("RWD under $200,000") are met by the car, so buyers of fitting cars count even if they never said them. Words no recorded trait captures are named instead of guessed at. Filter the answer by customer, vehicle, fit, budget, aging stock, ready-to-buy customers, and whether anyone has acted yet; save questions to re-run.
- **New matches**: every customer–vehicle match as it is found, newest first, with what caused it: a vehicle added to inventory, or a customer signing up or changing what they want in the portal. Each card shows the fit in words, the reasons and the customer's own words, and opens the customer or saves the match as an opportunity. The page refreshes itself every 10 seconds, highlights matches newer than your last visit, and the sidebar shows how many you have not seen. Strong matches are also saved as opportunities and announced in the bell.
- **Match map**: the same matches as Insights, drawn as connections, in three views. *Per customer* (the default) puts one customer against every vehicle in stock: their matches joined by lines, vehicles that came close and what fell short, and every other vehicle with the one reason it was ruled out. *All matches* shows customers and vehicles in two columns with a line for each match (a dozen of each at a time, with **Show more**). *Vector map* places embedded customer profiles and vehicles by meaning, with lines to their matches when one is selected; it shows how many still need an embedding until `npm run embed:missing` has run. Choosing a customer, vehicle or line opens the explanation and the same opportunity action as Insights; the selection is kept in the address so a reload or a shared link shows the same thing.
- **Customers**: one list with what each customer wants, last contact and stage (editable in place). A customer's page shows their preferences, each linked to the quote it came from, matching vehicles and the full conversation history, never altered. "Find by what they said" searches customers in plain language with evidence.
- **Inventory**: vehicle cards, oldest first: photo, year, make and model, price, availability (editable) and the customers each one suits. Add vehicles one at a time or by CSV.
- **Alerts**: what a customer is waiting for. When a vehicle in stock fits, the customer's manager gets a notification, once per vehicle.
- **Automations**: three rules with an on/off switch and a run history.

**Customer side** (for car buyers)

- **Shop** (`/shop`, public): describe what you need in your own words, with optional budget, body style and drivetrain, and see matching vehicles from the live inventory with photos, a fit score and the reasons. No account is needed to look, and nothing about the visitor is stored.
- **Saving needs an account.** "Create an account to save" leads to `/signup`; what the visitor entered comes with them and becomes their saved profile. A new account becomes a new lead that staff see straight away.
- **What I want**: one short form (type, budget, brands, fuel, all-wheel drive, timing). The free-text part is read by the same rules as staff search, so "a Porsche Boxster under $60k" counts without ticking anything. It is stored as a message from the customer, so staff see it in the conversation history and it feeds the same matching.
- **For you**: vehicles in stock that fit, with the reasons.
- **All vehicles**: everything for sale, with two filters.
- **I'm interested**: one button per vehicle. It creates a priority task and a notification for staff and marks the opportunity as interested. Nothing is sent to anyone outside the dealership.

**Inventory data.** The demo inventory is real: 68 vehicles captured from the public listing of August Luxury Motorcars (Kelowna, BC) by `npm run scrape:inventory`. Only facts are kept (year, make, model, trim, specs, mileage, price), plus the address of each listing's main photo. The customer portal shows those photos by loading them straight from August's website; the pictures are not copied into this repo or re-served by the app, and the dealership's descriptions are not used. The customers, conversations and the dealership name in the demo are invented. Two fields are not published by the listing and are filled in: days on the lot is estimated from listing order, and equipment lists are empty.

The interface has a light and a dark theme (toggle in the top-right corner).

A walkthrough is in [docs/DEMO.md](docs/DEMO.md).

## Tech stack

Next.js 16 (App Router, Cache Components) · TypeScript · Tailwind CSS 4 · shadcn/ui · Supabase (Postgres, pgvector, Auth, Row Level Security) · OpenAI · Zod · dnd-kit · Vitest

## Setup

**Prerequisites:** Node.js 22 or newer, a hosted [Supabase](https://supabase.com) project, and an OpenAI API key.

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create your local env file and fill it in. `.env.example` explains each variable. `DEMO_ARRIVALS=true` turns on the Inventory page's **Demo arrivals** button (invented vehicles for the live demo); leave it `false` otherwise.

   ```bash
   cp .env.example .env.local
   ```

3. Link the Supabase CLI to your project (this opens a browser to sign in):

   ```bash
   npx supabase login
   npx supabase link --project-ref <your-project-ref>
   ```

4. Create the tables and load the demo data:

   ```bash
   npm run db:push
   npm run seed
   ```

   Sign in with `manager@icarus.demo` (manager) or `james@icarus.demo` (customer portal). Both use the password you set in `DEMO_USER_PASSWORD`. The seed also creates three former salespeople (`maya@`, `daniel@`, `sofia@icarus.demo`) so the demo history keeps its authors; their records are moved to the manager and their sign-in is disabled, exactly as `npm run retire:salespeople` does for a real dealership. A second demo dealership, Northside Motors, has two managers (`manager@northside.demo`, `nadia@northside.demo`), so its former salesperson's customer waits on the Board for a manager to assign it.

5. Start the app and open http://localhost:3000:

   ```bash
   npm run dev
   ```

   http://localhost:3000/api/health confirms the env vars are set and Supabase is reachable.

6. Optional: run the AI over the demo conversations. This uses OpenAI credits. The app works without it, on hand-written demo preferences and keyword search.

   ```bash
   npm run check:ai
   npm run process:all
   npm run eval:extraction
   ```

## Scripts

| Command | What it does |
|---------|--------------|
| `npm run dev` / `build` / `start` | Develop, build, serve |
| `npm run lint` | ESLint |
| `npm run typecheck` | Generate route types and run `tsc --noEmit` |
| `npm test` | Unit tests (Vitest) |
| `npm run db:push` | Apply `supabase/migrations` to the linked project |
| `npm run db:types` | Regenerate `types/database.ts` |
| `npm run seed` | Reset and load the demo dataset |
| `npm run retire:salespeople` | Move former salespeople's records to a manager (or list them for one to assign) and disable their sign-in. Add `-- --dry-run` to only report |
| `npm run scrape:inventory` | Re-capture the real vehicle listing into `scripts/seed/data/inventory.json` (then run the seed) |
| `npm run verify:db` | Check the seeded data and Row Level Security as signed-in users, including a second dealership |
| `npm run smoke` | End-to-end checks over HTTP against a running dev server (changes data) |
| `npm run test:e2e` | Reseed, run the smoke test, reseed again |
| `npm run check:ai` | Confirm the OpenAI key reaches both models |
| `npm run process:all` | AI extraction for every conversation, rebuild profiles, generate embeddings |
| `npm run eval:extraction` | Grade AI extraction against the hand-written ground truth |
| `npm run eval:vague` | Check how vague questions ("track car", "collector car") are read as recorded traits (needs OpenAI) |
| `npm run embed:missing` | Embed only the profiles, vehicles and conversations that have no embedding yet (needs an OpenAI key) |
| `npm run compare:matching` | Run the ten matching scenarios against the real inventory and compare with `docs/matching-baseline.json` (`-- --save` saves a new baseline) |

## Architecture

Each folder has one job.

```
app/              Routes. (auth)/login and signup, (app)/customers and admin for staff, portal/ for customers, api/ route handlers
proxy.ts          Session refresh and redirects: signed-out users to login, customers to the portal, staff by role
components/       UI only, grouped by area. No data access
lib/supabase/     Database clients: server (user session), admin (service role), impersonate (scheduled jobs)
lib/auth/         Session lookup, role checks, sign-in and sign-out
lib/api/          Shared route-handler helpers: auth, validation, error responses
lib/env/          Zod-validated environment variables, public and server-only
lib/db/           Typed queries for pages
lib/validation/   Zod schemas for API input and CSV rows
lib/ai/           OpenAI wrapper, prompts, extraction validation, embeddings, summaries
lib/profile/      Deterministic profile aggregation from stored preferences
lib/matching/     Deterministic matching engine: normalization, weights, scoring, explanations, recording new matches
lib/search/       Hybrid search: structured filters, vectors and keywords
lib/insights/     Proactive insights, demand gaps, manager questions, saved insights
lib/automations/  Rule-based automation engine, including matching a customer when they save the portal form
lib/demo/         Prepared demo arrivals (shown only when DEMO_ARRIVALS=true)
lib/portal/       Customer portal: the preferences form, turning answers into quoted preferences, and the portal's data access
lib/marketplace/  Public shop page: the visitor's profile and recommendations for someone with no account
scripts/          Seed data, database checks, smoke test, AI batch and evaluation
supabase/         SQL migrations
```

**How a request flows:** staff pages read through the signed-in user's Supabase client, so Row Level Security applies to every query. Writes go through route handlers, which authenticate, validate with Zod, and return typed JSON errors.

**How the portal differs:** a customer login has no row in the staff `users` table, so every RLS policy denies it direct table access. The portal reads and writes through `lib/portal/data.ts` on the server, which uses the service-role client and filters every query by the signed-in customer's id and dealership. The account type is a claim in the auth token that only server code can set.

### The AI extracts; plain code decides

- The model reads one conversation and proposes preferences, each with a quote.
- Code then **rejects any preference whose quote is not found in the original text**, standardizes the values ("all-wheel drive", "xDrive" and "AWD" become `AWD`), and stores what is left in its own table, linked to the conversation.
- A deterministic aggregator builds the profile. When a customer changes their mind, the latest statement wins and the earlier one is kept, marked as superseded.
- Original conversations are immutable. A database trigger blocks any update.

### Matching

Every customer is scored against every available vehicle by tested code in `lib/matching/score.ts`, not by the AI.

- **Hard exclusions come first** and override everything: the vehicle is not available, the customer already bought, the customer said "no SUVs", the price is over a firm budget, or a stated body type does not match.
- **Five weighted factors** make up a score out of 100: budget (25), vehicle preferences (25), semantic similarity (20), drivetrain and specs (15), purchase intent (15). The weights are in `lib/matching/weights.ts`.
- **Vehicle fit and purchase readiness are reported separately.**
- **Every reason cites evidence**: the stored preference and the customer's own words. 80 and above is a strong match, 65 to 79 is a good match, and lower scores are not shown.

### Recommendations for shoppers and portal customers

One path serves both. What the person ticked and what they wrote are turned into preferences, each quoting their words, and scored by the matching engine above. When the AI provider is reachable, the similarity between their words and each vehicle's description (embeddings) adjusts the score, and a shopper who names nothing concrete is ranked by that similarity alone. When it is not, matching uses the stated facts only and the page says so.

### Search

A question is turned into criteria, then three things run together: database filters decide who qualifies, while vector similarity and full-text keyword search decide the order and supply evidence. Results are combined with reciprocal rank fusion.

### Automations

| Automation | Trigger | Action |
|---|---|---|
| New inventory match | A vehicle is added | Create opportunities for strong matches and notify the customer's manager; notify about any customer alert the vehicle satisfies |
| Dormant lead recovery | Daily schedule | Create a follow-up task for customers with no contact in 60+ days and no purchase |
| High-intent customer | A profile is updated | Notify the customer's manager; mark open opportunities as priority |

Every run is logged, including skipped and failed ones. Every template is idempotent. **Nothing is ever sent to a customer automatically.**

## Reliability

- If OpenAI is unreachable or out of credits, conversations are still saved, questions are interpreted by built-in rules, search uses filters and keywords, matching treats the semantic factor as neutral, and the UI says what happened.
- AI calls have a timeout and one retry, and their output is validated twice.
- A failing automation is logged as failed and never breaks the request that triggered it.
- Every page has loading, empty and error states.
- Seed and automation runs can be repeated safely.

## Security

- Secrets live only in `.env.local`, which is git-ignored. Only `.env.example`, with placeholders, is committed.
- `SUPABASE_SERVICE_ROLE_KEY`, `OPENAI_API_KEY` and `CRON_SECRET` are read only in modules marked `import "server-only"`.
- Row Level Security is enabled on every table. A user sees only their own dealership's rows, and `npm run verify:db` proves it with a second dealership.
- The service-role client is used only by the seed script, the scheduled job, and the customer portal's server code (`lib/portal`, sign-up). The scheduled job does each dealership's work as one of that dealership's managers, so RLS still applies. The portal code scopes every query to the signed-in customer.
- Only managers can use the staff app. RLS grants dealership access to managers only (`current_dealership_id()`), so a former salesperson who still holds a session sees nothing, even through the API; their sign-in is also disabled. Every staff page and API route requires a signed-in manager. Customers are redirected to the portal from every staff page and get a 401 from every staff API; staff get the same from the portal.
- The shop's search endpoint is public. It returns listing facts only, validates and size-limits its input, and is rate limited per visitor (in memory, per server process).
- Sign-up never links a new login to an existing customer record. An email already on file is refused, so nobody can claim another customer's history by typing their address.
- All API input, CSV rows and AI output are validated with Zod.

## Testing

- `npm test`: unit tests covering normalization, extraction validation, profile aggregation, the matching scenarios against the real inventory, search parsing, rank fusion, demand gaps, CSV parsing, the AI output schemas and the portal form.
- `npm run verify:db`: 30 checks on seeded data, Row Level Security, manager-only access and the ownership move of former salespeople's records.
- `npm run smoke`: about 170 end-to-end checks over HTTP, including every route, manager-only sign-in, the board (a stage change survives a reload), Insights cards and filters (repeat clicks create one opportunity), alerts, assigning records from former salespeople, the customer portal (what a customer can see, do and cannot reach), search, live matching, insights compared against database counts, all three automations and the scheduled job, and the public shop page.

## Deployment

Deploy to Vercel and set the same environment variables as `.env.local`. `vercel.json` schedules the daily job; Vercel sends `CRON_SECRET` as a bearer token automatically.

## Known limitations

- **Staff are managers only.** The `salesperson` role stays in the database so history keeps its authors, but nobody with that role can sign in or read data. There is no screen to invite more managers; add them in Supabase (a `users` row with role `manager`).
- Records from former salespeople in a dealership with several managers wait on the Board until a manager assigns each one. Nothing is assigned automatically in that case.
- Matching only considers vehicles marked available, so Insights has no "include pending" option.
- The match list on Insights and the Match map is computed in memory per request, like the rest of matching.
- **Matching by meaning has not been seen working.** Without embeddings, the scorer leaves the meaning factor out and rescales the rest, and the Match map's vector view shows its empty state. Once `npm run embed:missing` runs, both start using the vectors; the vector map's positions are a flat projection (PCA) of 1,536 dimensions, so nearness on it is approximate.
- Vague questions are only as good as the listing text. Traits come from engine, trim and transmission descriptions; older cars often have short ones ("427 V8"), and anything not described counts as unknown rather than missing. Which traits a phrase implies is the AI's choice, limited to traits in stock; `npm run eval:vague` checks a fixed set of phrases. Traits are derived per question in memory; at a much larger inventory they should be stored in an indexed column.
- Misspelled brands and models are corrected against the dealership's own stock (pg_trgm). A word is only corrected when one name is clearly closest, so a typo of a brand the dealership does not stock is left as typed.

- **The live AI paths have not been run end to end.** The OpenAI account had no credits during development. Extraction, AI-written summaries, embeddings and AI question parsing are implemented and their contracts are unit-tested, but `npm run process:all` and `npm run eval:extraction` have not completed against the real model. Everything else, including the rule-based fallbacks, is verified.
- Matching is computed in memory per request, which suits one dealership. At much larger scale it should become a batch job per new vehicle or changed profile.
- **Portal sign-up does not verify the email address.** The account is created immediately so the demo needs no mail service. A real deployment should require email confirmation and rate-limit the sign-up form.
- An existing customer cannot claim their record through sign-up; a dealership has to create the login for them (the seed does this for one demo customer). There is no staff screen for it yet.
- The portal form replaces only the customer's own earlier portal answers. Preferences staff recorded from other conversations stay until a newer statement contradicts them.
- **Vehicle photos belong to August Luxury Motorcars** and carry their watermark. They are linked, not copied, which is fine for a demo; a public deployment needs the dealership's permission or its own photos. If a listing is removed from their site its photo stops loading. Three listings had no photos yet and show a plain tile.
- Days on the lot in the demo inventory are estimates, and vehicles have no equipment lists, so feature preferences are never credited in matching.
- **Marketplace tables are unused.** The merged marketplace branch added `marketplace_listings`, `shopper_profiles` and a rate-limit table (migration 8, already applied). The shop now uses customer accounts, the `vehicles` table and the shared matching engine instead, so those tables and their functions are not read or written. Every available vehicle appears on the shop page; there is no per-vehicle publish switch.
- Meaning-based (embedding) scoring on the shop page and in the portal has not run against the real model, for the same reason as the other AI paths.
