# CRM simplification and manager experience: implementation plan

**Goal:** a manager opens the app, sees which leads need attention, understands the customer opportunities available, and takes the next action.

**Out of scope:** a new semantic matching algorithm, changes to embedding generation, and the Match map. Those are separate tasks.

**Branch:** `phase-11-crm-simplification`, cut from `phase-10-portal-simplify`. Commit once per phase.

**Status (2026-11-28):** built on the branch with the recommended default for every open decision. The decisions as built are D32–D36 in `docs/IMPLEMENTATION_PLAN.md`. Committed as one change rather than one commit per phase.

**Rules that apply to every step**

- Reuse before writing. Every step names what it reuses.
- "Remove a table" means the interface only. No database table, column or dealership record is dropped.
- Customer accounts, the portal (`/portal`), the shop (`/shop`) and customer sign-up stay as they are.
- Conversation authorship (`conversations.user_id`) is never changed.
- A workflow counts as verified only if it was run.

---

## What the audit already found

A first pass over the repository (branch `phase-10-portal-simplify`, commit `85516c8`) found the following. Phase 1 confirms it and fills the gaps.

| Area | Current state | Consequence for this plan |
|---|---|---|
| Stack | Next.js 16 (App Router, Cache Components), Supabase (Postgres, RLS, Auth), Tailwind, shadcn/ui | No change |
| Roles | `user_role` enum: `manager`, `salesperson`. `users.role` defaults to `salesperson`. Seed creates 1 manager and 3 salespeople per demo dealership | Stop creating salespeople; change the default; retire existing ones |
| Ownership columns | `customers.assigned_user_id`, `opportunities.assigned_user_id`, `tasks.assigned_user_id`, `notifications.user_id`. Authorship: `conversations.user_id`, `customer_alerts.created_by`, `insights.created_by` | These are what Phase 2 reassigns or flags. Authorship columns are left alone |
| Kanban board | Built in Phase 7 as the "Board" view of `/admin/leads`. **Removed in Phase 10** (commit `be32eaa`). Last version: `be32eaa^:app/(app)/admin/leads/page.tsx` and `be32eaa^:lib/db/leads.ts`. Stage changes use `components/admin/lead-stage-select.tsx` and `PATCH /api/customers/[id]/lead-status`, both still present | Restore from git history rather than rebuild. Not Phase 9, as the brief says |
| Drag and drop | No library installed. Stages change only through a dropdown | Add one (step 3.2) |
| "Today" page | `/admin` (`app/(app)/admin/page.tsx`, `lib/db/dashboard.ts`): four count cards plus two lists | Remove; `/admin` redirects to Board |
| Follow-ups | `/customers/matches`: saved opportunities as a table | Overlaps the new Insights cards. Fold into Insights (step 4.4) |
| Insights | `/admin/insights`: three proactive insight cards, an "ask a question" panel, two trend charts, saved questions. Results render as lists inside `components/insights/insight-details.tsx` | Becomes match cards; charts go |
| Matching | `lib/matching/run.ts` (`computeMatches`, `saveOpportunity`), `lib/matching/score.ts` | Reused as is. Not modified |
| Duplicate opportunities | Already prevented: `unique (customer_id, vehicle_id)` on `opportunities`, and `saveOpportunity` treats a unique violation as "already exists" | Reuse; add a check that repeated clicks return the same id |
| Inventory | `/admin/inventory`: a table with search, age filter, status dropdown, buyers sheet, add and CSV import. `vehicles.image_url` exists | Becomes cards. Reuse the photo card from `components/portal/vehicle-card.tsx` |
| Alerts | **The saved-alerts feature was removed in Phase 10** (page, API, dialog). The `customer_alerts` table remains. The notification bell in the top bar still works | The brief says to keep Alerts accessible. Decision needed (see "Open decisions") |
| Automations | `/admin/automations`, reached from the account menu: three rule cards and a run-history table | Keep; simplify the history table; add to the sidebar |
| Settings | No settings page exists. Automations is the only settings-like page | "Settings and history" means the Automations page and the conversation history on a customer profile |
| Tests | 80 unit tests (`npm test`), 23 database checks (`npm run verify:db`), about 150 end-to-end checks (`npm run test:e2e`). Many end-to-end checks sign in as the salesperson `maya@deadstock.demo` | Those checks are rewritten in step 7.1 |

---

## Open decisions

