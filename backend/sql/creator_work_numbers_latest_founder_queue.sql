-- Add stable per-creator work numbers and reserve the latest number on the
-- profile so deleted work rows never cause a number to be reused.
-- Apply after creator_profiles_and_works.sql and
-- creator_work_assignment_history.sql. Apply manually in Supabase.
begin;

alter table public.creator_profiles
  add column if not exists last_work_number integer not null default 0;

alter table public.creator_works
  add column if not exists work_number integer;

with numbered as (
  select id,
    row_number() over (
      partition by creator_profile_id
      order by created_at asc, id asc
    )::integer as work_number
  from public.creator_works
  where creator_profile_id is not null
)
update public.creator_works w
set work_number = numbered.work_number
from numbered
where numbered.id = w.id and w.work_number is null;

update public.creator_profiles p
set last_work_number = greatest(
  coalesce(p.last_work_number, 0),
  coalesce((
    select max(w.work_number)
    from public.creator_works w
    where w.creator_profile_id = p.id
  ), 0)
);

alter table public.creator_works
  alter column work_number set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.creator_works'::regclass
      and conname = 'creator_works_work_number_positive_check'
  ) then
    alter table public.creator_works
      add constraint creator_works_work_number_positive_check check (work_number > 0);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.creator_profiles'::regclass
      and conname = 'creator_profiles_last_work_number_nonnegative_check'
  ) then
    alter table public.creator_profiles
      add constraint creator_profiles_last_work_number_nonnegative_check check (last_work_number >= 0);
  end if;
end;
$$;

create unique index if not exists creator_works_profile_work_number_uidx
  on public.creator_works (creator_profile_id, work_number);
create index if not exists creator_works_profile_latest_number_idx
  on public.creator_works (creator_profile_id, work_number desc);

create or replace function public.create_creator_work(
  p_creator_profile_id uuid,
  p_title text,
  p_brief text default null,
  p_created_by uuid default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  profile_row public.creator_profiles%rowtype;
  legacy_result jsonb;
  legacy_profile jsonb;
  saved_work public.creator_works%rowtype;
  reserved_work_number integer;
begin
  select * into profile_row
  from public.creator_profiles
  where id = p_creator_profile_id
  for update;
  if not found then raise exception using errcode = 'P0002', message = 'Creator not found'; end if;
  if p_title is null or length(btrim(p_title)) = 0 or length(btrim(p_title)) > 160 then
    raise exception using errcode = '23514', message = 'Invalid work title';
  end if;
  if p_brief is not null and length(p_brief) > 4000 then
    raise exception using errcode = '23514', message = 'Work brief is too long';
  end if;

  update public.creator_profiles
  set last_work_number = last_work_number + 1
  where id = profile_row.id
  returning last_work_number into reserved_work_number;

  legacy_result := public.create_influencer_with_followup(pg_catalog.to_jsonb(profile_row), null);
  legacy_profile := legacy_result->'profile';
  insert into public.creator_works (
    creator_profile_id, work_number, title, work_brief, work_status, legacy_influencer_id,
    work_data, assigned_team_member_id
  ) values (
    profile_row.id, reserved_work_number, btrim(p_title), nullif(btrim(p_brief), ''), 'not_started',
    (legacy_profile->>'id')::uuid, legacy_profile, profile_row.assigned_team_member_id
  ) returning * into saved_work;
  insert into public.creator_work_assignment_history (
    creator_work_id, assigned_team_member_id, assigned_by, assigned_at
  ) values (
    saved_work.id, saved_work.assigned_team_member_id, p_created_by, saved_work.created_at
  );
  update public.creator_profiles set relationship_status = 'currently_working', updated_at = now()
  where id = profile_row.id;
  return pg_catalog.to_jsonb(saved_work);
end;
$$;

revoke all on function public.create_creator_work(uuid, text, text, uuid) from public, anon, authenticated;
grant execute on function public.create_creator_work(uuid, text, text, uuid) to service_role;

commit;
