# Deadstock

Deadstock turns forgotten dealership conversations and aging inventory into sales opportunities. It reads past customer conversations, extracts what each customer wanted, matches them to vehicles in stock right now, and creates follow-up opportunities backed by evidence for salespeople.

It has two workspaces:

- **Customer Intelligence** (`/customers`): customer profiles, conversation history, extracted preferences, alerts and vehicle matches.
- **Dealership Admin** (`/admin`): dashboard, AI insights, leads, inventory and automations.

## Tech stack

Next.js 16 (App Router, Cache Components) · TypeScript · Tailwind CSS 4 · shadcn/ui · Supabase (Postgres, pgvector, Auth, RLS) · OpenAI · Zod · Recharts · Vitest

## Prerequisites

- Node.js 22 or newer (`brew install node`)
- A hosted [Supabase](https://supabase.com) project
- An OpenAI API key

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create your local env file and fill in the values. `.env.example` explains each variable.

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

   The seed creates demo accounts (`manager@deadstock.demo`, `maya@deadstock.demo`, `daniel@deadstock.demo`, `sofia@deadstock.demo`) with the password from `DEMO_USER_PASSWORD`.

5. Start the dev server:

   ```bash
   npm run dev
   ```

   Open http://localhost:3000. Visit http://localhost:3000/api/health to confirm the env vars are set and Supabase is reachable.

## Scripts

| Command | What it does |
|---------|--------------|
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm run start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | Generate route types and run `tsc --noEmit` |
| `npm test` | Run unit tests (Vitest) |
| `npm run db:push` | Apply `supabase/migrations` to the linked project |
| `npm run db:types` | Regenerate `types/database.ts` from the linked database |
| `npm run seed` | Reset and load the demo dataset (dealership, users, inventory, customers, conversations) |
| `npm run verify:db` | Check the seeded data and RLS as a signed-in demo user |
| `npm run smoke` | End-to-end checks over HTTP: routes, auth, search, matching, insights, automations (dev server must be running; changes data) |
| `npm run test:e2e` | Reseed, run the smoke test, then reseed again so the demo data is clean |
| `npm run process:all` | Run AI extraction on every conversation, rebuild profiles and generate embeddings (uses OpenAI credits) |
| `npm run eval:extraction` | Grade the AI extraction against the hand-written seed ground truth |

## Project structure

```
app/            Routes: (auth)/login, (app)/customers, (app)/admin, and api/ route handlers
proxy.ts        Session refresh and sign-in redirect (Next.js 16 name for middleware)
components/     UI components: ui/ (shadcn), layout/, and domain folders
lib/auth/       Session lookup, role checks, sign-in and sign-out
lib/api/        Shared route-handler helpers (auth, validation, error responses)
lib/env/        Zod-validated environment variables (public vs. server-only)
lib/supabase/   Supabase clients: browser, server (session), admin (service role)
lib/ai/         OpenAI wrapper, prompts, extraction validation, embeddings, profile summaries
lib/search/     Hybrid customer search: structured filters + vectors + keywords, with a rule-based fallback
lib/matching/   Deterministic matching engine: normalization, weights, scoring, explanations, opportunity saving
lib/automations/ Rule-based automation engine and the three templates
lib/insights/   Proactive insights, demand gaps, manager questions and saved insights
lib/db/         Typed query helpers for pages
lib/profile/    Deterministic customer-profile aggregation from stored preferences
scripts/        Seed data and database checks
types/          Generated database types
supabase/       Supabase CLI config and SQL migrations
docs/           Implementation plan
```

The architecture and the build roadmap are in [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md).

## How matching works

Every customer is scored against every available vehicle by plain, tested code (`lib/matching/score.ts`), not by the AI.

- **Hard exclusions come first** and override everything: the vehicle is sold, the customer already bought, the customer said "no SUVs", the price is over a firm budget, or a stated body type does not match.
- **Five weighted factors** make up the score out of 100: budget (25), vehicle preferences (25), semantic similarity (20), drivetrain and specs (15), purchase intent (15). The weights live in `lib/matching/weights.ts`.
- **Vehicle fit and purchase readiness are reported separately**, so a perfect car for a low-intent customer is visible as exactly that.
- **Every reason cites evidence.** Each reason links to the stored preference and the customer's own words. A match of 80+ is "strong", 65–79 is "good", and anything lower is not shown.

## Automations

Three rule-based templates, managed on the Automations page:

| Automation | Trigger | Action |
|---|---|---|
| New inventory match | A vehicle is added | Create opportunities for strong matches; notify the salesperson |
| Dormant lead recovery | Daily schedule | Create a follow-up task for customers with no contact in 60+ days and no purchase |
| High-intent customer | A profile is updated | Notify the salesperson; mark open opportunities as priority |

- Every run is logged, including skipped (turned off) and failed runs.
- Every template is idempotent: running it twice creates nothing new.
- **Nothing is ever sent to a customer automatically.** Automations only create internal opportunities, tasks and staff notifications.
- The daily job is `GET /api/cron/automations`, protected by `CRON_SECRET` and scheduled in `vercel.json`. It runs each dealership's work as one of that dealership's managers, so RLS still keeps tenants apart.

## How the AI is used

- **The AI extracts and words things; plain code decides.** The model proposes preferences from a conversation. Code then rejects any preference whose quote is not found word-for-word in the original text, normalizes values, and aggregates the profile.
- **Original conversations are never changed.** Extractions and preferences are stored in separate tables that point back to the source conversation.
- **It degrades gracefully.** If OpenAI is unreachable or out of credits, conversations are still saved, search falls back to rule-based question parsing plus keyword search, and the UI says so.

## Security

- Secrets live only in `.env.local`, which is git-ignored. Only `.env.example`, with placeholder values, is committed.
- Server-only keys (`SUPABASE_SERVICE_ROLE_KEY`, `OPENAI_API_KEY`, `CRON_SECRET`) are read only in modules marked `import "server-only"`.
- `/api/health` reports which variables are missing by name and never returns their values.
