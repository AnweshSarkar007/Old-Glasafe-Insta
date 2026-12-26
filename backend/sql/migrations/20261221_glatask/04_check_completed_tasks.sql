-- Read-only preflight and postflight for 03_completed_tasks.sql.
with task_stats as (
  select count(*) as task_count,
    count(*) filter (where to_jsonb(t) ? 'task_number') as numbered_count,
    count(*) filter (where to_jsonb(t) ? 'task_number' and coalesce(to_jsonb(t)->>'task_number','') !~ '^[1-9][0-9]*$') as invalid_count,
    count(distinct to_jsonb(t)->>'task_number') as distinct_count,
    max((to_jsonb(t)->>'task_number')::bigint) filter (where coalesce(to_jsonb(t)->>'task_number','') ~ '^[0-9]+$') as max_number
  from public.gla_tasks t
), attribute as (
  select a.attnum,a.attnotnull,a.atttypid,pg_get_expr(d.adbin,d.adrelid) as default_expr
  from pg_attribute a left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum
  where a.attrelid='public.gla_tasks'::regclass and a.attname='task_number' and a.attnum>0 and not a.attisdropped
), seq as (
  select last_value from pg_sequences where schemaname='public' and sequencename='gla_tasks_task_number_seq'
), results as (
  select case when not exists(select from attribute) then 'UPDATE'
    when s.invalid_count=0 and s.task_count=s.numbered_count and s.numbered_count=s.distinct_count then 'OK' else 'STOP' end as status,
    'Task numbers' as item,
    format('tasks=%s numbered=%s invalid=%s distinct=%s max=%s',s.task_count,s.numbered_count,s.invalid_count,s.distinct_count,coalesce(s.max_number::text,'none')) as detail
  from task_stats s
  union all
  select case when a.attnum is null then 'UPDATE'
    when exists(select from pg_index i where i.indrelid='public.gla_tasks'::regclass and i.indisunique and i.indisvalid and i.indnkeyatts=1 and i.indkey[0]=a.attnum) then 'OK' else 'STOP' end,
    'Unique task number','Unique index or constraint required' from (select attnum from attribute) a right join (select 1) seed on true
  union all
  select case when a.attnum is null then 'UPDATE' when a.attnotnull then 'OK' else 'STOP' end,
    'Task number required','task_number must be NOT NULL' from (select * from attribute) a right join (select 1) seed on true
  union all
  select case when a.attnum is null then 'UPDATE'
    when a.atttypid='bigint'::regtype and exists(select from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname='gla_tasks_task_number_seq' and c.relkind='S')
      and exists(select from pg_trigger where tgrelid='public.gla_tasks'::regclass and tgname='gla_tasks_task_number_immutable' and not tgisinternal)
      then 'OK' else 'STOP' end,
    'Task number generator','BIGINT task_number must be assigned by its sequence-backed trigger' from (select * from attribute) a right join (select 1) seed on true
  union all
  select case when a.attnum is null then 'UPDATE' when exists(select from pg_trigger where tgrelid='public.gla_tasks'::regclass and tgname='gla_tasks_task_number_immutable' and not tgisinternal) then 'OK' else 'STOP' end,
    'Task number immutable','Insert and update trigger required' from (select attnum from attribute) a right join (select 1) seed on true
  union all
  select case when a.attnum is null then 'UPDATE'
    when not exists(select from public.gla_tasks t where not exists(select from public.gla_task_events e where e.task_id=t.id and e.event_type='task_number_assigned'))
      and exists(select from pg_trigger where tgrelid='public.gla_tasks'::regclass and tgname='gla_tasks_task_number_audit' and not tgisinternal) then 'OK' else 'STOP' end,
    'Task number audit history','Every task has one immutable assignment event' from (select attnum from attribute) a right join (select 1) seed on true
  union all
  select case when a.attnum is null then 'UPDATE' when exists(select from pg_trigger where tgrelid='public.gla_task_events'::regclass and tgname='gla_task_number_event_immutable' and not tgisinternal) then 'OK' else 'STOP' end,
    'Task number audit immutability','Audit events cannot be changed or deleted' from (select attnum from attribute) a right join (select 1) seed on true
  union all
  select case when a.attnum is null then 'UPDATE'
    when exists(select from pg_index i where i.indrelid='public.gla_task_events'::regclass and i.indisunique and i.indisvalid and pg_get_expr(i.indpred,i.indrelid) like '%task_number_assigned%') then 'OK' else 'STOP' end,
    'Single task number audit event','One assignment event per task' from (select attnum from attribute) a right join (select 1) seed on true
  union all
  select case when a.attnum is null then 'UPDATE' when seq.last_value >= coalesce(s.max_number,0) then 'OK' else 'STOP' end,
    'Sequence position',format('sequence=%s max_task_number=%s',coalesce(seq.last_value,0),coalesce(s.max_number,0))
  from (select attnum from attribute) a right join (select 1) seed on true cross join task_stats s cross join (select coalesce(max(last_value),0) as last_value from seq) seq
  union all
  select case when exists(select from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='gla_task_completed_list' and pg_get_function_identity_arguments(p.oid)='p_actor_id uuid, p_page integer, p_query text, p_category text, p_team text, p_person uuid, p_from date, p_to date'
      and has_function_privilege('service_role',p.oid,'EXECUTE') and not has_function_privilege('authenticated',p.oid,'EXECUTE'))
    then 'OK' else 'UPDATE' end,
    'Completed Tasks database listing','Authenticated server RPC required; executable by service_role only'
  union all
  select case when exists(select from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where n.nspname='public' and p.proname='gla_task_completed_list'
        and pg_get_function_identity_arguments(p.oid)='p_actor_id uuid, p_page integer, p_query text, p_category text, p_team text, p_person uuid, p_from date, p_to date'
        and pg_get_functiondef(p.oid) like '%assignment_membership_id%'
        and pg_get_functiondef(p.oid) like '%p_team is null or b.team_key=p_team%'
        and pg_get_functiondef(p.oid) like '%influencer_ugc%') then 'OK' else 'UPDATE' end,
    'Completed Tasks team filter','Six named team keys narrow tasks through their saved assignment membership'
  union all
  select case when count(*)=0 then 'OK' else 'REVIEW' end,'Completed tasks without successful submission timestamp',count(*)::text
  from public.gla_tasks t where t.status='completed' and not exists(
    select from public.gla_task_submissions s where s.task_id=t.id and
      (s.decision='approved' or (t.task_giver_id=t.assigned_to and s.decision is null))
  )
)
select status,item,detail from results
order by case status when 'STOP' then 1 when 'UPDATE' then 2 when 'REVIEW' then 3 else 4 end,item;
