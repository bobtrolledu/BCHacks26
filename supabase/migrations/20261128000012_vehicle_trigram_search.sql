-- Fuzzy vehicle names: trigram similarity (pg_trgm) maps misspellings such as
-- "Mclaran" or "Porshe" to a make or model actually in a dealership's stock.
create extension if not exists pg_trgm with schema extensions;

create index if not exists vehicles_make_trgm_idx on public.vehicles using gin (lower(make) extensions.gin_trgm_ops);
create index if not exists vehicles_model_trgm_idx on public.vehicles using gin (lower(model) extensions.gin_trgm_ops);

-- For each term, the closest make or model in the dealership's stock, but only
-- when it is close enough and clearly closer than the runner-up, so an
-- ambiguous word is never guessed. Security invoker: RLS still limits a
-- signed-in manager to their own dealership's vehicles.
create or replace function public.resolve_vehicle_terms(
  terms text[],
  target_dealership uuid,
  min_similarity real default 0.4,
  min_margin real default 0.05
)
returns table (term text, kind text, value text, score real)
language sql
stable
security invoker
set search_path = public, extensions
as $$
  with vocabulary as (
    select distinct 'make'::text as kind, make as value from public.vehicles where dealership_id = target_dealership
    union
    select distinct 'model'::text, model from public.vehicles where dealership_id = target_dealership
  ),
  scored as (
    select t.term, v.kind, v.value, similarity(lower(t.term), lower(v.value)) as score,
           row_number() over (partition by t.term order by similarity(lower(t.term), lower(v.value)) desc, v.value) as position
    from unnest(terms) as t(term)
    cross join vocabulary v
    where length(t.term) >= 4
  )
  select best.term, best.kind, best.value, best.score
  from scored best
  left join scored second on second.term = best.term and second.position = 2
  where best.position = 1
    and best.score >= min_similarity
    and best.score - coalesce(second.score, 0) >= min_margin;
$$;
revoke all on function public.resolve_vehicle_terms(text[], uuid, real, real) from public, anon;
grant execute on function public.resolve_vehicle_terms(text[], uuid, real, real) to authenticated, service_role;
