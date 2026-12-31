alter table public.predictions
    add column p_over_1_5 double precision check (p_over_1_5 between 0 and 1),
    add column top_scores jsonb;

create or replace view public.prediction_scores with (security_invoker = true) as
with scored as (
    select p.match_id, p.kickoff_utc, p.created_at, p.model_version,
           m.home_team, m.away_team, m.home_goals, m.away_goals,
           p.p_home, p.p_draw, p.p_away, m.competition,
           (m.home_goals > m.away_goals)::int as h,
           (m.home_goals = m.away_goals)::int as d,
           (m.home_goals < m.away_goals)::int as a
    from public.predictions p
    join public.matches m on m.id = p.match_id
    where m.status = 'FINISHED' and m.home_goals is not null and m.away_goals is not null
)
select match_id, kickoff_utc, created_at, model_version,
       home_team, away_team, home_goals, away_goals, p_home, p_draw, p_away,
       p_home * h + p_draw * d + p_away * a as p_actual,
       p_home * h + p_draw * d + p_away * a >= greatest(p_home, p_draw, p_away) as top_pick_correct,
       -ln(greatest(p_home * h + p_draw * d + p_away * a, 1e-15)) as log_loss,
       power(p_home - h, 2) + power(p_draw - d, 2) + power(p_away - a, 2) as brier,
       (power(p_home - h, 2) + power(p_home + p_draw - h - d, 2)) / 2 as rps,
       competition
from scored;
