-- SELECT-only audit for the unresolved legacy accepted-deal exceptions.
-- Returns one row per flagged creator work, with source/version history,
-- offer-round and negotiation-event evidence, accepted-deal rows, and every
-- captured payment version. No rows are modified.

with exceptions as (
  select r.*
  from public.creator_legacy_acceptance_reconciliation r
  where r.reconciliation_status in (
    'accepted_total_does_not_match_offer_total',
    'legacy_payment_or_status_conflict',
    'offer_missing_creator_allocation'
  )
), work_context as (
  select
    e.*,
    w.title as work_title,
    w.creator_profile_id,
    w.accepted_offer_id as work_accepted_offer_id,
    w.accepted_deal_id as work_accepted_deal_id,
    w.founder_offer_price as current_founder_offer_price,
    w.team_counter_price as current_team_counter_price,
    p.name as creator_name,
    p.instagram_username as creator_instagram_username,
    s.source_row
  from exceptions e
  join public.creator_works w on w.id = e.creator_work_id
  left join public.creator_profiles p on p.id = w.creator_profile_id
  join public.creator_legacy_latest_source_snapshot s
    on s.source_table = 'influencers' and s.source_id = e.source_influencer_id
)
select
  c.creator_work_id,
  c.source_influencer_id,
  c.work_number,
  c.work_title,
  c.creator_profile_id,
  c.creator_name,
  c.creator_instagram_username,
  c.reconciliation_status,
  c.accepted_price,
  c.accepted_round,
  c.negotiation_decision,
  c.quotation_status,
  c.negotiation_completed,
  c.founder_decision,
  c.team_response_status,
  c.work_status,
  c.creator_settlement_status,
  c.current_founder_offer_price,
  c.current_team_counter_price,
  c.current_accepted_offer_id,
  c.work_accepted_offer_id,
  c.work_accepted_deal_id,
  c.round_offer_count,
  c.unallocated_exact_round_offer_count,
  c.exact_allocated_offer_count,
  c.candidate_offer_id,
  c.payment_history_versions,
  c.has_legacy_payment_or_invoice_evidence,
  source_versions.source_snapshots,
  offer_rows.offers_by_round,
  negotiation_rows.negotiation_round_history,
  accepted_rows.accepted_deals,
  payment_rows.legacy_payment_history