Each has a recommended default. Building proceeds on the defaults unless told otherwise.

1. **Alerts.** Recommended: restore the saved-alerts page and API from `be32eaa^` (customer alerts that notify the owner when matching stock arrives), and make them actually fire from the existing "new inventory match" automation, since a page that never triggers would be a fake feature. Alternative: treat the notification bell as "Alerts" and restore nothing.
2. **Follow-ups page.** Recommended: remove it from the sidebar and redirect `/customers/matches` to Insights, because the Insights cards show the same customer–vehicle pairs with open/create actions. Alternative: keep both.
3. **Former salesperson logins.** Recommended: keep the accounts but disable sign-in with Supabase's reversible ban (`ban_duration`). Nothing is deleted. Alternative: leave sign-in on and only hide the interface, which would still let those users read dealership data through the API.
4. **Drag-and-drop library.** Recommended: `@dnd-kit/core`. It supports keyboard and touch dragging, which the native HTML drag API does not. This is a new dependency, so its reason goes in the decisions table as `CLAUDE.md` requires.
5. **Board route.** Recommended: `/admin/board`, with `/admin` redirecting to it. Keeps every manager page under `/admin` and leaves other links intact.

---

## Phase 1: Repository audit

No redesign starts until this phase is done.

1. Create the branch `phase-11-crm-simplification` from `phase-10-portal-simplify`.
2. Confirm each row of the audit table above against the code.
3. Read the authentication path: `proxy.ts`, `lib/supabase/proxy.ts`, `lib/auth/session.ts` (`requireUser`, `requireManager`, `getPortalCustomer`), `lib/auth/actions.ts`, `lib/api/respond.ts` (`requireApiUser`).
4. Read the layout and navigation: `app/(app)/layout.tsx`, `components/layout/*` (sidebar, mobile nav, top bar, user menu), `lib/navigation.ts`.
5. List every Supabase object touched by ownership: the tables above, RLS functions `current_dealership_id()` and `is_manager()` in `20261128000003_functions.sql` and `20261128000004_rls.sql`, and the RPCs `match_embeddings` and `search_conversations`.
6. Recover the old board for reference: `git show be32eaa^:'app/(app)/admin/leads/page.tsx'` and `git show be32eaa^:lib/db/leads.ts`. Do the same for the alerts files if decision 1 keeps the default.
7. Count what Phase 2 will move, on the hosted database, read-only: customers, opportunities, open tasks and unread notifications owned by salespeople, per dealership, and the number of managers per dealership.
8. Write the implementation map into the decisions table of `docs/IMPLEMENTATION_PLAN.md` (D32 onward): components to reuse, to modify, to remove; backend changes; database changes. Review it before Phase 2.

**Done when:** the map is written and the open decisions are settled.

---

## Phase 2: Simplify accounts and ownership

### 2.1 Manager-only staff accounts

1. **Migration** `supabase/migrations/2026…_manager_only_staff.sql`: change the default of `users.role` to `manager`. The `salesperson` enum value stays, so existing rows remain valid.
2. **Sign-in and access** (`lib/auth/session.ts`, `lib/supabase/proxy.ts`, `lib/api/respond.ts`): a staff user whose role is not `manager` is signed out and shown "This account no longer has access. Ask your dealership manager." Every staff page and API then requires a manager.
3. **Remove the salesperson-only paths:** the salesperson branch in the proxy redirect and in `requireManager`; the `managerOnly` flags on nav items (`lib/navigation.ts`), which become meaningless.
4. **Remove salesperson choices from assignment controls:**
   - Delete `listSalespeople` (`lib/db/customers.ts`) and the "Salesperson" filter on Customers and Follow-ups.
   - Remove the "Salesperson" column and "Assigned to" text wherever it now always reads the manager's own name.
5. **Terminology.** Replace "salesperson" in visible text with "you" or "the dealership". Examples: `components/customers/create-opportunity-button.tsx` ("assigned to the customer's salesperson"), the automation descriptions in `app/(app)/admin/automations/page.tsx`, and notification text in `lib/automations/engine.ts`.
6. **Automations** (`lib/automations/engine.ts`): tasks and notifications go to the customer's owner. When a customer has no owner, they go to the dealership's manager when there is exactly one, and are otherwise left unassigned and flagged (same rule as 2.2).
7. **AI prompt text** (`lib/ai/prompts.ts`): change "salesperson" wording only if it is shown to users. The extraction contract does not change.

