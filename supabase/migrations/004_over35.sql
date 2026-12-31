alter table public.predictions
    add column p_over_3_5 double precision check (p_over_3_5 between 0 and 1);
