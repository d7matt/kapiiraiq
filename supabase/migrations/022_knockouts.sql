-- Cup and Plate knockouts. "round" is the number of teams left: 8, 4 or 2.
alter table public.al_matches
    add column stage text not null default 'league' check (stage in ('league', 'cup', 'plate')),
    add column round int check (round in (2, 4, 8)),
    add column pen_winner bigint check (pen_winner in (home_id, away_id)),
    add check ((stage = 'league') = (round is null));
-- Stops the same tie being created twice.
create unique index al_matches_tie on public.al_matches (league_id, stage, round, home_id) where stage <> 'league';