### 2.2 Handle existing salesperson-owned records

1. **Migration**: a table `ownership_reviews` (id, dealership_id, record_type, record_id, previous_owner_id, reason, created_at, resolved_at, resolved_by). RLS: managers of that dealership only.
2. **Migration**: a function `reassign_salesperson_records(dealership uuid)`, `security definer`, callable only by the service role. For one dealership:
   - **Exactly one manager:** move `assigned_user_id` on customers, opportunities and open tasks from any salesperson to that manager. Move unread notifications to the manager; read notifications stay where they are as history.
   - **More than one manager:** change nothing, and insert one `ownership_reviews` row per affected record with reason "several managers could own this".
   - **No manager:** change nothing, and insert review rows with reason "no manager in this dealership".
   - Never touches `conversations.user_id`, `customer_alerts.created_by`, `insights.created_by` or completed tasks.
   - Idempotent: a second run moves nothing and adds no duplicate review rows.
3. **Script** `scripts/retire-salespeople.ts` (npm script `retire:salespeople`): for every dealership, call the function, then ban each salesperson login with Supabase's reversible ban (decision 3). Prints what moved, what was flagged and which logins were disabled. Has a `--dry-run` flag that only reports.
4. **Review screen:** when a dealership has open `ownership_reviews`, show a dismissible notice on Board ("3 records need an owner") that opens a short list where the manager picks an owner. Only managers of that dealership appear as choices. Picking one sets `assigned_user_id` and `resolved_at`.

### 2.3 Authentication and redirects

1. Managers land on Board after sign-in: `lib/supabase/proxy.ts` and `app/page.tsx` redirect `/` and `/admin` to `/admin/board`.
2. Customer sign-in, sign-up and portal redirects stay exactly as they are.
3. **Demo data** (`scripts/seed/seed.ts`, `scripts/seed/data/users.ts`):
   - The seed still creates the three former salespeople, so the demo history keeps its real authors (outbound emails are signed "Maya Chen").
   - The seed then runs the same reassignment as 2.2 and disables those logins, so a fresh demo already looks like a migrated dealership.
   - Add one extra manager to the second demo dealership ("Northside") with one salesperson-owned customer, so the "several managers" case appears in the demo and in tests.
4. **Login instructions:** update `README.md`, `docs/DEMO.md` and the login page. Only `manager@deadstock.demo` (staff) and `james@deadstock.demo` (customer) are listed.
5. **Tests:** see Phase 7.

**Done when:** a former salesperson cannot sign in, every demo record has a manager owner or an open review row, and customer sign-in still works.

---

## Phase 3: Lead management board as the home page

### 3.1 Restore the Kanban board

1. Restore `lib/db/leads.ts` from `be32eaa^`, minus the `assigned` filter and the salesperson field.
2. Create `app/(app)/admin/board/page.tsx` from the old board view. Keep the seven stage columns (`LEAD_STAGES` in `lib/leads.ts`), the lead card content (name, intent badge, interest summary, best match, next action, last contact) and the search box. Drop the table/board toggle.
3. Move the board into its own client component `components/board/lead-board.tsx`, so page and drag logic stay separate.
4. Remove the "Today" page: delete `app/(app)/admin/page.tsx` and the `getDashboardData` half of `lib/db/dashboard.ts`; `/admin` redirects to `/admin/board`.
5. Sidebar (`lib/navigation.ts`): Board first.

### 3.2 Drag-and-drop

1. Add `@dnd-kit/core` (decision 4) and record the reason in the decisions table.
2. Each card is draggable; each column is a drop zone. While dragging: the card lifts (shadow, slight scale), the target column highlights, and an announcement is read to screen readers ("Moved Priya Shah to Interested").
3. On drop, move the card at once (optimistic), then call the existing `PATCH /api/customers/[id]/lead-status`. It already keeps `status` and `purchased_at` consistent through `customerUpdateForLeadStage`.
4. On failure, move the card back and show a toast with the reason. On success, refresh the server data.
5. Keep the stage dropdown on each card as the keyboard and screen-reader path, plus dnd-kit's keyboard sensor.
6. Mobile: columns scroll sideways; touch drag starts after a short press so scrolling still works.

### 3.3 Verify persistence

Add an end-to-end check and do the same by hand in the browser:

