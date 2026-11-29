-- Managers are now the only staff who sign in and sell.
--
-- Nothing is deleted. Salesperson rows stay in public.users so that the
-- conversations, alerts and insights they authored keep their author. Their
-- ownership of customers, opportunities and open tasks is moved to a manager
-- when exactly one manager could take it, and flagged for a manager to decide
-- otherwise.

-- New staff accounts are managers unless stated otherwise.
alter table public.users alter column role set default 'manager';

-- Only managers get dealership access through RLS. A former salesperson who
-- still holds a session sees nothing, even through the API directly.
create or replace function public.current_dealership_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select dealership_id from public.users where id = auth.uid() and role = 'manager';
$$;

-- Records whose owner a manager must choose, because no single manager could be picked automatically.
create table public.ownership_reviews (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships (id) on delete cascade,
  record_type text not null check (record_type in ('customer', 'opportunity', 'task')),
  record_id uuid not null,
  previous_owner_id uuid references public.users (id) on delete set null,
  reason text not null,
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references public.users (id) on delete set null
);
-- One open review per record, so running the reassignment again adds nothing.
create unique index ownership_reviews_open_idx on public.ownership_reviews (record_type, record_id) where resolved_at is null;
create index ownership_reviews_dealership_idx on public.ownership_reviews (dealership_id, resolved_at);

alter table public.ownership_reviews enable row level security;
create policy ownership_reviews_dealership on public.ownership_reviews
  for all to authenticated
  using (dealership_id = public.current_dealership_id())
  with check (dealership_id = public.current_dealership_id());
grant select, insert, update, delete on public.ownership_reviews to authenticated, service_role;

-- Moves one dealership's salesperson-owned records to its manager, or flags
-- them when there is not exactly one manager. Idempotent. Never touches
-- conversation authorship, completed tasks or notifications already read.
create or replace function public.reassign_salesperson_records(target_dealership uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  managers uuid[];
  manager uuid;
  why text;
  moved_customers integer := 0;
  moved_opportunities integer := 0;
  moved_tasks integer := 0;
  moved_notifications integer := 0;
  flagged integer := 0;
begin
  select coalesce(array_agg(id order by created_at, id), '{}') into managers
  from public.users where dealership_id = target_dealership and role = 'manager';

  if array_length(managers, 1) = 1 then
    manager := managers[1];

    update public.customers set assigned_user_id = manager
    where dealership_id = target_dealership
      and assigned_user_id in (select id from public.users where dealership_id = target_dealership and role = 'salesperson');
    get diagnostics moved_customers = row_count;

    update public.opportunities set assigned_user_id = manager
    where dealership_id = target_dealership
      and assigned_user_id in (select id from public.users where dealership_id = target_dealership and role = 'salesperson');
    get diagnostics moved_opportunities = row_count;

    update public.tasks set assigned_user_id = manager
    where dealership_id = target_dealership and status = 'open'
      and assigned_user_id in (select id from public.users where dealership_id = target_dealership and role = 'salesperson');
    get diagnostics moved_tasks = row_count;

    -- Unread notifications move so nothing waiting is lost. One the manager already has (same dedupe key) stays where it is.
    update public.notifications n set user_id = manager
    where n.dealership_id = target_dealership and n.read_at is null
      and n.user_id in (select id from public.users where dealership_id = target_dealership and role = 'salesperson')
      and (n.dedupe_key is null or not exists (
        select 1 from public.notifications m where m.user_id = manager and m.dedupe_key = n.dedupe_key));
    get diagnostics moved_notifications = row_count;
  else
    why := case when array_length(managers, 1) is null then 'No manager in this dealership' else 'Several managers could own this' end;

    insert into public.ownership_reviews (dealership_id, record_type, record_id, previous_owner_id, reason)
    select target_dealership, 'customer', c.id, c.assigned_user_id, why
    from public.customers c join public.users u on u.id = c.assigned_user_id
    where c.dealership_id = target_dealership and u.role = 'salesperson'
    union all
    select target_dealership, 'opportunity', o.id, o.assigned_user_id, why
    from public.opportunities o join public.users u on u.id = o.assigned_user_id
    where o.dealership_id = target_dealership and u.role = 'salesperson'
    union all
    select target_dealership, 'task', t.id, t.assigned_user_id, why
    from public.tasks t join public.users u on u.id = t.assigned_user_id
    where t.dealership_id = target_dealership and t.status = 'open' and u.role = 'salesperson'
    on conflict do nothing;
    get diagnostics flagged = row_count;
  end if;

  return jsonb_build_object(
    'managers', coalesce(array_length(managers, 1), 0),
    'customers', moved_customers, 'opportunities', moved_opportunities, 'tasks', moved_tasks,
    'notifications', moved_notifications, 'flagged', flagged
  );
end;
$$;
revoke all on function public.reassign_salesperson_records(uuid) from public, anon, authenticated;
grant execute on function public.reassign_salesperson_records(uuid) to service_role;
