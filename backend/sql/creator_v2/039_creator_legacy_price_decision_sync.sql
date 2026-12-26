-- Keep legacy Founder price decisions itemized in history and synchronized to the linked work.
begin;

create or replace function public.decide_creator_approval_request_legacy(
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
  creator_row public.influencers%rowtype;
  offer_row public.creator_offers%rowtype;
  rights_purchase_row public.creator_rights_purchases%rowtype;
  new_offer_id uuid;
  next_round integer;
  superseded_offer_id uuid;
  decided_price numeric(12,2);
  rights_entry_id text;
  rights_rows_updated integer;
  offer_content numeric(12,2);
  offer_rights numeric(12,2);
  offer_mode text;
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
  if not found then
    raise exception using errcode = '42501', message = 'Active Admin access is required to decide a request';
  end if;

  select * into request_row from public.creator_approval_requests
  where id = p_request_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Approval request not found'; end if;
  if request_row.status <> 'pending' then
    raise exception using errcode = '23514', message = 'Approval request has already been decided';
  end if;
  if request_row.request_kind = 'PAYMENT' then
    raise exception using errcode = '23514', message = 'Payment requests must use the payable approval flow';
  end if;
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
  where id = p_request_id and status = 'pending'
  returning * into request_row;
  if not found then raise exception using errcode = '40001', message = 'Approval request was handled concurrently'; end if;

  insert into public.creator_approval_decisions (
    creator_approval_request_id, action, actor_id, reason,
    counter_content_amount, counter_ad_rights_amount, terms_snapshot, recorded_at
  ) values (
    request_row.id, p_action, p_actor_id, nullif(btrim(p_reason), ''),
    p_counter_content_amount, p_counter_ad_rights_amount,
    case when p_action = 'countered' then jsonb_build_object(
      'content_amount', p_counter_content_amount,
      'ad_rights_amount', p_counter_ad_rights_amount,
      'total_amount', p_counter_content_amount + coalesce(p_counter_ad_rights_amount, 0)
    ) else '{}'::jsonb end,
    recorded_at
  );

  if p_action = 'countered' then
    select * into offer_row from public.creator_offers where id = request_row.target_id;
    if found then superseded_offer_id := offer_row.id; end if;
    select coalesce(max(round_number), 0) + 1 into next_round
    from public.creator_offers where creator_work_id = request_row.creator_work_id;
    offer_content := p_counter_content_amount;
    offer_rights := p_counter_ad_rights_amount;
    offer_mode := case when p_counter_ad_rights_amount is null then 'PACKAGE' else 'ITEMIZED' end;
    insert into public.creator_offers (
      creator_work_id, round_number, offer_party, created_by, content_amount,
      ad_rights_amount, pricing_mode, terms_snapshot, note, supersedes_offer_id
    ) values (
      request_row.creator_work_id, next_round, 'FOUNDER', p_actor_id, offer_content,
      offer_rights, offer_mode, request_row.terms_snapshot, nullif(btrim(p_reason), ''),
      superseded_offer_id
    ) returning id into new_offer_id;
  end if;

  -- Keep the legacy work projection and legacy AD Rights row in the same
  -- transaction as the independent request decision during the cutover.
  if request_row.source_kind in ('legacy_import', 'legacy_bridge') and request_row.request_kind = 'PRICE' then
    select * into work_row from public.creator_works
    where id = request_row.creator_work_id for update;
    if not found or work_row.legacy_influencer_id is null then
      raise exception using errcode = '23514', message = 'Legacy price request has no linked work record';
    end if;
    select * into creator_row from public.influencers
    where id = work_row.legacy_influencer_id for update;
    if not found then raise exception using errcode = '23514', message = 'Legacy creator deal is missing'; end if;
    perform pg_catalog.set_config('app.creator_actor_id', p_actor_id::text, true);

    if p_action = 'approved' then
      decided_price := coalesce(
        nullif(request_row.terms_snapshot->>'team_counter_price', '')::numeric(12,2),
        nullif(request_row.terms_snapshot->>'our_quotation', '')::numeric(12,2),
        nullif(request_row.terms_snapshot->>'founder_offer_price', '')::numeric(12,2),
        nullif(request_row.terms_snapshot->>'creator_quotation', '')::numeric(12,2)
      );
      if decided_price is null then
        raise exception using errcode = '23514', message = 'Approval snapshot has no amount to approve';
      end if;
      if request_row.terms_snapshot->>'decision_type' = 'team_counter' then
        update public.creator_works set
          founder_decision = 'approved', founder_decision_by = p_actor_id,
          founder_decision_at = recorded_at, founder_offer_price = decided_price,
          founder_decision_note = nullif(btrim(p_reason), ''),
          team_response_status = 'accepted', team_response_note = null, team_response_at = recorded_at,
          updated_at = recorded_at
        where id = work_row.id;
        update public.influencers set
          quotation_status = 'accepted', quotation_status_updated_at = recorded_at,
          accepted_quotation_price = decided_price,
          accepted_quotation_number = coalesce(accepted_quotation_number, 1),
          negotiation_rounds = (
            select coalesce(jsonb_agg(case
              when round.value->>'quotation_number' = coalesce(creator_row.accepted_quotation_number, 1)::text
                and case when coalesce(round.value->>'price', '') ~ '^[0-9]+([.][0-9]+)?$'
                  then (round.value->>'price')::numeric = decided_price else false end
                then round.value || jsonb_build_object('status', 'accepted')
              else round.value end order by round.ordinality), '[]'::jsonb)
            from jsonb_array_elements(case
              when jsonb_typeof(creator_row.negotiation_rounds) = 'array' then creator_row.negotiation_rounds
              else '[]'::jsonb end) with ordinality as round(value, ordinality)
          ),
          negotiation_decision = 'founder_confirmed', negotiation_next_action = 'execution',
          negotiation_completed = true, negotiation_saved_at = recorded_at,
          founder_confirmed_at = recorded_at, founder_confirmed_by = p_actor_id,
          payment_available = false
        where id = creator_row.id;
      else
        update public.creator_works set
          founder_decision = 'approved', founder_decision_by = p_actor_id,
          founder_decision_at = recorded_at, founder_offer_price = decided_price,
          founder_decision_note = nullif(btrim(p_reason), ''),
          team_response_status = 'pending', updated_at = recorded_at
        where id = work_row.id;
        update public.influencers set
          quotation_status = 'negotiating', quotation_status_updated_at = recorded_at
        where id = creator_row.id;
      end if;
    elsif p_action = 'rejected' then
      update public.influencers set
        quotation_status = 'declined', quotation_status_updated_at = recorded_at,
        rejection_reason = nullif(btrim(p_reason), ''), rejected_at = recorded_at,
        rejected_by = p_actor_id, rejection_source = 'founder',
        negotiation_decision = 'rejected', negotiation_next_action = null,
        negotiation_completed = false, negotiation_saved_at = recorded_at,
        accepted_quotation_number = null, accepted_quotation_price = null,
        payment_available = false
      where id = creator_row.id;
    elsif p_action = 'countered' then
      update public.creator_works set
        founder_decision = 'approved', founder_decision_by = p_actor_id,
        founder_decision_at = recorded_at, founder_decision_type = 'founder_offer',
        founder_offer_price = p_counter_content_amount + coalesce(p_counter_ad_rights_amount, 0),
        founder_decision_note = nullif(btrim(p_reason), ''),
        team_response_status = 'pending', team_counter_price = null,
        team_response_note = null, team_response_by = null, team_response_at = null,
        negotiation_started = true, accepted_offer_id = null, updated_at = recorded_at
      where id = work_row.id;
      update public.influencers set
        quotation_status = 'negotiating', quotation_status_updated_at = recorded_at,
        negotiated_rate = p_counter_content_amount + coalesce(p_counter_ad_rights_amount, 0),
        negotiation_decision = 'above_closing_rate',
        negotiation_next_action = 'renegotiate', negotiation_completed = false,
        negotiation_saved_at = recorded_at, accepted_quotation_number = null,
        accepted_quotation_price = null, founder_confirmed_at = null,
        founder_confirmed_by = null, payment_available = false
      where id = creator_row.id;
    end if;
  elsif request_row.source_kind in ('legacy_import', 'legacy_bridge') and request_row.request_kind = 'AD_RIGHTS' then
    rights_entry_id := substring(request_row.source_record_id from position(':' in request_row.source_record_id) + 1);
    select * into creator_row from public.influencers
    where id = split_part(request_row.source_record_id, ':', 1)::uuid for update;
    if not found then raise exception using errcode = '23514', message = 'Legacy AD Rights request owner is missing'; end if;
    if not exists (
      select 1 from jsonb_array_elements(case
        when jsonb_typeof(creator_row.payment_ad_rights_approval) = 'array' then creator_row.payment_ad_rights_approval
        else '[]'::jsonb end) with ordinality as entry(value, ordinality)
      where entry.value->>'entry_id' = rights_entry_id or entry.value->>'id' = rights_entry_id
         or (coalesce(entry.value->>'entry_id', entry.value->>'id') is null and entry.ordinality::text = rights_entry_id)
    ) then
      raise exception using errcode = '23514', message = 'Legacy AD Rights request entry is missing';
    end if;
    update public.influencers i set payment_ad_rights_approval = (
      select jsonb_agg(case
        when entry.value->>'entry_id' = rights_entry_id or entry.value->>'id' = rights_entry_id
          or (coalesce(entry.value->>'entry_id', entry.value->>'id') is null and entry.ordinality::text = rights_entry_id)
          then entry.value || jsonb_build_object(
            'status', p_action, 'decided_at', recorded_at, 'decided_by', p_actor_id,
            'decision_reason', nullif(btrim(p_reason), ''))
        else entry.value end order by entry.ordinality)
      from jsonb_array_elements(case
        when jsonb_typeof(i.payment_ad_rights_approval) = 'array' then i.payment_ad_rights_approval
        else '[]'::jsonb end) with ordinality as entry(value, ordinality)
    ) where i.id = creator_row.id;
    get diagnostics rights_rows_updated = row_count;
    if rights_rows_updated <> 1 then
      raise exception using errcode = '40001', message = 'Legacy AD Rights row changed concurrently';
    end if;
    update public.creator_rights_purchases
    set status = p_action
    where source_kind in ('legacy_import', 'legacy_bridge')
      and source_record_id = request_row.source_record_id;
  elsif request_row.source_kind = 'native' and request_row.request_kind = 'PRICE' then
    if request_row.target_kind <> 'OFFER' then
      raise exception using errcode = '23514', message = 'Native price request must target an offer';
    end if;
    select * into work_row from public.creator_works
    where id = request_row.creator_work_id for update;
    if not found then raise exception using errcode = 'P0002', message = 'Creator work not found'; end if;
    select * into offer_row from public.creator_offers
    where id = request_row.target_id and creator_work_id = work_row.id for update;
    if not found then raise exception using errcode = '23514', message = 'Approval offer is missing or belongs to another work'; end if;

    if p_action = 'approved' and offer_row.offer_party = 'CREATOR' then
      update public.creator_works set
        founder_decision = 'approved', founder_decision_by = p_actor_id,
        founder_decision_at = recorded_at, founder_offer_price = offer_row.total_amount,
        founder_decision_note = nullif(btrim(p_reason), ''),
        accepted_offer_id = offer_row.id, team_response_status = 'accepted',
        team_response_by = p_actor_id, team_response_at = recorded_at,
        work_status = 'negotiation_complete', negotiation_started = true,
        updated_at = recorded_at
      where id = work_row.id;
    elsif p_action = 'approved' then
      update public.creator_works set
        founder_decision = 'approved', founder_decision_by = p_actor_id,
        founder_decision_at = recorded_at, founder_offer_price = offer_row.total_amount,
        founder_decision_note = nullif(btrim(p_reason), ''),
        team_response_status = 'pending', team_response_by = null, team_response_at = null,
        accepted_offer_id = null, negotiation_started = work_row.negotiation_started,
        updated_at = recorded_at
      where id = work_row.id;
    elsif p_action = 'countered' then
      update public.creator_works set
        founder_decision = 'approved', founder_decision_type = 'founder_offer',
        founder_decision_by = p_actor_id, founder_decision_at = recorded_at,
        founder_offer_price = p_counter_content_amount + coalesce(p_counter_ad_rights_amount, 0),
        founder_decision_note = nullif(btrim(p_reason), ''),
        team_response_status = 'pending', team_response_by = null, team_response_at = null,
        accepted_offer_id = null, negotiation_started = true,
        updated_at = recorded_at
      where id = work_row.id;
    elsif p_action = 'rejected' then
    end if;

    if work_row.legacy_influencer_id is not null then
      select * into creator_row from public.influencers
      where id = work_row.legacy_influencer_id for update;
      if not found then raise exception using errcode = '23514', message = 'Linked legacy creator deal is missing'; end if;
      if p_action = 'approved' and offer_row.offer_party = 'CREATOR' then
        update public.influencers set
          quotation_status = 'accepted', quotation_status_updated_at = recorded_at,
          negotiated_rate = offer_row.total_amount, accepted_quotation_price = offer_row.total_amount,
          accepted_quotation_number = offer_row.round_number,
          negotiation_decision = 'founder_confirmed', negotiation_next_action = 'execution',
          negotiation_completed = true, negotiation_saved_at = recorded_at,
          founder_confirmed_at = recorded_at, founder_confirmed_by = p_actor_id,
          payment_available = false
        where id = creator_row.id;
      elsif p_action = 'approved' then
        update public.influencers set
          quotation_status = 'negotiating', quotation_status_updated_at = recorded_at,
          negotiated_rate = offer_row.total_amount, negotiation_completed = false,
          payment_available = false
        where id = creator_row.id;
      elsif p_action = 'countered' then
        update public.influencers set
          quotation_status = 'negotiating', quotation_status_updated_at = recorded_at,
          negotiated_rate = p_counter_content_amount + coalesce(p_counter_ad_rights_amount, 0),
          negotiation_decision = 'above_closing_rate', negotiation_next_action = 'renegotiate',
          negotiation_completed = false, negotiation_saved_at = recorded_at,
          accepted_quotation_number = null, accepted_quotation_price = null,
          founder_confirmed_at = null, founder_confirmed_by = null, payment_available = false
        where id = creator_row.id;
      elsif p_action = 'rejected' then
        update public.influencers set
          quotation_status = 'declined', quotation_status_updated_at = recorded_at,
          rejection_reason = nullif(btrim(p_reason), ''), rejected_at = recorded_at,
          rejected_by = p_actor_id, rejection_source = 'founder',
          negotiation_decision = 'rejected', negotiation_next_action = null,
          negotiation_completed = false, negotiation_saved_at = recorded_at,
          accepted_quotation_number = null, accepted_quotation_price = null, payment_available = false
        where id = creator_row.id;
      end if;
    end if;
  elsif request_row.source_kind = 'native' and request_row.request_kind = 'AD_RIGHTS' then
    if request_row.target_kind <> 'RIGHTS_PURCHASE' then
      raise exception using errcode = '23514', message = 'Native AD Rights request must target a rights purchase';
    end if;
    select * into rights_purchase_row from public.creator_rights_purchases
      where id = request_row.target_id and creator_work_id = request_row.creator_work_id for update;
    if not found or rights_purchase_row.status <> 'pending' then
      raise exception using errcode = '23514', message = 'AD Rights purchase is missing or no longer pending';
    end if;
      update public.creator_rights_purchases set status = p_action where id = rights_purchase_row.id;
  end if;

  return jsonb_build_object(
    'request_id', request_row.id, 'status', request_row.status,
    'decided_by', p_actor_id, 'decided_at', recorded_at,
    'counter_offer_id', new_offer_id
  );
end;
$$;

revoke all on function public.decide_creator_approval_request_legacy(uuid, text, uuid, text, numeric, numeric) from public, anon, authenticated, service_role;

commit;
