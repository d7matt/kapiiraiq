-- League V1: alumni and corporate leagues. Anyone can read; only a league's admins can write.
create table public.al_leagues (
    id bigint generated always as identity primary key,
    slug text unique not null check (slug ~ '^[a-z0-9-]{3,40}$'),
    name text not null,
    sponsor text
);
create table public.al_admins (
    league_id bigint not null references public.al_leagues on delete cascade,
    user_id uuid not null references auth.users on delete cascade,
    primary key (league_id, user_id)
);
create table public.al_teams (
    id bigint generated always as identity primary key,
    league_id bigint not null references public.al_leagues on delete cascade,
    name text not null,
    sponsor text,
    points_deducted int not null default 0 check (points_deducted >= 0),
    unique (league_id, name),
    unique (id, league_id)
);
create table public.al_players (
    id bigint generated always as identity primary key,
    league_id bigint not null,
    team_id bigint not null,
    name text not null,
    intake int,
    verified boolean not null default false,
    foreign key (team_id, league_id) references public.al_teams (id, league_id) on delete cascade,
    unique (id, league_id)
);
create table public.al_matches (
    id bigint generated always as identity primary key,
    league_id bigint not null,
    home_id bigint not null,
    away_id bigint not null check (away_id <> home_id),
    kickoff_utc timestamptz not null,
    pitch text,
    home_goals int check (home_goals >= 0),
    away_goals int check (away_goals >= 0),
    walkover boolean not null default false,
    check ((home_goals is null) = (away_goals is null)),
    foreign key (home_id, league_id) references public.al_teams (id, league_id),
    foreign key (away_id, league_id) references public.al_teams (id, league_id),
    unique (id, league_id)
);
create table public.al_events (
    id bigint generated always as identity primary key,
    league_id bigint not null,
    match_id bigint not null,
    player_id bigint not null,
    kind text not null check (kind in ('goal', 'yellow', 'red', 'potm')),
    foreign key (match_id, league_id) references public.al_matches (id, league_id) on delete cascade,
    foreign key (player_id, league_id) references public.al_players (id, league_id) on delete cascade
);

create function public.al_is_admin(league bigint) returns boolean
language sql stable security definer set search_path = '' as $$
    select exists (select 1 from public.al_admins a where a.league_id = league and a.user_id = auth.uid());
$$;

alter table public.al_admins enable row level security;
revoke all on public.al_admins from anon, authenticated;

alter table public.al_leagues enable row level security;
create policy "read" on public.al_leagues for select using (true);
revoke all on public.al_leagues from anon, authenticated;
grant select on public.al_leagues to anon, authenticated;

do $$
declare t text;
begin
    foreach t in array array['al_teams', 'al_players', 'al_matches', 'al_events'] loop
        execute format('alter table public.%I enable row level security', t);
        execute format('create policy "read" on public.%I for select using (true)', t);
        execute format('create policy "admin" on public.%I for all to authenticated
            using (public.al_is_admin(league_id)) with check (public.al_is_admin(league_id))', t);
        execute format('revoke all on public.%I from anon, authenticated', t);
        execute format('grant select on public.%I to anon, authenticated', t);
        execute format('grant insert, update, delete on public.%I to authenticated', t);
    end loop;
end $$;
