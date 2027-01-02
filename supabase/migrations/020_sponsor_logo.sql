-- A small sponsor logo stored with the league, so cards never fetch from other sites.
alter table public.al_leagues add column sponsor_logo text
    check (sponsor_logo ~ '^data:image/(png|jpeg);base64,' and length(sponsor_logo) <= 150000);
grant update (sponsor_logo) on public.al_leagues to authenticated;
