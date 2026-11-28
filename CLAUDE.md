# CLAUDE.md — Deadstock

Deadstock is an AI-powered dealership intelligence platform built for BC Hacks. It finds forgotten customer conversations, works out what each customer wanted, matches them to current inventory, and turns each match into a follow-up opportunity backed by evidence.

- **Full plan:** [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md). It contains the architecture decisions D1–D18, the schema, the seed scenarios S1–S11 and phases 0–8. Read the section for the current phase before starting work.
- **Stack:** Next.js (App Router), TypeScript, Tailwind, shadcn/ui, Supabase (Postgres, pgvector, Auth, RLS), OpenAI, Zod, Recharts. Don't add frameworks without a written reason.
- **Two workspaces:** Customer Intelligence (`/customers/*`, for salespeople) and Dealership Admin (`/admin/*`, managers only).

## Workflow

1. Build **one phase at a time**. At the end of a phase, report what was done and **stop until the user gives the go-ahead**.
2. Inspect existing code before changing it. Reuse components and helpers instead of duplicating them.
3. Before calling a phase done, all of these must pass: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`. Also open the changed routes in the browser.
4. Report honestly: list files changed, setup steps the user must do, and anything left unfinished.
5. Work on a feature branch. Commit only when asked.
6. When a requirement is ambiguous, make a reasonable choice and record it in the plan's decisions table. Ask only when the answer would change the architecture.

## Repo check standards

The repo will receive an AI-assisted technical review in six areas. Every change must hold up against all six.

### 1. Documentation: a README with setup steps
- Keep `README.md` current with: what Deadstock is, prerequisites, env vars (pointing to `.env.example`), install/migrate/seed/run commands, test commands, and a short architecture overview.
- Whenever an env var, script or setup step is added, update `README.md` and `.env.example` in the same change.
- Give exported functions in `lib/` a one-line doc comment that says what the function does, not how. Explain non-obvious logic (scoring, aggregation, RLS) in comments at the point where it happens.

### 2. Security: no API keys or passwords in the repo
- Never commit secrets. `.env*` is git-ignored; only `.env.example` (placeholder values) is committed.
- `SUPABASE_SERVICE_ROLE_KEY` and `OPENAI_API_KEY` are used only in files marked `import 'server-only'`. Never prefix them with `NEXT_PUBLIC_`.
- Demo account passwords come from the `DEMO_USER_PASSWORD` env var and are never hard-coded.
- RLS stays enabled on every table. Use the service-role client only in seed scripts and the cron/automation runner.
- Validate every external input (API bodies, CSV rows, LLM output) with Zod before it is used.
- Before every commit, check that no keys, tokens or passwords appear in the staged diff.

### 3. Scalability: could it grow beyond the demo?
- Every dealership-owned row has a `dealership_id`, and RLS is enforced. The app must keep working with multiple dealerships, not assume there is only one.
- Do filtering, sorting and pagination in Postgres, not in the browser. Lists are paginated.
- Add indexes for the columns that queries filter on (foreign keys, status fields, GIN for arrays and full-text search, HNSW for vectors).
- Settings that may change go in config: matching weights, thresholds, model names.
- Write in-memory processing (such as matching) so it can be scoped by customer or vehicle. Document where it would need batching at larger scale.

### 4. Software architecture: clear parts, each with one job
- `app/`: routes and UI composition only. Reads happen in Server Components; writes go through `app/api` route handlers.
- `components/`: presentational components, grouped by domain. No data access here.
- `lib/supabase`: database clients. `lib/db`: typed queries. `lib/ai`: LLM and embeddings. `lib/matching`: deterministic scoring. `lib/search`: hybrid search. `lib/insights`, `lib/automations`: business workflows.
- Keep AI separate from business logic: the AI extracts and words things; plain code filters, scores and decides.
- Original conversations are immutable. Preferences derived from them keep their source conversation, confidence and quote.

### 5. Reliability: handles errors without crashing
- Every route segment has `loading.tsx` and `error.tsx`. Every list has an empty state.
- Route handlers return typed JSON errors with correct status codes and never leak stack traces.
- Wrap LLM calls with a timeout, one retry and Zod validation. Invalid output is rejected and logged, never guessed at.
- Automations are idempotent (unique constraints and dedupe keys), log every run, and record failures instead of throwing.
- The seed and demo scripts can be run again safely.

### 6. Code quality: readable, consistent, no dead code
- Use strict TypeScript. Don't use `any` without a comment explaining why.
- Use the same naming everywhere: `camelCase` for variables and functions, `PascalCase` for components and types, `snake_case` for database columns.
- No dead code, commented-out blocks, unused exports, stray `console.log`, or TODOs without an owner.
- No placeholder buttons or fake data in the live UI. Leave out a feature that isn't built yet rather than faking it.
- Write unit tests for pure logic (normalization, scoring, profile aggregation, schemas), using seed scenarios as fixtures.

## Commands

Not added yet: Phase 0 creates these scripts. Once they exist, keep this list in sync with `package.json`.

`npm run dev` · `npm run build` · `npm run lint` · `npm run typecheck` · `npm test` · `npm run db:push` · `npm run db:types` · `npm run seed` · `npm run process:all` · `npm run eval:extraction`
