create table public.season_forecasts (
    competition text not null,
    team_id int not null,
    team text not null,
    played int not null,
    expected_points double precision not null,
    title double precision not null,
    top4 double precision not null,
    relegation double precision not null,
    updated_at timestamptz not null default now(),
    primary key (competition, team_id)
);
alter table public.season_forecasts enable row level security;
create policy "Public read" on public.season_forecasts for select to anon, authenticated using (true);
grant select on public.season_forecasts to anon, authenticated;
grant select, insert, update on public.season_forecasts to service_role;
