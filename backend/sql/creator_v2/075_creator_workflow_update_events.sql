-- Add recipient-scoped unread cues for persisted Creator workflow updates.
-- 074 made source_id a UUID; every source below is a persisted UUID row or work ID.
begin;

create or replace function public.record_creator_work_update(
  p_work_id uuid, p_source_kind text, p_source_id uuid, p_actor_id uuid
) returns void
language plpgsql security definer set search_path = '' as $$
declare v_recipient uuid; v_interval uuid;
begin
  if p_work_id is null or p_source_id is null then return; end if;
  select h.assigned_team_member_id, h.id into v_recipient, v_interval
  from public.creator_work_assignment_history h
  where h.creator_work_id = p_work_id and h.ended_at is null
  order by h.assigned_at desc, h.id desc limit 1;
  if v_recipient is null or v_interval is null or v_recipient = p_actor_id then return; end if;
  insert into public.creator_work_update_notifications
    (creator_work_id, decision_id, source_kind, source_id, recipient_id, assignment_interval_id, actor_id)
  values (p_work_id, null, p_source_kind, p_source_id, v_recipient, v_interval, p_actor_id)
  on conflict (source_kind, source_id, recipient_id, assignment_interval_id)
    where source_id is not null do nothing;
end;
$$;
revoke all on function public.record_creator_work_update(uuid,text,uuid,uuid) from public, anon, authenticated;
grant execute on function public.record_creator_work_update(uuid,text,uuid,uuid) to service_role;

-- Replace the old decision trigger's decision_id-only insert. Migration 074
-- removed that unique constraint and made source_kind/source_id the key.
create or replace function public.capture_creator_founder_decision_update()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_work_id uuid;
begin
  if new.action not in ('approved', 'rejected', 'countered') then return new; end if;
  select r.creator_work_id into v_work_id
  from public.creator_approval_requests r where r.id = new.creator_approval_request_id;
  if v_work_id is not null then
    perform public.record_creator_work_update(v_work_id, 'founder_decision', new.id, new.actor_id);
  end if;
  return new;
end;
$$;

create or replace function public.capture_creator_offer_update()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.record_creator_work_update(new.creator_work_id, 'offer', new.id, new.created_by);
  return new;
end;
$$;
drop trigger if exists creator_offer_work_update on public.creator_offers;
create trigger creator_offer_work_update after insert on public.creator_offers
for each row execute function public.capture_creator_offer_update();

create or replace function public.capture_creator_approach_update()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (tg_op = 'INSERT' and new.status = 'submitted')
     or (tg_op = 'UPDATE' and old.status = 'draft' and new.status = 'submitted') then
    perform public.record_creator_work_update(new.creator_work_id, 'approach_submitted', new.creator_work_id, new.submitted_by);
  end if;
  return new;
end;
$$;
drop trigger if exists creator_approach_work_update on public.creator_work_approaches;
create trigger creator_approach_work_update after insert or update on public.creator_work_approaches
for each row execute function public.capture_creator_approach_update();

create or replace function public.capture_creator_execution_update()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (tg_op = 'INSERT' and new.state = 'confirmed')
     or (tg_op = 'UPDATE' and old.state = 'draft' and new.state = 'confirmed') then
    perform public.record_creator_work_update(new.creator_work_id, 'execution_confirmed', new.creator_work_id, new.confirmed_by);
  end if;
  return new;
end;
$$;
drop trigger if exists creator_execution_work_update on public.creator_work_executions;
create trigger creator_execution_work_update after insert or update on public.creator_work_executions
for each row execute function public.capture_creator_execution_update();

create or replace function public.capture_creator_execution_contract_update()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.record_creator_work_update(new.creator_work_id, 'execution_contract', new.id, new.uploaded_by);
  return new;
end;
$$;
drop trigger if exists creator_execution_contract_work_update on public.creator_work_execution_contract_files;
create trigger creator_execution_contract_work_update after insert on public.creator_work_execution_contract_files
for each row execute function public.capture_creator_execution_contract_update();

-- A handler's own payable submission is self-suppressed. Founder outcomes are
-- emitted by the decision trigger above, avoiding duplicate cues per action.
create or replace function public.capture_creator_payable_update()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.status is distinct from new.status and new.status = 'pending' then
    perform public.record_creator_work_update(new.creator_work_id, 'payable_submitted', new.id, new.created_by);
  end if;
  return new;
end;
$$;
drop trigger if exists creator_payable_work_update on public.creator_payables;
create trigger creator_payable_work_update after update on public.creator_payables
for each row execute function public.capture_creator_payable_update();

create or replace function public.capture_creator_payable_invoice_update()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_work_id uuid;
begin
  select p.creator_work_id into v_work_id from public.creator_payables p where p.id = new.payable_id;
  perform public.record_creator_work_update(v_work_id, 'payable_invoice', new.id, new.uploaded_by);
  return new;
end;
$$;
drop trigger if exists creator_payable_invoice_work_update on public.creator_payable_invoice_files;
create trigger creator_payable_invoice_work_update after insert on public.creator_payable_invoice_files
for each row execute function public.capture_creator_payable_invoice_update();

create or replace function public.capture_creator_payment_update()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_work_id uuid;
begin
  select p.creator_work_id into v_work_id from public.creator_payables p where p.id = new.payable_id;
  perform public.record_creator_work_update(v_work_id, 'payment_marked_paid', new.id, new.marked_paid_by);
  return new;
end;
$$;
drop trigger if exists creator_payment_work_update on public.creator_payments;
create trigger creator_payment_work_update after insert on public.creator_payments
for each row execute function public.capture_creator_payment_update();

create or replace function public.capture_creator_assignment_update()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.record_creator_work_update(new.creator_work_id, 'assignment', new.id, new.assigned_by);
  return new;
end;
$$;
drop trigger if exists creator_assignment_work_update on public.creator_work_assignment_history;
create trigger creator_assignment_work_update after insert on public.creator_work_assignment_history
for each row execute function public.capture_creator_assignment_update();

create or replace function public.capture_creator_rights_invoice_update()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_work_id uuid;
begin
  select p.creator_work_id into v_work_id from public.creator_rights_purchases p where p.id = new.rights_purchase_id;
  perform public.record_creator_work_update(v_work_id, 'rights_invoice', new.id, new.uploaded_by);
  return new;
end;
$$;
drop trigger if exists creator_rights_invoice_work_update on public.creator_rights_purchase_invoice_files;
create trigger creator_rights_invoice_work_update after insert on public.creator_rights_purchase_invoice_files
for each row execute function public.capture_creator_rights_invoice_update();

commit;
