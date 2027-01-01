-- Totals only: individual picks are never exposed.
create view public.weekly as
with r as (
    select pl.user_id, pl.nickname, m.kickoff_utc,
        k.pick = case when m.home_goals > m.away_goals then 'H'
                      when m.home_goals = m.away_goals then 'D' else 'A' end as correct,
        coalesce(2 * (k.over25 = (m.home_goals + m.away_goals > 2))::int, 0)
        + coalesce(2 * (k.btts = (m.home_goals > 0 and m.away_goals > 0))::int, 0)
        + coalesce(5 * (k.home_score = m.home_goals and k.away_score = m.away_goals)::int, 0) as extra,
        row_number() over (partition by pl.user_id order by m.kickoff_utc desc, m.id desc) as n
    from public.picks k
    join public.players pl on pl.user_id = k.user_id
    join public.matches m on m.id = k.match_id
    join public.predictions p on p.match_id = k.match_id
    where m.status = 'FINISHED' and m.home_goals is not null and m.away_goals is not null
)
select nickname,
    coalesce(sum(3 * correct::int + extra) filter (where kickoff_utc >=
        date_trunc('week', now() at time zone 'Africa/Kampala') at time zone 'Africa/Kampala'), 0) as week_points,
    coalesce(min(n) filter (where not correct) - 1, count(*)) as streak
from r group by user_id, nickname;
revoke all on public.weekly from anon, authenticated;
grant select on public.weekly to anon, authenticated;
