-- Core Deadstock schema. Every dealership-owned row carries dealership_id.

create type public.user_role as enum ('manager', 'salesperson');
create type public.customer_status as enum ('active', 'dormant', 'purchased', 'lost');
create type public.lead_status as enum ('new', 'interested', 'follow_up_required', 'dormant', 're_engaged', 'converted', 'lost');
create type public.conversation_type as enum ('email', 'sms', 'call', 'note');
create type public.conversation_direction as enum ('inbound', 'outbound', 'internal');
create type public.pref_category as enum (
  'make', 'model', 'body_type', 'drivetrain', 'fuel_type', 'transmission', 'feature',
  'budget_min', 'budget_max', 'budget_flexibility', 'mileage_max', 'year_min', 'use_case'
);
create type public.pref_polarity as enum ('include', 'exclude');
create type public.data_source as enum ('seed', 'ai', 'manual', 'csv');
create type public.intent_level as enum ('low', 'medium', 'high');
create type public.vehicle_status as enum ('available', 'pending', 'sold');
create type public.opportunity_status as enum ('new', 'contacted', 'interested', 'dismissed', 'won', 'lost');
create type public.opportunity_source as enum ('matching', 'automation', 'manual', 'insight', 'seed');
create type public.embedding_type as enum ('conversation', 'customer_profile', 'vehicle');
create type public.task_status as enum ('open', 'done', 'dismissed');
create type public.alert_frequency as enum ('instant', 'daily', 'weekly');
create type public.insight_kind as enum ('proactive', 'query');
create type public.insight_frequency as enum ('none', 'daily', 'weekly');
create type public.automation_template as enum ('new_inventory_match', 'dormant_lead_recovery', 'high_intent_customer');
create type public.automation_trigger as enum ('event', 'schedule', 'manual');
create type public.run_status as enum ('success', 'skipped', 'failed');

create table public.dealerships (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  timezone text not null default 'America/Vancouver',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Application profile for an auth user. id is the auth.users id.
create table public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  dealership_id uuid not null references public.dealerships (id) on delete cascade,
  full_name text not null,
  email text not null,
  role public.user_role not null default 'salesperson',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index users_dealership_idx on public.users (dealership_id);

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships (id) on delete cascade,
  assigned_user_id uuid references public.users (id) on delete set null,
  first_name text not null,
  last_name text not null,
  email text,
  phone text,
  status public.customer_status not null default 'active',
  lead_status public.lead_status not null default 'new',
  last_contacted_at timestamptz,
  purchased_at timestamptz,
  -- Direct customer notifications are allowed only when consent is recorded.
  contact_consent boolean not null default false,
  consent_recorded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index customers_dealership_idx on public.customers (dealership_id);
create index customers_assigned_idx on public.customers (assigned_user_id);
create index customers_status_idx on public.customers (dealership_id, status);
create index customers_lead_status_idx on public.customers (dealership_id, lead_status);
create index customers_last_contacted_idx on public.customers (dealership_id, last_contacted_at);

-- Original source records. Immutable: see conversations_immutable trigger.
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships (id) on delete cascade,
  customer_id uuid not null references public.customers (id) on delete cascade,
  user_id uuid references public.users (id) on delete set null,
  type public.conversation_type not null,
  direction public.conversation_direction not null,
  subject text,
  content text not null check (length(content) > 0),
  occurred_at timestamptz not null,
  source public.data_source not null default 'manual',
  fts tsvector generated always as (to_tsvector('english', coalesce(subject, '') || ' ' || content)) stored,
  created_at timestamptz not null default now()
);
create index conversations_customer_idx on public.conversations (customer_id, occurred_at desc);
create index conversations_dealership_idx on public.conversations (dealership_id);
create index conversations_fts_idx on public.conversations using gin (fts);

-- Validated AI (or seed) output for one conversation, kept apart from the source text.
create table public.conversation_extractions (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships (id) on delete cascade,
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  model text not null,
  prompt_version text not null,
  raw_output jsonb not null default '{}'::jsonb,
  summary text,
  purchase_intent public.intent_level,
  purchase_timeline text,
  trade_in boolean,
  confidence numeric(3, 2) check (confidence between 0 and 1),
  created_at timestamptz not null default now(),
  unique (conversation_id, prompt_version)
);
create index conversation_extractions_dealership_idx on public.conversation_extractions (dealership_id);

