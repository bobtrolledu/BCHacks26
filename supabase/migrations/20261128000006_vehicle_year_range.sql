-- The real inventory includes classics from the 1930s onward, so the model-year floor moves from 1980 to 1900.
alter table public.vehicles drop constraint vehicles_year_check;
alter table public.vehicles add constraint vehicles_year_check check (year between 1900 and 2100);
