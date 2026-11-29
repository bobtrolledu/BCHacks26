-- Customer portal accounts. A customer who signs up gets an auth user linked to
-- their customer record. Portal users have no row in public.users, so every
-- existing RLS policy (which keys on current_dealership_id()) denies them direct
-- table access. The portal reads and writes through server code that scopes
-- every query to this one customer.
alter table public.customers
  add column auth_user_id uuid unique references auth.users (id) on delete set null;

comment on column public.customers.auth_user_id is
  'Auth user of the customer''s own portal login, when they have one.';
