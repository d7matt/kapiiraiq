-- Fan Wars: result picks added up by favourite club, for this week and last week.
-- Totals only, and only for clubs with at least 3 fans, so no one person's picks show.
create view public.fan_wars as
with start as (
    select date_trunc('week', now() at time zone 'Africa/Kampala') at time zone 'Africa/Kampala' as monday
)
select f.league, f.team, m.kickoff_utc >= s.monday as this_week,
    count(distinct k.user_id) as fans,
    count(*) as picks,
    count(*) filter (where k.pick = case when m.home_goals > m.away_goals then 'H'
        when m.home_goals = m.away_goals then 'D' else 'A' end) as correct
from public.favourites f
join public.picks k on k.user_id = f.user_id
join public.matches m on m.id = k.match_id
cross join start s
where m.status = 'FINISHED' and m.home_goals is not null and m.away_goals is not null
    and m.kickoff_utc >= s.monday - interval '7 days'
group by f.league, f.team, m.kickoff_utc >= s.monday
having count(distinct k.user_id) >= 3;
revoke all on public.fan_wars from anon, authenticated;
grant select on public.fan_wars to anon, authenticated;
