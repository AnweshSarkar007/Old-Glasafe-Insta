-- Preserve the old work-create RPC signatures while redirecting callers to the
-- normalized write path. These aliases must never create influencer rows.
begin;

create or replace function public.create_creator_work(
  p_creator_profile_id uuid,
  p_title text,
  p_brief text default null,
  p_created_by uuid default null
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select public.create_creator_work_native(
    p_creator_profile_id,
    p_title,
    p_brief,
    p_created_by
  );
$$;

create or replace function public.assign_creator_to_work(
  p_creator_work_id uuid,
  p_creator_profile_id uuid,
  p_creator_account_id uuid,
  p_creator_team text,
  p_assigned_by uuid default null
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select public.assign_creator_to_work_native(
    p_creator_work_id,
    p_creator_profile_id,
    p_creator_account_id,
    p_creator_team,
    p_assigned_by
  );
$$;

comment on function public.create_creator_work(uuid, text, text, uuid) is
  'Compatibility signature; delegates to normalized creator work creation.';
comment on function public.assign_creator_to_work(uuid, uuid, uuid, text, uuid) is
  'Compatibility signature; delegates to normalized creator work assignment.';

commit;