1. Open Board.
2. Move a lead to another stage (by dragging in the browser; by the same API call in the check).
3. Read the customer row from the database and confirm `lead_status` changed.
4. Reload the page and confirm the card is in the new column.
5. Confirm name, intent, interest, best match, next action and owner are unchanged.
6. Force a failure (invalid stage through the API) and confirm the card returns to its column.

**Done when:** all six pass in the browser and the new end-to-end check passes.

---

## Phase 4: Simplify Insights

### 4.1 Replace the results with match cards

1. Insights becomes the second sidebar item.
2. New component `components/insights/match-card.tsx`. One card per customer–vehicle pair, showing:
   - buyer name,
   - vehicle year, make and model, with the photo when there is one,
   - price,
   - one sentence of explanation: the first reason from the match result,
   - a "Details" action that opens a sheet with all reasons, the quoted evidence and score breakdown. Reuse `components/inventory/match-details.tsx`.
3. Data: `computeMatches` from `lib/matching/run.ts` over the dealership, unchanged, joined with existing opportunities by `(customer_id, vehicle_id)`.
4. The "ask a question" panel stays. Its answers render as the same cards instead of the lists in `insight-details.tsx`. A question about vehicles (for example, highest demand) shows vehicle cards with their buyer count.
5. The three proactive insights become quick filters above the cards ("Matches for aging stock", "Ready to buy, not contacted", "Demand we can't meet"), not separate panels with counts.
6. Remove the two trend charts and the `getTrendData` query. Saved questions stay, reachable from a "Saved questions" link, shown as one line each.

### 4.2 Opportunity actions

1. One primary button per card:
   - **"Open opportunity"** when one exists. Opens a sheet with the evidence and the status control (reuse `components/customers/opportunity-status-select.tsx`), plus a link to the customer.
   - **"Create opportunity"** otherwise. Calls the existing `POST /api/opportunities`, which uses `saveOpportunity`.
2. The button disables while its request runs and then turns into "Open opportunity".
3. Duplicates are already prevented in the database by `unique (customer_id, vehicle_id)` and handled atomically in `saveOpportunity`. Add a check that two simultaneous create calls return the same opportunity id and leave exactly one row.

### 4.3 Filtering

A single filter bar, in the URL like every other list:

- customer search (name),
- vehicle search (make, model, stock number),
- relevance: "Strong" (80+) or "Good" (65+), using `MATCH_THRESHOLDS`,
- budget: "Within budget" hides pairs carrying a budget caution,
- availability: "Available" (default) or "Including pending".

Sorted by score, then most recently contacted. Paginated at 12 cards.

### 4.4 Follow-ups

Per decision 2: remove Follow-ups from the sidebar, and redirect `/customers/matches` to `/admin/insights?opportunity=open`, a filter that shows only pairs with an open opportunity. Delete the page and its table.

**Done when:** Insights shows cards only, create/open works without duplicates, and every filter changes the cards.

---

## Phase 5: Simplify the rest of the application

### 5.1 Remove what does not lead to an action

- Today page and its cards (Phase 3).
- Trend charts (Phase 4). Delete `components/charts/bar-chart.tsx` if nothing else uses it.
- Follow-ups table (Phase 4).
- Any nav entry whose page is gone; any page left empty.
- Unused queries and components found by the unused-export check.

### 5.2 Inventory as cards

1. Extract a shared `components/shared/vehicle-photo-card.tsx` from `components/portal/vehicle-card.tsx`: photo or neutral tile, year, make and model, price. The portal and staff inventory both use it.
2. Staff inventory card: photo, year, make and model, price, availability (the existing status control, `components/inventory/vehicle-status-select.tsx`), days on lot with the "Aging" badge, and the existing buyers button (`components/inventory/potential-buyers-sheet.tsx`).
3. Keep search, the age filter, "Add vehicle" and "Import CSV" exactly as they work today.
4. Paginate at 12 cards, oldest first as now.

### 5.3 History and settings

1. **Automations page** (`app/(app)/admin/automations/page.tsx`): keep the three rule cards and their switches. Replace the run-history table with a plain list ("Dormant lead recovery · 2 hours ago · 6 tasks created"), newest first, 20 at a time.
2. **Customer profile** (`app/(app)/customers/[id]/page.tsx`): keep the conversation history and preferences. Remove the owner field when it is always the manager.
3. **Alerts**, per decision 1: restore `app/(app)/customers/alerts/page.tsx`, `app/api/alerts/*`, `components/customers/alert-dialog.tsx` and `alert-row-actions.tsx` from `be32eaa^`, displayed as a list rather than a table. Extend the "new inventory match" automation so an active alert that a new vehicle satisfies notifies the alert's owner.
4. No database table is dropped.

