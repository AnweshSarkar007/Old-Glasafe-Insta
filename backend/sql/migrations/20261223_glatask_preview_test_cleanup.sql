-- READ ONLY. By default every task is a candidate. Review ALL results before proceeding.
-- To keep real work put its task UUIDs in the array below AND in the apply file.
-- Example: array['uuid1','uuid2']::uuid[]. Save the file paths before applying.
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
    from public.gla_tasks t where t.id <> all(array[]::uuid[])
), snapshot as (
  select md5(coalesce(jsonb_agg(to_jsonb(c) order by c.id),'[]'::jsonb)::text) as cleanup_code,
         count(*) as task_count, coalesce(array_agg(c.id),'{}'::uuid[]) as task_ids
    from candidates c
)
select s.cleanup_code,s.task_count,c.id as task_id,c.task_name,c.created_at,c.status,
       giver.employee_name as giver,worker.employee_name as assignee,
       c.assignment_membership_id=any(array[
    'a57b6bce-7076-41fb-bc78-d4d7c3f356e7','ce97424c-8109-4650-befd-39db6ac6c9bc',
    'fa063b7c-9815-4575-8032-154d69100ac2','048422bd-7a34-4387-9492-3c5c16888384',
    'ec557086-2f18-4da8-b41f-b7e6bb5fe262','d0a82802-08f6-4ce7-be72-7fabc6abc09a',
    '182c6d1d-8116-4617-814a-8fc9fed9f59f'
  ]::uuid[]) as uses_archived_link,
       coalesce(jsonb_array_length(c.sessions),0) as sessions,
       coalesce(jsonb_array_length(c.submissions),0) as submissions,
       coalesce(jsonb_array_length(c.notifications),0) as notifications,
       coalesce(jsonb_array_length(c.events),0) as task_events,
       c.files as attachment_paths
from snapshot s left join candidates c on true
left join public.employee_users giver on giver.id=c.task_giver_id
left join public.employee_users worker on worker.id=c.assigned_to
order by c.created_at,c.id;
