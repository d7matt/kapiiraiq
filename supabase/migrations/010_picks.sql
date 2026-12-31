alter table public.picks
    add column over25 boolean,
    add column btts boolean,
    add column home_score int check (home_score between 0 and 20),
    add column away_score int check (away_score between 0 and 20);

-- The model is scored only on the picks the player also made.
create or replace view public.leaderboard as
select pl.nickname, count(*) as played,
    sum(3 * (k.pick = r.result)::int
        + coalesce(2 * (k.over25 = r.over)::int, 0)
        + coalesce(2 * (k.btts = r.both_scored)::int, 0)
        + coalesce(5 * (k.home_score = m.home_goals and k.away_score = m.away_goals)::int, 0)) as points,
    sum(3 * s.top_pick_correct::int
        + case when k.over25 is null then 0 else 2 * ((p.p_over_2_5 >= 0.5) = r.over)::int end
        + case when k.btts is null then 0 else 2 * ((p.p_btts >= 0.5) = r.both_scored)::int end
        + case when k.home_score is null or k.away_score is null then 0
               else coalesce(5 * (p.top_scores->0->>'score' = m.home_goals || '-' || m.away_goals)::int, 0)
          end) as model_points
from public.picks k
join public.players pl on pl.user_id = k.user_id
join public.matches m on m.id = k.match_id
join public.predictions p on p.match_id = k.match_id
join public.prediction_scores s on s.match_id = k.match_id
cross join lateral (select
    case when m.home_goals > m.away_goals then 'H'
         when m.home_goals = m.away_goals then 'D' else 'A' end as result,
    m.home_goals + m.away_goals > 2 as over,
    m.home_goals > 0 and m.away_goals > 0 as both_scored) r
group by pl.user_id, pl.nickname;
