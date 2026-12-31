create table public.favourites (
    user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
    league text not null check (league in ('PL', 'PD', 'SA', 'BL1', 'FL1')),
    team_id int not null,
    team text not null,
    primary key (user_id, league)
);
alter table public.favourites enable row level security;
create policy "own favourites" on public.favourites for all to authenticated
    using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on public.favourites from anon, authenticated;
grant select, insert, update, delete on public.favourites to authenticated;
