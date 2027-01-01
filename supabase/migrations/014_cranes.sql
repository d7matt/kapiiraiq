-- Locked predictions for Uganda Cranes matches, kept apart from the club leagues.
create table public.cranes_predictions (
    match_date date not null,
    home_team text not null,
    away_team text not null,
    kickoff_utc timestamptz not null,
    created_at timestamptz not null default now(),
    model_version text not null,
    p_home double precision not null check (p_home between 0 and 1),
    p_draw double precision not null check (p_draw between 0 and 1),
    p_away double precision not null check (p_away between 0 and 1),
    primary key (match_date, home_team, away_team),
    check (abs(p_home + p_draw + p_away - 1) < 0.000001)
);

create function public.cranes_before_insert() returns trigger
language plpgsql set search_path = '' as $$
begin
    new.created_at := clock_timestamp();
    if new.created_at >= new.kickoff_utc then
        raise exception 'Prediction must be made before kickoff';
    end if;
    return new;
end;
$$;

create trigger cranes_stamp before insert on public.cranes_predictions
    for each row execute function public.cranes_before_insert();
create trigger cranes_locked before update or delete on public.cranes_predictions
    for each row execute function public.predictions_no_change();
create trigger cranes_no_truncate before truncate on public.cranes_predictions
    for each statement execute function public.predictions_no_change();

alter table public.cranes_predictions enable row level security;
create policy "Allow public read-only access"
    on public.cranes_predictions for select to anon, authenticated using (true);
revoke all on table public.cranes_predictions from anon, authenticated, service_role;
grant select on table public.cranes_predictions to anon, authenticated;
grant select, insert on table public.cranes_predictions to service_role;
