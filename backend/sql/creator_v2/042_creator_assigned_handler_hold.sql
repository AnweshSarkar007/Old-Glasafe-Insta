-- Keep work holds separate from lifecycle progress and let only the current
-- assigned handler place or release them. Work-change audit snapshots retain
-- every transition with its actor and timestamp.
begin;

alter table public.creator_works
  add column if not exists is_on_hold boolean not null default false,
  add column if not exists hold_set_at timestamptz,
  add column if not exists hold_set_by uuid references public.employee_users(id) on delete restrict,
  add column if not exists hold_released_at timestamptz,
  add column if not exists hold_released_by uuid references public.employee_users(id) on delete restrict;

alter table public.creator_works
  drop constraint if exists creator_works_hold_state_check;
alter table public.creator_works
  add constraint creator_works_hold_state_check check (
    (not is_on_hold or (hold_set_at is not null and hold_set_by is not null
      and hold_released_at is null and hold_released_by is null))
    and ((hold_released_at is null) = (hold_released_by is null))
  );

create or replace function public.transition_creator_work_hold(
  p_creator_work_id uuid,
  p_action text,
  p_actor_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  work_row public.creator_works%rowtype;
  actor_row public.employee_users%rowtype;
  changed_at timestamptz;
begin
  if p_action is null or p_action not in ('hold', 'release') then
    raise exception using errcode = '22023', message = 'Choose hold or release';
  end if;
  if p_creator_work_id is null or p_actor_id is null then
    raise exception using errcode = '22023', message = 'Work and assigned handler are required';
  end if;

  select * into work_row
  from public.creator_works
  where id = p_creator_work_id
  for update;
  if not found then raise exception using errcode = 'P0002', message = 'Creator work not found'; end if;
  if work_row.archived_at is not null then
    raise exception using errcode = '23514', message = 'Archived work cannot be placed on or released from hold';
  end if;

  select * into actor_row
  from public.employee_users
  where id = p_actor_id and is_active = true
  for share;
  if not found then raise exception using errcode = '42501', message = 'Active assigned handler is required'; end if;
  if lower(btrim(coalesce(actor_row.designation, ''))) not in ('social', 'performance') then
    raise exception using errcode = '42501', message = 'Only an assigned Social or Performance handler may change a work hold';
  end if;
  if work_row.assigned_team_member_id is distinct from p_actor_id then
    raise exception using errcode = '42501', message = 'Only the current assigned handler may change this work hold';
  end if;
  if p_action = 'hold' and work_row.is_on_hold then
    raise exception using errcode = '23514', message = 'Work is already on hold';
  end if;
  if p_action = 'release' and not work_row.is_on_hold then
    raise exception using errcode = '23514', message = 'Work is not on hold';
  end if;

  changed_at := clock_timestamp();
  perform pg_catalog.set_config('app.creator_actor_id', p_actor_id::text, true);
  if p_action = 'hold' then
    update public.creator_works set
      is_on_hold = true, hold_set_at = changed_at, hold_set_by = p_actor_id,
      hold_released_at = null, hold_released_by = null, updated_at = changed_at
    where id = p_creator_work_id returning * into work_row;
  else
    update public.creator_works set
      is_on_hold = false, hold_released_at = changed_at, hold_released_by = p_actor_id,
      updated_at = changed_at
    where id = p_creator_work_id returning * into work_row;
  end if;
  return pg_catalog.to_jsonb(work_row);
end;
$$;

revoke all on function public.transition_creator_work_hold(uuid, text, uuid) from public, anon, authenticated, service_role;
grant execute on function public.transition_creator_work_hold(uuid, text, uuid) to service_role;

commit;
