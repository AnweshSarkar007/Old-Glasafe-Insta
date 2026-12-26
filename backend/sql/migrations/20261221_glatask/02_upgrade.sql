-- GlaTask 2026-12-21. Existing installation WITH can_assign_tasks only.
-- Run 01_check.sql first, save a current backup, then run this entire file once.
-- Frozen release of gla_task_write_rpc.sql + gla_task_admin_config_rpc.sql
-- adapted for the deployed allowlist. Do not layer generic RPC files over it.
-- No seeds, role grants to employees, task status fixes or timer resets.
begin;
set local lock_timeout = '5s';
set local search_path = pg_catalog, public, pg_temp;
set local check_function_bodies = on;

do $prerequisites$
declare
  problems text;
begin
  with expected(rel,fields) as (values
  ('employee_users', 'id:uuid employee_name:text email:text designation:text is_active:boolean gla_task_role:text gla_task_categories:text[] gla_task_display_name:text'),
  ('gla_task_manager_memberships', 'id:uuid manager_id:uuid employee_id:uuid team_key:text source_division:text source_team:text category:text is_active:boolean source_sheet:text source_row:integer created_at:timestamptz updated_at:timestamptz can_assign_tasks:boolean'),
  ('gla_tasks', 'id:uuid created_at:timestamptz updated_at:timestamptz task_giver_id:uuid assigned_to:uuid approver_id:uuid assignment_membership_id:uuid category:text task_name:text task_link:text submission_deadline:timestamptz original_deadline_at:timestamptz time_needed_minutes:integer original_time_needed_minutes:integer status:text submitted_at:timestamptz completed_at:timestamptz cancelled_at:timestamptz version:integer legacy_review_required:boolean creation_request_id:uuid'),
  ('gla_task_time_sessions', 'id:uuid task_id:uuid worker_id:uuid started_at:timestamptz ended_at:timestamptz correction_reason:text corrected_by:uuid created_at:timestamptz'),
  ('gla_task_submissions', 'id:uuid task_id:uuid version:integer execution_link:text proof_text:text proof_links:jsonb attachment_path:text attachment_name:text attachment_content_type:text attachment_size:bigint deadline_at_submission:timestamptz request_id:uuid submitted_by:uuid submitted_at:timestamptz decision:text reviewed_by:uuid reviewed_at:timestamptz feedback:text created_at:timestamptz'),
  ('gla_task_events', 'id:uuid task_id:uuid subject_type:text subject_id:uuid actor_id:uuid event_type:text reason:text details:jsonb created_at:timestamptz'),
  ('gla_task_notifications', 'id:uuid recipient_id:uuid task_id:uuid notification_type:text details:jsonb dedupe_key:text created_at:timestamptz read_at:timestamptz tab_seen_at:timestamptz')
), columns_needed as (
  select rel,split_part(f,':',1) as col,split_part(f,':',2) as typ
  from expected cross join lateral unnest(string_to_array(fields,' ')) x(f)
), incompatible as (
  select rel||'.'||col||' (expected '||typ||')' as problem, col, a.attnum is null as missing
  from columns_needed
  left join pg_attribute a on a.attrelid=to_regclass('public.'||rel)
    and a.attname=col and a.attnum>0 and not a.attisdropped
  where a.attnum is null or not (a.atttypid=typ::regtype
    or (typ='text' and a.atttypid='varchar'::regtype))
),
required_indexes(rel,keys,partial_open) as (values
  ('gla_tasks','task_giver_id,creation_request_id',false),
  ('gla_task_manager_memberships','manager_id,employee_id,team_key',false),
  ('gla_task_time_sessions','worker_id',true),
  ('gla_task_notifications','dedupe_key',false),
  ('gla_task_submissions','task_id,version',false),
  ('gla_task_submissions','task_id,request_id',false)
), missing_indexes as (
  select rel||' ('||keys||')'||case when partial_open then ' where ended_at is null' else '' end as problem
  from required_indexes r
  where not exists (
    select from pg_index i where i.indrelid=to_regclass('public.'||r.rel)
      and i.indisunique and i.indisvalid and i.indimmediate and i.indexprs is null
      and (case when r.partial_open then lower(regexp_replace(pg_get_expr(i.indpred,i.indrelid),'[()[:space:]]','','g'))='ended_atisnull'
                else i.indpred is null end)
      and i.indnkeyatts=cardinality(string_to_array(r.keys,','))
      and (select array_agg(a.attname::text) from unnest(i.indkey) with ordinality k(num,pos)
           join pg_attribute a on a.attrelid=i.indrelid and a.attnum=k.num
           where k.pos<=i.indnkeyatts) @> string_to_array(r.keys,',')
  )
)
  select string_agg(problem,', ' order by problem) into problems from (
    select problem from incompatible where not (missing and col in ('proof_text','proof_links','attachment_path','attachment_name','attachment_content_type','attachment_size','deadline_at_submission','tab_seen_at'))
    union all select 'missing unique index: '||problem from missing_indexes
  ) issues;
  if problems is not null then
    raise exception 'Unexpected GlaTask schema. Resolve before upgrading: %', problems;
  end if;
  if exists (select from pg_attribute where attrelid='public.gla_tasks'::regclass
    and attname in ('task_link','approver_id') and attnotnull) then
    raise exception 'Review NOT NULL on gla_tasks.task_link or approver_id before upgrading';
  end if;
  if exists (select from pg_constraint where conrelid='public.gla_task_submissions'::regclass
    and contype='c' and pg_get_constraintdef(oid) ~* 'execution_link[ )]+IS NOT NULL') then
    raise exception 'Review the legacy execution_link CHECK before enabling text/file proof';
  end if;
  if exists (select from pg_constraint c where conrelid='public.gla_task_notifications'::regclass
    and contype='c' and pg_get_constraintdef(c.oid) like '%notification_type%'
    and exists (select from unnest(array['assignment','submission','rework','approval','approval_delegation','reassignment','planning_change','cancellation','comment','deadline_soon','overdue']) n(kind)
      where strpos(pg_get_constraintdef(c.oid),quote_literal(n.kind))=0)) then
    raise exception 'Review the legacy notification_type CHECK: it may block new notifications';
  end if;
end;
$prerequisites$;

-- The new revoke action stores NULL. Remove the legacy default without changing any account.
alter table public.employee_users alter column gla_task_role drop default,
  alter column gla_task_role drop not null;
alter table public.gla_task_submissions add column if not exists deadline_at_submission timestamptz;
alter table public.gla_task_notifications add column if not exists tab_seen_at timestamptz;
alter table public.gla_task_submissions alter column execution_link drop not null;
alter table public.gla_task_submissions add column if not exists proof_text text;
alter table public.gla_task_submissions add column if not exists proof_links jsonb not null default '[]'::jsonb;
alter table public.gla_task_submissions add column if not exists attachment_path text;
alter table public.gla_task_submissions add column if not exists attachment_name text;
alter table public.gla_task_submissions add column if not exists attachment_content_type text;
alter table public.gla_task_submissions add column if not exists attachment_size bigint;

-- Preserve old proof in task history: JavaScript treats [] as truthy. Never
-- fabricate an old deadline or overwrite any text, attachment or populated list.
update public.gla_task_submissions
set proof_links=jsonb_build_array(execution_link)
where nullif(btrim(execution_link),'') is not null
  and (proof_links is null or proof_links='[]'::jsonb)
  and proof_text is null and attachment_path is null;

-- The giver is the reviewer for existing assigned work as well as new work.
-- Self-assigned tasks retain the no-reviewer self-completion workflow.
with before_state as (
  select id,task_giver_id,assigned_to,approver_id as previous_approver_id,
    case when task_giver_id=assigned_to then null else task_giver_id end as desired_approver_id
  from public.gla_tasks
), changed as (
  update public.gla_tasks t
  set approver_id=b.desired_approver_id,
      updated_at=clock_timestamp(),version=version+1
  from before_state b
  where t.id=b.id and t.approver_id is distinct from b.desired_approver_id
  returning t.id,t.task_giver_id,t.approver_id
)
insert into public.gla_task_events(task_id,actor_id,event_type,details)
select c.id,c.task_giver_id,'reviewer_migration',jsonb_build_object(
  'before_approver_id',b.previous_approver_id,'after_approver_id',c.approver_id,'policy','task_giver_review')
from changed c join before_state b on b.id=c.id;