from work_context c
left join lateral (
  select jsonb_agg(
    jsonb_build_object(
      'source_version', h.source_version,
      'event_kind', h.event_kind,
      'source_hash', h.source_hash,
      'recorded_at', h.recorded_at,
      'accepted_quotation_price', h.source_row->>'accepted_quotation_price',
      'accepted_quotation_number', h.source_row->>'accepted_quotation_number',
      'negotiation_decision', h.source_row->>'negotiation_decision',
      'quotation_status', h.source_row->>'quotation_status',
      'negotiation_completed', h.source_row->>'negotiation_completed',
      'video_total', h.source_row->>'video_total',
      'ad_rights_total', h.source_row->>'ad_rights_total',
      'quotation', h.source_row->>'quotation',
      'negotiated_rate', h.source_row->>'negotiated_rate',
      'founder_confirmed_at', h.source_row->>'founder_confirmed_at',
      'founder_confirmed_by', h.source_row->>'founder_confirmed_by',
      'negotiation_rounds', h.source_row->'negotiation_rounds'
    ) order by h.source_version
  ) as source_snapshots
  from public.creator_legacy_source_history h
  where h.source_table = 'influencers'
    and h.source_id = c.source_influencer_id
) source_versions on true
left join lateral (
  select jsonb_agg(
    jsonb_build_object(
      'offer_id', o.id,
      'round_number', o.round_number,
      'offer_party', o.offer_party,
      'created_by', o.created_by,
      'content_amount', o.content_amount,
      'ad_rights_amount', o.ad_rights_amount,
      'total_amount', o.total_amount,
      'legacy_reported_total', o.legacy_reported_total,
      'pricing_mode', o.pricing_mode,
      'terms_snapshot', o.terms_snapshot,
      'note', o.note,
      'supersedes_offer_id', o.supersedes_offer_id,
      'source_kind', o.source_kind,
      'source_record_id', o.source_record_id,
      'created_at', o.created_at,
      'accepted_round_match', o.round_number = c.accepted_round,
      'accepted_total_match', o.total_amount = c.accepted_price,
      'legacy_total_match', o.legacy_reported_total = c.accepted_price,
      'source_video_total', nullif(c.source_row->>'video_total', '')::numeric,
      'source_ad_rights_total', nullif(c.source_row->>'ad_rights_total', '')::numeric,
      'source_video_matches_offer_content',
        nullif(c.source_row->>'video_total', '') is not null
        and o.content_amount is not null
        and nullif(c.source_row->>'video_total', '')::numeric = o.content_amount,
      'source_rights_matches_offer_rights',
        coalesce(nullif(c.source_row->>'ad_rights_total', '')::numeric, 0)
          = coalesce(o.ad_rights_amount, 0),
      'source_components_match_offer_total',
        nullif(c.source_row->>'video_total', '') is not null
        and nullif(c.source_row->>'video_total', '')::numeric
          + coalesce(nullif(c.source_row->>'ad_rights_total', '')::numeric, 0) = o.total_amount
    ) order by o.round_number, o.created_at, o.id
  ) as offers_by_round
  from public.creator_offers o
  where o.creator_work_id = c.creator_work_id
) offer_rows on true
left join lateral (
  select jsonb_agg(
    jsonb_build_object(
      'history_id', h.id,
      'creator_work_id', h.creator_work_id,
      'legacy_influencer_id', h.legacy_influencer_id,
      'quotation_number', h.quotation_number,
      'price', h.price,
      'status', h.status,
      'event_type', h.event_type,
      'decision', h.decision,
      'decision_note', h.decision_note,
      'offer_by', h.offer_by,
      'actor_id', h.actor_id,
      'recorded_at', h.recorded_at,
      'accepted_round_match', h.quotation_number = c.accepted_round,
      'accepted_price_match', h.price = c.accepted_price
    ) order by h.recorded_at, h.id
  ) as negotiation_round_history
  from public.creator_negotiation_round_history h
  where h.creator_work_id = c.creator_work_id
) negotiation_rows on true
left join lateral (
  select jsonb_agg(
    jsonb_build_object(
      'accepted_deal_id', d.id,
      'accepted_offer_id', d.accepted_offer_id,
      'source_kind', d.source_kind,
      'source_record_id', d.source_record_id,
      'source_influencer_id', d.source_influencer_id,
      'source_version', d.source_version,
      'source_hash', d.source_hash,
      'accepted_total', d.accepted_total,
      'creator_amount', d.creator_amount,
      'ad_rights_amount', d.ad_rights_amount,
      'amount_status', d.amount_status,
      'allocation_status', d.allocation_status,
      'transfer_reconciliation_status', d.transfer_reconciliation_status,
      'accepted_at', d.accepted_at,
      'accepted_by', d.accepted_by,
      'is_current', d.is_current,
      'superseded_at', d.superseded_at,
      'source_snapshot', d.source_snapshot
    ) order by d.created_at, d.id
  ) as accepted_deals
  from public.creator_accepted_deals d
  where d.creator_work_id = c.creator_work_id
) accepted_rows on true
left join lateral (
  select jsonb_agg(
    jsonb_build_object(
      'source_version', ph.source_version,
      'source_event', ph.source_event,
      'creator_work_id', ph.creator_work_id,
      'creator_profile_id', ph.creator_profile_id,
      'accepted_offer_id', ph.accepted_offer_id,
      'invoice_storage_bucket', ph.invoice_storage_bucket,
      'invoice_storage_path', ph.invoice_storage_path,
      'payment_contract_storage_bucket', ph.payment_contract_storage_bucket,
      'payment_contract_storage_path', ph.payment_contract_storage_path,
      'payment_contract_date', ph.payment_contract_date,
      'payment_terms', ph.payment_terms,
      'payment_unpaid_date', ph.payment_unpaid_date,
      'payment_done_at', ph.payment_done_at,
      'execution_costs', ph.execution_costs,
      'video_total', ph.video_total,
      'ad_rights_total', ph.ad_rights_total,
      'quotation', ph.quotation,
      'negotiated_rate', ph.negotiated_rate,
      'accepted_quotation_price', ph.accepted_quotation_price,
      'source_created_at', ph.source_created_at,
      'source_snapshot', ph.source_snapshot,
      'actor_attribution', ph.actor_attribution,
      'captured_at', ph.captured_at
    ) order by ph.source_version
  ) as legacy_payment_history
  from public.creator_legacy_payment_history ph
  where ph.source_influencer_id = c.source_influencer_id
) payment_rows on true
order by c.reconciliation_status, c.source_influencer_id, c.creator_work_id;
