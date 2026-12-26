-- Allow a brief to exist before its first creator is selected.
-- Apply manually after creator identity (001/002), assignment history and work-number migrations.
begin;

alter table public.creator_works
  alter column creator_profile_id drop not null,
  alter column work_number drop not null,
  add column if not exists creator_team text
    check (creator_team is null or creator_team in ('SOCIAL', 'PERFORMANCE')),
  add column if not exists creator_account_id uuid
    references public.creator_accounts(id) on delete restrict,
  add column if not exists brief_created_by uuid references public.employee_users(id) on delete set null,
  add column if not exists created_by uuid references public.employee_users(id) on delete set null,
  add column if not exists creator_assigned_at timestamptz,
  add column if not exists creator_assigned_by uuid references public.employee_users(id) on delete set null;

create index if not exists creator_works_unassigned_briefs_idx
  on public.creator_works (created_at desc, id)
  where creator_profile_id is null;

update public.creator_works w
set creator_account_id = a.id,
    creator_team = case when i.creator_team = 'MARKETING' then 'PERFORMANCE' else 'SOCIAL' end,
    creator_assigned_at = coalesce(w.creator_assigned_at, w.created_at)
from public.influencers i, public.creator_accounts a
where w.legacy_influencer_id = i.id
  and a.creator_profile_id = w.creator_profile_id
  and lower(btrim(a.instagram_username)) = lower(btrim(i.instagram_username))
  and w.creator_profile_id is not null
  and (w.creator_account_id is null or w.creator_team is null or w.creator_assigned_at is null);

create or replace function public.prevent_creator_work_owner_replacement()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if old.creator_profile_id is not null and new.creator_profile_id is distinct from old.creator_profile_id then
    raise exception 'A creator cannot be replaced on an existing work; create a new work' using errcode = '23514';
  end if;
  if old.creator_account_id is not null and new.creator_account_id is distinct from old.creator_account_id then
    raise exception 'The assigned Instagram account cannot be replaced on an existing work' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists creator_work_owner_immutable on public.creator_works;
create trigger creator_work_owner_immutable
before update of creator_profile_id, creator_account_id on public.creator_works
for each row execute function public.prevent_creator_work_owner_replacement();
revoke all on function public.prevent_creator_work_owner_replacement() from public, anon, authenticated;