create or replace function public.gla_task_write(p_actor_id uuid, p_action text, p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_actor public.employee_users%rowtype;
  v_task public.gla_tasks%rowtype;
  v_target public.employee_users%rowtype;
  v_approver public.employee_users%rowtype;
  v_admin_id uuid;
  v_task_id uuid;
  v_assignee_id uuid;
  v_category text;
  v_approver_id uuid;
  v_membership_id uuid;
  v_request_id uuid;
  v_submission_version integer;
  v_created boolean := false;
  v_link text;
  v_proof_text text;
  v_proof_links jsonb;
  v_attachment_path text;
  v_attachment_name text;
  v_attachment_type text;
  v_attachment_size bigint;
  v_reason text;
  v_feedback text;
  v_old jsonb;
  v_new jsonb;
  v_submission public.gla_task_submissions%rowtype;
  v_session public.gla_task_time_sessions%rowtype;
  v_corrected_end timestamptz;
  v_recipient record;
  v_recipient_roles text[];
  v_message text;
  v_can_open boolean;
  v_now timestamptz := clock_timestamp();
begin
  if p_actor_id is null or p_action is null or p_payload is null then
    raise exception using errcode='22023', message='Invalid task operation';
  end if;
  if p_action in ('pause','resume') then
    raise exception using errcode='42501', message='Pausing and resuming work are disabled. Submit the task to stop its work session.';
  end if;
  select * into v_actor from public.employee_users where id=p_actor_id and is_active=true for share;
  if not found then raise exception using errcode='42501', message='Active account required'; end if;
  if v_actor.gla_task_role is null or v_actor.gla_task_role not in ('EMPLOYEE','MANAGER','ADMIN') then
    raise exception using errcode='42501', message='GlaTask role required';
  end if;
  if lower(trim(coalesce(v_actor.designation,''))) in ('tech','technology') and v_actor.gla_task_role<>'ADMIN' then
    raise exception using errcode='42501', message='Tech-designated accounts must have the GlaTask Admin role';
  end if;
  v_reason := nullif(trim(p_payload->>'reason'),'');
  v_task_id := nullif(p_payload->>'task_id','')::uuid;

  if p_action='create' then
    v_request_id := nullif(p_payload->>'creation_request_id','')::uuid;
    if v_request_id is null then raise exception using errcode='22023', message='A task request ID is required'; end if;
    perform pg_advisory_xact_lock(hashtextextended(p_actor_id::text||':'||v_request_id::text,0));
    select * into v_task from public.gla_tasks where task_giver_id=p_actor_id and creation_request_id=v_request_id;
    if found then return to_jsonb(v_task); end if;
    v_assignee_id := nullif(p_payload->>'assigned_to','')::uuid;
    v_category := p_payload->>'category';
    if coalesce(v_category,'') not in ('E-Commerce','Performance','Socials','Operations','Technology') then
      raise exception using errcode='22023', message='Choose a valid task category';
    end if;
    if length(trim(coalesce(p_payload->>'task_name',''))) not between 1 and 50 then
      raise exception using errcode='22023', message='Task name must contain 1 to 50 characters';
    end if;
    if coalesce((p_payload->>'time_needed_minutes')::integer,0) not between 1 and 7200 then
      raise exception using errcode='22023', message='Time needed must be between 1 and 7,200 minutes';
    end if;
    perform pg_advisory_xact_lock(hashtextextended(v_assignee_id::text||':'||trim(p_payload->>'task_name'),0));
    if exists(select 1 from public.gla_tasks where assigned_to=v_assignee_id and task_name=trim(p_payload->>'task_name')) then
      raise exception using errcode='23505', message='This exact task name already exists for that employee. Choose a different task name.';
    end if;
    if nullif(p_payload->>'submission_deadline','') is null then
      raise exception using errcode='22023', message='Submission deadline is required';
    end if;
    if (p_payload->>'submission_deadline')::timestamptz<=v_now then raise exception using errcode='22023', message='Submission deadline must be in the future'; end if;
    select * into v_target from public.employee_users where id=v_assignee_id and is_active=true and gla_task_role in ('EMPLOYEE','MANAGER','ADMIN');
    if not found then raise exception using errcode='22023', message='Choose an active employee with GlaTask access'; end if;
    -- Anshul is authorized to assign across all categories and recipients.
    -- Other Admins retain the explicit outgoing assignment allowlist.
    if v_actor.gla_task_role='ADMIN' and p_actor_id<>'7c78167a-0f1d-493a-abdc-d103eacfbb2d' and v_assignee_id<>p_actor_id then
      select m.id into v_membership_id from public.gla_task_manager_memberships m
      where m.manager_id=p_actor_id and m.employee_id=v_assignee_id
        and m.is_active and m.can_assign_tasks is true
      order by m.team_key,m.id limit 1 for share;
      if not found then raise exception using errcode='42501', message='This employee is not on the Admin assignment allowlist'; end if;
    elsif v_actor.gla_task_role<>'ADMIN' and v_assignee_id<>p_actor_id then
      if v_actor.gla_task_role<>'MANAGER' or (v_category=any(v_actor.gla_task_categories)) is not true then
        raise exception using errcode='42501', message='Only an authorised category manager can assign to this employee';
      end if;
      select m.id into v_membership_id from public.gla_task_manager_memberships m
      where m.manager_id=p_actor_id and m.employee_id=v_assignee_id and m.category=v_category
        and m.is_active and m.can_assign_tasks is true
      order by m.team_key,m.id limit 1 for share;
      if not found then raise exception using errcode='42501', message='No active assignment permission for this employee and category'; end if;
    elsif v_actor.gla_task_role<>'ADMIN' and v_assignee_id=p_actor_id then
      if v_actor.gla_task_role='MANAGER' then
        if not (v_category=any(coalesce(v_actor.gla_task_categories,'{}')) or exists (
          select 1 from public.gla_task_manager_memberships m where m.employee_id=p_actor_id and m.category=v_category and m.is_active and m.team_key<>'assign_allowlist'
        )) then raise exception using errcode='42501', message='You cannot assign a task in this category'; end if;
      else
        select m.id into v_membership_id from public.gla_task_manager_memberships m where m.employee_id=p_actor_id and m.category=v_category and m.is_active and m.team_key<>'assign_allowlist' order by m.manager_id,m.team_key,m.id limit 1;
        if v_membership_id is null then raise exception using errcode='42501', message='You cannot assign a task in this category'; end if;
      end if;
    end if;
    if v_actor.gla_task_role<>'ADMIN' then
      if v_actor.gla_task_role='MANAGER' and v_assignee_id<>p_actor_id then
        v_approver_id := p_actor_id;
      elsif v_actor.gla_task_role='MANAGER' then
        v_approver_id := null;
      else
      if v_assignee_id<>p_actor_id then
        raise exception using errcode='42501', message='Employees can only assign tasks to themselves';
      end if;
      v_approver_id := null;
      end if;
    end if;
    v_approver_id := case when v_assignee_id=p_actor_id then null else p_actor_id end;
    v_link := nullif(trim(p_payload->>'task_link'),'');
    if v_link is not null and (length(v_link)>2048 or v_link !~* '^https?://[^/@?#[:space:]]+([/?#][^[:space:]]*)?$') then raise exception using errcode='22023', message='Task link must be an HTTP or HTTPS URL'; end if;
    insert into public.gla_tasks(task_giver_id,assigned_to,approver_id,assignment_membership_id,category,task_name,task_link,submission_deadline,original_deadline_at,time_needed_minutes,original_time_needed_minutes,status,creation_request_id)
    values(p_actor_id,v_assignee_id,v_approver_id,v_membership_id,v_category,trim(p_payload->>'task_name'),v_link,(p_payload->>'submission_deadline')::timestamptz,(p_payload->>'submission_deadline')::timestamptz,(p_payload->>'time_needed_minutes')::integer,(p_payload->>'time_needed_minutes')::integer,'not_started',v_request_id)
    on conflict(task_giver_id,creation_request_id) do nothing returning * into v_task;
    v_created := found;
    if not v_created then select * into v_task from public.gla_tasks where task_giver_id=p_actor_id and creation_request_id=v_request_id; end if;
    if v_created then
      insert into public.gla_task_events(task_id,actor_id,event_type,reason,details) values(v_task.id,p_actor_id,'created',v_reason,jsonb_build_object('assigned_to',v_assignee_id,'approver_id',v_approver_id,'category',v_category));
      if v_assignee_id<>p_actor_id then perform public.gla_task_notify(v_assignee_id,v_task.id,'assignment','assignment:'||v_task.id::text||':'||v_task.version::text||':'||v_assignee_id::text,jsonb_build_object('message','A task has been assigned to you.','task_name',v_task.task_name,'actor_id',p_actor_id,'assigned_to',v_assignee_id,'recipient_roles',jsonb_build_array('assignee'),'can_open',true)); end if;
      if v_actor.gla_task_role='EMPLOYEE' and v_assignee_id=p_actor_id and v_membership_id is not null then
        select manager_id into v_admin_id from public.gla_task_manager_memberships where id=v_membership_id;
        if v_admin_id is not null and v_admin_id<>p_actor_id then perform public.gla_task_notify(v_admin_id,v_task.id,'assignment','self_assignment:'||v_task.id::text||':created:'||v_admin_id::text,jsonb_build_object('message','An employee assigned themselves a task in your category.','task_name',v_task.task_name,'actor_id',p_actor_id,'assigned_to',v_assignee_id,'recipient_roles',jsonb_build_array('category_manager'),'can_open',true)); end if;
      end if;
    end if;
    return to_jsonb(v_task);
  end if;

  if v_task_id is null then raise exception using errcode='22023', message='Task ID is required'; end if;
  select * into v_task from public.gla_tasks where id=v_task_id for update;
  if not found then raise exception using errcode='P0002', message='Task not found'; end if;
  if p_action='submit' and nullif(p_payload->>'request_id','') is not null then
    select * into v_submission from public.gla_task_submissions where task_id=v_task_id and request_id=(p_payload->>'request_id')::uuid;
    if found then
      if v_submission.submitted_by<>p_actor_id then raise exception using errcode='42501', message='Submission retry does not belong to this account'; end if;
      return jsonb_build_object('task',to_jsonb(v_task),'submission',to_jsonb(v_submission));
    end if;
  end if;
  if v_task.status in ('completed','cancelled') then
    raise exception using errcode='22023', message='Completed and cancelled tasks are read-only. Create a new task for further work.';
  end if;
  if p_action='start' and p_actor_id=v_task.assigned_to then
    select * into v_session from public.gla_task_time_sessions where worker_id=p_actor_id and ended_at is null;
    if found and v_session.task_id=v_task_id then return to_jsonb(v_task); end if;
  end if;
  if v_task.legacy_review_required and v_actor.gla_task_role<>'ADMIN' then raise exception using errcode='42501', message='This legacy task needs admin review before work can continue'; end if;
  if nullif(p_payload->>'version','') is null then raise exception using errcode='22023', message='Task version is required'; end if;
  if (p_payload->>'version')::integer<>v_task.version then
    raise exception using errcode='40001', message='Task changed elsewhere; reload and try again';
  end if;

  if p_action='stop_for_submission' then
    if p_actor_id is distinct from v_task.assigned_to or v_task.status<>'in_progress' then raise exception using errcode='42501', message='Only the assignee can stop active work for submission'; end if;
    update public.gla_task_time_sessions set ended_at=v_now where task_id=v_task_id and worker_id=p_actor_id and ended_at is null returning * into v_session;
    if found then
      update public.gla_tasks set updated_at=v_now,version=version+1 where id=v_task_id returning * into v_task;
      insert into public.gla_task_events(task_id,actor_id,event_type,details) values(v_task_id,p_actor_id,'submission_prepared',jsonb_build_object('session_id',v_session.id,'started_at',v_session.started_at,'ended_at',v_session.ended_at));
    elsif not exists(select from public.gla_task_time_sessions where task_id=v_task_id and worker_id=p_actor_id) then
      raise exception using errcode='22023', message='Start the task before submitting';
    end if;
  elsif p_action='start' then
    if p_actor_id<>v_task.assigned_to then raise exception using errcode='42501', message='Only the current assignee can work on this task'; end if;
    if v_task.status not in ('not_started','needs_changes','in_progress') then raise exception using errcode='22023', message='This task cannot be started in its current state'; end if;
    select * into v_session from public.gla_task_time_sessions where worker_id=p_actor_id and ended_at is null for update;
    if found then
      if v_session.task_id=v_task_id then return to_jsonb(v_task); end if;
      raise exception using errcode='23505', message='Submit your currently running task first';
    end if;
    insert into public.gla_task_time_sessions(task_id,worker_id,started_at) values(v_task_id,p_actor_id,v_now);
    update public.gla_tasks set status='in_progress',updated_at=v_now,version=version+1 where id=v_task_id returning * into v_task;
    insert into public.gla_task_events(task_id,actor_id,event_type) values(v_task_id,p_actor_id,'work_started');
  elsif p_action='submit' then
    v_request_id := nullif(p_payload->>'request_id','')::uuid;
    if v_request_id is null then raise exception using errcode='22023', message='Submission request ID is required'; end if;
    select * into v_submission from public.gla_task_submissions where task_id=v_task_id and request_id=v_request_id;
    if found then return jsonb_build_object('task',to_jsonb(v_task),'submission',to_jsonb(v_submission)); end if;
    if p_actor_id<>v_task.assigned_to or v_task.status<>'in_progress' then raise exception using errcode='42501', message='Only the assignee can submit active work'; end if;
    if coalesce(jsonb_typeof(p_payload->'proof_text'),'null') not in ('null','string') then
      raise exception using errcode='22023', message='Proof text must be a string';
    end if;
    v_proof_text := nullif(trim(p_payload->>'proof_text'),'');
    v_proof_links := coalesce(p_payload->'proof_links','[]'::jsonb);
    if jsonb_typeof(v_proof_links)<>'array' or jsonb_array_length(v_proof_links)>5 then raise exception using errcode='22023', message='Provide no more than five proof links'; end if;
    if v_proof_text ~ '^[[:space:]]*$' then v_proof_text := null; end if;
    if exists(select 1 from jsonb_array_elements_text(v_proof_links) l(value)
      where l.value is null or length(l.value)>2048 or l.value !~* '^https?://[^/@?#[:space:]]+([/?#][^[:space:]]*)?$') then
      raise exception using errcode='22023', message='Proof links must be valid HTTP or HTTPS URLs without credentials, up to 2,048 characters';
    end if;
    if v_proof_text is not null and length(v_proof_text)>80 then raise exception using errcode='22023', message='Proof text must be 80 characters or fewer'; end if;
    v_attachment_path := nullif(trim(p_payload->>'attachment_path'),'');
    v_attachment_name := nullif(trim(p_payload->>'attachment_name'),'');
    v_attachment_type := nullif(trim(p_payload->>'attachment_content_type'),'');
    v_attachment_size := nullif(p_payload->>'attachment_size','')::bigint;
    if (v_attachment_path is null) <> (v_attachment_type is null) or (v_attachment_path is null) <> (v_attachment_name is null) or (v_attachment_path is null) <> (v_attachment_size is null) then raise exception using errcode='22023', message='Attachment metadata is incomplete'; end if;
    if v_attachment_path is not null and (v_attachment_path !~ ('^'||v_task_id::text||'/'||p_actor_id::text||'/') or v_attachment_size<1 or v_attachment_size>2097152 or lower(split_part(v_attachment_name,'.',array_length(string_to_array(v_attachment_name,'.'),1))) not in ('pdf','docx','xlsx','csv','txt')) then raise exception using errcode='22023', message='Attachment must be your uploaded PDF, DOCX, XLSX, CSV or TXT file up to 2 MB'; end if;
    -- The API uploads first. Do not accept a fabricated object path or a public bucket.
    if v_attachment_path is not null and not exists (
      select 1 from storage.objects o join storage.buckets b on b.id=o.bucket_id
      where b.id='gla-task-attachments' and b.public is false and o.name=v_attachment_path
        and array_length(string_to_array(o.name,'/'),1)=3
        and split_part(o.name,'/',3) ~ '^[0-9a-f-]{36}[.](pdf|docx|xlsx|csv|txt)$'
        and lower(substring(v_attachment_name from '[.][^.]+$'))=substring(o.name from '[.][a-z]+$')
        and o.metadata->>'size'=v_attachment_size::text
        and split_part(o.metadata->>'mimetype',';',1)=v_attachment_type
        and v_attachment_type=case substring(o.name from '[.]([a-z]+)$')
          when 'pdf' then 'application/pdf'
          when 'docx' then 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
          when 'xlsx' then 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
          when 'csv' then 'text/csv' when 'txt' then 'text/plain' end
    ) then raise exception using errcode='22023', message='Upload a matching private proof file before submitting'; end if;
    if coalesce(length(v_proof_text),0)=0 and jsonb_array_length(v_proof_links)=0 and v_attachment_path is null then raise exception using errcode='22023', message='Submission proof is required'; end if;
    if (v_proof_text is not null and (jsonb_array_length(v_proof_links)>0 or v_attachment_path is not null)) or (jsonb_array_length(v_proof_links)>0 and v_attachment_path is not null) then raise exception using errcode='22023', message='Choose one proof format: text, links, or one file'; end if;
    if v_task.approver_id=v_task.assigned_to or (v_task.approver_id is null and v_task.task_giver_id<>v_task.assigned_to) then
      raise exception using errcode='22023', message='Correct this task reviewer before submitting';
    end if;
    v_link := v_proof_links->>0;
    if exists(select from public.gla_task_time_sessions where task_id=v_task_id and worker_id=p_actor_id and ended_at is null) then raise exception using errcode='22023', message='Open the submission form to stop the work timer first'; end if;
    if not exists(select from public.gla_task_time_sessions where task_id=v_task_id and worker_id=p_actor_id) then raise exception using errcode='22023', message='Start the task before submitting'; end if;
    select coalesce(max(version),0)+1 into v_submission_version from public.gla_task_submissions where task_id=v_task_id;
    insert into public.gla_task_submissions(task_id,version,execution_link,proof_text,proof_links,attachment_path,attachment_name,attachment_content_type,attachment_size,deadline_at_submission,request_id,submitted_by,submitted_at)
    values(v_task_id,v_submission_version,v_link,v_proof_text,v_proof_links,v_attachment_path,v_attachment_name,v_attachment_type,v_attachment_size,v_task.submission_deadline,v_request_id,p_actor_id,v_now) returning * into v_submission;
    if v_task.task_giver_id=p_actor_id and v_task.assigned_to=p_actor_id and v_task.approver_id is null then
      update public.gla_tasks set status='completed',submitted_at=v_now,completed_at=v_now,updated_at=v_now,version=version+1 where id=v_task_id returning * into v_task;
      insert into public.gla_task_events(task_id,actor_id,event_type,details)
      values(v_task_id,p_actor_id,'self_auto_completed',jsonb_build_object('submission_id',v_submission.id,'submission_version',v_submission.version,'completion_mode','no_approval'));
      if v_actor.gla_task_role='EMPLOYEE' and v_task.assignment_membership_id is not null then
        select manager_id into v_admin_id from public.gla_task_manager_memberships where id=v_task.assignment_membership_id;
        if v_admin_id is not null and v_admin_id<>p_actor_id then perform public.gla_task_notify(v_admin_id,v_task.id,'approval','self_assignment:'||v_task.id::text||':completed:'||v_admin_id::text,jsonb_build_object('message','An employee completed a self-assigned task in your category.','task_name',v_task.task_name,'actor_id',p_actor_id,'assigned_to',v_task.assigned_to,'recipient_roles',jsonb_build_array('category_manager'),'can_open',true)); end if;
      end if;
    else
      update public.gla_tasks set status='waiting_approval',submitted_at=v_now,updated_at=v_now,version=version+1 where id=v_task_id returning * into v_task;
      insert into public.gla_task_events(task_id,actor_id,event_type,details) values(v_task_id,p_actor_id,'submitted',jsonb_build_object('submission_id',v_submission.id,'submission_version',v_submission.version));
      perform public.gla_task_notify(v_task.approver_id,v_task.id,'submission','submission:'||v_submission.id::text||':'||v_task.approver_id::text,jsonb_build_object('task_name',v_task.task_name,'actor_id',p_actor_id,'submission_id',v_submission.id,'assigned_to',v_task.assigned_to,'recipient_roles',case when v_task.task_giver_id=v_task.approver_id then jsonb_build_array('approver','task_giver') else jsonb_build_array('approver') end));
      if v_task.task_giver_id<>v_task.approver_id then perform public.gla_task_notify(v_task.task_giver_id,v_task.id,'submission','submission:'||v_submission.id::text||':'||v_task.task_giver_id::text,jsonb_build_object('task_name',v_task.task_name,'actor_id',p_actor_id,'submission_id',v_submission.id,'assigned_to',v_task.assigned_to,'recipient_roles',jsonb_build_array('task_giver'))); end if;
      if v_task.task_giver_id='7c78167a-0f1d-493a-abdc-d103eacfbb2d' then
        for v_target in select * from public.employee_users where is_active and gla_task_role='ADMIN' and id<>v_task.assigned_to and id<>v_task.task_giver_id loop
          perform public.gla_task_notify(v_target.id,v_task.id,'submission','submission:'||v_submission.id::text||':'||v_target.id::text,
            jsonb_build_object('message','A task given by Anshul is waiting for Admin review.','task_name',v_task.task_name,
              'actor_id',p_actor_id,'submission_id',v_submission.id,'assigned_to',v_task.assigned_to,
              'recipient_roles',jsonb_build_array('admin_reviewer'),'can_open',true));
        end loop;
      end if;
    end if;
  elsif p_action in ('approve','request_changes') then
    if v_task.status<>'waiting_approval' or (p_actor_id is distinct from v_task.approver_id and not (v_task.task_giver_id='7c78167a-0f1d-493a-abdc-d103eacfbb2d' and v_actor.gla_task_role='ADMIN')) then raise exception using errcode='42501', message='You are not the task giver or an Admin reviewer for this submission'; end if;
    if p_actor_id=v_task.assigned_to then raise exception using errcode='42501', message='You cannot approve your own work'; end if;
    select * into v_submission from public.gla_task_submissions where task_id=v_task_id and decision is null order by version desc limit 1 for update;
    if not found then raise exception using errcode='22023', message='No pending submission to review'; end if;
    v_feedback := nullif(trim(p_payload->>'feedback'),'');
    if p_action='request_changes' and v_feedback is null then raise exception using errcode='22023', message='Feedback is required when requesting changes'; end if;
    if p_payload ? 'submission_deadline' and (p_action<>'request_changes' or (p_actor_id<>v_task.task_giver_id and v_actor.gla_task_role<>'ADMIN')) then raise exception using errcode='42501', message='Only the original giver or GlaTask Admin may set a revised deadline'; end if;
    if p_payload ? 'submission_deadline' and (nullif(p_payload->>'submission_deadline','') is null or (p_payload->>'submission_deadline')::timestamptz<=v_now) then raise exception using errcode='22023', message='A revised submission deadline must be in the future'; end if;
    update public.gla_task_submissions set decision=case when p_action='approve' then 'approved' else 'changes_requested' end,reviewed_by=p_actor_id,reviewed_at=v_now,feedback=v_feedback where id=v_submission.id returning * into v_submission;
    update public.gla_tasks set status=case when p_action='approve' then 'completed' else 'needs_changes' end,submission_deadline=case when p_action='request_changes' and p_payload ? 'submission_deadline' then (p_payload->>'submission_deadline')::timestamptz else submission_deadline end,completed_at=case when p_action='approve' then v_now else null end,updated_at=v_now,version=version+1 where id=v_task_id returning * into v_task;
    insert into public.gla_task_events(task_id,actor_id,event_type,reason,details) values(v_task_id,p_actor_id,p_action,v_reason,jsonb_build_object('submission_id',v_submission.id,'feedback',v_feedback,'override',false));
    perform public.gla_task_notify(v_task.assigned_to,v_task.id,case when p_action='approve' then 'approval' else 'rework' end,p_action||':'||v_submission.id::text||':'||v_task.assigned_to::text,jsonb_build_object('task_name',v_task.task_name,'actor_id',p_actor_id,'feedback',v_feedback,'assigned_to',v_task.assigned_to,'recipient_roles',jsonb_build_array('assignee')));
    if v_task.task_giver_id<>v_task.assigned_to and v_task.task_giver_id<>p_actor_id then
      perform public.gla_task_notify(v_task.task_giver_id,v_task.id,case when p_action='approve' then 'approval' else 'rework' end,p_action||':'||v_submission.id::text||':'||v_task.task_giver_id::text,jsonb_build_object('message',case when p_action='approve' then 'An assigned task was approved.' else 'Changes were requested on your assigned task.' end,'task_name',v_task.task_name,'actor_id',p_actor_id,'feedback',v_feedback,'assigned_to',v_task.assigned_to,'recipient_roles',jsonb_build_array('task_giver'),'can_open',true));
    end if;
  elsif p_action='update_planning' then
    if v_task.status in ('completed','cancelled') then raise exception using errcode='22023', message='Completed and cancelled tasks are read-only. Create a new task for further work.'; end if;
    if v_task.status='waiting_approval' then raise exception using errcode='22023', message='Task planning is frozen while waiting for approval'; end if;
    if v_task.status='needs_changes' and (p_actor_id<>v_task.task_giver_id or v_actor.gla_task_role='ADMIN') then raise exception using errcode='42501', message='Only the original giver can edit planning while changes are requested'; end if;
    if v_task.status not in ('not_started','in_progress','needs_changes') then raise exception using errcode='22023', message='Task planning cannot be edited in this status'; end if;
    if p_actor_id<>v_task.task_giver_id and v_actor.gla_task_role<>'ADMIN' then raise exception using errcode='42501', message='Only the original giver can edit task planning'; end if;
    if p_payload ? 'approver_id' then v_approver_id := nullif(p_payload->>'approver_id','')::uuid; end if;
    if p_actor_id<>v_task.task_giver_id and v_reason is null then raise exception using errcode='22023', message='Admin changes require a reason'; end if;
    v_old := jsonb_build_object('task_name',v_task.task_name,'task_link',v_task.task_link,'submission_deadline',v_task.submission_deadline,'time_needed_minutes',v_task.time_needed_minutes,'category',v_task.category);
    if ((p_payload ? 'submission_deadline' and nullif(p_payload->>'submission_deadline','')::timestamptz is distinct from v_task.submission_deadline) or (p_payload ? 'time_needed_minutes' and (p_payload->>'time_needed_minutes')::integer is distinct from v_task.time_needed_minutes)) and v_reason is null then
      raise exception using errcode='22023', message='Provide a reason for changing the deadline or estimate';
    end if;
    if p_payload ? 'category' and v_actor.gla_task_role<>'ADMIN' then raise exception using errcode='42501', message='Only an admin can correct task category'; end if;
    if p_payload ? 'category' and v_reason is null then raise exception using errcode='22023', message='Category correction requires a reason'; end if;
    if p_payload ? 'category' and coalesce(p_payload->>'category','') not in ('E-Commerce','Performance','Socials','Operations','Technology') then raise exception using errcode='22023', message='Choose a valid category'; end if;
    if p_payload ? 'category' and p_payload->>'category' is distinct from v_task.category then
      select * into v_target from public.employee_users where id=v_task.assigned_to and is_active and gla_task_role in ('EMPLOYEE','MANAGER','ADMIN');
      if not found then raise exception using errcode='22023', message='Current assignee is no longer eligible'; end if;
      if v_target.gla_task_role<>'ADMIN' and not (v_target.gla_task_role='MANAGER' and (p_payload->>'category')=any(coalesce(v_target.gla_task_categories,'{}'))) and not exists(select 1 from public.gla_task_manager_memberships m where m.employee_id=v_task.assigned_to and m.category=p_payload->>'category' and m.is_active) then
        raise exception using errcode='42501', message='The assignee is not eligible in the destination category';
      end if;
      select m.id into v_membership_id from public.gla_task_manager_memberships m where m.employee_id=v_task.assigned_to and m.category=p_payload->>'category' and m.is_active order by m.manager_id,m.team_key,m.id limit 1;
    end if;
    if p_payload ? 'time_needed_minutes' and coalesce((p_payload->>'time_needed_minutes')::integer,0)<=0 then raise exception using errcode='22023', message='Time needed must be positive'; end if;
    if p_payload ? 'time_needed_minutes' and (p_payload->>'time_needed_minutes')::integer>7200 then raise exception using errcode='22023', message='Time needed cannot exceed 7,200 minutes'; end if;
    if p_payload ? 'task_name' and nullif(trim(p_payload->>'task_name'),'') is not null and length(trim(p_payload->>'task_name'))>50 then raise exception using errcode='22023', message='Task name cannot exceed 50 characters'; end if;
    if p_payload ? 'submission_deadline' and nullif(p_payload->>'submission_deadline','') is null then raise exception using errcode='22023', message='Submission deadline is required'; end if;
    if p_payload ? 'approver_id' then raise exception using errcode='42501', message='The task giver is the reviewer; reviewer changes are not available'; end if;
    v_link := case when p_payload ? 'task_link' then nullif(trim(p_payload->>'task_link'),'') else v_task.task_link end;
    if v_link is not null and (length(v_link)>2048 or v_link !~* '^https?://[^/@?#[:space:]]+([/?#][^[:space:]]*)?$') then raise exception using errcode='22023', message='Task link must be HTTP or HTTPS'; end if;
    update public.gla_tasks set task_name=coalesce(nullif(trim(p_payload->>'task_name'),''),task_name),task_link=v_link,submission_deadline=case when p_payload ? 'submission_deadline' then (p_payload->>'submission_deadline')::timestamptz else submission_deadline end,time_needed_minutes=case when p_payload ? 'time_needed_minutes' then (p_payload->>'time_needed_minutes')::integer else time_needed_minutes end,category=case when p_payload ? 'category' then p_payload->>'category' else category end,assignment_membership_id=case when p_payload ? 'category' and p_payload->>'category' is distinct from category then v_membership_id else assignment_membership_id end,approver_id=case when assigned_to=task_giver_id then null else task_giver_id end,updated_at=v_now,version=version+1 where id=v_task_id returning * into v_task;
    update public.gla_tasks set legacy_review_required=(category is null or time_needed_minutes is null or time_needed_minutes<=0 or (approver_id is null and task_giver_id is distinct from assigned_to)) where id=v_task_id returning * into v_task;
    v_new := jsonb_build_object('task_name',v_task.task_name,'task_link',v_task.task_link,'submission_deadline',v_task.submission_deadline,'time_needed_minutes',v_task.time_needed_minutes,'category',v_task.category);
    insert into public.gla_task_events(task_id,actor_id,event_type,reason,details) values(v_task_id,p_actor_id,'planning_changed',v_reason,jsonb_build_object('before',v_old,'after',v_new));
    for v_recipient in select distinct recipient_id from unnest(array[v_task.assigned_to,v_task.task_giver_id,v_task.approver_id]) as recipients(recipient_id) where recipient_id is not null and recipient_id<>p_actor_id loop
      v_recipient_roles := '{}';
      if v_recipient.recipient_id=v_task.assigned_to then v_recipient_roles:=array_append(v_recipient_roles,'assignee'); end if;
      if v_recipient.recipient_id=v_task.task_giver_id then v_recipient_roles:=array_append(v_recipient_roles,'task_giver'); end if;
      if v_recipient.recipient_id=v_task.approver_id then v_recipient_roles:=array_append(v_recipient_roles,'reviewer'); end if;
      perform public.gla_task_notify(v_recipient.recipient_id,v_task.id,'planning_change','planning_change:'||v_task.id::text||':'||v_task.version::text||':'||v_recipient.recipient_id::text,jsonb_build_object('message','Task planning was updated.','task_name',v_task.task_name,'actor_id',p_actor_id,'assigned_to',v_task.assigned_to,'before',v_old,'after',v_new,'recipient_roles',to_jsonb(v_recipient_roles),'can_open',true));
    end loop;
  elsif p_action='reassign' then
    v_assignee_id := nullif(p_payload->>'assigned_to','')::uuid;
    v_category := coalesce(p_payload->>'category',v_task.category);
    v_approver_id := nullif(p_payload->>'approver_id','')::uuid;
    if p_actor_id<>v_task.task_giver_id and v_actor.gla_task_role<>'ADMIN' then raise exception using errcode='42501', message='Only the original giver or admin can reassign'; end if;
    if v_reason is null then raise exception using errcode='22023', message='Reassignment reason is required'; end if;
    if v_task.status in ('completed','cancelled') then raise exception using errcode='22023', message='Reopen a closed task before reassigning'; end if;
    if v_category is distinct from v_task.category and v_actor.gla_task_role<>'ADMIN' then raise exception using errcode='42501', message='Only an admin can change a task category'; end if;
    select * into v_target from public.employee_users where id=v_assignee_id and is_active=true and gla_task_role in ('EMPLOYEE','MANAGER','ADMIN');
    if not found then raise exception using errcode='22023', message='Choose an active employee with GlaTask access'; end if;
    if coalesce(v_category,'') not in ('E-Commerce','Performance','Socials','Operations','Technology') then raise exception using errcode='22023', message='Choose a valid category'; end if;
    if p_actor_id<>'7c78167a-0f1d-493a-abdc-d103eacfbb2d' and v_category is distinct from v_task.category and v_assignee_id<>v_task.task_giver_id and v_target.gla_task_role<>'ADMIN'
      and not (v_target.gla_task_role='MANAGER' and v_category=any(coalesce(v_target.gla_task_categories,'{}')))
      and not exists(select 1 from public.gla_task_manager_memberships m where m.employee_id=v_assignee_id and m.category=v_category and m.is_active)
    then raise exception using errcode='42501', message='The replacement is not eligible in the destination category'; end if;
    -- Preserve this project's assignment permissions. NULL never grants access.
    if v_actor.gla_task_role='ADMIN' and p_actor_id<>'7c78167a-0f1d-493a-abdc-d103eacfbb2d' and v_assignee_id<>p_actor_id then
      select m.id into v_membership_id from public.gla_task_manager_memberships m
      where m.manager_id=p_actor_id and m.employee_id=v_assignee_id
        and m.is_active and m.can_assign_tasks is true
      order by m.team_key,m.id limit 1 for share;
      if not found then raise exception using errcode='42501', message='This employee is not on the Admin assignment allowlist'; end if;
    elsif v_actor.gla_task_role<>'ADMIN' and v_assignee_id<>p_actor_id then
      if v_actor.gla_task_role<>'MANAGER' or (v_category=any(v_actor.gla_task_categories)) is not true then
        raise exception using errcode='42501', message='Only an authorised category manager can assign to this employee';
      end if;
      select m.id into v_membership_id from public.gla_task_manager_memberships m
      where m.manager_id=p_actor_id and m.employee_id=v_assignee_id and m.category=v_category
        and m.is_active and m.can_assign_tasks is true
      order by m.team_key,m.id limit 1 for share;
      if not found then raise exception using errcode='42501', message='No active assignment permission for this employee and category'; end if;
    elsif v_actor.gla_task_role<>'ADMIN' then
      raise exception using errcode='42501', message='No active membership for this recipient and category';
    end if;
    v_approver_id := case when v_assignee_id=v_task.task_giver_id then null else v_task.task_giver_id end;
    if v_approver_id=v_assignee_id then raise exception using errcode='22023', message='The reviewer cannot be the assignee'; end if;
    update public.gla_task_time_sessions set ended_at=v_now where task_id=v_task_id and ended_at is null;
    update public.gla_task_submissions set decision='superseded',reviewed_by=p_actor_id,reviewed_at=v_now,feedback=coalesce(feedback,'Superseded by reassignment') where task_id=v_task_id and decision is null;
    v_old := jsonb_build_object('assigned_to',v_task.assigned_to,'approver_id',v_task.approver_id,'category',v_task.category);
    v_approver_id := case when v_assignee_id=v_task.task_giver_id then null else v_task.task_giver_id end;
    update public.gla_tasks set assigned_to=v_assignee_id,approver_id=v_approver_id,assignment_membership_id=v_membership_id,category=v_category,status='not_started',updated_at=v_now,version=version+1 where id=v_task_id returning * into v_task;
    update public.gla_tasks set legacy_review_required=(category is null or time_needed_minutes is null or time_needed_minutes<=0 or (approver_id is null and task_giver_id is distinct from assigned_to)) where id=v_task_id returning * into v_task;
    insert into public.gla_task_events(task_id,actor_id,event_type,reason,details) values(v_task_id,p_actor_id,'reassigned',v_reason,jsonb_build_object('before',v_old,'after',jsonb_build_object('assigned_to',v_task.assigned_to,'approver_id',v_task.approver_id,'category',v_task.category)));
    for v_recipient in select distinct recipient_id from unnest(array[(v_old->>'assigned_to')::uuid,v_task.assigned_to,v_task.task_giver_id,(v_old->>'approver_id')::uuid,v_task.approver_id]) as recipients(recipient_id) where recipient_id is not null and recipient_id<>p_actor_id loop
      v_recipient_roles := '{}'; v_can_open := false; v_message := 'Task assignment changed.';
      if v_recipient.recipient_id=v_task.assigned_to then v_recipient_roles:=array_append(v_recipient_roles,'assignee'); v_can_open:=true; v_message:='A task has been assigned to you.'; end if;
      if v_recipient.recipient_id=(v_old->>'assigned_to')::uuid and v_recipient.recipient_id<>v_task.assigned_to then v_recipient_roles:=array_append(v_recipient_roles,'former_worker'); v_message:='This task has been reassigned to another employee.'; end if;
      if v_recipient.recipient_id=v_task.task_giver_id then v_recipient_roles:=array_append(v_recipient_roles,'task_giver'); v_can_open:=true; v_message:='A task you gave has been reassigned.'; end if;
      if v_old->>'approver_id' is not null and v_recipient.recipient_id=(v_old->>'approver_id')::uuid and v_recipient.recipient_id is distinct from v_task.approver_id then v_recipient_roles:=array_append(v_recipient_roles,'former_reviewer'); v_message:='A task has been reassigned to another reviewer.'; end if;
      if v_recipient.recipient_id=v_task.approver_id then v_recipient_roles:=array_append(v_recipient_roles,'reviewer'); v_can_open:=true; v_message:='A task assigned to you for review has been reassigned.'; end if;
      perform public.gla_task_notify(v_recipient.recipient_id,v_task.id,'reassignment','reassignment:'||v_task.id::text||':'||v_task.version::text||':'||v_recipient.recipient_id::text,jsonb_build_object('task_name',v_task.task_name,'message',v_message,'actor_id',p_actor_id,'assigned_to',v_task.assigned_to,'recipient_roles',to_jsonb(v_recipient_roles),'can_open',v_can_open,'change',case when v_recipient.recipient_id=v_task.assigned_to then 'assigned' else 'unassigned' end));
    end loop;
  elsif p_action='cancel' then
    if v_task.status in ('completed','cancelled') then raise exception using errcode='22023', message='Task is already closed'; end if;
    if v_reason is null then raise exception using errcode='22023', message='Cancellation reason is required'; end if;
    if p_actor_id<>v_task.task_giver_id and v_actor.gla_task_role<>'ADMIN' and not (v_task.task_giver_id=v_task.assigned_to and p_actor_id=v_task.assigned_to) then raise exception using errcode='42501', message='Only the original giver or admin can cancel'; end if;
    update public.gla_task_time_sessions set ended_at=v_now where task_id=v_task_id and ended_at is null;
    update public.gla_task_submissions set decision='superseded',reviewed_by=p_actor_id,reviewed_at=v_now,feedback=coalesce(feedback,'Closed by cancellation') where task_id=v_task_id and decision is null;
    update public.gla_tasks set status='cancelled',cancelled_at=v_now,updated_at=v_now,version=version+1 where id=v_task_id returning * into v_task;
    insert into public.gla_task_events(task_id,actor_id,event_type,reason) values(v_task_id,p_actor_id,'cancelled',v_reason);
    for v_recipient in select distinct recipient_id from unnest(array[v_task.assigned_to,v_task.task_giver_id,v_task.approver_id]) as recipients(recipient_id) where recipient_id is not null and recipient_id<>p_actor_id loop
      v_recipient_roles := '{}';
      if v_recipient.recipient_id=v_task.assigned_to then v_recipient_roles:=array_append(v_recipient_roles,'assignee'); end if;
      if v_recipient.recipient_id=v_task.task_giver_id then v_recipient_roles:=array_append(v_recipient_roles,'task_giver'); end if;
      if v_recipient.recipient_id=v_task.approver_id then v_recipient_roles:=array_append(v_recipient_roles,'reviewer'); end if;
      perform public.gla_task_notify(v_recipient.recipient_id,v_task.id,'cancellation','cancellation:'||v_task.id::text||':'||v_task.version::text||':'||v_recipient.recipient_id::text,jsonb_build_object('message','A task you are involved with was cancelled.','task_name',v_task.task_name,'actor_id',p_actor_id,'assigned_to',v_task.assigned_to,'reason',v_reason,'recipient_roles',to_jsonb(v_recipient_roles),'can_open',true));
    end loop;
  elsif p_action='reopen' then
    raise exception using errcode='42501', message='Completed and cancelled tasks are read-only. Create a new task for further work.';
  elsif p_action='delegate_approval' then
    raise exception using errcode='42501', message='The task giver is the reviewer and approval delegation is disabled';
  elsif p_action='override_review' then
    raise exception using errcode='42501', message='Review overrides are disabled; only the designated reviewer may decide.';
  elsif p_action='comment' then
    if p_actor_id<>v_task.task_giver_id and p_actor_id<>v_task.assigned_to and p_actor_id is distinct from v_task.approver_id and v_actor.gla_task_role<>'ADMIN' then raise exception using errcode='42501', message='Task participant access required'; end if;
    v_feedback := nullif(trim(p_payload->>'comment'),'');
    if v_feedback is null then raise exception using errcode='22023', message='Message is required'; end if;
    insert into public.gla_task_events(task_id,actor_id,event_type,details) values(v_task_id,p_actor_id,'comment',jsonb_build_object('comment',v_feedback));
    for v_recipient in select distinct recipient_id from unnest(array[v_task.assigned_to,v_task.task_giver_id,v_task.approver_id]) as recipients(recipient_id) where recipient_id is not null and recipient_id<>p_actor_id loop
      v_recipient_roles := '{}';
      if v_recipient.recipient_id=v_task.assigned_to then v_recipient_roles:=array_append(v_recipient_roles,'assignee'); end if;
      if v_recipient.recipient_id=v_task.task_giver_id then v_recipient_roles:=array_append(v_recipient_roles,'task_giver'); end if;
      if v_recipient.recipient_id=v_task.approver_id then v_recipient_roles:=array_append(v_recipient_roles,'reviewer'); end if;
      perform public.gla_task_notify(v_recipient.recipient_id,v_task.id,'comment','comment:'||v_task.id::text||':'||v_task.version::text||':'||v_recipient.recipient_id::text,jsonb_build_object('message','A new comment was added to this task.','task_name',v_task.task_name,'actor_id',p_actor_id,'assigned_to',v_task.assigned_to,'comment',v_feedback,'recipient_roles',to_jsonb(v_recipient_roles),'can_open',true));
    end loop;
  elsif p_action='correct_session' then
    v_request_id := nullif(p_payload->>'session_id','')::uuid;
    v_corrected_end := nullif(p_payload->>'ended_at','')::timestamptz;
    if v_actor.gla_task_role not in ('MANAGER','ADMIN') then raise exception using errcode='42501', message='Manager or Admin access required'; end if;
    if v_task.status in ('completed','cancelled') then raise exception using errcode='22023', message='Only sessions on open tasks can be corrected'; end if;
    if v_actor.gla_task_role='MANAGER' and p_actor_id<>v_task.task_giver_id then raise exception using errcode='42501', message='Only the task-giving Manager or a GlaTask Admin may correct session time'; end if;
    select * into v_session from public.gla_task_time_sessions where id=v_request_id and task_id=v_task_id for update;
    if not found or v_session.ended_at is null then raise exception using errcode='P0002', message='Ended session on an open task not found'; end if;
    if v_corrected_end is null or v_corrected_end<=v_session.started_at or v_corrected_end>v_now then raise exception using errcode='22023', message='Corrected end time must be after the session start and not in the future'; end if;
    if exists (
      select 1 from public.gla_task_time_sessions other_session
      where other_session.worker_id=v_session.worker_id and other_session.id<>v_session.id
        and other_session.started_at<v_corrected_end
        and coalesce(other_session.ended_at,v_now)>v_session.started_at
    ) then raise exception using errcode='23P01', message='Corrected session would overlap another session for this worker'; end if;
    v_old := jsonb_build_object('ended_at',v_session.ended_at);
    update public.gla_task_time_sessions set ended_at=v_corrected_end,correction_reason=null,corrected_by=p_actor_id where id=v_session.id returning * into v_session;
    insert into public.gla_task_events(task_id,actor_id,event_type,details) values(v_task_id,p_actor_id,'session_corrected',jsonb_build_object('session_id',v_session.id,'ended_at_before',v_old->>'ended_at','ended_at_after',v_session.ended_at));
  else
    raise exception using errcode='22023', message='Unsupported task operation';
  end if;
  return to_jsonb(v_task);
end;
$$;

create or replace function public.gla_task_notify(p_recipient_id uuid,p_task_id uuid,p_type text,p_dedupe_key text,p_details jsonb default '{}')
returns boolean language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_inserted integer;
begin
  if p_recipient_id is null or p_task_id is null or p_type not in ('assignment','submission','rework','approval','approval_delegation','reassignment','planning_change','cancellation','comment','deadline_soon','overdue') then return false; end if;
  if not exists(select 1 from public.employee_users where id=p_recipient_id) then return false; end if;
  if not exists(select 1 from public.employee_users where id=p_recipient_id and is_active)
    and p_type not in ('approval_delegation','reassignment','cancellation') then return false; end if;
  insert into public.gla_task_notifications(recipient_id,task_id,notification_type,details,dedupe_key)
  values(p_recipient_id,p_task_id,p_type,coalesce(p_details,'{}'),p_dedupe_key) on conflict(dedupe_key) do nothing;
  get diagnostics v_inserted=row_count;
  return v_inserted=1;
end;
$$;

create or replace function public.gla_task_mark_notifications_read(p_actor_id uuid,p_notification_ids uuid[])
returns integer language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_updated integer;
begin
  if not exists(select 1 from public.employee_users where id=p_actor_id and is_active) then raise exception using errcode='42501', message='Active account required'; end if;
  update public.gla_task_notifications set read_at=coalesce(read_at,clock_timestamp())
  where recipient_id=p_actor_id and id=any(coalesce(p_notification_ids,'{}'::uuid[]));
  get diagnostics v_updated=row_count;
  return v_updated;
end;
$$;

create or replace function public.gla_task_mark_tab_events_seen(p_actor_id uuid,p_section text)
returns integer language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_updated integer;
begin
  if not exists(select 1 from public.employee_users where id=p_actor_id and is_active) then raise exception using errcode='42501', message='Active account required'; end if;
  if p_section is null or p_section not in ('my_tasks','to_approve') then raise exception using errcode='22023', message='Invalid GlaTask tab'; end if;
  update public.gla_task_notifications n set tab_seen_at=coalesce(n.tab_seen_at,clock_timestamp())
  where n.recipient_id=p_actor_id and n.tab_seen_at is null and (
    (p_section='my_tasks' and (n.notification_type='assignment' and (
      n.details->'recipient_roles' ? 'assignee'
      or (not (n.details ? 'recipient_roles') and exists(select 1 from public.gla_tasks t where t.id=n.task_id and t.assigned_to=p_actor_id))
    ) or (n.notification_type='reassignment' and n.details->>'change'='assigned')))
    or (p_section='to_approve' and (n.notification_type='submission' or n.notification_type='approval_delegation') and (
      n.details->'recipient_roles' ? 'approver' or n.details->'recipient_roles' ? 'new_reviewer' or n.details->'recipient_roles' ? 'admin_reviewer'
      or (not (n.details ? 'recipient_roles') and exists(select 1 from public.gla_tasks t where t.id=n.task_id and t.approver_id=p_actor_id))
      or exists(select 1 from public.gla_tasks t join public.employee_users u on u.id=p_actor_id
        where t.id=n.task_id and t.task_giver_id='7c78167a-0f1d-493a-abdc-d103eacfbb2d'
          and t.assigned_to<>t.task_giver_id and t.status='waiting_approval' and u.gla_task_role='ADMIN')
    ))
  );
  get diagnostics v_updated=row_count;
  return v_updated;
end;
$$;

create or replace function public.gla_task_emit_due_reminders()
returns integer language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare
  v_task record;
  v_recipient uuid;
  v_review record;
  v_period integer;
  v_count integer := 0;
  v_now timestamptz := clock_timestamp();
  v_today date := (v_now at time zone 'Asia/Kolkata')::date;
begin
  for v_task in select id,created_at,task_giver_id,assigned_to,task_name,category,submission_deadline from public.gla_tasks
    where submission_deadline is not null and status not in ('waiting_approval','completed','cancelled')
      and (status<>'needs_changes' or submission_deadline>v_now or exists(
        select 1 from public.gla_task_events pe
        where pe.task_id=gla_tasks.id and pe.event_type='planning_changed'
          and pe.created_at>(select coalesce(max(rc.created_at),'-infinity'::timestamptz) from public.gla_task_events rc where rc.task_id=gla_tasks.id and rc.event_type='request_changes')
          and pe.details->'before'->>'submission_deadline' is distinct from pe.details->'after'->>'submission_deadline'
      ))
      and ((submission_deadline at time zone 'Asia/Kolkata')::date <= v_today)
  loop
    foreach v_recipient in array array[v_task.assigned_to,v_task.task_giver_id] loop
      if (v_task.submission_deadline at time zone 'Asia/Kolkata')::date = v_today
        and (v_now at time zone 'Asia/Kolkata')::time >= time '09:00' then
        if public.gla_task_notify(v_recipient,v_task.id,'deadline_soon',
          'due_today:'||v_task.id::text||':'||v_recipient::text||':'||v_today::text,
          jsonb_build_object('task_name',v_task.task_name,'category',v_task.category,'deadline',v_task.submission_deadline,
            'reminder_kind','due_today','actor_id',v_task.task_giver_id,'assigned_to',v_task.assigned_to,
            'recipient_roles',case when v_recipient=v_task.assigned_to and v_recipient=v_task.task_giver_id then jsonb_build_array('assignee','task_giver') when v_recipient=v_task.assigned_to then jsonb_build_array('assignee') else jsonb_build_array('task_giver') end)) then v_count:=v_count+1; end if;
      end if;
      if v_task.submission_deadline <= v_now and (
        not exists(select 1 from public.gla_task_notifications n where n.task_id=v_task.id and n.recipient_id=v_recipient and n.notification_type='overdue')
        or (extract(isodow from v_now at time zone 'Asia/Kolkata') <> 7 and (v_now at time zone 'Asia/Kolkata')::time >= time '10:00')
      ) then
        if public.gla_task_notify(v_recipient,v_task.id,'overdue',
          'overdue:'||v_task.id::text||':'||v_recipient::text||':'||extract(epoch from v_task.submission_deadline)::bigint::text||':'||v_today::text,
          jsonb_build_object('task_name',v_task.task_name,'category',v_task.category,'deadline',v_task.submission_deadline,
            'actor_id',v_task.task_giver_id,'assigned_to',v_task.assigned_to,
            'recipient_roles',case when v_recipient=v_task.assigned_to and v_recipient=v_task.task_giver_id then jsonb_build_array('assignee','task_giver') when v_recipient=v_task.assigned_to then jsonb_build_array('assignee') else jsonb_build_array('task_giver') end)) then v_count:=v_count+1; end if;
      end if;
    end loop;
  end loop;
  for v_review in
    select t.id,t.approver_id,t.assigned_to,t.task_giver_id,t.task_name,t.category,s.id as submission_id,
      coalesce((select max(e.created_at) from public.gla_task_events e where e.task_id=t.id and e.event_type='approval_delegated' and e.created_at>s.submitted_at),s.submitted_at) as review_started_at
    from public.gla_tasks t
    join lateral (select id,submitted_at from public.gla_task_submissions where task_id=t.id and decision is null order by version desc limit 1) s on true
    where t.status='waiting_approval' and t.approver_id is not null and t.approver_id<>t.assigned_to
  loop
    v_period := floor(extract(epoch from (v_now-v_review.review_started_at))/86400)::integer;
    if v_period>=1 and extract(isodow from v_now at time zone 'Asia/Kolkata')<>7
      and public.gla_task_notify(v_review.approver_id,v_review.id,'submission',
        'reviewer_reminder:'||v_review.submission_id::text||':'||v_period::text||':'||v_review.approver_id::text,
        jsonb_build_object('message','A task is waiting for your review.','reminder_kind','reviewer','task_name',v_review.task_name,
          'category',v_review.category,'actor_id',v_review.task_giver_id,'assigned_to',v_review.assigned_to,
          'submission_id',v_review.submission_id,'recipient_roles',jsonb_build_array('approver'),'can_open',true)) then
      v_count:=v_count+1;
    end if;
  end loop;
  return v_count;
end;
$$;

revoke all on function public.gla_task_notify(uuid,uuid,text,text,jsonb) from public,anon,authenticated;
revoke all on function public.gla_task_mark_notifications_read(uuid,uuid[]) from public,anon,authenticated;
revoke all on function public.gla_task_mark_tab_events_seen(uuid,text) from public,anon,authenticated;
revoke all on function public.gla_task_emit_due_reminders() from public,anon,authenticated;
grant execute on function public.gla_task_notify(uuid,uuid,text,text,jsonb) to service_role;
grant execute on function public.gla_task_mark_notifications_read(uuid,uuid[]) to service_role;
grant execute on function public.gla_task_mark_tab_events_seen(uuid,text) to service_role;
grant execute on function public.gla_task_emit_due_reminders() to service_role;

revoke all on function public.gla_task_write(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.gla_task_write(uuid,text,jsonb) to service_role;

create or replace function public.gla_task_admin_config(p_actor_id uuid, p_action text, p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_actor public.employee_users%rowtype;
  v_target public.employee_users%rowtype;
  v_manager public.employee_users%rowtype;
  v_employee public.employee_users%rowtype;
  v_membership public.gla_task_manager_memberships%rowtype;
  v_before jsonb;
  v_reason text := nullif(trim(p_payload->>'reason'),'');
  v_id uuid;
  v_categories text[];
  v_active boolean;
  v_category text;
begin
  select * into v_actor from public.employee_users where id=p_actor_id and is_active for share;
  if not found or v_actor.gla_task_role is distinct from 'ADMIN' then raise exception using errcode='42501', message='GlaTask admin access required'; end if;
  if v_reason is null then raise exception using errcode='22023', message='Configuration change reason is required'; end if;
  if p_action='set_user_role' then
    v_id := nullif(p_payload->>'user_id','')::uuid;
    select * into v_target from public.employee_users where id=v_id and is_active for update;
    if not found then raise exception using errcode='22023', message='Choose an active employee account'; end if;
    if coalesce(p_payload->>'gla_task_role','') not in ('EMPLOYEE','MANAGER','ADMIN') then raise exception using errcode='22023', message='Invalid GlaTask role'; end if;
    if lower(trim(coalesce(v_target.designation,''))) in ('tech','technology') and p_payload->>'gla_task_role'<>'ADMIN' then raise exception using errcode='22023', message='Tech-designated accounts must have the GlaTask Admin role'; end if;
    select coalesce(array_agg(value), '{}') into v_categories from jsonb_array_elements_text(coalesce(p_payload->'gla_task_categories','[]'::jsonb)) x(value);
    if not (v_categories <@ array['E-Commerce','Performance','Socials','Operations','Technology']::text[]) then raise exception using errcode='22023', message='Invalid manager category'; end if;
    if p_payload->>'gla_task_role'<>'MANAGER' and cardinality(v_categories)>0 then raise exception using errcode='22023', message='Only manager accounts can have GlaTask categories'; end if;
    if p_payload->>'gla_task_role'='EMPLOYEE' and not exists(select 1 from public.gla_task_manager_memberships m where m.employee_id=v_id and m.is_active and m.category is not null and m.team_key<>'assign_allowlist') then raise exception using errcode='22023', message='Employee access requires at least one active Admin-maintained manager link'; end if;
    if v_id='7c78167a-0f1d-493a-abdc-d103eacfbb2d' and (lower(v_target.email)<>'anshul@glasafe.com' or p_payload->>'gla_task_role'<>'ADMIN' or nullif(trim(p_payload->>'gla_task_display_name'),'') is distinct from 'Anshul Choukhany') then
      raise exception using errcode='42501', message='The verified GlaTask administrator role and display alias are protected';
    end if;
    v_before := jsonb_build_object('role',v_target.gla_task_role,'categories',v_target.gla_task_categories,'display_name',v_target.gla_task_display_name);
    update public.employee_users set gla_task_role=p_payload->>'gla_task_role',gla_task_categories=v_categories,gla_task_display_name=nullif(trim(p_payload->>'gla_task_display_name'),'') where id=v_id returning * into v_target;
    insert into public.gla_task_events(subject_type,subject_id,actor_id,event_type,reason,details) values('employee',v_id,p_actor_id,'admin_config_role',v_reason,jsonb_build_object('before',v_before,'after',jsonb_build_object('role',v_target.gla_task_role,'categories',v_target.gla_task_categories,'display_name',v_target.gla_task_display_name)));
    return jsonb_build_object('user_id',v_id,'gla_task_role',v_target.gla_task_role,'gla_task_categories',v_target.gla_task_categories,'gla_task_display_name',v_target.gla_task_display_name);
  elsif p_action='revoke_user_role' then
    v_id := nullif(p_payload->>'user_id','')::uuid;
    select * into v_target from public.employee_users where id=v_id and is_active for update;
    if not found then raise exception using errcode='22023', message='Choose an active employee account'; end if;
    if v_id='7c78167a-0f1d-493a-abdc-d103eacfbb2d' or lower(trim(coalesce(v_target.designation,''))) in ('tech','technology') then raise exception using errcode='42501', message='The verified primary Admin and Tech-designated Admin roles cannot be revoked'; end if;
    v_before := jsonb_build_object('role',v_target.gla_task_role,'categories',v_target.gla_task_categories,'display_name',v_target.gla_task_display_name);
    update public.employee_users set gla_task_role=null,gla_task_categories='{}',gla_task_display_name=null where id=v_id returning * into v_target;
    insert into public.gla_task_events(subject_type,subject_id,actor_id,event_type,reason,details) values('employee',v_id,p_actor_id,'admin_config_role_revoked',v_reason,jsonb_build_object('before',v_before,'after',jsonb_build_object('role',v_target.gla_task_role,'categories',v_target.gla_task_categories,'display_name',v_target.gla_task_display_name)));
    return jsonb_build_object('user_id',v_id,'gla_task_role',v_target.gla_task_role);
  elsif p_action='upsert_membership' then
    v_id := nullif(p_payload->>'manager_id','')::uuid;
    select * into v_manager from public.employee_users where id=v_id and is_active and gla_task_role in ('MANAGER','ADMIN');
    if not found then raise exception using errcode='22023', message='Manager account must be active and have a Manager or Admin role'; end if;
    v_id := nullif(p_payload->>'employee_id','')::uuid;
    select * into v_employee from public.employee_users where id=v_id and is_active;
    if not found or v_id=v_manager.id then raise exception using errcode='22023', message='Choose a different active employee account'; end if;
    v_category := nullif(p_payload->>'category','');
    if v_category is not null and v_category not in ('E-Commerce','Performance','Socials','Operations','Technology') then raise exception using errcode='22023', message='Invalid membership category'; end if;
    v_active := coalesce((p_payload->>'is_active')::boolean,false);
    if v_active and v_category is null then raise exception using errcode='22023', message='An unmapped relationship must remain inactive'; end if;
    if coalesce(trim(p_payload->>'team_key'),'') !~ '^[a-z0-9_]+$' then raise exception using errcode='22023', message='Invalid normalized team key'; end if;
    select * into v_membership from public.gla_task_manager_memberships where manager_id=v_manager.id and employee_id=v_employee.id and team_key=p_payload->>'team_key' for update;
    v_before := case when found then to_jsonb(v_membership) else null end;
    insert into public.gla_task_manager_memberships(manager_id,employee_id,team_key,source_division,source_team,category,is_active,source_sheet,source_row,updated_at)
    values(v_manager.id,v_employee.id,p_payload->>'team_key',trim(p_payload->>'source_division'),trim(p_payload->>'source_team'),v_category,v_active,nullif(p_payload->>'source_sheet',''),nullif(p_payload->>'source_row','')::integer,clock_timestamp())
    on conflict(manager_id,employee_id,team_key) do update set source_division=excluded.source_division,source_team=excluded.source_team,category=excluded.category,is_active=excluded.is_active,source_sheet=excluded.source_sheet,source_row=excluded.source_row,updated_at=excluded.updated_at
    returning * into v_membership;
    insert into public.gla_task_events(subject_type,subject_id,actor_id,event_type,reason,details) values('membership',v_membership.id,p_actor_id,'admin_config_membership',v_reason,jsonb_build_object('before',v_before,'after',to_jsonb(v_membership)));
    return to_jsonb(v_membership);
  elsif p_action='deactivate_membership' then
    v_id := nullif(p_payload->>'membership_id','')::uuid;
    update public.gla_task_manager_memberships set is_active=false,updated_at=clock_timestamp() where id=v_id returning * into v_membership;
    if not found then raise exception using errcode='P0002', message='Membership not found'; end if;
    insert into public.gla_task_events(subject_type,subject_id,actor_id,event_type,reason,details) values('membership',v_membership.id,p_actor_id,'admin_config_membership_deactivated',v_reason,jsonb_build_object('manager_id',v_membership.manager_id,'employee_id',v_membership.employee_id,'team_key',v_membership.team_key));
    return to_jsonb(v_membership);
  end if;
  raise exception using errcode='22023', message='Unsupported configuration action';
end;
$$;

revoke all on function public.gla_task_admin_config(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.gla_task_admin_config(uuid,text,jsonb) to service_role;

-- Abort the whole transaction if another overload or inherited grant would
-- expose an RPC. Never invoke the reminder emitter as a verification step.
do $permissions$
declare
  sig text;
  fn regprocedure;
begin
  foreach sig in array array[
    'public.gla_task_write(uuid,text,jsonb)',
    'public.gla_task_admin_config(uuid,text,jsonb)',
    'public.gla_task_notify(uuid,uuid,text,text,jsonb)',
    'public.gla_task_mark_notifications_read(uuid,uuid[])',
    'public.gla_task_mark_tab_events_seen(uuid,text)',
    'public.gla_task_emit_due_reminders()'
  ] loop
    fn := to_regprocedure(sig);
    if fn is null or not has_function_privilege('service_role',fn,'execute')
       or has_function_privilege('authenticated',fn,'execute')
       or has_function_privilege('anon',fn,'execute') then
      raise exception 'Review GlaTask function grants for %',sig;
    end if;
    if exists (select from pg_proc p join pg_proc other on other.proname=p.proname
       and other.pronamespace=p.pronamespace and other.oid<>p.oid where p.oid=fn) then
      raise exception 'Unexpected overload of %. Review and reconcile manually',sig;
    end if;
  end loop;
end;
$permissions$;
notify pgrst, 'reload schema';
commit;
