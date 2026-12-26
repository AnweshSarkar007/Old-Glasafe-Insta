-- Only newly created additional-rights purchases are eligible for the new
-- rights installment flow; imported/original rights history is not payable.
begin;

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
  if purchase_row.source_kind <> 'native' or purchase_row.purchase_kind <> 'ADDITIONAL' then
    raise exception using errcode = '23514', message = 'Only a newly added AD Rights purchase can receive separate payment installments';
  end if;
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

revoke all on function public.create_creator_rights_payable(uuid,uuid,numeric,date,uuid) from public, anon, authenticated;
grant execute on function public.create_creator_rights_payable(uuid,uuid,numeric,date,uuid) to service_role;
commit;
