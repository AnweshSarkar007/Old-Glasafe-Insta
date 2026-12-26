begin;

create table public.creator_work_update_notifications (
  id uuid primary key default gen_random_uuid(),
  creator_work_id uuid not null references public.creator_works(id) on delete restrict,
  decision_id uuid not null references public.creator_approval_decisions(id) on delete restrict,
  recipient_id uuid not null references public.employee_users(id) on delete restrict,
  assignment_interval_id uuid not null references public.creator_work_assignment_history(id) on delete restrict,
  actor_id uuid references public.employee_users(id) on delete set null,
  created_at timestamptz not null default now(),
  seen_at timestamptz,
  unique (decision_id, recipient_id, assignment_interval_id)
);
create index creator_work_update_unread_idx
  on public.creator_work_update_notifications (recipient_id, creator_work_id, assignment_interval_id)
  where seen_at is null;
alter table public.creator_work_update_notifications enable row level security;
revoke all on public.creator_work_update_notifications from public, anon, authenticated;
grant select, insert, update on public.creator_work_update_notifications to service_role;

create or replace function public.capture_creator_founder_decision_update()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_work_id uuid; v_recipient uuid; v_interval uuid;
begin
  if new.action not in ('approved', 'rejected', 'countered') then return new; end if;
  select r.creator_work_id into v_work_id
  from public.creator_approval_requests r where r.id = new.creator_approval_request_id;
  if v_work_id is null then return new; end if;
  select h.assigned_team_member_id, h.id into v_recipient, v_interval
  from public.creator_work_assignment_history h
  where h.creator_work_id = v_work_id and h.ended_at is null
  order by h.assigned_at desc, h.id desc limit 1;
  if v_recipient is null or v_interval is null or v_recipient = new.actor_id then return new; end if;
  insert into public.creator_work_update_notifications
    (creator_work_id, decision_id, recipient_id, assignment_interval_id, actor_id)
  values (v_work_id, new.id, v_recipient, v_interval, new.actor_id)
  on conflict (decision_id, recipient_id, assignment_interval_id) do nothing;
  return new;
end;
$$;
drop trigger if exists creator_approval_decision_work_update on public.creator_approval_decisions;
create trigger creator_approval_decision_work_update after insert on public.creator_approval_decisions
for each row execute function public.capture_creator_founder_decision_update();

create or replace function public.mark_creator_work_updates_seen(p_work_id uuid, p_actor_id uuid, p_notification_ids uuid[])
returns integer language plpgsql security definer set search_path = '' as $$
declare v_interval uuid; v_count integer;
begin
  select h.id into v_interval from public.creator_work_assignment_history h
  where h.creator_work_id = p_work_id and h.assigned_team_member_id = p_actor_id and h.ended_at is null
  order by h.assigned_at desc, h.id desc limit 1;
  if v_interval is null then raise exception using errcode = '42501', message = 'Only the current work handler can mark updates seen'; end if;
  update public.creator_work_update_notifications n set seen_at = clock_timestamp()
  where n.creator_work_id = p_work_id and n.recipient_id = p_actor_id
    and n.assignment_interval_id = v_interval and n.seen_at is null and n.id = any(coalesce(p_notification_ids, '{}'::uuid[]));
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
revoke all on function public.mark_creator_work_updates_seen(uuid, uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.mark_creator_work_updates_seen(uuid, uuid, uuid[]) to service_role;

commit;