create or replace function public.create_creator_brief(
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
  saved_work public.creator_works%rowtype;
begin
  if p_title is null or length(btrim(p_title)) = 0 or length(btrim(p_title)) > 160 then
    raise exception using errcode = '23514', message = 'Invalid work title';
  end if;
  if p_brief is not null and length(btrim(p_brief)) > 4000 then
    raise exception using errcode = '23514', message = 'Work brief is too long';
  end if;

  insert into public.creator_works (
    creator_profile_id, work_number, title, work_brief, work_status, work_data, brief_created_by, created_by
  ) values (
    null, null, btrim(p_title), nullif(btrim(p_brief), ''), 'not_started', '{}'::jsonb, p_created_by, p_created_by
  ) returning * into saved_work;

  return pg_catalog.to_jsonb(saved_work);
end;
$$;

-- Keep the existing direct-create API coherent for in-flight clients while the
-- new Work List creates briefs first and assigns the creator in a separate step.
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
  account_row public.creator_accounts%rowtype;
  legacy_result jsonb;
  legacy_profile jsonb;
  saved_work public.creator_works%rowtype;
  reserved_work_number integer;
  assigned_at timestamptz := now();
  team text;
begin
  select * into profile_row from public.creator_profiles where id = p_creator_profile_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Creator not found'; end if;
  if profile_row.merged_into_creator_profile_id is not null then
    raise exception using errcode = '23514', message = 'Choose the canonical creator profile';
  end if;
  if p_title is null or length(btrim(p_title)) = 0 or length(btrim(p_title)) > 160 then
    raise exception using errcode = '23514', message = 'Invalid work title';
  end if;
  if p_brief is not null and length(btrim(p_brief)) > 4000 then
    raise exception using errcode = '23514', message = 'Work brief is too long';
  end if;

  select * into account_row from public.creator_accounts
  where creator_profile_id = profile_row.id and is_primary for share;
  if not found then raise exception using errcode = '23514', message = 'Creator has no primary Instagram account'; end if;
  team := case when profile_row.creator_team = 'MARKETING' then 'PERFORMANCE' else 'SOCIAL' end;
  update public.creator_profiles set last_work_number = last_work_number + 1
  where id = profile_row.id returning last_work_number into reserved_work_number;

  legacy_result := public.create_influencer_with_followup(pg_catalog.to_jsonb(profile_row), null);
  legacy_profile := legacy_result->'profile';
  insert into public.creator_works (
    creator_profile_id, creator_account_id, creator_team, creator_assigned_at, creator_assigned_by,
    work_number, title, work_brief, work_status, legacy_influencer_id, created_by,
    work_data, assigned_team_member_id
  ) values (
    profile_row.id, account_row.id, team, assigned_at, p_created_by, reserved_work_number,
    btrim(p_title), nullif(btrim(p_brief), ''), 'not_started',
    (legacy_profile->>'id')::uuid, p_created_by, legacy_profile, profile_row.assigned_team_member_id
  ) returning * into saved_work;
  insert into public.creator_work_assignment_history (
    creator_work_id, assigned_team_member_id, assigned_by, assigned_at
  ) values (saved_work.id, saved_work.assigned_team_member_id, p_created_by, saved_work.created_at);
  update public.creator_profiles set relationship_status = 'currently_working', updated_at = assigned_at
  where id = profile_row.id;
  return pg_catalog.to_jsonb(saved_work);
end;
$$;

create or replace function public.assign_creator_to_work(
  p_creator_work_id uuid,
  p_creator_profile_id uuid,
  p_creator_account_id uuid,
  p_creator_team text,
  p_assigned_by uuid default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  work_row public.creator_works%rowtype;
  profile_row public.creator_profiles%rowtype;
  account_row public.creator_accounts%rowtype;
  legacy_result jsonb;
  legacy_profile jsonb;
  reserved_work_number integer;
  assigned_at timestamptz := now();
begin
  if p_creator_team is null or p_creator_team not in ('SOCIAL', 'PERFORMANCE') then
    raise exception using errcode = '23514', message = 'Choose Social or Performance for this work';
  end if;

  select * into work_row from public.creator_works where id = p_creator_work_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Creator work not found'; end if;
  if work_row.creator_profile_id is not null or work_row.legacy_influencer_id is not null then
    raise exception using errcode = '23514', message = 'A creator is already assigned to this work. Create a new work to select another creator.';
  end if;

  select * into profile_row from public.creator_profiles
  where id = p_creator_profile_id and merged_into_creator_profile_id is null
  for update;
  if not found then raise exception using errcode = 'P0002', message = 'Active creator profile not found'; end if;

  if p_creator_account_id is null then
    select * into account_row from public.creator_accounts
    where (creator_profile_id = p_creator_profile_id or creator_profile_id in (
      select id from public.creator_profiles where merged_into_creator_profile_id = p_creator_profile_id
    )) and is_primary
    order by (creator_profile_id = p_creator_profile_id) desc
    limit 1 for share;
  else
    select * into account_row from public.creator_accounts
    where id = p_creator_account_id
      and (creator_profile_id = p_creator_profile_id or creator_profile_id in (
        select id from public.creator_profiles where merged_into_creator_profile_id = p_creator_profile_id
      ))
    for share;
  end if;
  if not found then raise exception using errcode = '23514', message = 'Choose an Instagram account belonging to this creator'; end if;

  update public.creator_profiles
  set last_work_number = last_work_number + 1
  where id = profile_row.id
  returning last_work_number into reserved_work_number;

  legacy_result := public.create_influencer_with_followup(
    pg_catalog.to_jsonb(profile_row) || pg_catalog.jsonb_build_object(
      'instagram_username', account_row.instagram_username,
      'instagram_profile_url', account_row.instagram_profile_url,
      'followers_count', coalesce(account_row.followers_count, profile_row.followers_count),
      'creator_team', case when p_creator_team = 'PERFORMANCE' then 'MARKETING' else 'SOCIAL' end
    ), null
  );
  legacy_profile := legacy_result->'profile';
  if legacy_profile is null or legacy_profile->>'id' is null then
    raise exception using errcode = 'P0001', message = 'Could not create the linked creator deal';
  end if;

  update public.creator_works
  set creator_profile_id = profile_row.id,
      creator_account_id = account_row.id,
      creator_team = p_creator_team,
      creator_assigned_at = assigned_at,
      creator_assigned_by = p_assigned_by,
      work_number = reserved_work_number,
      legacy_influencer_id = (legacy_profile->>'id')::uuid,
      work_data = legacy_profile,
      updated_at = assigned_at
  where id = work_row.id
  returning * into work_row;

  update public.creator_profiles set relationship_status = 'currently_working', updated_at = assigned_at
  where id = profile_row.id;

  return pg_catalog.to_jsonb(work_row);
end;
$$;

revoke all on function public.create_creator_brief(text, text, uuid) from public, anon, authenticated;
grant execute on function public.create_creator_brief(text, text, uuid) to service_role;
revoke all on function public.assign_creator_to_work(uuid, uuid, uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.assign_creator_to_work(uuid, uuid, uuid, text, uuid) to service_role;

commit;
