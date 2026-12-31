create table public.players (
    user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
    nickname text not null unique check (nickname ~ '^[A-Za-z0-9_ ]{3,20}$')
);
create table public.picks (
    user_id uuid not null default auth.uid() references public.players (user_id) on delete cascade,
    match_id bigint not null references public.matches (id),
    pick text not null check (pick in ('H', 'D', 'A')),
    updated_at timestamptz not null default now(),
    primary key (user_id, match_id)
);

-- The database closes picks at kickoff.
create function public.picks_before_write() returns trigger
language plpgsql set search_path = '' as $$
begin
    if not exists (
        select 1 from public.matches m join public.predictions p on p.match_id = m.id
        where m.id = new.match_id and m.kickoff_utc > clock_timestamp()
          and m.status in ('SCHEDULED', 'TIMED')
    ) then
        raise exception 'Picks are closed for this match';
    end if;
    new.updated_at := clock_timestamp();
    return new;
end;
$$;
create trigger picks_lock before insert or update on public.picks
    for each row execute function public.picks_before_write();

alter table public.players enable row level security;
alter table public.picks enable row level security;
create policy "read players" on public.players for select using (true);
create policy "add self" on public.players for insert to authenticated with check (user_id = auth.uid());
create policy "read own picks" on public.picks for select to authenticated using (user_id = auth.uid());
create policy "add own picks" on public.picks for insert to authenticated with check (user_id = auth.uid());
create policy "change own picks" on public.picks for update to authenticated
    using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on public.players, public.picks from anon, authenticated;
grant select on public.players to anon, authenticated;
grant insert on public.players to authenticated;
grant select, insert, update on public.picks to authenticated;

-- Runs as owner on purpose: it exposes totals only, never individual picks.
create view public.leaderboard as
select pl.nickname, count(*) as played,
       3 * count(*) filter (where k.pick = r.result) as points,
       3 * count(*) filter (where s.top_pick_correct) as model_points
from public.picks k
join public.players pl on pl.user_id = k.user_id
join public.prediction_scores s on s.match_id = k.match_id
cross join lateral (select case when s.home_goals > s.away_goals then 'H'
    when s.home_goals = s.away_goals then 'D' else 'A' end as result) r
group by pl.user_id, pl.nickname;
revoke all on public.leaderboard from anon, authenticated;
grant select on public.leaderboard to anon, authenticated;
