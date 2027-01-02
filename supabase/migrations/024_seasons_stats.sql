-- The same knockout tie may happen again in a later year.
drop index public.al_matches_tie;
create unique index al_matches_tie on public.al_matches
    (league_id, stage, round, home_id, (date_part('year', kickoff_utc at time zone 'UTC'))) where stage <> 'league';

-- Daily counts of league page views and share taps. No personal data.
create table public.al_stats (
    league_id bigint not null references public.al_leagues on delete cascade,
    day date not null,
    kind text not null check (kind in ('view', 'share')),
    n int not null default 1,
    primary key (league_id, day, kind)
);
alter table public.al_stats enable row level security;
create policy "admin read" on public.al_stats for select to authenticated using (public.al_is_admin(league_id));
revoke all on public.al_stats from anon, authenticated;
grant select on public.al_stats to authenticated;

create function public.al_count(league bigint, what text) returns void
language sql security definer set search_path = '' as $$
    insert into public.al_stats (league_id, day, kind)
    select id, (now() at time zone 'Africa/Kampala')::date, what
    from public.al_leagues where id = league and not hidden and what in ('view', 'share')
    on conflict (league_id, day, kind) do update set n = public.al_stats.n + 1;
$$;
revoke all on function public.al_count(bigint, text) from public;
grant execute on function public.al_count(bigint, text) to anon, authenticated;
