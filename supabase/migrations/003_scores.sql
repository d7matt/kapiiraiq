create view public.prediction_scores with (security_invoker = true) as
with finished as (
    select p.match_id, p.kickoff_utc, p.created_at, p.model_version,
           m.home_team, m.away_team, m.home_goals, m.away_goals,
           p.p_home, p.p_draw, p.p_away,
           (m.home_goals > m.away_goals)::int as h,
           (m.home_goals = m.away_goals)::int as d,
           (m.home_goals < m.away_goals)::int as a
    from public.predictions p
    join public.matches m on m.id = p.match_id
    where m.status = 'FINISHED'
      and m.home_goals is not null and m.away_goals is not null
),
scored as (
    select *, p_home * h + p_draw * d + p_away * a as p_actual
    from finished
)
select match_id, kickoff_utc, created_at, model_version,
       home_team, away_team, home_goals, away_goals,
       p_home, p_draw, p_away, p_actual,
       p_actual >= greatest(p_home, p_draw, p_away) as top_pick_correct,
       -ln(greatest(p_actual, 1e-15)) as log_loss,
       power(p_home - h, 2) + power(p_draw - d, 2) + power(p_away - a, 2) as brier,
       (power(p_home - h, 2) + power(p_home + p_draw - h - d, 2)) / 2 as rps
from scored;

create view public.track_record with (security_invoker = true) as
select model_version,
       count(*) as matches,
       count(*) filter (where top_pick_correct) as top_picks_correct,
       avg(log_loss) as log_loss,
       avg(brier) as brier,
       avg(rps) as rps
from public.prediction_scores
group by model_version;

revoke all on public.prediction_scores, public.track_record from anon, authenticated, service_role;
grant select on public.prediction_scores, public.track_record to anon, authenticated, service_role;
