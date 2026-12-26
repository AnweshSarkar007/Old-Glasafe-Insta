-- Keep the remaining compatibility approval endpoints work-scoped. Historical
-- requests remain actionable, but decisions and offer responses never mirror
-- operational state back into the legacy Creator tables.
begin;

create or replace function public.respond_to_creator_offer(
  p_creator_work_id uuid,
  p_action text,
  p_content_amount numeric default null,
  p_ad_rights_amount numeric default null,
  p_note text default null,
  p_actor_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  work_row public.creator_works%rowtype;
  actor_row public.employee_users%rowtype;
  offer_row public.creator_offers%rowtype;
  next_round integer;
  combined_amount numeric(12,2);
  recorded_at timestamptz := now();
  new_offer_id uuid;
  request_id uuid;
begin
  if p_action is null or p_action not in ('accept', 'renegotiate') then
    raise exception using errcode = '22023', message = 'Choose accept or renegotiate';
  end if;
  select * into actor_row from public.employee_users where id = p_actor_id and is_active;
  if not found then raise exception using errcode = '42501', message = 'Active employee required'; end if;
  select * into work_row from public.creator_works where id = p_creator_work_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Creator work not found'; end if;
  if work_row.founder_decision is distinct from 'approved'
     or work_row.team_response_status is distinct from 'pending' then
    raise exception using errcode = '23514', message = 'This work is no longer awaiting a response';
  end if;

  if p_action = 'accept' then
    select * into offer_row from public.creator_offers
    where creator_work_id = work_row.id and offer_party in ('TEAM', 'FOUNDER')
      and total_amount = work_row.founder_offer_price
    order by round_number desc, created_at desc, id desc limit 1 for update;
    if not found then raise exception using errcode = '23514', message = 'The approved offer no longer matches this work'; end if;
    update public.creator_works set
      work_status = 'negotiation_complete', founder_decision = 'approved',
      accepted_offer_id = offer_row.id, negotiation_started = true,
      team_response_status = 'accepted', team_response_note = nullif(btrim(p_note), ''),
      team_response_by = p_actor_id, team_response_at = recorded_at, updated_at = recorded_at
    where id = work_row.id;
    return jsonb_build_object('creator_work_id', work_row.id, 'action', p_action,
      'work_status', 'negotiation_complete', 'accepted_offer_id', offer_row.id);
  end if;

  if p_content_amount is null or p_content_amount < 0
     or (p_ad_rights_amount is not null and p_ad_rights_amount < 0) then
    raise exception using errcode = '22023', message = 'Enter valid counter-offer amounts';
  end if;
  if exists (select 1 from public.creator_approval_requests
      where creator_work_id = work_row.id and request_kind = 'PRICE' and status = 'pending') then
    raise exception using errcode = '23514', message = 'Resolve the pending Founder price request before sending another counter';
  end if;
  combined_amount := p_content_amount + coalesce(p_ad_rights_amount, 0);
  select coalesce(max(round_number), 0) + 1 into next_round
  from public.creator_offers where creator_work_id = work_row.id;
  insert into public.creator_offers (
    creator_work_id, round_number, offer_party, created_by, content_amount,
    ad_rights_amount, pricing_mode, note, terms_snapshot
  ) values (
    work_row.id, next_round, 'CREATOR', p_actor_id, p_content_amount,
    p_ad_rights_amount, case when p_ad_rights_amount is null then 'PACKAGE' else 'ITEMIZED' end,
    nullif(btrim(p_note), ''), jsonb_build_object('response_to_offer_total', work_row.founder_offer_price)
  ) returning id into new_offer_id;
  insert into public.creator_approval_requests (
    creator_work_id, request_kind, target_kind, target_id, source_kind,
    requested_by, requested_at, terms_snapshot
  ) values (
    work_row.id, 'PRICE', 'OFFER', new_offer_id, 'native', p_actor_id, recorded_at,
    jsonb_build_object('offer_id', new_offer_id, 'round_number', next_round,
      'offer_party', 'CREATOR', 'content_amount', p_content_amount,
      'ad_rights_amount', p_ad_rights_amount, 'total_amount', combined_amount,
      'pricing_mode', case when p_ad_rights_amount is null then 'PACKAGE' else 'ITEMIZED' end,
      'note', nullif(btrim(p_note), ''), 'founder_review_rule', 'negotiation_started')
  ) returning id into request_id;
  update public.creator_works set
    founder_decision = 'pending', founder_decision_type = 'team_counter',
    founder_decision_by = null, founder_decision_at = null, founder_offer_price = null,
    team_response_status = 'countered', team_counter_price = combined_amount,
    team_response_note = nullif(btrim(p_note), ''), team_response_by = p_actor_id,
    team_response_at = recorded_at, accepted_offer_id = null,
    negotiation_started = true, updated_at = recorded_at
  where id = work_row.id;
  return jsonb_build_object('creator_work_id', work_row.id, 'action', p_action,
    'founder_decision', 'pending', 'offer_id', new_offer_id,
    'approval_request_id', request_id, 'total_amount', combined_amount);
end;
$$;

create or replace function public.decide_creator_approval_request(
  p_request_id uuid,
  p_action text,
  p_actor_id uuid,
  p_reason text default null,
  p_counter_content_amount numeric default null,
  p_counter_ad_rights_amount numeric default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  request_row public.creator_approval_requests%rowtype;
  actor_row public.employee_users%rowtype;
  work_row public.creator_works%rowtype;
  offer_row public.creator_offers%rowtype;
  rights_purchase_row public.creator_rights_purchases%rowtype;
  new_offer_id uuid;
  next_round integer;
  superseded_offer_id uuid;
  decided_price numeric(12,2);
  recorded_at timestamptz := now();
begin
  if p_action is null or p_action not in ('approved', 'rejected', 'countered') then
    raise exception using errcode = '22023', message = 'Choose approve, reject, or counter';
  end if;
  if p_request_id is null or p_actor_id is null then
    raise exception using errcode = '22023', message = 'Request and Founder are required';
  end if;
  select * into actor_row from public.employee_users
  where id = p_actor_id and is_active and upper(coalesce(user_role, '')) = 'ADMIN';
  if not found then raise exception using errcode = '42501', message = 'Active Admin access is required to decide a request'; end if;

  select * into request_row from public.creator_approval_requests where id = p_request_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Approval request not found'; end if;
  if request_row.status <> 'pending' then raise exception using errcode = '23514', message = 'Approval request has already been decided'; end if;
  if request_row.request_kind = 'PAYMENT' then raise exception using errcode = '23514', message = 'Payment requests must use the payable approval flow'; end if;
  if p_action = 'countered' and request_row.request_kind <> 'PRICE' then
    raise exception using errcode = '23514', message = 'Only price requests can receive a counter-offer';
  end if;
  if p_action = 'countered' and (p_counter_content_amount is null or p_counter_content_amount < 0
      or (p_counter_ad_rights_amount is not null and p_counter_ad_rights_amount < 0)) then
    raise exception using errcode = '23514', message = 'Enter a valid counter-offer amount';
  end if;

  update public.creator_approval_requests
  set status = p_action, decided_by = p_actor_id, decided_at = recorded_at,
      decision_reason = nullif(btrim(p_reason), ''), updated_at = recorded_at,
      revision = revision + 1
  where id = p_request_id and status = 'pending' returning * into request_row;
  if not found then raise exception using errcode = '40001', message = 'Approval request was handled concurrently'; end if;

  insert into public.creator_approval_decisions (
    creator_approval_request_id, action, actor_id, reason,
    counter_content_amount, counter_ad_rights_amount, terms_snapshot, recorded_at
  ) values (
    request_row.id, p_action, p_actor_id, nullif(btrim(p_reason), ''),
    p_counter_content_amount, p_counter_ad_rights_amount,
    case when p_action = 'countered' then jsonb_build_object(
      'content_amount', p_counter_content_amount, 'ad_rights_amount', p_counter_ad_rights_amount,
      'total_amount', p_counter_content_amount + coalesce(p_counter_ad_rights_amount, 0)
    ) else '{}'::jsonb end, recorded_at
  );

  if request_row.request_kind = 'PRICE' then
    select * into work_row from public.creator_works where id = request_row.creator_work_id for update;
    if not found then raise exception using errcode = 'P0002', message = 'Creator work not found'; end if;

    if request_row.source_kind = 'native' then
      if request_row.target_kind <> 'OFFER' then raise exception using errcode = '23514', message = 'Native price request must target an offer'; end if;
      select * into offer_row from public.creator_offers
      where id = request_row.target_id and creator_work_id = work_row.id for update;
      if not found then raise exception using errcode = '23514', message = 'Approval offer is missing or belongs to another work'; end if;
    elsif request_row.source_kind in ('legacy_import', 'legacy_bridge') then
      if request_row.target_kind <> 'LEGACY_WORK' then raise exception using errcode = '23514', message = 'Imported price request is not linked to a work'; end if;
      if request_row.terms_snapshot->>'decision_type' = 'team_counter' then
        decided_price := nullif(request_row.terms_snapshot->>'team_counter_price', '')::numeric(12,2);
      else
        decided_price := coalesce(
          nullif(request_row.terms_snapshot->>'our_quotation', '')::numeric(12,2),
          nullif(request_row.terms_snapshot->>'founder_offer_price', '')::numeric(12,2),
          nullif(request_row.terms_snapshot->>'creator_quotation', '')::numeric(12,2)
        );
      end if;
      if decided_price is null or decided_price < 0 then raise exception using errcode = '23514', message = 'Approval snapshot has no valid amount'; end if;
      if request_row.target_id is not null then
        select id into superseded_offer_id from public.creator_offers
        where id = request_row.target_id and creator_work_id = work_row.id;
      end if;
    else
      raise exception using errcode = '23514', message = 'Unsupported Creator price request source';
    end if;

    if p_action = 'countered' then
      select coalesce(max(round_number), 0) + 1 into next_round
      from public.creator_offers where creator_work_id = work_row.id;
      insert into public.creator_offers (
        creator_work_id, round_number, offer_party, created_by, content_amount,
        ad_rights_amount, pricing_mode, terms_snapshot, note, supersedes_offer_id
      ) values (
        work_row.id, next_round, 'FOUNDER', p_actor_id, p_counter_content_amount,
        p_counter_ad_rights_amount, case when p_counter_ad_rights_amount is null then 'PACKAGE' else 'ITEMIZED' end,
        request_row.terms_snapshot, nullif(btrim(p_reason), ''), superseded_offer_id
      ) returning id into new_offer_id;
    end if;

    if p_action = 'approved' and request_row.source_kind in ('legacy_import', 'legacy_bridge')
       and request_row.terms_snapshot->>'decision_type' = 'team_counter' then
      perform pg_catalog.set_config('app.creator_legacy_counter_request_id', request_row.id::text, true);
      update public.creator_works set
        founder_decision = 'approved', founder_decision_by = p_actor_id,
        founder_decision_at = recorded_at, founder_offer_price = decided_price,
        founder_decision_note = nullif(btrim(p_reason), ''),
        team_response_status = 'accepted', team_response_note = null,
        team_response_by = p_actor_id, team_response_at = recorded_at, updated_at = recorded_at
      where id = work_row.id;
      perform pg_catalog.set_config('app.creator_legacy_counter_request_id', '', true);
    elsif p_action = 'approved' then
      update public.creator_works set
        founder_decision = 'approved', founder_decision_by = p_actor_id,
        founder_decision_at = recorded_at, founder_offer_price = case
          when request_row.source_kind = 'native' then offer_row.total_amount else decided_price end,
        founder_decision_note = nullif(btrim(p_reason), ''),
        accepted_offer_id = case when request_row.source_kind = 'native' and offer_row.offer_party = 'CREATOR' then offer_row.id else null end,
        team_response_status = case when request_row.source_kind = 'native' and offer_row.offer_party = 'CREATOR' then 'accepted' else 'pending' end,
        team_response_by = case when request_row.source_kind = 'native' and offer_row.offer_party = 'CREATOR' then p_actor_id else null end,
        team_response_at = case when request_row.source_kind = 'native' and offer_row.offer_party = 'CREATOR' then recorded_at else null end,
        work_status = case when request_row.source_kind = 'native' and offer_row.offer_party = 'CREATOR' then 'negotiation_complete' else work_status end,
        negotiation_started = case when request_row.source_kind = 'native' and offer_row.offer_party = 'CREATOR' then true else negotiation_started end,
        updated_at = recorded_at
      where id = work_row.id;
    elsif p_action = 'countered' then
      update public.creator_works set
        founder_decision = 'approved', founder_decision_type = 'founder_offer',
        founder_decision_by = p_actor_id, founder_decision_at = recorded_at,
        founder_offer_price = p_counter_content_amount + coalesce(p_counter_ad_rights_amount, 0),
        founder_decision_note = nullif(btrim(p_reason), ''),
        team_response_status = 'pending', team_response_by = null, team_response_at = null,
        team_counter_price = null, accepted_offer_id = null, negotiation_started = true, updated_at = recorded_at
      where id = work_row.id;
    else
      update public.creator_works set
        founder_decision = 'rejected', founder_decision_by = p_actor_id,
        founder_decision_at = recorded_at, founder_rejection_reason = nullif(btrim(p_reason), ''),
        team_response_status = null, team_response_by = null, team_response_at = null,
        accepted_offer_id = null, work_status = 'rejected', negotiation_started = true, updated_at = recorded_at
      where id = work_row.id;
    end if;
  elsif request_row.request_kind = 'AD_RIGHTS' then
    if request_row.target_kind = 'RIGHTS_PURCHASE' and request_row.source_kind = 'native' then
      select * into rights_purchase_row from public.creator_rights_purchases
      where id = request_row.target_id and creator_work_id = request_row.creator_work_id for update;
    elsif request_row.target_kind = 'LEGACY_RIGHTS_ENTRY' and request_row.source_kind in ('legacy_import', 'legacy_bridge') then
      select * into rights_purchase_row from public.creator_rights_purchases
      where source_kind in ('legacy_import', 'legacy_bridge') and source_record_id = request_row.source_record_id for update;
    else
      raise exception using errcode = '23514', message = 'AD Rights request has no normalized purchase record';
    end if;
    if not found or rights_purchase_row.status <> 'pending' then
      raise exception using errcode = '23514', message = 'AD Rights purchase is missing or no longer pending';
    end if;
    update public.creator_rights_purchases set status = p_action where id = rights_purchase_row.id;
  end if;

  return jsonb_build_object('request_id', request_row.id, 'status', request_row.status,
    'decided_by', p_actor_id, 'decided_at', recorded_at, 'counter_offer_id', new_offer_id);
end;
$$;

revoke all on function public.respond_to_creator_offer(uuid, text, numeric, numeric, text, uuid) from public, anon, authenticated;
grant execute on function public.respond_to_creator_offer(uuid, text, numeric, numeric, text, uuid) to service_role;
revoke all on function public.decide_creator_approval_request(uuid, text, uuid, text, numeric, numeric) from public, anon, authenticated;
grant execute on function public.decide_creator_approval_request(uuid, text, uuid, text, numeric, numeric) to service_role;

commit;
