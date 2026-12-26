-- Reconcile accepted legacy deals without guessing missing offer or settlement facts.
-- Applied to GLASAFE as migration 20261217104324 (creator_accepted_offer_reconciliation).
-- Apply only after creator_v2/021. Source tables and snapshots remain intact.
begin;

-- Keep source decisions, legacy payment facts, and target work rows stable while
-- deriving and recording this one-time acceptance reconciliation.
lock table public.influencers, public.creator_works,
  public.creator_legacy_source_history, public.creator_legacy_payment_history
  in share row exclusive mode;

create or replace view public.creator_legacy_acceptance_reconciliation
with (security_invoker = true)
as
with source_rows as (
  select source_id, source_version, source_hash, source_row
  from public.creator_legacy_latest_source_snapshot
  where source_table = 'influencers'
), accepted_works as (
  select
    w.id as creator_work_id,
    w.legacy_influencer_id as source_influencer_id,
    w.work_number,
    w.work_status,
    w.creator_settlement_status,
    w.founder_decision,
    w.team_response_status,
    w.accepted_offer_id as current_accepted_offer_id,
    s.source_version,
    s.source_hash,
    nullif(s.source_row->>'accepted_quotation_price', '')::numeric as accepted_price,
    nullif(s.source_row->>'accepted_quotation_number', '')::integer as accepted_round,
    s.source_row->>'negotiation_decision' as negotiation_decision,
    s.source_row->>'quotation_status' as quotation_status,
    coalesce(nullif(s.source_row->>'negotiation_completed', '')::boolean, false) as negotiation_completed
  from public.creator_works w
  join source_rows s on s.source_id = w.legacy_influencer_id
  where coalesce(nullif(s.source_row->>'negotiation_completed', '')::boolean, false)
     or s.source_row->>'negotiation_decision' in ('founder_confirmed', 'team_accepted')
     or s.source_row->>'quotation_status' = 'accepted'
), offer_evidence as (
  select
    a.creator_work_id,
    count(o.id) filter (where o.round_number = a.accepted_round) as round_offer_count,
    count(o.id) filter (
      where o.round_number = a.accepted_round
        and o.content_amount is null
        and o.legacy_reported_total = a.accepted_price
    ) as unallocated_exact_round_offer_count,
    count(o.id) filter (
      where o.round_number = a.accepted_round
        and o.content_amount is not null
        and o.total_amount = a.accepted_price
    ) as exact_allocated_offer_count,
    min(o.id::text) filter (
      where o.round_number = a.accepted_round
        and o.content_amount is not null
        and o.total_amount = a.accepted_price
    )::uuid as exact_allocated_offer_id
  from accepted_works a
  left join public.creator_offers o on o.creator_work_id = a.creator_work_id
  group by a.creator_work_id
), payment_evidence as (
  select
    a.creator_work_id,
    count(p.source_version) as payment_history_versions,
    coalesce(bool_or(
      p.source_version is not null and (
        p.payment_done_at is not null
        or p.invoice_storage_path is not null
        or nullif(p.execution_costs->>'execution_advance', '')::numeric is distinct from 0
        or nullif(p.execution_costs->>'execution_remaining', '')::numeric is distinct from a.accepted_price
      )
    ), false) as has_legacy_payment_or_invoice_evidence
  from accepted_works a
  left join public.creator_legacy_payment_history p
    on p.source_influencer_id = a.source_influencer_id
  group by a.creator_work_id
), classified as (
  select
    a.*,
    oe.round_offer_count,
    oe.unallocated_exact_round_offer_count,
    oe.exact_allocated_offer_count,
    oe.exact_allocated_offer_id as candidate_offer_id,
    pe.payment_history_versions,
    pe.has_legacy_payment_or_invoice_evidence,
    case
      when a.accepted_price is null or a.accepted_round is null then 'missing_accepted_terms'
      when oe.round_offer_count = 0 then 'no_offer_for_accepted_round'
      when oe.exact_allocated_offer_count = 0 and oe.unallocated_exact_round_offer_count > 0
        then 'offer_missing_creator_allocation'
      when oe.exact_allocated_offer_count = 0 then 'accepted_total_does_not_match_offer_total'
      when a.founder_decision is distinct from 'approved'
        or a.team_response_status is distinct from 'accepted'
        or not coalesce(a.negotiation_decision in ('founder_confirmed', 'team_accepted'), false)
        or a.quotation_status is distinct from 'accepted'
        then 'decision_state_mismatch'
      when a.current_accepted_offer_id is not null
        and a.current_accepted_offer_id = oe.exact_allocated_offer_id then 'linked'
      when a.current_accepted_offer_id is not null then 'work_points_to_different_offer'
      when a.work_status = 'payment_complete'
        or a.creator_settlement_status in ('partially_paid', 'fully_paid')
        or pe.has_legacy_payment_or_invoice_evidence
        then 'legacy_payment_or_status_conflict'
      else 'safe_to_link'
    end as reconciliation_status
  from accepted_works a
  join offer_evidence oe using (creator_work_id)
  join payment_evidence pe using (creator_work_id)
)
select * from classified;

revoke all on public.creator_legacy_acceptance_reconciliation from public, anon, authenticated;
grant select on public.creator_legacy_acceptance_reconciliation to service_role;

comment on view public.creator_legacy_acceptance_reconciliation is
  'Service-role-only audit of legacy accepted-deal transfer. Links only exact accepted-round/total matches with known creator allocation and no conflicting legacy settlement evidence.';

-- These accepted deals are eligible only when exact total, round, Founder/team
-- state, creator allocation, and legacy unpaid evidence all agree. The trigger
-- records the link as an unknown-legacy reconciliation event. All other deals
-- remain represented by this view with an explicit unresolved classification.
update public.creator_works w
set accepted_offer_id = r.candidate_offer_id,
    updated_at = now()
from public.creator_legacy_acceptance_reconciliation r
where r.creator_work_id = w.id
  and r.reconciliation_status = 'safe_to_link'
  and w.accepted_offer_id is null;

commit;
