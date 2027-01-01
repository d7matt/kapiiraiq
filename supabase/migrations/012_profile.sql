create policy "rename self" on public.players for update to authenticated
    using (user_id = auth.uid()) with check (user_id = auth.uid());
grant update (nickname) on public.players to authenticated;

create table public.feedback (
    id bigint generated always as identity primary key,
    user_id uuid default auth.uid() references auth.users (id) on delete set null,
    message text not null check (char_length(message) between 5 and 1000),
    created_at timestamptz not null default now()
);
alter table public.feedback enable row level security;
create policy "send feedback" on public.feedback for insert to authenticated with check (user_id = auth.uid());
revoke all on public.feedback from anon, authenticated;
grant insert (message) on public.feedback to authenticated;

create function public.delete_me() returns void
language sql security definer set search_path = '' as $$
    delete from auth.users where id = auth.uid();
$$;
revoke execute on function public.delete_me() from public, anon;
grant execute on function public.delete_me() to authenticated;
