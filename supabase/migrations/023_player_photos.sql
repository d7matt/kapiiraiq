-- Photos sit apart from players so that lists stay light. A row exists only with consent.
create table public.al_photos (
    player_id bigint primary key,
    league_id bigint not null,
    photo text not null check (photo ~ '^data:image/jpeg;base64,' and length(photo) <= 60000),
    consented boolean not null check (consented),
    added_by text not null default (auth.jwt() ->> 'email'),
    added_at timestamptz not null default now(),
    foreign key (player_id, league_id) references public.al_players (id, league_id) on delete cascade
);
alter table public.al_photos enable row level security;
create policy "read" on public.al_photos for select
    using (exists (select 1 from public.al_leagues l where l.id = league_id));
create policy "admin" on public.al_photos for all to authenticated
    using (public.al_is_admin(league_id)) with check (public.al_is_admin(league_id));
revoke all on public.al_photos from anon, authenticated;
-- Who added a photo is not public.
grant select (player_id, league_id, photo, consented) on public.al_photos to anon, authenticated;
grant insert (player_id, league_id, photo, consented), update (photo, consented), delete on public.al_photos to authenticated;
