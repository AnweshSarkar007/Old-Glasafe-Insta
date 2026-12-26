-- Route new Creator workspace writes directly to normalized work tables.
-- Existing linked work continues using the compatibility RPCs until the old
-- Creator List and stage writers have been cut over.
begin;

create or replace function public.create_creator_work_native(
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
  saved_work public.creator_works%rowtype;
  reserved_work_number integer;
  assigned_at timestamptz := now();
  team text;
  profile_snapshot jsonb;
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
  profile_snapshot := pg_catalog.to_jsonb(profile_row) || pg_catalog.jsonb_build_object(
    'instagram_username', account_row.instagram_username,
    'instagram_profile_url', account_row.instagram_profile_url,
    'followers_count', coalesce(account_row.followers_count, profile_row.followers_count),
    'creator_team', case when team = 'PERFORMANCE' then 'MARKETING' else 'SOCIAL' end
  );

  insert into public.creator_works (
    creator_profile_id, creator_account_id, creator_team, creator_assigned_at, creator_assigned_by,
    work_number, title, work_brief, work_status, created_by, work_data, assigned_team_member_id
  ) values (
    profile_row.id, account_row.id, team, assigned_at, p_created_by,
    reserved_work_number, btrim(p_title), nullif(btrim(p_brief), ''), 'not_started',
    p_created_by, profile_snapshot, profile_row.assigned_team_member_id
  ) returning * into saved_work;
  insert into public.creator_work_assignment_history (
    creator_work_id, assigned_team_member_id, assigned_by, assigned_at
  ) values (saved_work.id, saved_work.assigned_team_member_id, p_created_by, saved_work.created_at);
  update public.creator_profiles set relationship_status = 'currently_working', updated_at = assigned_at
  where id = profile_row.id;
  return pg_catalog.to_jsonb(saved_work);
end;
$$;

create or replace function public.assign_creator_to_work_native(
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
  reserved_work_number integer;
  assigned_at timestamptz := now();
  profile_snapshot jsonb;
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
  where id = p_creator_profile_id and merged_into_creator_profile_id is null for update;
  if not found then raise exception using errcode = 'P0002', message = 'Active creator profile not found'; end if;
  if p_creator_account_id is null then
    select * into account_row from public.creator_accounts
    where (creator_profile_id = p_creator_profile_id or creator_profile_id in (
      select id from public.creator_profiles where merged_into_creator_profile_id = p_creator_profile_id
    )) and is_primary
    order by (creator_profile_id = p_creator_profile_id) desc limit 1 for share;
  else
    select * into account_row from public.creator_accounts
    where id = p_creator_account_id
      and (creator_profile_id = p_creator_profile_id or creator_profile_id in (
        select id from public.creator_profiles where merged_into_creator_profile_id = p_creator_profile_id
      )) for share;
  end if;
  if not found then raise exception using errcode = '23514', message = 'Choose an Instagram account belonging to this creator'; end if;

  update public.creator_profiles set last_work_number = last_work_number + 1
  where id = profile_row.id returning last_work_number into reserved_work_number;
  profile_snapshot := pg_catalog.to_jsonb(profile_row) || pg_catalog.jsonb_build_object(
    'instagram_username', account_row.instagram_username,
    'instagram_profile_url', account_row.instagram_profile_url,
    'followers_count', coalesce(account_row.followers_count, profile_row.followers_count),
    'creator_team', case when p_creator_team = 'PERFORMANCE' then 'MARKETING' else 'SOCIAL' end
  );
  update public.creator_works set
    creator_profile_id = profile_row.id,
    creator_account_id = account_row.id,
    creator_team = p_creator_team,
    creator_assigned_at = assigned_at,
    creator_assigned_by = p_assigned_by,
    work_number = reserved_work_number,
    work_data = profile_snapshot,
    assigned_team_member_id = profile_row.assigned_team_member_id,
    updated_at = assigned_at
  where id = work_row.id returning * into work_row;
  update public.creator_profiles set relationship_status = 'currently_working', updated_at = assigned_at
  where id = profile_row.id;
  return pg_catalog.to_jsonb(work_row);
end;
$$;

-- The compatibility submission RPC still updates the legacy projection for
-- old linked works. This native RPC has no dependency on either old table.
create or replace function public.submit_creator_work_approach_native(
  p_creator_work_id uuid,
  p_actor_id uuid,
  p_expected_revision integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  work_row public.creator_works%rowtype;
  approach_row public.creator_work_approaches%rowtype;
  opening_offer public.creator_offers%rowtype;
  offer_result jsonb;
  submitted_at timestamptz := now();
begin
  select * into work_row from public.creator_works where id = p_creator_work_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Creator work not found'; end if;
  if work_row.creator_profile_id is null or work_row.legacy_influencer_id is not null then
    raise exception using errcode = '23514', message = 'This RPC is for a natively created work';
  end if;
  if work_row.archived_at is not null or work_row.work_status in ('rejected', 'cancelled', 'payment_complete') then
    raise exception using errcode = '23514', message = 'This work cannot be changed';
  end if;
  select * into approach_row from public.creator_work_approaches
  where creator_work_id = p_creator_work_id for update;
  if not found or approach_row.status <> 'draft' then
    raise exception using errcode = '23514', message = 'Approach draft is missing or already submitted';
  end if;
  if p_expected_revision is distinct from approach_row.revision then
    raise exception using errcode = '40001', message = 'Approach draft changed; reload before submitting';
  end if;
  if p_actor_id is null or not exists(select 1 from public.employee_users where id = p_actor_id and is_active) then
    raise exception using errcode = '42501', message = 'Active employee required';
  end if;
  if approach_row.creator_quote_content_amount + approach_row.creator_quote_ad_rights_amount <= 0 then
    raise exception using errcode = '23514', message = 'Creator quote must be greater than zero';
  end if;
  select * into opening_offer from public.creator_offers
  where creator_work_id = p_creator_work_id and offer_party = 'CREATOR'
  order by round_number, created_at, id limit 1 for update;
  if found then
    if not (
      (opening_offer.content_amount is not null
       and opening_offer.content_amount = approach_row.creator_quote_content_amount
       and coalesce(opening_offer.ad_rights_amount, 0) = approach_row.creator_quote_ad_rights_amount)
      or (opening_offer.legacy_reported_total is not null
       and opening_offer.legacy_reported_total = approach_row.creator_quote_content_amount + approach_row.creator_quote_ad_rights_amount)
    ) then
      raise exception using errcode = '23514', message = 'The saved creator opening quote differs from the immutable offer';
    end if;
    offer_result := pg_catalog.jsonb_build_object('offer', pg_catalog.to_jsonb(opening_offer), 'reused_legacy_opening', true);
  else
    offer_result := public.submit_creator_offer(
      p_creator_work_id, 'CREATOR', approach_row.creator_quote_content_amount,
      nullif(approach_row.creator_quote_ad_rights_amount, 0), 'ITEMIZED',
      pg_catalog.jsonb_build_object('approach_quote', approach_row.approach_payload->'quote'),
      approach_row.approach_payload->>'remarks', p_actor_id
    );
  end if;
  update public.creator_work_approaches set
    status = 'submitted', submitted_by = p_actor_id, submitted_at = submitted_at,
    revision = revision + 1, updated_at = submitted_at
  where creator_work_id = p_creator_work_id returning * into approach_row;
  update public.creator_works set work_status = 'approach_complete', updated_at = submitted_at
  where id = p_creator_work_id;
  return pg_catalog.jsonb_build_object('approach', pg_catalog.to_jsonb(approach_row), 'offer_result', offer_result);
end;
$$;

revoke all on function public.create_creator_work_native(uuid, text, text, uuid) from public, anon, authenticated;
grant execute on function public.create_creator_work_native(uuid, text, text, uuid) to service_role;
revoke all on function public.assign_creator_to_work_native(uuid, uuid, uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.assign_creator_to_work_native(uuid, uuid, uuid, text, uuid) to service_role;
revoke all on function public.submit_creator_work_approach_native(uuid, uuid, integer) from public, anon, authenticated;
grant execute on function public.submit_creator_work_approach_native(uuid, uuid, integer) to service_role;

commit;
