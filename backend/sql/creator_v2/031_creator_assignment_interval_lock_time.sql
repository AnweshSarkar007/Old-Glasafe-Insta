-- Capture reassignment timestamps after the work lock and validate actor and
-- eligible assignee inside the same service-role RPC transaction.
begin;

create or replace function public.reassign_creator_work(
  p_creator_work_id uuid,
  p_assigned_team_member_id uuid,
  p_assigned_by uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  work_row public.creator_works%rowtype;
  actor_row public.employee_users%rowtype;
  assignee_row public.employee_users%rowtype;
  changed_at timestamptz;
begin
  select * into work_row
  from public.creator_works
  where id = p_creator_work_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Creator work not found';
  end if;
  if work_row.archived_at is not null then
    raise exception using errcode = '23514', message = 'Archived work cannot be reassigned';
  end if;

  select * into actor_row
  from public.employee_users
  where id = p_assigned_by and is_active = true
  for share;
  if not found then
    raise exception using errcode = '42501', message = 'Active employee actor is required';
  end if;

  if p_assigned_team_member_id is not null then
    select * into assignee_row
    from public.employee_users
    where id = p_assigned_team_member_id and is_active = true
    for share;
    if not found or lower(btrim(coalesce(assignee_row.designation, ''))) not in ('social', 'performance') then
      raise exception using errcode = '23514', message = 'Choose an active team member with a Social or Performance designation';
    end if;
  end if;

  if work_row.assigned_team_member_id is not distinct from p_assigned_team_member_id then
    return pg_catalog.to_jsonb(work_row);
  end if;

  -- now() is transaction-start time and may precede the assignment interval
  -- observed after waiting on the work lock. Use wall-clock time after locking.
  changed_at := clock_timestamp();
  perform pg_catalog.set_config('app.creator_actor_id', p_assigned_by::text, true);
  update public.creator_work_assignment_history
  set ended_at = changed_at
  where creator_work_id = p_creator_work_id and ended_at is null;
  update public.creator_works
  set assigned_team_member_id = p_assigned_team_member_id, updated_at = changed_at
  where id = p_creator_work_id
  returning * into work_row;
  insert into public.creator_work_assignment_history (
    creator_work_id, assigned_team_member_id, assigned_by, assigned_at
  ) values (
    p_creator_work_id, p_assigned_team_member_id, p_assigned_by, changed_at
  );
  return pg_catalog.to_jsonb(work_row);
end;
$$;

revoke all on function public.reassign_creator_work(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.reassign_creator_work(uuid, uuid, uuid) to service_role;

commit;
