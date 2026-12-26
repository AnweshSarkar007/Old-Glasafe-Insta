-- Modern accepted-deal settlement updates only normalized Creator tables.
create or replace function public.mark_creator_payable_paid(
  p_payable_id uuid,
  p_actor_id uuid,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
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
  values (payable_row.id, payable_row.amount, p_actor_id, recorded_at, nullif(btrim(p_note), ''))
  returning id into payment_id;
  update public.creator_payables set status = 'paid', revision = revision + 1 where id = payable_row.id;
  next_status := case when balance_row.paid_total + payable_row.amount >= balance_row.accepted_total then 'fully_paid' else 'partially_paid' end;
  perform set_config('app.creator_actor_id', p_actor_id::text, true);
  update public.creator_works set creator_settlement_status = next_status, updated_at = recorded_at
  where id = payable_row.creator_work_id;

  return jsonb_build_object(
    'payment_id', payment_id,
    'payable_id', payable_row.id,
    'accepted_deal_id', payable_row.accepted_deal_id,
    'amount_paid', payable_row.amount,
    'outstanding_balance', balance_row.outstanding_balance - payable_row.amount,
    'settlement_status', next_status,
    'marked_paid_by', p_actor_id,
    'marked_paid_at', recorded_at
  );
end;
$$;

revoke all on function public.mark_creator_payable_paid(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.mark_creator_payable_paid(uuid, uuid, text) to service_role;
