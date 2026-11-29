-- How firmly a customer stated each preference. Required preferences are
-- constraints in matching (a miss rules the vehicle out); preferred ones are
-- scored; flexible ones are scored lightly and never count against a match.
-- Also adds two categories: a newest-acceptable year and performance wishes.
create type public.preference_strength as enum ('required', 'preferred', 'flexible');

alter table public.customer_preferences
  add column strength public.preference_strength not null default 'preferred';

comment on column public.customer_preferences.strength is
  'required | preferred | flexible: how firmly the customer stated it. Set by extraction; existing rows were filled from their category.';

-- Existing rows keep today's behaviour: a stated body type, minimum year or
-- mileage cap already ruled vehicles out, and so did a firm budget.
update public.customer_preferences set strength = 'required'
where polarity = 'include' and category in ('body_type', 'year_min', 'mileage_max');

update public.customer_preferences p set strength = case f.normalized_value when 'strict' then 'required' else 'flexible' end::public.preference_strength
from public.customer_preferences f
where p.category = 'budget_max' and f.category = 'budget_flexibility'
  and f.customer_id = p.customer_id and f.is_active;

alter type public.pref_category add value if not exists 'year_max' after 'year_min';
alter type public.pref_category add value if not exists 'performance' after 'feature';
