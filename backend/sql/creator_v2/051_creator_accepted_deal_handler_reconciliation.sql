-- Assigned-handler reconciliation for unresolved imported accepted deals.
-- This records an immutable corrected version and never changes the original
-- imported evidence or Founder/team approval state.
begin;

lock table public.creator_works, public.creator_accepted_deals, public.creator_payables
  in share row exclusive mode;

-- Accepted-deal IDs now authorize settlement. A legacy deal that cannot be
-- linked to one exact negotiation round must not receive a fabricated offer ID.
alter table public.creator_payables alter column accepted_offer_id drop not null;

alter table public.creator_accepted_deals
  drop constraint if exists creator_accepted_deals_source_kind_check;
alter table public.creator_accepted_deals
  add constraint creator_accepted_deals_source_kind_check
  check (source_kind in ('native', 'legacy_import', 'legacy_bridge', 'handler_reconciliation'));

create table if not exists public.creator_accepted_deal_reconciliations (
  id uuid primary key default gen_random_uuid(),
  creator_work_id uuid not null references public.creator_works(id) on delete restrict,
  original_accepted_deal_id uuid not null references public.creator_accepted_deals(id) on delete restrict,
  replacement_accepted_deal_id uuid not null unique references public.creator_accepted_deals(id) on delete restrict,
  reconciled_by uuid not null references public.employee_users(id) on delete restrict,
  reconciled_at timestamptz not null default now(),
  accepted_total numeric(12,2) not null check (accepted_total > 0),
  creator_amount numeric(12,2) not null check (creator_amount >= 0),
  ad_rights_amount numeric(12,2) not null check (ad_rights_amount >= 0),
  note text check (note is null or length(note) <= 2000),
  evidence_storage_bucket text,
  evidence_storage_path text,
  evidence_file_name text,
  evidence_content_type text,
  evidence_size_bytes bigint check (evidence_size_bytes is null or evidence_size_bytes between 0 and 20971520),
  settlement_ready boolean not null,
  settlement_hold_reason text,
  constraint creator_accepted_deal_reconciliations_amount_check
    check (creator_amount + ad_rights_amount = accepted_total),
  constraint creator_accepted_deal_reconciliations_evidence_check
    check (
      (evidence_storage_bucket is null and evidence_storage_path is null and evidence_file_name is null
        and evidence_content_type is null and evidence_size_bytes is null)
      or (evidence_storage_bucket = 'creator-private-documents'
        and evidence_storage_path like 'creator-accepted-deal-reconciliation/%'
        and evidence_file_name is not null and evidence_content_type is not null
        and evidence_size_bytes is not null)
    ),
  constraint creator_accepted_deal_reconciliations_hold_check
    check ((settlement_ready and settlement_hold_reason is null)
      or (not settlement_ready and settlement_hold_reason is not null)),
  constraint creator_accepted_deal_reconciliations_once_uidx unique (original_accepted_deal_id)
);

create index if not exists creator_accepted_deal_reconciliations_work_idx
  on public.creator_accepted_deal_reconciliations (creator_work_id, reconciled_at desc);

create or replace function public.guard_creator_accepted_deal_reconciliation_immutable()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  raise exception using errcode = '23514', message = 'Accepted-deal reconciliation history is append-only';
end;
$$;

drop trigger if exists creator_accepted_deal_reconciliations_immutable
  on public.creator_accepted_deal_reconciliations;
create trigger creator_accepted_deal_reconciliations_immutable
before update or delete on public.creator_accepted_deal_reconciliations
for each row execute function public.guard_creator_accepted_deal_reconciliation_immutable();

alter table public.creator_accepted_deal_reconciliations enable row level security;
revoke all on public.creator_accepted_deal_reconciliations from public, anon, authenticated, service_role;
grant select on public.creator_accepted_deal_reconciliations to service_role;
revoke all on function public.guard_creator_accepted_deal_reconciliation_immutable()
  from public, anon, authenticated, service_role;

