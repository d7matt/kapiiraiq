create table public.push_subscriptions (
    endpoint text primary key check (endpoint like 'https://%'),
    user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
    p256dh text not null,
    auth text not null
);
create table public.alerts_sent (
    user_id uuid not null references auth.users (id) on delete cascade,
    match_id bigint not null references public.matches (id),
    kind text not null,
    primary key (user_id, match_id, kind)
);
alter table public.push_subscriptions enable row level security;
alter table public.alerts_sent enable row level security;
create policy "own devices" on public.push_subscriptions for all to authenticated
    using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on public.push_subscriptions, public.alerts_sent from anon, authenticated;
grant select, insert, update, delete on public.push_subscriptions to authenticated;
grant select, delete on public.push_subscriptions to service_role;
grant select, insert on public.alerts_sent to service_role;
grant select on public.favourites to service_role;