### 5.4 Navigation

Final sidebar, in order:

1. Board
2. Insights
3. Customers
4. Inventory
5. Alerts
6. Automations

The mobile sheet shows the same list. The account menu keeps only the user's name and "Sign out". Leave room in `lib/navigation.ts` for the Match map, which is added in a separate task.

**Done when:** every page listed above is a list or cards with a clear next action, and nothing in the sidebar leads to an empty page.

---

## Phase 6: Responsive design

Check each screen at 1440, 1024, 768 and 375 pixels wide, in light and dark mode:

| Screen | What to check |
|---|---|
| Sidebar / mobile nav | All six items reachable; current page highlighted |
| Board | Columns scroll sideways; cards readable; drag works by touch; dropdown works as fallback |
| Lead cards | No text overflow; stage control reachable |
| Insights cards | One column on phones; filters stack; details sheet fits the screen |
| Inventory cards | Photos keep their shape; status control and buyers button usable |
| Automations, Alerts, customer profile | No sideways page scroll; lists wrap |

Fix anything that scrolls the page sideways or hides a control.

---

## Phase 7: Testing and verification

### 7.1 Update the automated tests

- **Unit tests** (`npm test`): the new navigation order; the reassignment rule as a pure function (one manager → reassign; several → flag; none → flag); the Insights filter parsing.
- **Database checks** (`npm run verify:db`):
  - after the seed, no customer, opportunity or open task is owned by a salesperson in a one-manager dealership;
  - Northside's salesperson-owned customer has an open `ownership_reviews` row and keeps its owner;
  - conversation authors are unchanged;
  - running the reassignment twice changes nothing.
- **End-to-end** (`npm run test:e2e`), rewritten for manager-only staff:
  - replace every `maya@deadstock.demo` session with the manager, and add checks that a former salesperson cannot sign in or call an API;
  - add the Board persistence check (3.3), the Insights create/open and double-click checks (4.2), inventory cards, the Alerts and Automations pages, and the `/admin` and `/customers/matches` redirects;
  - keep every portal and shop check unchanged, to prove customer accounts still work.

### 7.2 Run everything

`npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, `npm run verify:db`, and `npm run test:e2e` against a production build (`npx next start -p 3100`, then `BASE_URL=http://localhost:3100 npm run test:e2e`). There is no separate backend; the route handlers are covered by the end-to-end suite.

### 7.3 Walk through as a manager, in the browser

| # | Check | How |
|---|---|---|
| 1 | Manager sign-in opens Board | Sign in as `manager@deadstock.demo` |
| 2 | Board and Insights are the first two sidebar items | Look at the sidebar and mobile nav |
| 3 | Drag-and-drop works | Drag a card by mouse; then by keyboard |
| 4 | Stage persists after refresh | Reload after the drag |
| 5 | Insights shows actionable cards | Open Insights; open one card's details |
| 6 | Existing opportunity opens | Click "Open opportunity" on a card that has one |
| 7 | New opportunity, no duplicate | Double-click "Create opportunity"; check one row exists |
| 8 | No salesperson creation or assignment controls | Look at Customers, profile, Insights, Automations |
| 9 | Salesperson records reassigned or flagged | Run `npm run verify:db`; open the review notice on Northside |
| 10 | Inventory cards render | Open Inventory; check photos, status, buyers |
| 11 | Alerts and Automations reachable | Open both from the sidebar |
| 12 | Desktop and mobile layouts | Phase 6 table at 1440 and 375 pixels |

---

## Final report

Written after Phase 7, from what was actually run:

1. What changed across the application.
2. Which existing components and functions were reused.
3. Which files were modified, added and removed.
4. Database changes: the `users.role` default, the `ownership_reviews` table, the reassignment function, and the alert trigger if decision 1 keeps the default.
5. Which tests and walkthrough steps passed, with counts.
6. Known issues and anything left incomplete.
7. Migration steps still to apply by hand: the migrations go to the hosted project only with approval (`npx supabase db push --remote`), then `npm run retire:salespeople -- --dry-run`, review the output, then run it for real.
