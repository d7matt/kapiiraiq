-- Scorekeepers, a change log, squad locking and safe retries for score entry.
create table public.al_scorers (
    league_id bigint not null references public.al_leagues on delete cascade,
    email text not null check (email = lower(email)),
    primary key (league_id, email)
);
alter table public.al_scorers enable row level security;
create policy "admin" on public.al_scorers for all to authenticated
    using (public.al_is_admin(league_id)) with check (public.al_is_admin(league_id));
revoke all on public.al_scorers from anon, authenticated;
grant select, insert, delete on public.al_scorers to authenticated;

create function public.al_can_score(league bigint) returns boolean
language sql stable security definer set search_path = '' as $$
    select public.al_is_admin(league) or exists (
        select 1 from public.al_scorers s
        where s.league_id = league and s.email = lower(auth.jwt() ->> 'email'));
$$;

create policy "scorer insert" on public.al_events for insert to authenticated with check (public.al_can_score(league_id));
create policy "scorer delete" on public.al_events for delete to authenticated using (public.al_can_score(league_id));
create policy "scorer result" on public.al_matches for update to authenticated
    using (public.al_can_score(league_id)) with check (public.al_can_score(league_id));

-- An id made on the phone, so that a resent entry is not counted twice.
alter table public.al_events add column client_id uuid unique;

-- Scorekeepers may change only the result.
create function public.al_result_only() returns trigger
language plpgsql set search_path = '' as $$
begin
    if auth.uid() is not null and not public.al_is_admin(old.league_id)
        and (to_jsonb(new) - array['home_goals', 'away_goals', 'walkover'])
            <> (to_jsonb(old) - array['home_goals', 'away_goals', 'walkover']) then
        raise exception 'Scorekeepers can only enter results';
    end if;
    return new;
end;
$$;
create trigger al_result_only before update on public.al_matches for each row execute function public.al_result_only();

alter table public.al_leagues add column squads_locked boolean not null default false;
grant update (squads_locked) on public.al_leagues to authenticated;

create function public.al_squad_lock() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
    if exists (select 1 from public.al_leagues l
            where l.id = coalesce(new.league_id, old.league_id) and l.squads_locked)
        and (tg_op <> 'UPDATE' or new.team_id <> old.team_id) then
        raise exception 'Squads are locked';
    end if;
    return new;
end;
$$;
create trigger al_squad_lock before insert or update on public.al_players
    for each row execute function public.al_squad_lock();

create table public.al_log (
    id bigint generated always as identity primary key,
    league_id bigint not null,
    at timestamptz not null default now(),
    who text not null,
    what text not null,
    before jsonb,
    after jsonb
);
alter table public.al_log enable row level security;
create policy "admin read" on public.al_log for select to authenticated using (public.al_is_admin(league_id));
revoke all on public.al_log from anon, authenticated;
grant select on public.al_log to authenticated;

create function public.al_write_log() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
    insert into public.al_log (league_id, who, what, before, after) values (
        coalesce(new.league_id, old.league_id), coalesce(auth.jwt() ->> 'email', 'database'),
        lower(tg_op) || ' ' || replace(tg_table_name, 'al_', ''), to_jsonb(old), to_jsonb(new));
    return null;
end;
$$;
do $$
declare t text;
begin
    foreach t in array array['al_teams', 'al_players', 'al_matches', 'al_events'] loop
        execute format('create trigger al_log after insert or update or delete on public.%I
            for each row execute function public.al_write_log()', t);
    end loop;
end $$;
