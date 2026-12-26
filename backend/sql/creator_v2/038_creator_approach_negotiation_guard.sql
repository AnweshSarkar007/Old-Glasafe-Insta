-- Also freeze Approach immediately when the negotiation circle starts, even if a status projection is stale.
begin;

create or replace function public.save_creator_work_approach_draft_normalized(
  p_creator_work_id uuid,
  p_actor_id uuid,
  p_expected_revision integer,
  p_approach_payload jsonb,
  p_communication_files jsonb,
  p_content_amount numeric,
  p_ad_rights_amount numeric
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  work_row public.creator_works%rowtype;
  current_row public.creator_work_approaches%rowtype;
  actor_exists boolean;
  recorded_at timestamptz := now();
begin
  select * into work_row from public.creator_works where id = p_creator_work_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Creator work not found'; end if;
  if work_row.creator_profile_id is null then
    raise exception using errcode = '23514', message = 'Assign a creator before saving Approach';
  end if;
  if work_row.archived_at is not null then
    raise exception using errcode = '23514', message = 'This work cannot be changed';
  end if;
  if work_row.work_status is null or work_row.work_status not in ('not_started', 'approach_complete')
     or coalesce(work_row.negotiation_started, false) or work_row.accepted_offer_id is not null then
    raise exception using errcode = '23514', message = 'Approach is closed after negotiation starts';
  end if;
  if jsonb_typeof(p_approach_payload) <> 'object' or jsonb_typeof(p_communication_files) <> 'array'
     or p_content_amount is null or p_content_amount < 0
     or p_ad_rights_amount is null or p_ad_rights_amount < 0 then
    raise exception using errcode = '22023', message = 'Invalid Approach draft';
  end if;
  select exists(select 1 from public.employee_users where id = p_actor_id and is_active) into actor_exists;
  if not actor_exists then raise exception using errcode = '42501', message = 'Active employee required'; end if;

  select * into current_row from public.creator_work_approaches
  where creator_work_id = p_creator_work_id for update;
  if found then
    if current_row.status <> 'draft' then
      raise exception using errcode = '23514', message = 'Submitted Approach and opening quote are immutable';
    end if;
    if p_expected_revision is distinct from current_row.revision then
      raise exception using errcode = '40001', message = 'Approach draft changed; reload before saving';
    end if;
    update public.creator_work_approaches set
      approach_payload = p_approach_payload,
      communication_files = p_communication_files,
      creator_quote_content_amount = p_content_amount,
      creator_quote_ad_rights_amount = p_ad_rights_amount,
      revision = revision + 1, saved_by = p_actor_id, saved_at = recorded_at, updated_at = recorded_at
    where creator_work_id = p_creator_work_id returning * into current_row;
  else
    if coalesce(p_expected_revision, 0) <> 0 then
      raise exception using errcode = '40001', message = 'Approach draft changed; reload before saving';
    end if;
    insert into public.creator_work_approaches (
      creator_work_id, approach_payload, communication_files,
      creator_quote_content_amount, creator_quote_ad_rights_amount,
      saved_by, saved_at, created_at, updated_at
    ) values (
      p_creator_work_id, p_approach_payload, p_communication_files,
      p_content_amount, p_ad_rights_amount, p_actor_id, recorded_at, recorded_at, recorded_at
    ) returning * into current_row;
  end if;
  return pg_catalog.to_jsonb(current_row);
end;
$$;

create or replace function public.submit_creator_work_approach_normalized(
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
  v_submitted_at timestamptz := now();
begin
  select * into work_row from public.creator_works where id = p_creator_work_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Creator work not found'; end if;
  if work_row.creator_profile_id is null then
    raise exception using errcode = '23514', message = 'Assign a creator before submitting Approach';
  end if;
  if work_row.archived_at is not null then
    raise exception using errcode = '23514', message = 'This work cannot be changed';
  end if;
  if work_row.work_status is null or work_row.work_status not in ('not_started', 'approach_complete')
     or coalesce(work_row.negotiation_started, false) or work_row.accepted_offer_id is not null then
    raise exception using errcode = '23514', message = 'Approach is closed after negotiation starts';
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
  perform pg_catalog.set_config('app.creator_actor_id', p_actor_id::text, true);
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
    status = 'submitted', submitted_by = p_actor_id, submitted_at = v_submitted_at,
    revision = creator_work_approaches.revision + 1, updated_at = v_submitted_at
  where creator_work_id = p_creator_work_id returning * into approach_row;
  update public.creator_works set
    work_status = case when work_status = 'not_started' then 'approach_complete' else work_status end,
    updated_at = v_submitted_at
  where id = p_creator_work_id;
  return pg_catalog.jsonb_build_object('approach', pg_catalog.to_jsonb(approach_row), 'offer_result', offer_result);
end;
$$;

revoke all on function public.save_creator_work_approach_draft_normalized(uuid, uuid, integer, jsonb, jsonb, numeric, numeric) from public, anon, authenticated;
grant execute on function public.save_creator_work_approach_draft_normalized(uuid, uuid, integer, jsonb, jsonb, numeric, numeric) to service_role;
revoke all on function public.submit_creator_work_approach_normalized(uuid, uuid, integer) from public, anon, authenticated;
grant execute on function public.submit_creator_work_approach_normalized(uuid, uuid, integer) to service_role;

commit;
