-- Apply once during the GlaTask badge rollout. The installed write RPC is
-- patched in place so project-specific assignment permissions are preserved.
-- Existing records are test history. Mark assignee notifications as seen at
-- this cutover while preserving task rows, assignments, and notification reads.
begin;

do $$
declare
  v_definition text := pg_get_functiondef('public.gla_task_write(uuid,text,jsonb)'::regprocedure);
  v_guard text := E'\n    if exists(select 1 from public.gla_task_events where task_id=v_task_id and event_type=''work_started'') then raise exception using errcode=''22023'', message=''A task cannot be changed after work has started''; end if;';
begin
  if (length(v_definition)-length(replace(v_definition,'A task cannot be changed after work has started',''))) / length('A task cannot be changed after work has started') < 2 then
    v_definition := regexp_replace(v_definition,
      E'p_action[[:space:]]*=[[:space:]]*''update_planning''[[:space:]]+then',
      E'p_action=''update_planning'' then' || v_guard, 'i');
    v_definition := regexp_replace(v_definition,
      E'p_action[[:space:]]*=[[:space:]]*''reassign''[[:space:]]+then',
      E'p_action=''reassign'' then' || v_guard, 'i');
    if (length(v_definition)-length(replace(v_definition,'A task cannot be changed after work has started',''))) / length('A task cannot be changed after work has started') < 2 then
      raise exception 'Could not safely find planning and reassignment actions in gla_task_write. No changes were applied.';
    end if;
  end if;
  v_definition := replace(v_definition,
    'if v_task.status not in (''not_started'',''in_progress'',''needs_changes'') then',
    'if v_task.status not in (''not_started'',''needs_changes'') then');
  execute v_definition;
end;
$$;

create table if not exists public.gla_task_badge_rollout_state (
  rollout_key text primary key check (rollout_key = 'employee_task_badges_v1'),
  baseline_at timestamptz not null
);

insert into public.gla_task_badge_rollout_state(rollout_key, baseline_at)
values ('employee_task_badges_v1', clock_timestamp())
on conflict (rollout_key) do nothing;

update public.gla_task_notifications n
set tab_seen_at = coalesce(n.tab_seen_at, clock_timestamp())
where n.tab_seen_at is null
  and n.created_at <= (select baseline_at from public.gla_task_badge_rollout_state where rollout_key='employee_task_badges_v1')
  and n.notification_type in ('assignment','reassignment','planning_change','approval_delegation','rework','approval','comment','deadline_soon','overdue')
  and exists (
    select 1 from public.gla_tasks t
    where t.id = n.task_id and t.assigned_to = n.recipient_id
  );

create index if not exists gla_task_notifications_task_badge_idx
  on public.gla_task_notifications (recipient_id, task_id)
  where tab_seen_at is null
    and notification_type in ('assignment','reassignment','planning_change','approval_delegation','rework','approval','comment','deadline_soon','overdue');

create or replace function public.gla_task_mark_task_badges_seen(p_actor_id uuid, p_notification_ids uuid[])
returns integer language plpgsql security definer set search_path=pg_catalog,public as $$
declare v_updated integer;
begin
  if not exists(select 1 from public.employee_users where id=p_actor_id and is_active) then
    raise exception using errcode='42501', message='Active account required';
  end if;
  update public.gla_task_notifications n
  set tab_seen_at=clock_timestamp()
  where n.recipient_id=p_actor_id
    and n.id=any(coalesce(p_notification_ids,'{}'::uuid[]))
    and n.tab_seen_at is null
    and n.notification_type in ('assignment','reassignment','planning_change','approval_delegation','rework','approval','comment','deadline_soon','overdue')
    and exists (
      select 1 from public.gla_tasks t
      where t.id=n.task_id and t.assigned_to=p_actor_id and t.status not in ('completed','cancelled')
    );
  get diagnostics v_updated=row_count;
  return v_updated;
end;
$$;

revoke all on function public.gla_task_mark_task_badges_seen(uuid,uuid[]) from public,anon,authenticated;
grant execute on function public.gla_task_mark_task_badges_seen(uuid,uuid[]) to service_role;

commit;
