create table if not exists public.matches (
    id bigint primary key,
    competition text not null,
    kickoff_utc timestamptz not null,
    status text not null,
    matchday int,
    home_team_id int not null,
    home_team text not null,
    away_team_id int not null,
    away_team text not null,
    home_goals int null,
    away_goals int null,
    updated_at timestamptz not null default now()
);

alter table public.matches enable row level security;

create policy "Allow public read-only access"
    on public.matches
    for select
    to anon, authenticated
    using (true);

grant select on table public.matches to anon, authenticated;
grant select, insert, update on table public.matches to service_role;