create or replace function public.reconcile_creator_accepted_deal(
  p_creator_work_id uuid,
  p_accepted_total numeric,
  p_creator_amount numeric,
  p_ad_rights_amount numeric,
  p_actor_id uuid,
  p_note text default null,
  p_evidence_storage_bucket text default null,
  p_evidence_storage_path text default null,
  p_evidence_file_name text default null,
  p_evidence_content_type text default null,
  p_evidence_size_bytes bigint default null
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  work_row public.creator_works%rowtype;
  old_deal public.creator_accepted_deals%rowtype;
  new_deal public.creator_accepted_deals%rowtype;
  actor_row public.employee_users%rowtype;
  existing_reconciliation public.creator_accepted_deal_reconciliations%rowtype;
  evidence_row record;
  exact_offer_id uuid;
  is_settlement_ready boolean := true;
  hold_reason text;
  recorded_at timestamptz := now();
begin
  if p_accepted_total is null or p_accepted_total <= 0
     or p_creator_amount is null or p_creator_amount < 0
     or p_ad_rights_amount is null or p_ad_rights_amount < 0
     or p_creator_amount + p_ad_rights_amount <> p_accepted_total then
    raise exception using errcode = '22023', message = 'Accepted total must equal the verified creator and AD Rights amounts';
  end if;
  if p_note is not null and length(p_note) > 2000 then
    raise exception using errcode = '22023', message = 'Reconciliation note must be 2000 characters or fewer';
  end if;
  if (p_evidence_storage_bucket, p_evidence_storage_path, p_evidence_file_name,
      p_evidence_content_type, p_evidence_size_bytes) is distinct from
     (null, null, null, null, null)
     and not (p_evidence_storage_bucket = 'creator-private-documents'
       and p_evidence_storage_path like 'creator-accepted-deal-reconciliation/%'
       and p_evidence_file_name is not null and p_evidence_content_type is not null
       and p_evidence_size_bytes between 0 and 20971520) then
    raise exception using errcode = '22023', message = 'Evidence file metadata is incomplete or invalid';
  end if;

  select * into actor_row from public.employee_users where id = p_actor_id and is_active;
  if not found then raise exception using errcode = '42501', message = 'Active assigned handler required'; end if;

  select * into work_row from public.creator_works where id = p_creator_work_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Creator work not found'; end if;
  if work_row.assigned_team_member_id is distinct from p_actor_id then
    raise exception using errcode = '42501', message = 'Only the currently assigned handler may reconcile accepted terms';
  end if;
  if work_row.archived_at is not null then
    raise exception using errcode = '23514', message = 'Archived work cannot be reconciled';
  end if;
  if work_row.accepted_deal_id is not null then
    select * into old_deal from public.creator_accepted_deals
    where id = work_row.accepted_deal_id and creator_work_id = work_row.id and is_current for update;
  else
    -- Unresolved imported deals intentionally have no settlement pointer yet.
    select * into old_deal from public.creator_accepted_deals
    where creator_work_id = work_row.id and is_current for update;
  end if;
  if not found then
    raise exception using errcode = '23514', message = 'Current accepted-deal record is missing';
  end if;

  if old_deal.source_kind = 'handler_reconciliation' then
    select * into existing_reconciliation from public.creator_accepted_deal_reconciliations
    where replacement_accepted_deal_id = old_deal.id;
    if found and existing_reconciliation.reconciled_by = p_actor_id
       and existing_reconciliation.accepted_total = p_accepted_total
       and existing_reconciliation.creator_amount = p_creator_amount
       and existing_reconciliation.ad_rights_amount = p_ad_rights_amount then
      return jsonb_build_object('id', existing_reconciliation.id,
        'accepted_deal_id', old_deal.id, 'settlement_ready', existing_reconciliation.settlement_ready,
        'settlement_hold_reason', existing_reconciliation.settlement_hold_reason,
        'evidence_storage_path', existing_reconciliation.evidence_storage_path,
        'idempotent', true);
    end if;
    raise exception using errcode = '23514', message = 'This accepted deal has already been reconciled';
  end if;
  if old_deal.source_kind <> 'legacy_import'
     or old_deal.transfer_reconciliation_status in ('linked', 'native_accepted') then
    raise exception using errcode = '23514', message = 'Only unresolved imported accepted deals can be reconciled here';
  end if;
  if exists (select 1 from public.creator_payables
      where creator_work_id = work_row.id and status not in ('rejected', 'invalidated'))
     or exists (select 1 from public.creator_payments payment_row
      join public.creator_payables payable_row on payable_row.id = payment_row.payable_id
      where payable_row.creator_work_id = work_row.id) then
    raise exception using errcode = '23514', message = 'An active installment or payment already exists; reconcile the current ledger first';
  end if;

  select * into evidence_row from public.creator_legacy_acceptance_reconciliation
  where creator_work_id = work_row.id;
  if work_row.founder_decision is distinct from 'approved'
     or work_row.team_response_status is distinct from 'accepted' then
    is_settlement_ready := false;
    hold_reason := 'Founder approval or team acceptance status needs review; reconciliation will not create either decision';
  elsif coalesce(evidence_row.has_legacy_payment_or_invoice_evidence, false)
     or work_row.work_status = 'payment_complete'
     or work_row.creator_settlement_status in ('partially_paid', 'fully_paid') then
    is_settlement_ready := false;
    hold_reason := 'Legacy payment or invoice evidence still needs settlement reconciliation';
  end if;

  select offer_row.id into exact_offer_id
  from public.creator_offers offer_row
  where offer_row.id = work_row.accepted_offer_id
    and offer_row.creator_work_id = work_row.id
    and offer_row.total_amount = p_accepted_total
    and offer_row.content_amount = p_creator_amount
    and coalesce(offer_row.ad_rights_amount, 0) = p_ad_rights_amount;

  update public.creator_accepted_deals
  set is_current = false, superseded_at = recorded_at
  where id = old_deal.id;

  insert into public.creator_accepted_deals (
    creator_work_id, accepted_offer_id, source_kind, source_record_id,
    source_influencer_id, source_version, source_hash, accepted_total,
    creator_amount, ad_rights_amount, amount_status, allocation_status,
    transfer_reconciliation_status, accepted_at, accepted_by, source_snapshot
  ) values (
    work_row.id, exact_offer_id, 'handler_reconciliation',
    'handler-reconciliation:' || old_deal.id::text,
    old_deal.source_influencer_id, old_deal.source_version, old_deal.source_hash,
    p_accepted_total, p_creator_amount, p_ad_rights_amount, 'known', 'itemized',
    case when is_settlement_ready then 'handler_reconciled' else 'handler_reconciled_payment_hold' end,
    old_deal.accepted_at, old_deal.accepted_by, old_deal.source_snapshot
  ) returning * into new_deal;

  insert into public.creator_accepted_deal_reconciliations (
    creator_work_id, original_accepted_deal_id, replacement_accepted_deal_id,
    reconciled_by, reconciled_at, accepted_total, creator_amount, ad_rights_amount,
    note, evidence_storage_bucket, evidence_storage_path, evidence_file_name,
    evidence_content_type, evidence_size_bytes, settlement_ready, settlement_hold_reason
  ) values (
    work_row.id, old_deal.id, new_deal.id, p_actor_id, recorded_at,
    p_accepted_total, p_creator_amount, p_ad_rights_amount, nullif(btrim(p_note), ''),
    p_evidence_storage_bucket, p_evidence_storage_path, p_evidence_file_name,
    p_evidence_content_type, p_evidence_size_bytes, is_settlement_ready, hold_reason
  ) returning * into existing_reconciliation;

  update public.creator_works set accepted_deal_id = new_deal.id, updated_at = recorded_at
  where id = work_row.id;

  return jsonb_build_object('id', existing_reconciliation.id,
    'accepted_deal_id', new_deal.id, 'settlement_ready', is_settlement_ready,
    'settlement_hold_reason', hold_reason,
    'evidence_storage_path', existing_reconciliation.evidence_storage_path,
    'idempotent', false);
end;
$$;

revoke all on function public.reconcile_creator_accepted_deal(uuid, numeric, numeric, numeric, uuid, text, text, text, text, text, bigint)
  from public, anon, authenticated;
grant execute on function public.reconcile_creator_accepted_deal(uuid, numeric, numeric, numeric, uuid, text, text, text, text, text, bigint)
  to service_role;

create or replace view public.creator_payable_balances as
with payment_totals as (
  select p.creator_work_id, p.accepted_deal_id,
    coalesce(sum(p.amount) filter (where p.status = 'paid'), 0)::numeric(12,2) as paid_total,
    coalesce(sum(p.creator_amount) filter (where p.status = 'paid'), 0)::numeric(12,2) as paid_creator_amount,
    coalesce(sum(p.ad_rights_amount) filter (where p.status = 'paid'), 0)::numeric(12,2) as paid_ad_rights_amount,
    coalesce(sum(p.amount) filter (where p.status in ('draft', 'pending', 'approved')), 0)::numeric(12,2) as reserved_total
  from public.creator_payables p
  group by p.creator_work_id, p.accepted_deal_id
), current_deals as (
  select d.*,
    (w.accepted_deal_id = d.id and d.amount_status = 'known'
      and d.allocation_status = 'itemized'
      and d.transfer_reconciliation_status in ('linked', 'native_accepted', 'handler_reconciled')) as amount_available
  from public.creator_works w
  left join public.creator_accepted_deals d on d.creator_work_id = w.id and d.is_current
)
select w.id as creator_work_id,
       d.accepted_offer_id,
       case when d.amount_status = 'known' then d.accepted_total end::numeric(12,2) as accepted_total,
       case when d.amount_available then d.creator_amount end::numeric(12,2) as accepted_creator_total,
       case when d.amount_available then d.ad_rights_amount end::numeric(12,2) as accepted_ad_rights_total,
       coalesce(paid.paid_total, 0)::numeric(12,2) as paid_total,
       coalesce(paid.paid_creator_amount, 0)::numeric(12,2) as paid_creator_amount,
       coalesce(paid.paid_ad_rights_amount, 0)::numeric(12,2) as paid_ad_rights_amount,
       (case when d.amount_available then greatest(d.creator_amount - coalesce(paid.paid_creator_amount, 0), 0) end)::numeric(12,2) as outstanding_creator_amount,
       (case when d.amount_available then greatest(d.ad_rights_amount - coalesce(paid.paid_ad_rights_amount, 0), 0) end)::numeric(12,2) as outstanding_ad_rights_amount,
       coalesce(paid.reserved_total, 0)::numeric(12,2) as reserved_total,
       (case when d.amount_available then greatest(d.accepted_total - coalesce(paid.paid_total, 0), 0) end)::numeric(12,2) as outstanding_balance,
       case when not coalesce(d.amount_available, false) then 'needs_reconciliation'
         when coalesce(paid.paid_total, 0) >= d.accepted_total then 'fully_paid'
         when coalesce(paid.paid_total, 0) > 0 then 'partially_paid' else 'unpaid' end as settlement_status,
       d.id as accepted_deal_id,
       coalesce(d.amount_available, false) as amount_available,
       d.transfer_reconciliation_status as reconciliation_status
from public.creator_works w
left join current_deals d on d.creator_work_id = w.id
left join payment_totals paid on paid.creator_work_id = w.id and paid.accepted_deal_id = d.id;

create or replace function public.create_creator_payable(
  p_creator_work_id uuid, p_creator_amount numeric, p_ad_rights_amount numeric,
  p_handler_date date, p_actor_id uuid
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  work_row public.creator_works%rowtype;
  deal_row public.creator_accepted_deals%rowtype;
  actor_row public.employee_users%rowtype;
  reserved numeric(12,2);
  reserved_creator numeric(12,2);
  reserved_rights numeric(12,2);
  payable_total numeric(12,2);
  saved public.creator_payables%rowtype;
begin
  select * into actor_row from public.employee_users where id = p_actor_id and is_active;
  if not found then raise exception using errcode = '42501', message = 'Active employee required'; end if;
  if p_creator_amount is null or p_creator_amount < 0 or coalesce(p_ad_rights_amount, 0) < 0
     or p_creator_amount + coalesce(p_ad_rights_amount, 0) <= 0 then
    raise exception using errcode = '22023', message = 'Enter a positive creator or AD Rights installment amount';
  end if;
  payable_total := p_creator_amount + coalesce(p_ad_rights_amount, 0);
  if p_handler_date is null then raise exception using errcode = '22023', message = 'Enter the date recorded by the handler'; end if;
  select * into work_row from public.creator_works where id = p_creator_work_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Creator work not found'; end if;
  if work_row.archived_at is not null then raise exception using errcode = '23514', message = 'Archived work cannot receive a payable'; end if;
  if work_row.founder_decision is distinct from 'approved'
     or work_row.team_response_status is distinct from 'accepted'
     or work_row.accepted_deal_id is null then
    raise exception using errcode = '23514', message = 'A currently accepted deal is required before requesting payment';
  end if;
  select * into deal_row from public.creator_accepted_deals
  where id = work_row.accepted_deal_id and creator_work_id = work_row.id and is_current for update;
  if not found or deal_row.amount_status <> 'known' or deal_row.allocation_status <> 'itemized'
     or deal_row.transfer_reconciliation_status not in ('linked', 'native_accepted', 'handler_reconciled') then
    raise exception using errcode = '23514', message = 'Accepted deal amount and allocation need reconciliation before payment';
  end if;
  select coalesce(sum(amount), 0) into reserved from public.creator_payables
  where accepted_deal_id = deal_row.id and status in ('draft', 'pending', 'approved', 'paid');
  select coalesce(sum(creator_amount), 0), coalesce(sum(ad_rights_amount), 0)
    into reserved_creator, reserved_rights from public.creator_payables
    where accepted_deal_id = deal_row.id and status in ('draft', 'pending', 'approved', 'paid');
  if reserved + payable_total > deal_row.accepted_total
     or reserved_creator + p_creator_amount > deal_row.creator_amount
     or reserved_rights + coalesce(p_ad_rights_amount, 0) > deal_row.ad_rights_amount then
    raise exception using errcode = '23514', message = 'Payment requests cannot exceed the remaining approved amount';
  end if;
  insert into public.creator_payables (
    creator_work_id, accepted_deal_id, accepted_offer_id, amount,
    creator_amount, ad_rights_amount, handler_date, created_by
  ) values (
    work_row.id, deal_row.id, deal_row.accepted_offer_id, payable_total,
    p_creator_amount, coalesce(p_ad_rights_amount, 0), p_handler_date, p_actor_id
  ) returning * into saved;
  return jsonb_build_object('payable', to_jsonb(saved), 'accepted_total', deal_row.accepted_total,
    'accepted_deal_id', deal_row.id, 'reserved_before', reserved,
    'outstanding_after_reservation', deal_row.accepted_total - reserved - payable_total);
end;
$$;

grant select on public.creator_payable_balances to service_role;
revoke all on function public.create_creator_payable(uuid, numeric, numeric, date, uuid)
  from public, anon, authenticated;
grant execute on function public.create_creator_payable(uuid, numeric, numeric, date, uuid) to service_role;

comment on table public.creator_accepted_deal_reconciliations is
  'Append-only assigned-handler audit of corrected imported accepted-deal terms. Payment remains blocked when legacy payment or invoice evidence is unresolved.';

commit;
