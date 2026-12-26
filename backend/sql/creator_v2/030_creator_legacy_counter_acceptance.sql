-- Make Founder approval of an imported team counter a complete, linked deal.
-- The compatibility RPC remains the source of legacy projections. A narrowly
-- scoped transaction-local request ID lets this trigger add the immutable
-- bridge offer before migration 024 captures the accepted deal.
begin;

alter function public.decide_creator_approval_request(uuid, text, uuid, text, numeric, numeric)
  rename to decide_creator_approval_request_legacy;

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
  decision_result jsonb;
  accepted_legacy_creator_id uuid;
  accepted_offer_number integer;
  accepted_offer_total numeric(12,2);
  accepted_offer_uuid uuid;
begin
  if p_request_id is null then
    raise exception using errcode = '22023', message = 'Request is required';
  end if;
  perform pg_catalog.set_config('app.creator_legacy_counter_request_id', p_request_id::text, true);
  decision_result := public.decide_creator_approval_request_legacy(
    p_request_id, p_action, p_actor_id, p_reason,
    p_counter_content_amount, p_counter_ad_rights_amount
  );
  perform pg_catalog.set_config('app.creator_legacy_counter_request_id', '', true);

  if p_action = 'approved' then
    select w.legacy_influencer_id, o.round_number, o.total_amount, o.id
    into accepted_legacy_creator_id, accepted_offer_number, accepted_offer_total, accepted_offer_uuid
    from public.creator_approval_requests r
    join public.creator_works w on w.id = r.creator_work_id
    join public.creator_offers o on o.id = w.accepted_offer_id and o.creator_work_id = w.id
    where r.id = p_request_id
      and r.terms_snapshot->>'decision_type' = 'team_counter'
      and o.source_kind = 'legacy_bridge'
      and o.source_record_id = 'legacy-price-approval:' || r.id::text;
    if found and accepted_legacy_creator_id is not null then
      update public.influencers set
        accepted_quotation_number = accepted_offer_number,
        accepted_quotation_price = accepted_offer_total
      where id = accepted_legacy_creator_id;
    end if;
  end if;

  return decision_result || pg_catalog.jsonb_strip_nulls(pg_catalog.jsonb_build_object(
    'accepted_offer_id', accepted_offer_uuid,
    'accepted_offer_round', accepted_offer_number
  ));
end;
$$;

revoke all on function public.decide_creator_approval_request_legacy(uuid, text, uuid, text, numeric, numeric)
  from public, anon, authenticated, service_role;
revoke all on function public.decide_creator_approval_request(uuid, text, uuid, text, numeric, numeric)
  from public, anon, authenticated;
grant execute on function public.decide_creator_approval_request(uuid, text, uuid, text, numeric, numeric)
  to service_role;

create or replace function public.bridge_approved_legacy_team_counter()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  request_id uuid;
  request_row public.creator_approval_requests%rowtype;
  snapshot_row public.creator_legacy_latest_source_snapshot%rowtype;
  new_round integer;
  counter_price numeric(12,2);
