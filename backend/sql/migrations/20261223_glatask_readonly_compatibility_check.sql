-- Read-only GlaTask compatibility and consolidated-roster check.
-- Run in Supabase SQL Editor. This file contains SELECT statements only.

-- 1. Required columns and installed RPC signatures used by the current backend.
with expected_columns(table_name, column_name) as (values
  ('employee_users','id'), ('employee_users','employee_name'), ('employee_users','is_active'),
  ('employee_users','gla_task_role'), ('employee_users','gla_task_categories'),
  ('employee_users','gla_task_display_name'), ('employee_users','designation'),
  ('gla_task_manager_memberships','manager_id'), ('gla_task_manager_memberships','employee_id'),
  ('gla_task_manager_memberships','category'), ('gla_task_manager_memberships','team_key'),
  ('gla_task_manager_memberships','is_active'), ('gla_task_manager_memberships','can_assign_tasks'),
  ('gla_tasks','id'), ('gla_tasks','assigned_to'), ('gla_tasks','task_giver_id'),
  ('gla_tasks','category'), ('gla_tasks','assignment_membership_id'),
  ('gla_task_events','event_type')
)
select e.table_name, e.column_name, a.data_type, a.udt_name,
       a.column_name is not null as present
from expected_columns e
left join information_schema.columns a
  on a.table_schema='public' and a.table_name=e.table_name and a.column_name=e.column_name
order by e.table_name, e.column_name;

select expected.signature, to_regprocedure(expected.signature) is not null as installed
from (values
  ('public.gla_task_write(uuid,text,jsonb)'),
  ('public.gla_task_admin_config(uuid,text,jsonb)'),
  ('public.gla_task_mark_notifications_read(uuid,uuid[])'),
  ('public.gla_task_mark_tab_events_seen(uuid,text)'),
  ('public.gla_task_emit_due_reminders()')
) as expected(signature)
order by expected.signature;

-- 2. Counts expose missing assignment permissions without assuming a column exists.
select
  (select count(*) from public.gla_task_manager_memberships where is_active) as active_memberships,
  (select count(*) from public.gla_task_manager_memberships m
    where is_active and to_jsonb(m)->>'can_assign_tasks'='true') as active_assignments_enabled,
  (select count(*) from public.gla_task_manager_memberships m
    where is_active and nullif(to_jsonb(m)->>'can_assign_tasks','') is null) as active_permission_missing_or_null,
  (select count(*) from public.gla_tasks) as tasks,
  (select count(*) from public.gla_task_events where event_type like 'admin_config_%') as configuration_audit_events,
  (select count(*) from public.gla_task_events) as all_task_and_configuration_events;

-- 3. Full active mapping for review. IDs are authoritative; names are labels only.
select m.manager_id,
       coalesce(nullif(trim(manager.gla_task_display_name),''), manager.employee_name) as manager,
       m.employee_id,
       coalesce(nullif(trim(employee.gla_task_display_name),''), employee.employee_name) as employee,
       m.category,
       m.team_key,
       coalesce((to_jsonb(m)->>'can_assign_tasks')::boolean,false) as can_assign_tasks,
       manager.is_active as manager_active,
       manager.gla_task_role as manager_role,
       employee.is_active as employee_active,
       employee.gla_task_role as employee_role
from public.gla_task_manager_memberships m
left join public.employee_users manager on manager.id=m.manager_id
left join public.employee_users employee on employee.id=m.employee_id
where m.is_active
order by manager, m.category nulls last, m.team_key, employee, m.employee_id;
