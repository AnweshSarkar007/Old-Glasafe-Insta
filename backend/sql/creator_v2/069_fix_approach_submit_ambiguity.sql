-- Qualify the Approach submit timestamp and revision assignments.
-- Apply manually after creator_v2/068_creator_rights_installment_scope.sql.
begin;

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
  update public.creator_work_approaches as approach set
    status = 'submitted', submitted_by = p_actor_id, submitted_at = v_submitted_at,
    revision = approach.revision + 1, updated_at = v_submitted_at
  where approach.creator_work_id = p_creator_work_id returning * into approach_row;
  update public.creator_works as work set
    work_status = case when work.work_status = 'not_started' then 'approach_complete' else work.work_status end,
    updated_at = v_submitted_at
  where work.id = p_creator_work_id;
  return pg_catalog.jsonb_build_object('approach', pg_catalog.to_jsonb(approach_row), 'offer_result', offer_result);
end;
$$;

revoke all on function public.submit_creator_work_approach_normalized(uuid, uuid, integer) from public, anon, authenticated;
grant execute on function public.submit_creator_work_approach_normalized(uuid, uuid, integer) to service_role;

commit;
