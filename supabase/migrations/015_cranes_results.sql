-- Scores for Cranes matches. Kept apart so that locked predictions are never updated.
create table public.cranes_results (
    match_date date not null,
    home_team text not null,
    away_team text not null,
    home_goals int not null check (home_goals >= 0),
    away_goals int not null check (away_goals >= 0),
    primary key (match_date, home_team, away_team),
    foreign key (match_date, home_team, away_team)
        references public.cranes_predictions (match_date, home_team, away_team)
);

alter table public.cranes_results enable row level security;
create policy "Allow public read-only access"
    on public.cranes_results for select to anon, authenticated using (true);
revoke all on table public.cranes_results from anon, authenticated, service_role;
grant select on table public.cranes_results to anon, authenticated;
grant select, insert, update on table public.cranes_results to service_role;
