-- Helper functions and triggers.

-- Dealership of the signed-in user. Security definer so RLS policies can call it
-- without recursing into the users table's own policy.
create or replace function public.current_dealership_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select dealership_id from public.users where id = auth.uid();
$$;

create or replace function public.is_manager()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.users where id = auth.uid() and role = 'manager');
$$;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
declare
  t text;
begin
  for t in
    select c.table_name from information_schema.columns c
    where c.table_schema = 'public' and c.column_name = 'updated_at'
  loop
    execute format(
      'create trigger %I before update on public.%I for each row execute function public.set_updated_at()',
      t || '_set_updated_at', t
    );
  end loop;
end;
$$;

-- Conversations are original source records and must never be rewritten.
create or replace function public.prevent_conversation_update()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception 'conversations are immutable';
end;
$$;

create trigger conversations_immutable
  before update on public.conversations
  for each row execute function public.prevent_conversation_update();

-- Cosine-similarity search over embeddings. Security invoker, so RLS limits
-- results to the caller's dealership.
create or replace function public.match_embeddings(
  query_embedding extensions.vector(1536),
  match_types public.embedding_type[],
  match_count integer default 20,
  min_similarity double precision default 0
)
returns table (
  source_id uuid,
  content_type public.embedding_type,
  chunk_index integer,
  content text,
  similarity double precision
)
language sql
stable
set search_path = public, extensions
as $$
  select e.source_id, e.content_type, e.chunk_index, e.content,
         1 - (e.embedding <=> query_embedding) as similarity
  from public.embeddings e
  where e.content_type = any (match_types)
    and 1 - (e.embedding <=> query_embedding) >= min_similarity
  order by e.embedding <=> query_embedding
  limit least(match_count, 200);
$$;

-- Full-text keyword search over conversations (RLS applies).
create or replace function public.search_conversations(search_query text, match_count integer default 20)
returns table (conversation_id uuid, customer_id uuid, content text, rank real)
language sql
stable
set search_path = public
as $$
  select c.id, c.customer_id, c.content, ts_rank(c.fts, websearch_to_tsquery('english', search_query)) as rank
  from public.conversations c
  where c.fts @@ websearch_to_tsquery('english', search_query)
  order by rank desc
  limit least(match_count, 200);
$$;