-- One row per stated preference. Source of truth; customer_profiles is derived from it.
create table public.customer_preferences (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships (id) on delete cascade,
  customer_id uuid not null references public.customers (id) on delete cascade,
  conversation_id uuid references public.conversations (id) on delete cascade,
  extraction_id uuid references public.conversation_extractions (id) on delete cascade,
  category public.pref_category not null,
  polarity public.pref_polarity not null default 'include',
  value_text text,
  value_number numeric,
  normalized_value text,
  confidence numeric(3, 2) not null default 1 check (confidence between 0 and 1),
  evidence_quote text,
  stated_at timestamptz not null,
  source public.data_source not null,
  is_active boolean not null default true,
  superseded_by uuid references public.customer_preferences (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (value_text is not null or value_number is not null)
);
create index customer_preferences_customer_idx on public.customer_preferences (customer_id, is_active);
create index customer_preferences_conversation_idx on public.customer_preferences (conversation_id);
create index customer_preferences_dealership_idx on public.customer_preferences (dealership_id, category, normalized_value);

-- Derived snapshot rebuilt from customer_preferences. Array columns exist for fast filtering.
create table public.customer_profiles (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships (id) on delete cascade,
  customer_id uuid not null unique references public.customers (id) on delete cascade,
  summary text,
  purchase_intent public.intent_level,
  purchase_timeline text,
  trade_in boolean,
  budget_min numeric,
  budget_max numeric,
  budget_flexible boolean,
  mileage_max numeric,
  year_min integer,
  preferred_makes text[] not null default '{}',
  preferred_models text[] not null default '{}',
  preferred_body_types text[] not null default '{}',
  preferred_drivetrains text[] not null default '{}',
  preferred_fuel_types text[] not null default '{}',
  excluded_makes text[] not null default '{}',
  excluded_body_types text[] not null default '{}',
  desired_features text[] not null default '{}',
  use_cases text[] not null default '{}',
  conflicts jsonb not null default '[]'::jsonb,
  source public.data_source not null,
  generated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index customer_profiles_dealership_idx on public.customer_profiles (dealership_id, purchase_intent);
create index customer_profiles_budget_idx on public.customer_profiles (dealership_id, budget_max);
create index customer_profiles_makes_idx on public.customer_profiles using gin (preferred_makes);
create index customer_profiles_body_types_idx on public.customer_profiles using gin (preferred_body_types);
create index customer_profiles_drivetrains_idx on public.customer_profiles using gin (preferred_drivetrains);

create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships (id) on delete cascade,
  vin text,
  stock_number text,
  year integer not null check (year between 1980 and 2100),
  make text not null,
  model text not null,
  trim text,
  body_type text not null,
  drivetrain text not null,
  fuel_type text not null,
  transmission text,
  engine text,
  mileage integer not null default 0 check (mileage >= 0),
  price numeric not null check (price >= 0),
  exterior_color text,
  seats integer,
  features text[] not null default '{}',
  description text,
  status public.vehicle_status not null default 'available',
  acquired_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (dealership_id, stock_number)
);
create index vehicles_dealership_status_idx on public.vehicles (dealership_id, status);
create index vehicles_make_model_idx on public.vehicles (dealership_id, make, model);
create index vehicles_acquired_idx on public.vehicles (dealership_id, acquired_at);

create table public.embeddings (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships (id) on delete cascade,
  content_type public.embedding_type not null,
  source_id uuid not null,
  chunk_index integer not null default 0,
  content text not null,
  embedding extensions.vector(1536) not null,
  model text not null,
  created_at timestamptz not null default now(),
  unique (content_type, source_id, chunk_index)
);
create index embeddings_dealership_type_idx on public.embeddings (dealership_id, content_type);
create index embeddings_hnsw_idx on public.embeddings using hnsw (embedding extensions.vector_cosine_ops);

create table public.customer_alerts (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships (id) on delete cascade,
  customer_id uuid not null references public.customers (id) on delete cascade,
  created_by uuid references public.users (id) on delete set null,
  makes text[] not null default '{}',
  models text[] not null default '{}',
  body_types text[] not null default '{}',
  drivetrains text[] not null default '{}',
  budget_min numeric,
  budget_max numeric,
  mileage_max integer,
  year_min integer,
  features text[] not null default '{}',
  frequency public.alert_frequency not null default 'instant',
  notify_customer boolean not null default false,
  is_active boolean not null default true,
  last_triggered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index customer_alerts_customer_idx on public.customer_alerts (customer_id);
create index customer_alerts_dealership_idx on public.customer_alerts (dealership_id, is_active);

create table public.opportunities (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships (id) on delete cascade,
  customer_id uuid not null references public.customers (id) on delete cascade,
  vehicle_id uuid not null references public.vehicles (id) on delete cascade,
  assigned_user_id uuid references public.users (id) on delete set null,
  score integer not null check (score between 0 and 100),
  suitability_score integer check (suitability_score between 0 and 100),
  intent_score integer check (intent_score between 0 and 100),
  score_breakdown jsonb not null default '{}'::jsonb,
  reasons text[] not null default '{}',
  explanation text,
  status public.opportunity_status not null default 'new',
  source public.opportunity_source not null default 'matching',
  is_priority boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (customer_id, vehicle_id)
);
create index opportunities_dealership_status_idx on public.opportunities (dealership_id, status);
create index opportunities_vehicle_idx on public.opportunities (vehicle_id);
create index opportunities_assigned_idx on public.opportunities (assigned_user_id);

create table public.opportunity_evidence (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships (id) on delete cascade,
  opportunity_id uuid not null references public.opportunities (id) on delete cascade,
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  preference_id uuid references public.customer_preferences (id) on delete set null,
  excerpt text not null,
  created_at timestamptz not null default now()
);
create index opportunity_evidence_opportunity_idx on public.opportunity_evidence (opportunity_id);

create table public.insights (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships (id) on delete cascade,
  created_by uuid references public.users (id) on delete set null,
  kind public.insight_kind not null,
  category text,
  title text not null,
  query text,
  criteria jsonb,
  summary text,
  customer_count integer not null default 0,
  result jsonb not null default '{}'::jsonb,
  suggested_action text,
  is_saved boolean not null default false,
  frequency public.insight_frequency not null default 'none',
  last_run_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index insights_dealership_idx on public.insights (dealership_id, kind, created_at desc);

create table public.automations (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships (id) on delete cascade,
  template public.automation_template not null,
  name text not null,
  description text,
  is_enabled boolean not null default true,
  config jsonb not null default '{}'::jsonb,
  last_run_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (dealership_id, template)
);

create table public.automation_runs (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships (id) on delete cascade,
  automation_id uuid not null references public.automations (id) on delete cascade,
  trigger public.automation_trigger not null,
  trigger_ref text,
  status public.run_status not null,
  items_created integer not null default 0,
  details jsonb not null default '{}'::jsonb,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);
create index automation_runs_automation_idx on public.automation_runs (automation_id, started_at desc);
create index automation_runs_dealership_idx on public.automation_runs (dealership_id, started_at desc);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships (id) on delete cascade,
  customer_id uuid not null references public.customers (id) on delete cascade,
  opportunity_id uuid references public.opportunities (id) on delete set null,
  assigned_user_id uuid references public.users (id) on delete set null,
  automation_run_id uuid references public.automation_runs (id) on delete set null,
  type text not null default 'follow_up',
  title text not null,
  description text,
  due_at timestamptz,
  status public.task_status not null default 'open',
  is_priority boolean not null default false,
  dedupe_key text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index tasks_customer_idx on public.tasks (customer_id, status);
create index tasks_assigned_idx on public.tasks (assigned_user_id, status);
-- Idempotency: at most one open task per dedupe key.
create unique index tasks_open_dedupe_idx on public.tasks (dealership_id, dedupe_key) where status = 'open' and dedupe_key is not null;

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  automation_run_id uuid references public.automation_runs (id) on delete set null,
  type text not null,
  title text not null,
  body text,
  link text,
  dedupe_key text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, read_at, created_at desc);
create unique index notifications_dedupe_idx on public.notifications (user_id, dedupe_key) where dedupe_key is not null;
