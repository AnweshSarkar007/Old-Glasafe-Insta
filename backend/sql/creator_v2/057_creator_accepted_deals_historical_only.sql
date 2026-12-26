-- Preserve incomplete imported accepted-deal records as historical evidence.
-- They remain visible for history/reporting, but cannot be reconciled or paid.
begin;

lock table public.creator_accepted_deals, public.creator_works, public.creator_payables
  in share row exclusive mode;

alter table public.creator_accepted_deals
  add column if not exists historical_only boolean not null default false;

create or replace function public.guard_creator_accepted_deal_mutation()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.source_kind = 'handler_reconciliation' then
      raise exception using errcode = '23514', message = 'Handler reconciliation cannot create an actionable accepted deal';
    end if;
    if new.source_kind = 'legacy_import'
       and new.transfer_reconciliation_status not in ('linked', 'native_accepted') then
      new.historical_only := true;
    end if;
    if new.historical_only and (new.source_kind <> 'legacy_import'
       or new.transfer_reconciliation_status in ('linked', 'native_accepted')) then
      raise exception using errcode = '23514', message = 'Only unresolved imported accepted-deal records may be historical-only';
    end if;
    return new;
  end if;
  if tg_op = 'DELETE' then
    raise exception using errcode = '23514', message = 'Accepted deal records cannot be deleted';
  end if;

  -- One controlled migration transition labels unresolved legacy evidence as
  -- historical-only without changing any source terms or workflow decisions.
  if old.historical_only = false and new.historical_only = true
     and old.is_current and new.is_current
     and (new.id, new.creator_work_id, new.accepted_offer_id, new.source_kind, new.source_record_id,
          new.source_influencer_id, new.source_version, new.source_hash, new.accepted_total,
          new.creator_amount, new.ad_rights_amount, new.amount_status, new.allocation_status,
          new.transfer_reconciliation_status, new.accepted_at, new.accepted_by, new.source_snapshot,
          new.is_current, new.superseded_at, new.created_at)
         is not distinct from
         (old.id, old.creator_work_id, old.accepted_offer_id, old.source_kind, old.source_record_id,
          old.source_influencer_id, old.source_version, old.source_hash, old.accepted_total,
          old.creator_amount, old.ad_rights_amount, old.amount_status, old.allocation_status,
          old.transfer_reconciliation_status, old.accepted_at, old.accepted_by, old.source_snapshot,
          old.is_current, old.superseded_at, old.created_at) then
    if old.source_kind <> 'legacy_import'
       or old.transfer_reconciliation_status in ('linked', 'native_accepted') then
      raise exception using errcode = '23514', message = 'Only unresolved imported accepted-deal records may be marked historical-only';
    end if;
    return new;
  end if;

  if old.historical_only then
    raise exception using errcode = '23514',
      message = 'Historical accepted-deal records cannot be modified or superseded';
  end if;

  if (new.id, new.creator_work_id, new.accepted_offer_id, new.source_kind, new.source_record_id,
      new.source_influencer_id, new.source_version, new.source_hash, new.accepted_total,
      new.creator_amount, new.ad_rights_amount, new.amount_status, new.allocation_status,
      new.transfer_reconciliation_status, new.accepted_at, new.accepted_by, new.source_snapshot,
      new.historical_only, new.created_at)
     is distinct from
     (old.id, old.creator_work_id, old.accepted_offer_id, old.source_kind, old.source_record_id,
      old.source_influencer_id, old.source_version, old.source_hash, old.accepted_total,
      old.creator_amount, old.ad_rights_amount, old.amount_status, old.allocation_status,
      old.transfer_reconciliation_status, old.accepted_at, old.accepted_by, old.source_snapshot,
      old.historical_only, old.created_at)
     or not old.is_current or new.is_current or new.superseded_at is null then
    raise exception using errcode = '23514', message = 'Accepted deal terms are immutable; only one-time supersession is allowed';
  end if;
  return new;
end;
$$;

drop trigger if exists creator_accepted_deals_immutable on public.creator_accepted_deals;
create trigger creator_accepted_deals_immutable
before insert or update or delete on public.creator_accepted_deals
for each row execute function public.guard_creator_accepted_deal_mutation();

update public.creator_accepted_deals
set historical_only = true
where source_kind = 'legacy_import'
  and transfer_reconciliation_status not in ('linked', 'native_accepted')
  and not historical_only;

do $$
begin
  if (select count(*) from public.creator_accepted_deals
      where source_kind = 'legacy_import' and historical_only) <> 71 then
    raise exception 'Expected exactly 71 unresolved imported accepted deals to be marked historical-only';
  end if;
  if exists (select 1 from public.creator_accepted_deals
      where source_kind = 'legacy_import' and historical_only
        and transfer_reconciliation_status in ('linked', 'native_accepted')) then
    raise exception 'A linked legacy accepted deal was incorrectly marked historical-only';
  end if;
end;
$$;

create or replace function public.reconcile_creator_accepted_deal(
  p_creator_work_id uuid, p_accepted_total numeric, p_creator_amount numeric,
  p_ad_rights_amount numeric, p_actor_id uuid, p_note text default null,
  p_evidence_storage_bucket text default null, p_evidence_storage_path text default null,
  p_evidence_file_name text default null, p_evidence_content_type text default null,
  p_evidence_size_bytes bigint default null
)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  raise exception using errcode = '23514',
    message = 'Incomplete legacy accepted-deal records are historical only and cannot be reconciled or made payable';
end;
$$;
revoke all on function public.reconcile_creator_accepted_deal(uuid,numeric,numeric,numeric,uuid,text,text,text,text,text,bigint)
  from public, anon, authenticated, service_role;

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
      and d.transfer_reconciliation_status in ('linked', 'native_accepted')
      and not d.historical_only) as amount_available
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
       case when coalesce(d.historical_only, false) then 'historical_only'
         when not coalesce(d.amount_available, false) then 'needs_reconciliation'
         when coalesce(paid.paid_total, 0) >= d.accepted_total then 'fully_paid'
         when coalesce(paid.paid_total, 0) > 0 then 'partially_paid' else 'unpaid' end as settlement_status,
       d.id as accepted_deal_id,
       coalesce(d.amount_available, false) as amount_available,
       d.transfer_reconciliation_status as reconciliation_status
from public.creator_works w
left join current_deals d on d.creator_work_id = w.id
left join payment_totals paid on paid.creator_work_id = w.id and paid.accepted_deal_id = d.id;

create or replace function public.guard_creator_payable_historical_deal()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.creator_accepted_deals d
      where d.id = new.accepted_deal_id and d.historical_only) then
    raise exception using errcode = '23514',
      message = 'Historical accepted-deal records cannot be made payable';
  end if;
  return new;
end;
$$;
drop trigger if exists creator_payable_historical_deal_guard on public.creator_payables;
create trigger creator_payable_historical_deal_guard
before insert or update on public.creator_payables
for each row execute function public.guard_creator_payable_historical_deal();
revoke all on function public.guard_creator_payable_historical_deal() from public, anon, authenticated, service_role;
grant select on public.creator_payable_balances to service_role;

comment on column public.creator_accepted_deals.historical_only is
  'True for unresolved imported accepted-deal evidence retained for history/reporting; terms remain unknown or conflicting and cannot authorize settlement.';

commit;
