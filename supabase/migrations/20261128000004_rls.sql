-- Row Level Security: users only see rows that belong to their own dealership.

grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant execute on all functions in schema public to authenticated, service_role;
revoke all on all tables in schema public from anon;

alter table public.dealerships enable row level security;
create policy dealerships_select on public.dealerships
  for select to authenticated using (id = public.current_dealership_id());

alter table public.users enable row level security;
create policy users_select on public.users
  for select to authenticated using (dealership_id = public.current_dealership_id());

-- Tables any dealership member can read and write.
do $$
declare
  t text;
begin
  foreach t in array array[
    'customers', 'conversations', 'conversation_extractions', 'customer_preferences',
    'customer_profiles', 'vehicles', 'embeddings', 'customer_alerts', 'opportunities',
    'opportunity_evidence', 'tasks', 'automation_runs'
  ]
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy %I on public.%I for all to authenticated using (dealership_id = public.current_dealership_id()) with check (dealership_id = public.current_dealership_id())',
      t || '_member_all', t
    );
  end loop;
end;
$$;

-- Insights and automations: everyone reads, only managers write.
do $$
declare
  t text;
begin
  foreach t in array array['insights', 'automations']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy %I on public.%I for select to authenticated using (dealership_id = public.current_dealership_id())',
      t || '_member_select', t
    );
    execute format(
      'create policy %I on public.%I for all to authenticated using (dealership_id = public.current_dealership_id() and public.is_manager()) with check (dealership_id = public.current_dealership_id() and public.is_manager())',
      t || '_manager_write', t
    );
  end loop;
end;
$$;

-- Notifications are private to their recipient; any member may create one for a colleague.
alter table public.notifications enable row level security;
create policy notifications_select_own on public.notifications
  for select to authenticated using (user_id = auth.uid());
create policy notifications_update_own on public.notifications
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy notifications_insert_member on public.notifications
  for insert to authenticated with check (dealership_id = public.current_dealership_id());
