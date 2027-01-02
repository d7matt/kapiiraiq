-- A superadmin can hide fake or abusive leagues. Only that account's owner is added here, by SQL.
create table public.al_superadmins (user_id uuid primary key references auth.users on delete cascade);
alter table public.al_superadmins enable row level security;
revoke all on public.al_superadmins from anon, authenticated;

create function public.al_is_super() returns boolean
language sql stable security definer set search_path = '' as $$
    select exists (select 1 from public.al_superadmins where user_id = auth.uid());
$$;

-- League admins have no update grant on this column, so they cannot unhide themselves.
alter table public.al_leagues add column hidden boolean not null default false;

create function public.al_set_hidden(league bigint, hide boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
    if not public.al_is_super() then raise exception 'Not allowed'; end if;
    update public.al_leagues set hidden = hide where id = league;
end;
$$;
revoke all on function public.al_set_hidden(bigint, boolean) from public, anon;
grant execute on function public.al_set_hidden(bigint, boolean) to authenticated;

drop policy "read" on public.al_leagues;
create policy "read" on public.al_leagues for select
    using (not hidden or public.al_is_admin(id) or public.al_is_super());

-- The inner query obeys the league rule above, so a hidden league's data is hidden too.
do $$
declare t text;
begin
    foreach t in array array['al_teams', 'al_players', 'al_matches', 'al_events'] loop
        execute format('drop policy "read" on public.%I', t);
        execute format('create policy "read" on public.%I for select
            using (exists (select 1 from public.al_leagues l where l.id = league_id))', t);
    end loop;
end $$;