begin
  if new.team_response_status is distinct from 'accepted'
     or old.team_response_status is not distinct from 'accepted' then
    return new;
  end if;

  request_id := nullif(pg_catalog.current_setting('app.creator_legacy_counter_request_id', true), '')::uuid;
  if request_id is null then return new; end if;

  select * into request_row
  from public.creator_approval_requests
  where id = request_id
  for update;
  if not found then return new; end if;

  if request_row.request_kind <> 'PRICE'
     or request_row.target_kind <> 'LEGACY_WORK'
     or request_row.source_kind not in ('legacy_import', 'legacy_bridge')
     or request_row.status <> 'approved'
     or request_row.decided_by is distinct from new.founder_decision_by
     or request_row.terms_snapshot->>'decision_type' is distinct from 'team_counter' then
    return new;
  end if;

  if request_row.creator_work_id is distinct from new.id
     or old.founder_decision_type is distinct from 'team_counter'
     or old.team_response_status is distinct from 'countered'
     or new.accepted_offer_id is not null
     or new.founder_decision is distinct from 'approved' then
    raise exception using errcode = '23514', message = 'Legacy counter approval no longer matches its work';
  end if;

  counter_price := nullif(request_row.terms_snapshot->>'team_counter_price', '')::numeric(12,2);
  if counter_price is null or counter_price < 0
     or counter_price is distinct from new.founder_offer_price
     or counter_price is distinct from old.team_counter_price
     or nullif(request_row.terms_snapshot->>'ad_rights_amount', '')::numeric(12,2) is distinct from 0::numeric then
    raise exception using errcode = '23514', message = 'Legacy counter terms do not contain a verified itemized amount';
  end if;

  select * into snapshot_row
  from public.creator_legacy_latest_source_snapshot
  where source_table = 'influencers'
    and source_id = new.legacy_influencer_id
  order by source_version desc
  limit 1;
  if not found
     or nullif(snapshot_row.source_row->>'ad_rights_total', '')::numeric is distinct from 0::numeric
     or jsonb_array_length(case
       when jsonb_typeof(snapshot_row.source_row->'payment_ad_rights_approval') = 'array'
         then snapshot_row.source_row->'payment_ad_rights_approval'
       else '[]'::jsonb end) <> 0
     or jsonb_typeof(snapshot_row.source_row->'payment_ad_rights_approval') is distinct from 'array'
     or exists (select 1 from public.creator_rights_purchases rp where rp.creator_work_id = new.id)
     or exists (select 1 from public.creator_payables p
       where p.creator_work_id = new.id and p.status not in ('rejected', 'invalidated')) then
    raise exception using errcode = '23514', message = 'Legacy counter has unresolved AD Rights or settlement records';
  end if;

  if exists (select 1 from public.creator_offers o
      where o.source_kind = 'legacy_bridge'
        and o.source_record_id = 'legacy-price-approval:' || request_id::text) then
    raise exception using errcode = '23514', message = 'Legacy counter approval already has a bridge offer';
  end if;

  select coalesce(max(round_number), 0) + 1 into new_round
  from public.creator_offers where creator_work_id = new.id;

  insert into public.creator_offers (
    creator_work_id, round_number, offer_party, created_by, content_amount,
    ad_rights_amount, pricing_mode, terms_snapshot, note, source_kind, source_record_id
  ) values (
    new.id, new_round, 'TEAM', old.team_response_by, counter_price,
    0, 'ITEMIZED',
    pg_catalog.jsonb_build_object(
      'approval_request_id', request_row.id,
      'source_kind', request_row.source_kind,
      'source_record_id', request_row.source_record_id,
      'source_terms_snapshot', request_row.terms_snapshot,
      'allocation_evidence', 'legacy snapshot ad_rights_total=0 and no rights approval or purchase'
    ),
    'Founder approved the recorded team counter', 'legacy_bridge',
    'legacy-price-approval:' || request_id::text
  );

  select o.id into new.accepted_offer_id
  from public.creator_offers o
  where o.source_kind = 'legacy_bridge'
    and o.source_record_id = 'legacy-price-approval:' || request_id::text;
  new.work_status := 'negotiation_complete';
  new.team_response_by := request_row.decided_by;
  new.team_response_at := coalesce(new.team_response_at, request_row.decided_at);
  perform pg_catalog.set_config('app.creator_actor_id', request_row.decided_by::text, true);
  return new;
end;
$$;

drop trigger if exists creator_work_0_legacy_counter_bridge on public.creator_works;
create trigger creator_work_0_legacy_counter_bridge
before update of team_response_status on public.creator_works
for each row execute function public.bridge_approved_legacy_team_counter();
revoke all on function public.bridge_approved_legacy_team_counter() from public, anon, authenticated, service_role;

-- Migration 024 captures the accepted offer in this same work update. Keep the
-- bridge request provenance on that immutable deal; native acceptance remains
-- unchanged.
create or replace function public.capture_creator_accepted_deal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  offer_row public.creator_offers%rowtype;
  deal_row public.creator_accepted_deals%rowtype;
  actor_text text;
  actor_id uuid;
  source_key text;
  recorded_at timestamptz := now();
