create table public.groups (
    code text primary key,
    name text not null check (char_length(name) between 3 and 30),
    owner_id uuid not null references public.players (user_id) on delete cascade
);
create table public.group_members (
    code text not null references public.groups (code) on delete cascade,
    user_id uuid not null references public.players (user_id) on delete cascade,
    primary key (code, user_id)
);
-- No direct access: everything goes through the functions below.
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
revoke all on public.groups, public.group_members from anon, authenticated;

create function public.create_group(group_name text) returns text
language plpgsql security definer set search_path = '' as $$
declare new_code text := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
begin
    if (select count(*) from public.groups where owner_id = auth.uid()) >= 10 then
        raise exception 'League limit reached';
    end if;
    insert into public.groups values (new_code, trim(group_name), auth.uid());
    insert into public.group_members values (new_code, auth.uid());
    return new_code;
end; $$;

create function public.join_group(group_code text) returns void
language sql security definer set search_path = '' as $$
    insert into public.group_members
    select g.code, auth.uid() from public.groups g where g.code = upper(group_code)
    on conflict do nothing;
$$;

create function public.my_groups() returns table (code text, name text)
language sql security definer set search_path = '' as $$
    select g.code, g.name from public.groups g
    join public.group_members m on m.code = g.code
    where m.user_id = auth.uid() order by g.name;
$$;

create function public.group_board(group_code text) returns table (nickname text, points bigint)
language sql security definer set search_path = '' as $$
    select p.nickname, coalesce(l.points, 0)::bigint
    from public.group_members m
    join public.players p on p.user_id = m.user_id
    left join public.leaderboard l on l.nickname = p.nickname
    where m.code = group_code and exists (
        select 1 from public.group_members me
        where me.code = group_code and me.user_id = auth.uid())
    order by 2 desc, 1;
$$;

revoke execute on function public.create_group(text), public.join_group(text),
    public.my_groups(), public.group_board(text) from public, anon;
grant execute on function public.create_group(text), public.join_group(text),
    public.my_groups(), public.group_board(text) to authenticated;
