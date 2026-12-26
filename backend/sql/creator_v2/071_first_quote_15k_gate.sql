-- Restrict the first Team offer exception to opening Creator quotes at or below INR 15,000.
begin;

create or replace function public.submit_creator_offer(
  p_creator_work_id uuid,
  p_offer_party text,
  p_content_amount numeric,
  p_ad_rights_amount numeric default null,
  p_pricing_mode text default 'PACKAGE',
  p_terms_snapshot jsonb default '{}'::jsonb,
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
  opening_offer public.creator_offers%rowtype;
  saved_offer public.creator_offers%rowtype;
  pending_request public.creator_approval_requests%rowtype;
  request_id uuid;
  next_round integer;
  opening_total numeric(12,2);
  proposed_total numeric(12,2);
  negotiation_now boolean;
  founder_required boolean;
  first_team_offer_within_limit boolean;
  has_prior_team_offer boolean;
  has_prior_creator_offer boolean;
  request_type text;
  recorded_at timestamptz := now();
begin
  if p_offer_party is null or p_offer_party not in ('CREATOR', 'TEAM') then
    raise exception using errcode = '22023', message = 'Offer party must be CREATOR or TEAM';
  end if;
  if p_content_amount is null or p_content_amount < 0
     or (p_ad_rights_amount is not null and p_ad_rights_amount < 0)
     or p_pricing_mode not in ('ITEMIZED', 'PACKAGE') then
    raise exception using errcode = '23514', message = 'Enter valid content, AD Rights and pricing details';
  end if;
  if p_actor_id is null then raise exception using errcode = '22023', message = 'Recorder is required'; end if;
  select * into actor_row from public.employee_users where id = p_actor_id and is_active;
  if not found then raise exception using errcode = '42501', message = 'Active employee required'; end if;

  select * into work_row from public.creator_works where id = p_creator_work_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Creator work not found'; end if;
  if work_row.creator_profile_id is null then raise exception using errcode = '23514', message = 'Assign a creator before recording an offer'; end if;
  if work_row.work_status in ('rejected', 'cancelled', 'payment_complete') then
    raise exception using errcode = '23514', message = 'This work cannot accept new price offers';
  end if;

  select * into pending_request from public.creator_approval_requests
  where creator_work_id = work_row.id and request_kind = 'PRICE' and status = 'pending'
  order by requested_at desc, id desc limit 1 for update;
  if found then raise exception using errcode = '23514', message = 'Resolve the pending Founder request before recording another offer'; end if;

  select * into opening_offer from public.creator_offers
  where creator_work_id = work_row.id and offer_party = 'CREATOR'
  order by round_number, created_at, id limit 1;
  opening_total := case when found then coalesce(opening_offer.legacy_reported_total, opening_offer.total_amount) else null end;
  select exists(select 1 from public.creator_offers where creator_work_id = work_row.id and offer_party = 'TEAM'),
         exists(select 1 from public.creator_offers where creator_work_id = work_row.id and offer_party = 'CREATOR')
  into has_prior_team_offer, has_prior_creator_offer;
  proposed_total := p_content_amount + coalesce(p_ad_rights_amount, 0);
  if p_offer_party = 'TEAM' and not has_prior_creator_offer then
    raise exception using errcode = '23514', message = 'Record the creator opening quote before submitting a team offer';
  end if;
  if p_offer_party = 'TEAM' and opening_total is not null and proposed_total > opening_total then
    raise exception using errcode = '23514', message = 'A team offer cannot exceed the creator opening total';
  end if;
  -- Starting Negotiation and requiring Founder review are separate decisions.
  negotiation_now := work_row.negotiation_started
    or (p_offer_party = 'CREATOR' and has_prior_team_offer)
    or (p_offer_party = 'TEAM' and has_prior_creator_offer);
  first_team_offer_within_limit := p_offer_party = 'TEAM' and has_prior_creator_offer
    and not has_prior_team_offer and opening_total is not null
    and opening_total <= 15000 and proposed_total < 15000
    and proposed_total * 100 <= opening_total * 30;
  founder_required := negotiation_now and not first_team_offer_within_limit;

  select coalesce(max(round_number), 0) + 1 into next_round
  from public.creator_offers where creator_work_id = work_row.id;
  insert into public.creator_offers (
    creator_work_id, round_number, offer_party, created_by, content_amount,
    ad_rights_amount, pricing_mode, terms_snapshot, note
  ) values (
    work_row.id, next_round, p_offer_party, p_actor_id, p_content_amount,
    p_ad_rights_amount, p_pricing_mode,
    coalesce(p_terms_snapshot, '{}'::jsonb) || jsonb_build_object('founder_review_rule',
      case when first_team_offer_within_limit then 'first_team_offer_within_limit'
           when founder_required then 'founder_approval_required' else 'creator_opening_quote' end),
    nullif(btrim(p_note), '')
  ) returning * into saved_offer;

  if founder_required then
    if exists (select 1 from public.creator_approval_requests
      where creator_work_id = work_row.id and request_kind = 'PRICE' and status = 'pending') then
      raise exception using errcode = '23514', message = 'A Founder request is already pending for this work';
    end if;
    request_type := case when p_offer_party = 'CREATOR' or negotiation_now then 'team_counter' else 'initial_quote' end;
    insert into public.creator_approval_requests (
      creator_work_id, request_kind, target_kind, target_id, source_kind,
      requested_by, requested_at, terms_snapshot
    ) values (
      work_row.id, 'PRICE', 'OFFER', saved_offer.id, 'native', p_actor_id, recorded_at,
      jsonb_build_object(
        'offer_id', saved_offer.id, 'round_number', saved_offer.round_number,
        'offer_party', saved_offer.offer_party, 'content_amount', saved_offer.content_amount,
        'ad_rights_amount', saved_offer.ad_rights_amount, 'total_amount', saved_offer.total_amount,
        'pricing_mode', saved_offer.pricing_mode, 'terms', saved_offer.terms_snapshot,
        'note', saved_offer.note, 'opening_total', opening_total,
        'negotiation_started', negotiation_now,
        'founder_review_rule', 'founder_approval_required'
      )
    ) returning id into request_id;
    update public.creator_works set
      founder_decision = 'pending', founder_decision_type = request_type,
      founder_decision_by = null, founder_decision_at = null, founder_offer_price = null,
      team_counter_price = proposed_total, founder_decision_note = null,
      team_response_status = case when p_offer_party = 'CREATOR' then 'countered' else null end,
      team_response_by = case when p_offer_party = 'CREATOR' then p_actor_id else null end,
      team_response_at = case when p_offer_party = 'CREATOR' then recorded_at else null end,
      team_response_note = case when p_offer_party = 'CREATOR' then nullif(btrim(p_note), '') else null end,
      negotiation_started = negotiation_now, updated_at = recorded_at
    where id = work_row.id;
  elsif p_offer_party = 'TEAM' then
    update public.creator_works set
      founder_decision = 'approved', founder_decision_type = 'initial_quote',
      founder_decision_by = null, founder_decision_at = null,
      founder_offer_price = proposed_total, founder_decision_note = null,
      team_response_status = 'pending', team_response_by = null, team_response_at = null,
      team_response_note = null, accepted_offer_id = null,
      negotiation_started = negotiation_now,
      updated_at = recorded_at
    where id = work_row.id;
  else
    update public.creator_works set
      negotiation_started = negotiation_now,
      updated_at = recorded_at
    where id = work_row.id;
  end if;

  return jsonb_build_object(
    'offer', to_jsonb(saved_offer),
    'approval_request_id', request_id,
    'founder_approval_required', founder_required,
    'opening_total', opening_total,
    'proposed_total', proposed_total,
    'negotiation_started', negotiation_now
  );
end;
$$;

revoke all on function public.submit_creator_offer(uuid, text, numeric, numeric, text, jsonb, text, uuid) from public, anon, authenticated;
grant execute on function public.submit_creator_offer(uuid, text, numeric, numeric, text, jsonb, text, uuid) to service_role;

commit;
