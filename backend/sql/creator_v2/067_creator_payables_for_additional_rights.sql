-- Keep original-work installments as a single total amount and settle later
-- AD Rights purchases through their own payable/installment records.
begin;

alter table public.creator_payables
  add column if not exists rights_purchase_id uuid
    references public.creator_rights_purchases(id) on delete restrict;

create index if not exists creator_payables_rights_purchase_idx
  on public.creator_payables (rights_purchase_id, created_at, id)
  where rights_purchase_id is not null;

create or replace view public.creator_payable_balances as
with payment_totals as (
  select p.creator_work_id, p.accepted_deal_id,
    coalesce(sum(p.amount) filter (where p.status = 'paid'), 0)::numeric(12,2) as paid_total,
    coalesce(sum(p.creator_amount) filter (where p.status = 'paid'), 0)::numeric(12,2) as paid_creator_amount,
    coalesce(sum(p.ad_rights_amount) filter (where p.status = 'paid'), 0)::numeric(12,2) as paid_ad_rights_amount,
    coalesce(sum(p.amount) filter (where p.status in ('draft', 'pending', 'approved')), 0)::numeric(12,2) as reserved_total
  from public.creator_payables p
  where p.rights_purchase_id is null
  group by p.creator_work_id, p.accepted_deal_id
), current_deals as (
  select d.*,
    (w.accepted_deal_id = d.id and d.amount_status = 'known'
      and d.allocation_status = 'itemized'
      and d.transfer_reconciliation_status in ('linked', 'native_accepted', 'handler_reconciled')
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

create or replace function public.create_creator_payable_total(
  p_creator_work_id uuid, p_amount numeric, p_handler_date date, p_actor_id uuid
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  work_row public.creator_works%rowtype;
  deal_row public.creator_accepted_deals%rowtype;
  actor_row public.employee_users%rowtype;
  reserved numeric(12,2);
  reserved_creator numeric(12,2);
  reserved_rights numeric(12,2);
  creator_part numeric(12,2);
  rights_part numeric(12,2);
  saved public.creator_payables%rowtype;
begin
  select * into actor_row from public.employee_users where id = p_actor_id and is_active;
  if not found then raise exception using errcode = '42501', message = 'Active employee required'; end if;
  if p_amount is null or p_amount <= 0 then raise exception using errcode = '22023', message = 'Enter a positive installment amount'; end if;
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
     or deal_row.transfer_reconciliation_status not in ('linked', 'native_accepted', 'handler_reconciled')
     or deal_row.historical_only then
    raise exception using errcode = '23514', message = 'Accepted deal amount and allocation need reconciliation before payment';
  end if;
  select coalesce(sum(amount), 0), coalesce(sum(creator_amount), 0), coalesce(sum(ad_rights_amount), 0)
    into reserved, reserved_creator, reserved_rights
    from public.creator_payables
   where accepted_deal_id = deal_row.id and rights_purchase_id is null
     and status in ('draft', 'pending', 'approved', 'paid');
  if reserved + p_amount > deal_row.accepted_total then
    raise exception using errcode = '23514', message = 'Installment exceeds the remaining accepted work amount';
  end if;
  creator_part := least(p_amount, greatest(deal_row.creator_amount - reserved_creator, 0));
  rights_part := p_amount - creator_part;
  if rights_part > greatest(deal_row.ad_rights_amount - reserved_rights, 0) then
    raise exception using errcode = '23514', message = 'Installment exceeds the remaining accepted work amount';
  end if;
  insert into public.creator_payables (
    creator_work_id, accepted_deal_id, accepted_offer_id, amount,
    creator_amount, ad_rights_amount, handler_date, created_by
  ) values (
    work_row.id, deal_row.id, deal_row.accepted_offer_id, p_amount,
    creator_part, rights_part, p_handler_date, p_actor_id
  ) returning * into saved;
  return jsonb_build_object('payable', to_jsonb(saved), 'accepted_total', deal_row.accepted_total,
    'accepted_deal_id', deal_row.id, 'reserved_before', reserved,
    'outstanding_after_reservation', deal_row.accepted_total - reserved - p_amount);
end;
$$;

create or replace function public.create_creator_rights_payable(
  p_creator_work_id uuid, p_rights_purchase_id uuid, p_amount numeric,
  p_handler_date date, p_actor_id uuid
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  work_row public.creator_works%rowtype;
  deal_row public.creator_accepted_deals%rowtype;
  purchase_row public.creator_rights_purchases%rowtype;
  actor_row public.employee_users%rowtype;
  reserved numeric(12,2);
  paid numeric(12,2);
  saved public.creator_payables%rowtype;
begin
  select * into actor_row from public.employee_users where id = p_actor_id and is_active;
  if not found then raise exception using errcode = '42501', message = 'Active employee required'; end if;
  if p_amount is null or p_amount <= 0 then raise exception using errcode = '22023', message = 'Enter a positive AD Rights installment amount'; end if;
  if p_handler_date is null then raise exception using errcode = '22023', message = 'Enter the date recorded by the handler'; end if;
  select * into work_row from public.creator_works where id = p_creator_work_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Creator work not found'; end if;
  if work_row.archived_at is not null then raise exception using errcode = '23514', message = 'Archived work cannot receive a payable'; end if;
  if work_row.founder_decision is distinct from 'approved' or work_row.team_response_status is distinct from 'accepted'
     or work_row.accepted_deal_id is null then
    raise exception using errcode = '23514', message = 'A currently accepted work is required before requesting payment';
  end if;
  select * into deal_row from public.creator_accepted_deals
   where id = work_row.accepted_deal_id and creator_work_id = work_row.id and is_current;
  if not found or deal_row.amount_status <> 'known' or deal_row.historical_only then
    raise exception using errcode = '23514', message = 'The accepted work amount is unavailable';
  end if;
  select * into purchase_row from public.creator_rights_purchases
   where id = p_rights_purchase_id and creator_work_id = work_row.id for update;
  if not found then raise exception using errcode = 'P0002', message = 'AD Rights purchase not found for this work'; end if;
  if purchase_row.status <> 'approved' then raise exception using errcode = '23514', message = 'AD Rights must be approved before payment installments can be added'; end if;
  select coalesce(sum(amount) filter (where status in ('draft', 'pending', 'approved', 'paid')), 0),
         coalesce(sum(amount) filter (where status = 'paid'), 0)
    into reserved, paid from public.creator_payables where rights_purchase_id = purchase_row.id;
  if reserved + p_amount > purchase_row.total_amount then
    raise exception using errcode = '23514', message = 'Installment exceeds the remaining approved AD Rights amount';
  end if;
  insert into public.creator_payables (
    creator_work_id, accepted_deal_id, accepted_offer_id, rights_purchase_id,
    amount, creator_amount, ad_rights_amount, handler_date, created_by
  ) values (
    work_row.id, deal_row.id, deal_row.accepted_offer_id, purchase_row.id,
    p_amount, 0, p_amount, p_handler_date, p_actor_id
  ) returning * into saved;
  return jsonb_build_object('payable', to_jsonb(saved), 'rights_purchase_id', purchase_row.id,
    'approved_total', purchase_row.total_amount, 'reserved_before', reserved,
    'paid_before', paid, 'outstanding_after_reservation', purchase_row.total_amount - reserved - p_amount);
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
  purchase_row public.creator_rights_purchases%rowtype;
  recorded_at timestamptz := now();
  payment_id uuid;
  next_status text;
  paid_total numeric(12,2);
begin
  select * into actor_row from public.employee_users
   where id = p_actor_id and is_active and upper(coalesce(user_role, '')) = 'ADMIN';
  if not found then raise exception using errcode = '42501', message = 'Active Admin access is required to mark payment paid'; end if;
  select * into payable_row from public.creator_payables where id = p_payable_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Payable not found'; end if;
  if payable_row.status <> 'approved' then raise exception using errcode = '23514', message = 'Only a Founder-approved payable can be marked paid'; end if;
  select * into work_row from public.creator_works where id = payable_row.creator_work_id for update;
  if not found then raise exception using errcode = '23514', message = 'Creator work not found'; end if;

  if payable_row.rights_purchase_id is not null then
    select * into purchase_row from public.creator_rights_purchases
     where id = payable_row.rights_purchase_id and creator_work_id = work_row.id for update;
    if not found or purchase_row.status <> 'approved' then raise exception using errcode = '23514', message = 'Approved AD Rights purchase is missing or no longer approved'; end if;
    select coalesce(sum(amount), 0) into paid_total from public.creator_payables
     where rights_purchase_id = purchase_row.id and status = 'paid';
    if paid_total + payable_row.amount > purchase_row.total_amount then
      raise exception using errcode = '23514', message = 'Payment exceeds the approved AD Rights balance';
    end if;
    insert into public.creator_payments (payable_id, amount, marked_paid_by, marked_paid_at, note)
    values (payable_row.id, payable_row.amount, p_actor_id, recorded_at, nullif(btrim(p_note), ''))
    returning id into payment_id;
    update public.creator_payables set status = 'paid', revision = revision + 1 where id = payable_row.id;
    return jsonb_build_object('payment_id', payment_id, 'payable_id', payable_row.id,
      'rights_purchase_id', purchase_row.id, 'amount_paid', payable_row.amount,
      'outstanding_balance', purchase_row.total_amount - paid_total - payable_row.amount,
      'settlement_status', case when paid_total + payable_row.amount >= purchase_row.total_amount then 'fully_paid' else 'partially_paid' end,
      'marked_paid_by', p_actor_id, 'marked_paid_at', recorded_at);
  end if;

  if work_row.accepted_deal_id is distinct from payable_row.accepted_deal_id then
    raise exception using errcode = '23514', message = 'The payable no longer matches the current accepted deal';
  end if;
  select * into balance_row from public.creator_payable_balances where creator_work_id = payable_row.creator_work_id;
  if not found or not balance_row.amount_available or balance_row.accepted_deal_id is distinct from payable_row.accepted_deal_id
     or balance_row.paid_total + payable_row.amount > balance_row.accepted_total then
    raise exception using errcode = '23514', message = 'Payment exceeds or cannot be reconciled to the accepted deal balance';
  end if;
  insert into public.creator_payments (payable_id, amount, marked_paid_by, marked_paid_at, note)
  values (payable_row.id, payable_row.amount, p_actor_id, recorded_at, nullif(btrim(p_note), ''))
  returning id into payment_id;
  update public.creator_payables set status = 'paid', revision = revision + 1 where id = payable_row.id;
  next_status := case when balance_row.paid_total + payable_row.amount >= balance_row.accepted_total then 'fully_paid' else 'partially_paid' end;
  perform set_config('app.creator_actor_id', p_actor_id::text, true);
  update public.creator_works set creator_settlement_status = next_status, updated_at = recorded_at where id = payable_row.creator_work_id;
  return jsonb_build_object('payment_id', payment_id, 'payable_id', payable_row.id,
    'accepted_deal_id', payable_row.accepted_deal_id, 'amount_paid', payable_row.amount,
    'outstanding_balance', balance_row.outstanding_balance - payable_row.amount,
    'settlement_status', next_status, 'marked_paid_by', p_actor_id, 'marked_paid_at', recorded_at);
end;
$$;

revoke all on function public.create_creator_payable_total(uuid,numeric,date,uuid) from public, anon, authenticated;
revoke all on function public.create_creator_rights_payable(uuid,uuid,numeric,date,uuid) from public, anon, authenticated;
revoke all on function public.mark_creator_payable_paid(uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.create_creator_payable_total(uuid,numeric,date,uuid) to service_role;
grant execute on function public.create_creator_rights_payable(uuid,uuid,numeric,date,uuid) to service_role;
grant execute on function public.mark_creator_payable_paid(uuid,uuid,text) to service_role;
grant select on public.creator_payable_balances to service_role;

comment on column public.creator_payables.rights_purchase_id is
  'Set only for installments against a separately approved additional AD Rights purchase; these do not reduce the original accepted-work balance.';
commit;
