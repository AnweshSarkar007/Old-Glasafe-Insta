-- Permit the normalized offer-response flow for work records that have no
-- legacy influencers row. Legacy projections remain conditional compatibility
-- writes; accepted terms still flow through the offer/deal trigger.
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
  select * into actor_row from public.employee_users
  where id = p_actor_id and is_active;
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
    if not found then
      raise exception using errcode = '23514', message = 'The approved offer no longer matches this work';
    end if;
    update public.creator_works set
      work_status = 'negotiation_complete', founder_decision = 'approved',
      accepted_offer_id = offer_row.id,
      negotiation_started = true, team_response_status = 'accepted',
      team_response_note = nullif(btrim(p_note), ''), team_response_by = p_actor_id,
      team_response_at = recorded_at, updated_at = recorded_at
    where id = work_row.id;
    if work_row.legacy_influencer_id is not null then
      update public.influencers set
        quotation_status = 'accepted', quotation_status_updated_at = recorded_at,
        accepted_quotation_price = work_row.founder_offer_price,
        accepted_quotation_number = coalesce(accepted_quotation_number, 1),
        negotiation_decision = 'founder_confirmed', negotiation_next_action = 'execution',
        negotiation_completed = true, negotiation_saved_at = recorded_at,
        founder_confirmed_at = recorded_at, founder_confirmed_by = p_actor_id,
        payment_available = false
      where id = work_row.legacy_influencer_id;
    end if;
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
  if work_row.legacy_influencer_id is not null then
    update public.influencers set
      quotation_status = 'negotiating', quotation_status_updated_at = recorded_at,
      negotiated_rate = combined_amount, negotiation_decision = 'awaiting_founder_confirmation',
      negotiation_next_action = 'send_request_to_anshul', negotiation_completed = false,
      negotiation_saved_at = recorded_at, accepted_quotation_number = null,
      accepted_quotation_price = null, founder_confirmed_at = null,
      founder_confirmed_by = null, payment_available = false
    where id = work_row.legacy_influencer_id;
  end if;
  return jsonb_build_object('creator_work_id', work_row.id, 'action', p_action,
    'founder_decision', 'pending', 'offer_id', new_offer_id,
    'approval_request_id', request_id, 'total_amount', combined_amount);
end;
$$;

revoke all on function public.respond_to_creator_offer(uuid, text, numeric, numeric, text, uuid) from public, anon, authenticated;
grant execute on function public.respond_to_creator_offer(uuid, text, numeric, numeric, text, uuid) to service_role;

commit;
