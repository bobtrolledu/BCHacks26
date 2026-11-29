-- Address of a vehicle's main photo. The picture is not stored; it loads from wherever this points.
alter table public.vehicles add column image_url text;