begin
  if new.team_response_status = 'countered' and old.team_response_status is distinct from 'countered' then
    if exists (select 1 from public.creator_payables
      where creator_work_id = old.id and status not in ('rejected', 'invalidated')) then
      raise exception using errcode = '23514', message = 'Accepted terms cannot change after a payable has been started';
    end if;
    update public.creator_accepted_deals
    set is_current = false, superseded_at = recorded_at
    where creator_work_id = old.id and is_current;
    new.accepted_deal_id := null;
    return new;
  end if;

  if new.team_response_status = 'accepted'
     and (old.team_response_status is distinct from 'accepted'
       or old.accepted_offer_id is distinct from new.accepted_offer_id) then
    if new.accepted_offer_id is null then
      raise exception using errcode = '23514', message = 'An accepted offer round is required';
    end if;
    if exists (select 1 from public.creator_payables
      where creator_work_id = old.id and status not in ('rejected', 'invalidated')) then
      raise exception using errcode = '23514', message = 'Accepted terms cannot change after a payable has been started';
    end if;
    select * into offer_row from public.creator_offers
    where id = new.accepted_offer_id and creator_work_id = new.id
    for update;
    if not found or offer_row.total_amount is null or offer_row.content_amount is null
       or offer_row.total_amount is distinct from new.founder_offer_price then
      raise exception using errcode = '23514', message = 'The accepted offer must have a matching total and an evidenced creator allocation';
    end if;

    actor_id := new.team_response_by;
    if actor_id is null then
      actor_text := nullif(current_setting('app.creator_actor_id', true), '');
      if actor_text is not null then actor_id := actor_text::uuid; end if;
    end if;
    if actor_id is null or not exists (select 1 from public.employee_users where id = actor_id and is_active) then
      raise exception using errcode = '42501', message = 'Accepted deal actor must be an active employee';
    end if;

    update public.creator_accepted_deals
    set is_current = false, superseded_at = recorded_at
    where creator_work_id = new.id and is_current;
    if offer_row.source_kind = 'legacy_bridge'
       and nullif(offer_row.terms_snapshot->>'approval_request_id', '') is null then
      raise exception using errcode = '23514', message = 'Legacy bridge offer has no approval request provenance';
    end if;
    source_key := case when offer_row.source_kind = 'legacy_bridge'
      then 'legacy-accepted-counter:' || (offer_row.terms_snapshot->>'approval_request_id')
      else 'native-accepted-offer:' || offer_row.id::text end;
    insert into public.creator_accepted_deals (
      creator_work_id, accepted_offer_id, source_kind, source_record_id,
      accepted_total, creator_amount, ad_rights_amount, amount_status,
      allocation_status, transfer_reconciliation_status, accepted_at,
      accepted_by, source_snapshot
    ) values (
      new.id, offer_row.id, offer_row.source_kind, source_key,
      offer_row.total_amount, offer_row.content_amount, coalesce(offer_row.ad_rights_amount, 0),
      'known', 'itemized', case when offer_row.source_kind = 'legacy_bridge' then 'linked' else 'native_accepted' end,
      recorded_at, actor_id,
      pg_catalog.jsonb_build_object('offer_id', offer_row.id, 'round_number', offer_row.round_number,
        'offer_party', offer_row.offer_party, 'pricing_mode', offer_row.pricing_mode,
        'content_amount', offer_row.content_amount, 'ad_rights_amount', offer_row.ad_rights_amount,
        'total_amount', offer_row.total_amount, 'accepted_by', actor_id,
        'accepted_at', recorded_at, 'offer_terms', offer_row.terms_snapshot)
    ) returning * into deal_row;
    new.accepted_deal_id := deal_row.id;
    return new;
  end if;

  if new.accepted_offer_id is null and old.accepted_offer_id is not null then
    new.accepted_deal_id := null;
  end if;
  return new;
end;
$$;

revoke all on function public.capture_creator_accepted_deal() from public, anon, authenticated, service_role;

commit;
