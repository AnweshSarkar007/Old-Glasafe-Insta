-- Make accepted deal records the authority for payment reservations and settlement.
-- Applied to GLASAFE as migration 20261217112729 (creator_accepted_deal_payments).
-- Depends on creator_v2/005, 007 and 024.
begin;

lock table public.creator_works, public.creator_accepted_deals, public.creator_payables
  in share row exclusive mode;

update public.creator_payables p
set accepted_deal_id = d.id
from public.creator_accepted_deals d
where p.accepted_deal_id is null and d.creator_work_id = p.creator_work_id
  and d.accepted_offer_id = p.accepted_offer_id and d.is_current
  and d.transfer_reconciliation_status = 'linked'
  and d.amount_status = 'known' and d.allocation_status = 'itemized';

do $$
begin
  if exists (select 1 from public.creator_payables where accepted_deal_id is null) then
    raise exception 'An existing payable has no exact itemized accepted deal; reconcile before migration 025';
  end if;
end;
$$;

alter table public.creator_payables alter column accepted_deal_id set not null;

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
      and d.transfer_reconciliation_status in ('linked', 'native_accepted')) as amount_available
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
     or deal_row.transfer_reconciliation_status not in ('linked', 'native_accepted') then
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

create or replace function public.submit_creator_payable(p_payable_id uuid, p_actor_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  payable_row public.creator_payables%rowtype;
  actor_row public.employee_users%rowtype;
  request_id uuid;
  recorded_at timestamptz := now();
begin
  select * into actor_row from public.employee_users where id = p_actor_id and is_active;
  if not found then raise exception using errcode = '42501', message = 'Active employee required'; end if;
  select * into payable_row from public.creator_payables where id = p_payable_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Payable not found'; end if;
  if payable_row.status <> 'draft' then raise exception using errcode = '23514', message = 'Only a draft payable can be submitted'; end if;
  if payable_row.created_by <> p_actor_id then raise exception using errcode = '42501', message = 'Only the payable handler can submit it'; end if;
  if not exists (select 1 from public.creator_payable_invoice_files where payable_id = payable_row.id and deleted_at is null) then
    raise exception using errcode = '23514', message = 'Upload at least one invoice file before submitting for Founder approval';
  end if;
  update public.creator_payables set status = 'pending', submitted_at = recorded_at, revision = revision + 1 where id = payable_row.id;
  insert into public.creator_approval_requests (
    creator_work_id, request_kind, target_kind, target_id, source_kind, requested_by, requested_at, terms_snapshot
  ) values (
    payable_row.creator_work_id, 'PAYMENT', 'PAYABLE', payable_row.id, 'native', p_actor_id, recorded_at,
    jsonb_build_object('payable_id', payable_row.id, 'accepted_deal_id', payable_row.accepted_deal_id,
      'amount', payable_row.amount, 'creator_amount', payable_row.creator_amount,
      'ad_rights_amount', payable_row.ad_rights_amount, 'handler_date', payable_row.handler_date,
      'accepted_offer_id', payable_row.accepted_offer_id)
  ) returning id into request_id;
  return jsonb_build_object('payable_id', payable_row.id, 'approval_request_id', request_id,
    'status', 'pending', 'submitted_at', recorded_at);
end;
$$;

create or replace function public.mark_creator_payable_paid(
  p_payable_id uuid, p_actor_id uuid, p_note text default null
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  payable_row public.creator_payables%rowtype;
  actor_row public.employee_users%rowtype;
  balance_row public.creator_payable_balances%rowtype;
  work_row public.creator_works%rowtype;
  recorded_at timestamptz := now();
  payment_id uuid;
  next_status text;
begin
  select * into actor_row from public.employee_users
  where id = p_actor_id and is_active and upper(coalesce(user_role, '')) = 'ADMIN';
  if not found then raise exception using errcode = '42501', message = 'Active Admin access is required to mark payment paid'; end if;
  select * into payable_row from public.creator_payables where id = p_payable_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Payable not found'; end if;
  if payable_row.status <> 'approved' then raise exception using errcode = '23514', message = 'Only a Founder-approved payable can be marked paid'; end if;
  select * into work_row from public.creator_works where id = payable_row.creator_work_id for update;
  if not found or work_row.accepted_deal_id is distinct from payable_row.accepted_deal_id then
    raise exception using errcode = '23514', message = 'The payable no longer matches the current accepted deal';
  end if;
  select * into balance_row from public.creator_payable_balances where creator_work_id = payable_row.creator_work_id;
  if not found or not balance_row.amount_available or balance_row.accepted_deal_id is distinct from payable_row.accepted_deal_id
     or balance_row.paid_total + payable_row.amount > balance_row.accepted_total then
    raise exception using errcode = '23514', message = 'Payment exceeds or cannot be reconciled to the accepted deal balance';
  end if;
  insert into public.creator_payments (payable_id, amount, marked_paid_by, marked_paid_at, note)
  values (payable_row.id, payable_row.amount, p_actor_id, recorded_at, nullif(btrim(p_note), '')) returning id into payment_id;
  update public.creator_payables set status = 'paid', revision = revision + 1 where id = payable_row.id;
  next_status := case when balance_row.paid_total + payable_row.amount >= balance_row.accepted_total then 'fully_paid' else 'partially_paid' end;
  perform set_config('app.creator_actor_id', p_actor_id::text, true);
  update public.creator_works set creator_settlement_status = next_status, updated_at = recorded_at where id = payable_row.creator_work_id;
  if next_status = 'fully_paid' and work_row.legacy_influencer_id is not null then
    update public.influencers set payment_done_at = recorded_at where id = work_row.legacy_influencer_id;
  end if;
  return jsonb_build_object('payment_id', payment_id, 'payable_id', payable_row.id,
    'accepted_deal_id', payable_row.accepted_deal_id, 'amount_paid', payable_row.amount,
    'outstanding_balance', balance_row.outstanding_balance - payable_row.amount,
    'settlement_status', next_status, 'marked_paid_by', p_actor_id, 'marked_paid_at', recorded_at);
end;
$$;

create or replace function public.prevent_creator_paid_completion_with_balance()
returns trigger language plpgsql security definer set search_path = '' as $$
declare balance_row public.creator_payable_balances%rowtype;
begin
  if new.work_status = 'payment_complete' and old.work_status is distinct from new.work_status then
    select * into balance_row from public.creator_payable_balances where creator_work_id = new.id;
    if not found or not balance_row.amount_available or balance_row.outstanding_balance is distinct from 0::numeric then
      raise exception using errcode = '23514', message = 'Work cannot be marked complete until its accepted deal balance is reconciled to zero';
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.prevent_creator_archive_with_unsettled_deal()
returns trigger language plpgsql security definer set search_path = '' as $$
declare balance_row public.creator_payable_balances%rowtype;
begin
  if new.archived_at is not null and old.archived_at is null
     and exists (select 1 from public.creator_accepted_deals where creator_work_id = new.id and is_current) then
    select * into balance_row from public.creator_payable_balances where creator_work_id = new.id;
    if not found or not balance_row.amount_available or balance_row.outstanding_balance is distinct from 0::numeric then
      raise exception using errcode = '23514', message = 'Work with an unsettled or unreconciled accepted deal cannot be archived';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists creator_work_prevent_unpaid_completion on public.creator_works;
create trigger creator_work_prevent_unpaid_completion before update of work_status on public.creator_works
for each row execute function public.prevent_creator_paid_completion_with_balance();
drop trigger if exists creator_work_prevent_unsettled_archive on public.creator_works;
create trigger creator_work_prevent_unsettled_archive before update of archived_at on public.creator_works
for each row execute function public.prevent_creator_archive_with_unsettled_deal();

revoke all on function public.create_creator_payable(uuid,numeric,numeric,date,uuid) from public,anon,authenticated;
revoke all on function public.submit_creator_payable(uuid,uuid) from public,anon,authenticated;
revoke all on function public.mark_creator_payable_paid(uuid,uuid,text) from public,anon,authenticated;
revoke all on function public.prevent_creator_archive_with_unsettled_deal() from public,anon,authenticated,service_role;
grant execute on function public.create_creator_payable(uuid,numeric,numeric,date,uuid) to service_role;
grant execute on function public.submit_creator_payable(uuid,uuid) to service_role;
grant execute on function public.mark_creator_payable_paid(uuid,uuid,text) to service_role;
grant select on public.creator_payable_balances to service_role;

comment on column public.creator_payables.accepted_deal_id is
  'Immutable accepted deal whose total and itemized creator/rights allocations authorize this payable.';

commit;

