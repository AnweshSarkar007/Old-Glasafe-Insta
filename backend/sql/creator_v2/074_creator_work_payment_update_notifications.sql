begin;

alter table public.creator_work_update_notifications
  alter column decision_id drop not null;
alter table public.creator_work_update_notifications
  add column if not exists source_kind text not null default 'founder_decision',
  add column if not exists source_id uuid;
alter table public.creator_work_update_notifications
  drop constraint if exists creator_work_update_notifications_decision_id_recipient_id_assignment_interval_id_key;
create unique index if not exists creator_work_update_source_recipient_interval_uidx
  on public.creator_work_update_notifications (source_kind, source_id, recipient_id, assignment_interval_id)
  where source_id is not null;

create or replace function public.capture_creator_payment_update()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_work_id uuid; v_recipient uuid; v_interval uuid;
begin
  select p.creator_work_id into v_work_id
  from public.creator_payables p where p.id = new.payable_id;
  if v_work_id is null then return new; end if;
  select h.assigned_team_member_id, h.id into v_recipient, v_interval
  from public.creator_work_assignment_history h
  where h.creator_work_id = v_work_id and h.ended_at is null
  order by h.assigned_at desc, h.id desc limit 1;
  if v_recipient is null or v_interval is null or v_recipient = new.marked_paid_by then return new; end if;
  insert into public.creator_work_update_notifications
    (creator_work_id, source_kind, source_id, recipient_id, assignment_interval_id, actor_id)
  values (v_work_id, 'payment_marked_paid', new.id, v_recipient, v_interval, new.marked_paid_by)
  on conflict (source_kind, source_id, recipient_id, assignment_interval_id) where source_id is not null do nothing;
  return new;
end;
$$;
drop trigger if exists creator_payment_work_update on public.creator_payments;
create trigger creator_payment_work_update after insert on public.creator_payments
for each row execute function public.capture_creator_payment_update();

commit;
