begin;
create or replace function public.capture_creator_founder_decision_update()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_work_id uuid; v_recipient uuid; v_interval uuid;
begin
  if new.action not in ('approved', 'rejected', 'countered') then return new; end if;
  select r.creator_work_id into v_work_id from public.creator_approval_requests r
  where r.id = new.creator_approval_request_id;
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
commit;
