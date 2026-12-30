create table public.predictions (
    match_id bigint primary key references public.matches (id),
    created_at timestamptz not null default now(),
    kickoff_utc timestamptz not null,
    model_version text not null,
    xi double precision not null,
    home_expected_goals double precision not null,
    away_expected_goals double precision not null,
    p_home double precision not null check (p_home between 0 and 1),
    p_draw double precision not null check (p_draw between 0 and 1),
    p_away double precision not null check (p_away between 0 and 1),
    p_over_2_5 double precision not null check (p_over_2_5 between 0 and 1),
    p_btts double precision not null check (p_btts between 0 and 1),
    low_data boolean not null,
    check (abs(p_home + p_draw + p_away - 1) < 0.000001)
);

-- The database sets the timestamps, so a script cannot backdate a prediction.
create function public.predictions_before_insert() returns trigger
language plpgsql set search_path = '' as $$
begin
    select m.kickoff_utc into new.kickoff_utc from public.matches m where m.id = new.match_id;
    new.created_at := clock_timestamp();
    if new.kickoff_utc is null or new.created_at >= new.kickoff_utc then
        raise exception 'Prediction for match % must be made before kickoff', new.match_id;
    end if;
    return new;
end;
$$;

create function public.predictions_no_change() returns trigger
language plpgsql set search_path = '' as $$
begin
    raise exception 'Published predictions cannot be edited or deleted';
end;
$$;

create trigger predictions_stamp before insert on public.predictions
    for each row execute function public.predictions_before_insert();
create trigger predictions_locked before update or delete on public.predictions
    for each row execute function public.predictions_no_change();
create trigger predictions_no_truncate before truncate on public.predictions
    for each statement execute function public.predictions_no_change();

alter table public.predictions enable row level security;

create policy "Allow public read-only access"
    on public.predictions for select to anon, authenticated using (true);

revoke all on table public.predictions from anon, authenticated, service_role;
grant select on table public.predictions to anon, authenticated;
grant select, insert on table public.predictions to service_role;
