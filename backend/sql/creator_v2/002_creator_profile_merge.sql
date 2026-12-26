-- Canonicalize duplicate creator profiles without changing creator_work ownership.
-- Apply manually after 001_creator_identity_accounts.sql; rehearse on an isolated copy first.
begin;

alter table public.creator_profiles
  add column if not exists merged_into_creator_profile_id uuid
    references public.creator_profiles(id) on delete restrict,
  add column if not exists merged_at timestamptz,
  add column if not exists merged_by uuid;

create index if not exists creator_profiles_merged_into_idx
  on public.creator_profiles (merged_into_creator_profile_id)
  where merged_into_creator_profile_id is not null;

create or replace function public.merge_creator_profiles(
  p_source_creator_profile_id uuid,
  p_target_creator_profile_id uuid,
  p_merged_by uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  source_profile public.creator_profiles%rowtype;
  target_profile public.creator_profiles%rowtype;
begin
  if p_source_creator_profile_id is null or p_target_creator_profile_id is null
     or p_source_creator_profile_id = p_target_creator_profile_id then
    raise exception 'Choose two different creator profiles' using errcode = '22023';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_source_creator_profile_id::text || ':' || p_target_creator_profile_id::text, 0)
  );

  select * into source_profile
  from public.creator_profiles
  where id = p_source_creator_profile_id
  for update;
  if not found then raise exception 'Source creator profile not found' using errcode = 'P0002'; end if;
  if source_profile.merged_into_creator_profile_id is not null then
    raise exception 'Source creator profile is already merged' using errcode = '23514';
  end if;

  select * into target_profile
  from public.creator_profiles
  where id = p_target_creator_profile_id
  for update;
  if not found then raise exception 'Target creator profile not found' using errcode = 'P0002'; end if;
  if target_profile.merged_into_creator_profile_id is not null then
    raise exception 'Choose an active target creator profile' using errcode = '23514';
  end if;
  if exists (select 1 from public.creator_profiles where merged_into_creator_profile_id = p_source_creator_profile_id) then
    raise exception 'A profile with merged identities cannot be merged again' using errcode = '23514';
  end if;

  update public.creator_profiles
  set name = coalesce(target_profile.name, source_profile.name),
      found_by_employee_id = coalesce(target_profile.found_by_employee_id, source_profile.found_by_employee_id),
      recorded_by_employee_id = coalesce(target_profile.recorded_by_employee_id, source_profile.recorded_by_employee_id),
      contact_number = coalesce(target_profile.contact_number, source_profile.contact_number),
      email = coalesce(target_profile.email, source_profile.email),
      manager_contact_number = coalesce(target_profile.manager_contact_number, source_profile.manager_contact_number),
      manager_email = coalesce(target_profile.manager_email, source_profile.manager_email),
      city = coalesce(target_profile.city, source_profile.city),
      content_categories = (select coalesce(array_agg(distinct category order by category), '{}')
        from unnest(coalesce(target_profile.content_categories, '{}') || coalesce(source_profile.content_categories, '{}')) category),
      content_language = coalesce(target_profile.content_language, source_profile.content_language),
      highest_reel_views = coalesce(target_profile.highest_reel_views, source_profile.highest_reel_views),
      audience_location = coalesce(target_profile.audience_location, source_profile.audience_location),
      total_amount_spent = coalesce(target_profile.total_amount_spent, source_profile.total_amount_spent),
      ads_running_currently = coalesce(target_profile.ads_running_currently, source_profile.ads_running_currently),
      updated_at = now()
  where id = p_target_creator_profile_id;

  update public.creator_profiles
  set merged_into_creator_profile_id = p_target_creator_profile_id,
      merged_at = now(),
      merged_by = p_merged_by,
      updated_at = now()
  where id = p_source_creator_profile_id;

  return jsonb_build_object(
    'source_creator_profile_id', p_source_creator_profile_id,
    'target_creator_profile_id', p_target_creator_profile_id,
    'works_relinked', false
  );
end;
$$;

revoke all on function public.merge_creator_profiles(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.merge_creator_profiles(uuid, uuid, uuid) to service_role;

commit;
