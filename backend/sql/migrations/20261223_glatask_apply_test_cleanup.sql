-- DESTRUCTIVE manual cleanup. Take a backup. Pause task writes and run the full file as owner.
-- Use only after reviewing ALL preview rows as test data. Store the exported attachment paths.
-- Same keep_ids as preview. After commit remove only reviewed proof files from gla-task-attachments.
do $cleanup$
declare
  reviewed constant text := ''; -- paste cleanup_code between quotes
  keep_ids constant uuid[] := array[]::uuid[];
  archived constant uuid[] := array[
    'a57b6bce-7076-41fb-bc78-d4d7c3f356e7','ce97424c-8109-4650-befd-39db6ac6c9bc',
    'fa063b7c-9815-4575-8032-154d69100ac2','048422bd-7a34-4387-9492-3c5c16888384',
    'ec557086-2f18-4da8-b41f-b7e6bb5fe262','d0a82802-08f6-4ce7-be72-7fabc6abc09a',
    '182c6d1d-8116-4617-814a-8fc9fed9f59f'
  ]::uuid[];
  actual text;
  selected_ids uuid[];
  roster jsonb;
  audit_count bigint;
  trigger_state text;
  affected bigint;
begin
  if reviewed='' then raise exception 'Review every candidate and fill in cleanup_code'; end if;
  perform set_config('lock_timeout','5s',true);
  lock table public.gla_tasks,public.gla_task_manager_memberships,public.gla_task_submissions,
    public.gla_task_time_sessions,public.gla_task_notifications,public.gla_task_events in access exclusive mode;
  if exists (select 1 from unnest(keep_ids) as k(id)
             where not exists(select 1 from public.gla_tasks t where t.id=k.id)) then
    raise exception 'Unknown task in keep_ids';
  end if;
with candidates as (
  select t.id, t.task_name, t.created_at, t.status, t.assigned_to, t.task_giver_id,
         t.assignment_membership_id, md5(to_jsonb(t)::text) as task_stamp,
         (select jsonb_agg(md5(to_jsonb(s)::text) order by s.id)
            from public.gla_task_submissions s where s.task_id=t.id) as submissions,
         (select jsonb_agg(md5(to_jsonb(w)::text) order by w.id)
            from public.gla_task_time_sessions w where w.task_id=t.id) as sessions,
         (select jsonb_agg(md5(to_jsonb(e)::text) order by e.id)
            from public.gla_task_events e where e.task_id=t.id) as events,
         (select jsonb_agg(md5(to_jsonb(n)::text) order by n.id)
            from public.gla_task_notifications n where n.task_id=t.id) as notifications,
         (select array_agg(distinct s.attachment_path order by s.attachment_path)
            from public.gla_task_submissions s where s.task_id=t.id and s.attachment_path is not null) as files
    from public.gla_tasks t where t.id <> all(keep_ids)
), snapshot as (
  select md5(coalesce(jsonb_agg(to_jsonb(c) order by c.id),'[]'::jsonb)::text) as cleanup_code,
         count(*) as task_count, coalesce(array_agg(c.id),'{}'::uuid[]) as task_ids
    from candidates c
)
  select cleanup_code,task_ids into actual,selected_ids from snapshot;
  if reviewed is distinct from actual then raise exception 'Preview changed. Review a fresh export'; end if;
  if (select count(*) from public.gla_task_manager_memberships a
      where a.id=any(archived) and not a.is_active and not a.can_assign_tasks
        and a.team_key='assign_allowlist' and exists (
          select 1 from public.gla_task_events e join public.gla_task_manager_memberships r on r.id=e.subject_id
          where e.task_id is null and e.subject_type='membership' and e.event_type='admin_config_membership_merged'
            and e.details->>'archived'='true' and e.details->'allowlist_before'->>'id'=a.id::text
            and r.is_active and r.can_assign_tasks and r.team_key<>'assign_allowlist'
            and (r.manager_id,r.employee_id,r.category)=(a.manager_id,a.employee_id,a.category)))<>7 then
    raise exception 'Expected the seven archived pairs from the reviewed merge';
  end if;
  if exists (select 1 from public.gla_tasks where assignment_membership_id=any(archived)
             and id<>all(selected_ids)) then raise exception 'A retained task still uses an archived membership'; end if;
  if exists (select 1 from public.gla_task_submissions s join public.gla_task_submissions k
          on k.attachment_path=s.attachment_path where s.task_id=any(selected_ids) and k.task_id<>all(selected_ids))
    then raise exception 'An attachment is shared with retained work'; end if;
  select jsonb_agg(to_jsonb(m) order by id) into roster from public.gla_task_manager_memberships m where is_active;
  if jsonb_array_length(roster) is distinct from 57 then raise exception 'Expected 57 active memberships'; end if;
  select count(*) into audit_count from public.gla_task_events where task_id is null;
  select tgenabled::text into trigger_state from pg_catalog.pg_trigger
    where tgrelid='public.gla_task_events'::regclass and tgname='gla_task_number_event_immutable';
  if trigger_state is not null and trigger_state<>'O' then raise exception 'Unexpected task number trigger state'; end if;
  -- Only the reviewed test tasks lose their task-number events. Keep the numbering sequence.
  if trigger_state='O' then
    alter table public.gla_task_events disable trigger gla_task_number_event_immutable;
  end if;
  delete from public.gla_task_events where task_id=any(selected_ids);
  if trigger_state='O' then
    alter table public.gla_task_events enable trigger gla_task_number_event_immutable;
  end if;
  delete from public.gla_task_notifications where task_id=any(selected_ids);
  delete from public.gla_task_time_sessions where task_id=any(selected_ids);
  delete from public.gla_task_submissions where task_id=any(selected_ids);
  delete from public.gla_tasks where id=any(selected_ids);
  get diagnostics affected=row_count;
  if affected<>cardinality(selected_ids) then raise exception 'Unexpected task count'; end if;
  delete from public.gla_task_manager_memberships where id=any(archived) and not is_active;
  get diagnostics affected=row_count;
  if affected<>7 or (select count(*) from public.gla_task_events where task_id is null)<>audit_count
    or roster is distinct from (select jsonb_agg(to_jsonb(m) order by id) from public.gla_task_manager_memberships m where is_active)
    or exists(select 1 from public.gla_tasks where id<>all(keep_ids))
    then raise exception 'Cleanup checks failed. All changes rolled back'; end if;
end;
$cleanup$;

select (select count(*) from public.gla_tasks) as remaining_tasks,
       (select count(*) from public.gla_task_manager_memberships where is_active) as active_memberships,
       (select count(*) from public.gla_task_manager_memberships where is_active and can_assign_tasks) as enabled,
       (select count(*) from public.gla_task_manager_memberships where id=any(array[
    'a57b6bce-7076-41fb-bc78-d4d7c3f356e7','ce97424c-8109-4650-befd-39db6ac6c9bc',
    'fa063b7c-9815-4575-8032-154d69100ac2','048422bd-7a34-4387-9492-3c5c16888384',
    'ec557086-2f18-4da8-b41f-b7e6bb5fe262','d0a82802-08f6-4ce7-be72-7fabc6abc09a',
    '182c6d1d-8116-4617-814a-8fc9fed9f59f'
  ]::uuid[])) as remaining_merge_archives,
       (select count(*) from public.gla_task_events where task_id is null) as retained_configuration_events;
