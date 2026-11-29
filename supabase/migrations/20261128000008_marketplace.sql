-- Public marketplace listings are explicitly opted in by dealership managers.
grant usage on schema extensions to authenticated, service_role;

create table public.marketplace_listings (
  vehicle_id uuid primary key references public.vehicles (id) on delete cascade,
  dealership_id uuid not null references public.dealerships (id) on delete cascade,
  published_by uuid not null references public.users (id) on delete restrict,
  published_at timestamptz not null default now()
);
create index marketplace_listings_dealership_idx on public.marketplace_listings (dealership_id);

alter table public.marketplace_listings enable row level security;
create policy marketplace_listings_dealership_all on public.marketplace_listings
  for all to authenticated
  using (dealership_id = public.current_dealership_id() and public.is_manager())
  with check (dealership_id = public.current_dealership_id() and public.is_manager());
revoke all on public.marketplace_listings from anon;
grant select, insert, update, delete on public.marketplace_listings to authenticated, service_role;

create or replace function public.validate_marketplace_listing_dealership()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  vehicle_dealership uuid;
begin
  select dealership_id into vehicle_dealership
  from public.vehicles
  where id = new.vehicle_id;
  if vehicle_dealership is null or vehicle_dealership <> new.dealership_id then
    raise exception 'marketplace listing must belong to the vehicle dealership';
  end if;
  return new;
end;
$$;
create trigger marketplace_listing_dealership_check
  before insert or update on public.marketplace_listings
  for each row execute function public.validate_marketplace_listing_dealership();
revoke all on function public.validate_marketplace_listing_dealership() from public, anon;
grant execute on function public.validate_marketplace_listing_dealership() to authenticated, service_role;

-- Anonymous Supabase auth supplies a private, persistent browser identity;
-- profile rows are visible only to that identity through RLS.
create table public.shopper_profiles (
  owner_id uuid primary key references auth.users (id) on delete cascade,
  name text not null,
  needs text not null,
  max_price numeric,
  body_type text,
  drivetrain text,
  embedding extensions.vector(1536) not null,
  expires_at timestamptz not null default now() + interval '1 year',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index shopper_profiles_expires_idx on public.shopper_profiles (expires_at);
alter table public.shopper_profiles enable row level security;
create policy shopper_profiles_owner_all on public.shopper_profiles
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());
revoke all on public.shopper_profiles from anon;
grant select, insert, update, delete on public.shopper_profiles to authenticated;

create table public.marketplace_rate_limits (
  owner_id uuid primary key references auth.users (id) on delete cascade,
  window_started_at timestamptz not null,
  request_count integer not null check (request_count > 0)
);
create index marketplace_rate_limits_window_idx on public.marketplace_rate_limits (window_started_at);
alter table public.marketplace_rate_limits enable row level security;
revoke all on public.marketplace_rate_limits from anon, authenticated;

create or replace function public.consume_marketplace_rate_limit()
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  current_count integer;
  shopper_id uuid := auth.uid();
begin
  if shopper_id is null then
    raise exception 'shopper session required';
  end if;

  delete from public.shopper_profiles where expires_at <= now();
  delete from public.marketplace_rate_limits where window_started_at < now() - interval '1 day';

  insert into public.marketplace_rate_limits as limits (owner_id, window_started_at, request_count)
  values (shopper_id, now(), 1)
  on conflict (owner_id) do update
  set window_started_at = case
        when limits.window_started_at <= now() - interval '1 minute' then now()
        else limits.window_started_at
      end,
      request_count = case
        when limits.window_started_at <= now() - interval '1 minute' then 1
        else limits.request_count + 1
      end
  returning request_count into current_count;
  return current_count <= 12;
end;
$$;
revoke all on function public.consume_marketplace_rate_limit() from public, anon;
grant execute on function public.consume_marketplace_rate_limit() to authenticated;

-- This RPC reads only the authenticated shopper's profile and public listings.
create or replace function public.search_marketplace_vehicles(
  match_count integer default 24,
  min_similarity double precision default 0.25
)
returns table (
  id uuid,
  year integer,
  make text,
  model text,
  "trim" text,
  body_type text,
  drivetrain text,
  fuel_type text,
  mileage integer,
  price numeric,
  features text[],
  description text,
  dealership_name text,
  similarity double precision
)
language plpgsql
volatile
security definer
set search_path = public, extensions
as $$
declare
  shopper public.shopper_profiles%rowtype;
begin
  if auth.uid() is null then
    raise exception 'shopper session required';
  end if;

  delete from public.shopper_profiles where expires_at <= now();
  select * into shopper
  from public.shopper_profiles
  where owner_id = auth.uid() and expires_at > now();
  if not found then
    raise exception 'shopper profile not found';
  end if;
  if not public.consume_marketplace_rate_limit() then
    raise exception 'marketplace rate limit exceeded';
  end if;

  return query
  select v.id, v.year, v.make, v.model, v.trim, v.body_type, v.drivetrain,
         v.fuel_type, v.mileage, v.price, v.features, v.description, d.name,
         1 - (e.embedding <=> shopper.embedding) as similarity
  from public.marketplace_listings ml
  join public.vehicles v on v.id = ml.vehicle_id
  join public.dealerships d on d.id = ml.dealership_id
  join public.embeddings e
    on e.source_id = v.id
   and e.content_type = 'vehicle'
   and e.chunk_index = 0
  where v.status = 'available'
    and (shopper.max_price is null or v.price <= shopper.max_price)
    and (shopper.body_type is null or v.body_type = shopper.body_type)
    and (shopper.drivetrain is null or v.drivetrain = shopper.drivetrain)
    and 1 - (e.embedding <=> shopper.embedding) >= min_similarity
  order by e.embedding <=> shopper.embedding
  limit least(greatest(match_count, 1), 50);
end;
$$;
revoke all on function public.search_marketplace_vehicles(integer, double precision) from public, anon;
grant execute on function public.search_marketplace_vehicles(integer, double precision) to authenticated;
