-- Match events: a log of each customer–vehicle match at the moment it was found,
-- with what caused it (a vehicle arriving, a customer signing up or changing
-- what they want). The New matches page reads it newest first. Opportunities
-- stay the record of follow-up work; an event points to one when it was saved.

create type public.match_trigger as enum ('vehicle_added', 'customer_signed_up', 'preferences_updated');

create table public.match_events (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships (id) on delete cascade,
  customer_id uuid not null references public.customers (id) on delete cascade,
  vehicle_id uuid not null references public.vehicles (id) on delete cascade,
  opportunity_id uuid references public.opportunities (id) on delete set null,
  trigger public.match_trigger not null,
  score smallint not null check (score between 0 and 100),
  reasons text[] not null default '{}',
  evidence_quote text,
  created_at timestamptz not null default now(),
  -- One event per pair and cause, so re-running a trigger adds nothing.
  unique (customer_id, vehicle_id, trigger)
);

create index match_events_feed_idx on public.match_events (dealership_id, created_at desc);
create index match_events_trigger_idx on public.match_events (dealership_id, trigger, created_at desc);
create index match_events_vehicle_idx on public.match_events (vehicle_id);
create index match_events_opportunity_idx on public.match_events (opportunity_id);

alter table public.match_events enable row level security;
create policy match_events_member_all on public.match_events
  for all to authenticated
  using (dealership_id = public.current_dealership_id())
  with check (dealership_id = public.current_dealership_id());

-- When each staff member last opened the New matches page, so newer events can be highlighted and counted.
create table public.match_feed_reads (
  user_id uuid primary key references public.users (id) on delete cascade,
  dealership_id uuid not null references public.dealerships (id) on delete cascade,
  seen_at timestamptz not null default now()
);

alter table public.match_feed_reads enable row level security;
create policy match_feed_reads_own on public.match_feed_reads
  for all to authenticated
  using (user_id = auth.uid() and dealership_id = public.current_dealership_id())
  with check (user_id = auth.uid() and dealership_id = public.current_dealership_id());

grant select, insert, update, delete on public.match_events, public.match_feed_reads to authenticated, service_role;
