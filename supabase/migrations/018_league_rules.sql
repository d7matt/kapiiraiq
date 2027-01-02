-- Editable rules (Premier League style defaults) and self-service league creation.
alter table public.al_leagues
    add column win_points int not null default 3 check (win_points between 1 and 10),
    add column draw_points int not null default 1 check (draw_points between 0 and 10),
    add column tiebreak text not null default 'goals' check (tiebreak in ('goals', 'head')),
    add column yellow_limit int not null default 5 check (yellow_limit between 0 and 20),
    add column yellow_ban int not null default 1 check (yellow_ban between 0 and 10),
    add column red_ban int not null default 1 check (red_ban between 0 and 10),
    add column walkover_goals int not null default 3 check (walkover_goals between 1 and 10),
    add column rules_text text check (length(rules_text) <= 5000);

create policy "admin update" on public.al_leagues for update to authenticated
    using (public.al_is_admin(id)) with check (public.al_is_admin(id));
grant update (name, sponsor, win_points, draw_points, tiebreak, yellow_limit, yellow_ban,
    red_ban, walkover_goals, rules_text) on public.al_leagues to authenticated;

create function public.al_create_league(new_slug text, new_name text) returns text
language plpgsql security definer set search_path = '' as $$
declare league bigint;
begin
    if auth.uid() is null then raise exception 'Sign in first'; end if;
    if length(trim(new_name)) not between 3 and 60 then raise exception 'Name must be 3 to 60 characters'; end if;
    if (select count(*) from public.al_admins where user_id = auth.uid()) >= 3 then
        raise exception 'You already run 3 leagues';
    end if;
    insert into public.al_leagues (slug, name) values (new_slug, trim(new_name)) returning id into league;
    insert into public.al_admins (league_id, user_id) values (league, auth.uid());
    return new_slug;
end;
$$;
revoke all on function public.al_create_league(text, text) from public, anon;
grant execute on function public.al_create_league(text, text) to authenticated;
