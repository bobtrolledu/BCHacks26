# Deadstock

Deadstock turns forgotten dealership conversations and aging inventory into sales opportunities.

It reads past customer conversations, works out what each customer wanted, matches them to vehicles in stock right now, and creates follow-up opportunities for salespeople. Every claim it makes links back to the customer's own words.

**The core idea:** James emailed three months ago asking for a sporty AWD sedan under $80,000. Nothing fit, and he was forgotten. This week a BMW M340i xDrive arrived. Deadstock finds James, shows why he matches, quotes his original email, and puts the opportunity in front of his salesperson.

## What it does

**Customer Intelligence** (`/customers`, for salespeople)

- Customer directory with search and filters that run in the database.
- Customer profile: preferences extracted from conversations, each one linked to the quote it came from; changes of mind shown explicitly; the full conversation history, never altered.
- Natural-language customer search ("who wanted an AWD SUV?") with evidence for each result.
- Saved alerts for what a customer is looking for.
- Vehicle matches, scored and explained.

**Dealership Admin** (`/admin`, managers only)

- Overview of what needs action today (leads waiting, uncontacted matches, dormant customers, aging vehicles), with totals and trends on a separate Analytics page.
- AI insights: three computed automatically (customers matching aging stock, high-intent leads going quiet, demand the lot cannot meet), plus answers to the manager's own questions, which can be saved to re-run daily or weekly.
- Lead management as a table or a board.
- Inventory with days on the lot and the customers who match each vehicle; add vehicles one at a time or by CSV.
- Three automations with a full run history.
- Analytics charts.

**Shopper Marketplace** (`/shop`, no sign-in)

- Guest shoppers save a browser-linked profile without an account and receive semantic matches from participating dealerships.
- Dealership managers explicitly publish available inventory from Admin → Inventory; sold or unavailable vehicles are excluded.
- The public search returns only marketplace-safe vehicle and dealership fields, never CRM customer or conversation data.

A walkthrough is in [docs/DEMO.md](docs/DEMO.md).

## Tech stack

Next.js 16 (App Router, Cache Components) · TypeScript · Tailwind CSS 4 · shadcn/ui · Supabase (Postgres, pgvector, Auth, Row Level Security) · OpenAI · Zod · Recharts · Vitest

## Setup

**Prerequisites:** Node.js 22 or newer, a hosted [Supabase](https://supabase.com) project, and an OpenAI API key.

For public shopping, enable anonymous sign-ins in the Supabase Auth settings. Shoppers are not asked to sign in; this creates a private browser identity so profile data can remain owner-scoped by RLS.

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create your local env file and fill it in. `.env.example` explains each variable.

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

   The seed creates four demo accounts: `manager@deadstock.demo` (manager) and `maya@`, `daniel@`, `sofia@deadstock.demo` (salespeople). They all use the password you set in `DEMO_USER_PASSWORD`.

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
| `npm run verify:db` | Check the seeded data and Row Level Security as signed-in users, including a second dealership |
| `npm run smoke` | End-to-end checks over HTTP against a running dev server (changes data) |
| `npm run test:e2e` | Reseed, run the smoke test, reseed again |
| `npm run check:ai` | Confirm the OpenAI key reaches both models |
| `npm run process:all` | AI extraction for every conversation, rebuild profiles, generate embeddings |
| `npm run eval:extraction` | Grade AI extraction against the hand-written ground truth |

## Architecture

Each folder has one job.

```
app/              Routes. (auth)/login, (app)/customers, (app)/admin, and api/ route handlers
proxy.ts          Session refresh and sign-in redirect (the Next.js 16 name for middleware)
components/       UI only, grouped by area. No data access
lib/supabase/     Database clients: server (user session), admin (service role), impersonate (scheduled jobs)
lib/auth/         Session lookup, role checks, sign-in and sign-out
lib/api/          Shared route-handler helpers: auth, validation, error responses
lib/env/          Zod-validated environment variables, public and server-only
lib/db/           Typed queries for pages
lib/validation/   Zod schemas for API input and CSV rows
lib/ai/           OpenAI wrapper, prompts, extraction validation, embeddings, summaries
lib/profile/      Deterministic profile aggregation from stored preferences
lib/matching/     Deterministic matching engine: normalization, weights, scoring, explanations
lib/search/       Hybrid CRM search: structured filters, vectors and keywords
lib/marketplace/  Guest shopper profiles and public cross-dealership search
lib/insights/     Proactive insights, demand gaps, manager questions, saved insights
lib/automations/  Rule-based automation engine
scripts/          Seed data, database checks, smoke test, AI batch and evaluation
supabase/         SQL migrations
```

**How a request flows:** dealership pages read through the signed-in user's Supabase client, so Row Level Security applies to every query. Writes go through route handlers, which authenticate, validate with Zod, and return typed JSON errors. Shopper pages create a Supabase anonymous session without an interactive sign-in; RLS binds profiles to that browser identity. Public matching returns only explicitly published inventory fields and never touches CRM customer or conversation data.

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

### Search

A question is turned into criteria, then three things run together: database filters decide who qualifies, while vector similarity and full-text keyword search decide the order and supply evidence. Results are combined with reciprocal rank fusion.

### Automations

| Automation | Trigger | Action |
|---|---|---|
| New inventory match | A vehicle is added | Create opportunities for strong matches; notify the salesperson |
| Dormant lead recovery | Daily schedule | Create a follow-up task for customers with no contact in 60+ days and no purchase |
| High-intent customer | A profile is updated | Notify the salesperson; mark open opportunities as priority |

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
- The service-role client is used only by the seed script and the scheduled job. The scheduled job does each dealership's work as one of that dealership's managers, so RLS still applies.
- The admin workspace and its API routes are restricted to managers, on the server.
- All API input, CSV rows and AI output are validated with Zod.

## Testing

- `npm test`: 65 unit tests covering normalization, extraction validation, profile aggregation, the matching scenarios, search parsing, rank fusion, demand gaps, CSV parsing and the AI output schemas.
- `npm run verify:db`: 23 checks on seeded data and Row Level Security.
- `npm run smoke`: about 120 end-to-end checks over HTTP, including every route, both roles, search, live matching, insights compared against database counts, all three automations and the scheduled job.

## Deployment

Deploy to Vercel and set the same environment variables as `.env.local`. `vercel.json` schedules the daily job; Vercel sends `CRON_SECRET` as a bearer token automatically.

## Known limitations

- **The live AI paths have not been run end to end.** The OpenAI account had no credits during development. Extraction, AI-written summaries, embeddings and AI question parsing are implemented and their contracts are unit-tested, but `npm run process:all` and `npm run eval:extraction` have not completed against the real model. Everything else, including the rule-based fallbacks, is verified.
- Matching is computed in memory per request, which suits one dealership. At much larger scale it should become a batch job per new vehicle or changed profile.
- Alert frequency (daily, weekly) is stored but alerts are not yet sent on a schedule; new-inventory matching covers the same need.
- There is no drag-and-drop on the lead board. Stages change through a dropdown.
