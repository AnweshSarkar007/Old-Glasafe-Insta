-- One-time, audited cleanup for role values created by the old EMPLOYEE default.
-- Apply only after gla_task_admin_config_rpc.sql. This does not grant Employee
-- access: an Admin must grant each employee role explicitly with a reason.
begin;

do $$
declare
  v_user record;
begin
  for v_user in
    select id from public.employee_users
    where is_active
      and lower(trim(coalesce(designation,''))) in ('tech','technology')
      and gla_task_role is distinct from 'ADMIN'
  loop
    perform public.gla_task_admin_config(
      '7c78167a-0f1d-493a-abdc-d103eacfbb2d',
      'set_user_role',
      jsonb_build_object(
        'user_id',v_user.id,
        'gla_task_role','ADMIN',
        'gla_task_categories','[]'::jsonb,
        'reason','Grant the required GlaTask Admin role to a Tech-designated account'
      )
    );
  end loop;

  for v_user in
    select id from public.employee_users
    where is_active
      and gla_task_role='EMPLOYEE'
      and lower(trim(coalesce(designation,''))) not in ('tech','technology')
  loop
    perform public.gla_task_admin_config(
      '7c78167a-0f1d-493a-abdc-d103eacfbb2d',
      'revoke_user_role',
      jsonb_build_object(
        'user_id',v_user.id,
        'reason','Remove the legacy default Employee role; Admin must explicitly grant GlaTask access'
      )
    );
  end loop;
end;
$$;

commit;
