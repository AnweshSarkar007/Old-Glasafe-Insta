-- Atomic, privileged GlaTask write boundary. Apply after the base schema or
-- workflow migration. Backend derives p_actor_id from requireAuth; browser roles
-- have no EXECUTE grant. Service-role queries must not write these tables directly.
begin;

alter table public.gla_task_notifications add column if not exists tab_seen_at timestamptz;
alter table public.gla_task_submissions alter column execution_link drop not null;
alter table public.gla_task_submissions add column if not exists proof_text text;
alter table public.gla_task_submissions add column if not exists proof_links jsonb not null default '[]'::jsonb;
alter table public.gla_task_submissions add column if not exists attachment_path text;
alter table public.gla_task_submissions add column if not exists attachment_name text;
alter table public.gla_task_submissions add column if not exists attachment_content_type text;
alter table public.gla_task_submissions add column if not exists attachment_size bigint;

create or replace function public.gla_task_write(p_actor_id uuid, p_action text, p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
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
  if p_action in ('pause','resume','stop_for_submission') then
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
    if v_actor.gla_task_role<>'ADMIN' and v_assignee_id<>p_actor_id then
      if v_actor.gla_task_role<>'MANAGER' or not (v_category=any(coalesce(v_actor.gla_task_categories,'{}'))) or not exists (
        select 1 from public.gla_task_manager_memberships m
        where m.manager_id=p_actor_id and m.employee_id=v_assignee_id and m.category=v_category and m.is_active
      ) then raise exception using errcode='42501', message='You are not authorised to assign tasks to this employee under the selected category.'; end if;
      select m.id into v_membership_id from public.gla_task_manager_memberships m where m.manager_id=p_actor_id and m.employee_id=v_assignee_id and m.category=v_category and m.is_active order by m.team_key,m.id limit 1;
    elsif v_actor.gla_task_role<>'ADMIN' and v_assignee_id=p_actor_id then
      if v_actor.gla_task_role='MANAGER' then
        if not (v_category=any(coalesce(v_actor.gla_task_categories,'{}')) or exists (
          select 1 from public.gla_task_manager_memberships m where m.employee_id=p_actor_id and m.category=v_category and m.is_active
        )) then raise exception using errcode='42501', message='You cannot assign a task in this category'; end if;
      else
        select m.id into v_membership_id from public.gla_task_manager_memberships m where m.employee_id=p_actor_id and m.category=v_category and m.is_active order by m.manager_id,m.team_key,m.id limit 1;
        if v_membership_id is null then raise exception using errcode='42501', message='You cannot assign a task in this category'; end if;
      end if;
    end if;
    if v_actor.gla_task_role='ADMIN' then
      select id into v_admin_id from public.employee_users where id='7c78167a-0f1d-493a-abdc-d103eacfbb2d' and lower(email)='anshul@glasafe.com' and gla_task_role='ADMIN' and is_active;
      v_approver_id := case
        when v_assignee_id=p_actor_id then null
        when lower(trim(coalesce(v_actor.designation,''))) in ('tech','technology') then coalesce(v_admin_id,nullif(p_payload->>'approver_id','')::uuid)
        else coalesce(nullif(p_payload->>'approver_id','')::uuid,p_actor_id)
      end;
      if v_approver_id<>p_actor_id then
        if v_approver_id=v_admin_id then
          select * into v_approver from public.employee_users where id=v_approver_id and is_active and gla_task_role='ADMIN';
        else
          select * into v_approver from public.employee_users where id=v_approver_id and is_active and gla_task_role='MANAGER' and v_category=any(coalesce(gla_task_categories,'{}'));
        end if;
        if not found or v_approver_id=v_assignee_id then raise exception using errcode='22023', message='Choose an eligible active reviewer who is not the assignee'; end if;
      end if;
      if lower(trim(coalesce(v_actor.designation,''))) in ('tech','technology') and v_admin_id is null and v_approver_id is not null and v_reason is null then raise exception using errcode='22023', message='Provide a reason for delegating because Anshul is unavailable'; end if;
    elsif v_actor.gla_task_role='MANAGER' and v_assignee_id<>p_actor_id then
      v_approver_id := p_actor_id;
    elsif v_actor.gla_task_role='MANAGER' then
      v_approver_id := null;
    else
      if v_assignee_id<>p_actor_id then
        raise exception using errcode='42501', message='Employees can only assign tasks to themselves';
      end if;
      v_approver_id := null;
    end if;
    if v_approver_id is null and v_assignee_id<>p_actor_id then
      raise exception using errcode='22023', message='No eligible approver is configured';
    end if;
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

  if p_action='start' then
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
    v_proof_text := nullif(trim(p_payload->>'proof_text'),'');
    v_proof_links := coalesce(p_payload->'proof_links','[]'::jsonb);
    if jsonb_typeof(v_proof_links)<>'array' or jsonb_array_length(v_proof_links)>5 then raise exception using errcode='22023', message='Provide no more than five proof links'; end if;
    if exists(select 1 from jsonb_array_elements_text(v_proof_links) l(value)
      where length(l.value)>2048 or l.value !~* '^https?://[^/@?#[:space:]]+([/?#][^[:space:]]*)?$') then
      raise exception using errcode='22023', message='Proof links must be valid HTTP or HTTPS URLs without credentials, up to 2,048 characters';
    end if;
    if v_proof_text is not null and length(v_proof_text)>80 then raise exception using errcode='22023', message='Proof text must be 80 characters or fewer'; end if;
    v_attachment_path := nullif(trim(p_payload->>'attachment_path'),'');
    v_attachment_name := nullif(trim(p_payload->>'attachment_name'),'');
    v_attachment_type := nullif(trim(p_payload->>'attachment_content_type'),'');
    v_attachment_size := nullif(p_payload->>'attachment_size','')::bigint;
    if (v_attachment_path is null) <> (v_attachment_name is null) or (v_attachment_path is null) <> (v_attachment_size is null) then raise exception using errcode='22023', message='Attachment metadata is incomplete'; end if;
    if v_attachment_path is not null and (v_attachment_path !~ ('^'||v_task_id::text||'/'||p_actor_id::text||'/') or v_attachment_size<1 or v_attachment_size>2097152 or lower(split_part(v_attachment_name,'.',array_length(string_to_array(v_attachment_name,'.'),1))) not in ('pdf','docx','xlsx','csv','txt')) then raise exception using errcode='22023', message='Attachment must be your uploaded PDF, DOCX, XLSX, CSV or TXT file up to 2 MB'; end if;
    if coalesce(length(v_proof_text),0)=0 and jsonb_array_length(v_proof_links)=0 and v_attachment_path is null then raise exception using errcode='22023', message='Submission proof is required'; end if;
    if (v_proof_text is not null and (jsonb_array_length(v_proof_links)>0 or v_attachment_path is not null)) or (jsonb_array_length(v_proof_links)>0 and v_attachment_path is not null) then raise exception using errcode='22023', message='Choose one proof format: text, links, or one file'; end if;
    v_link := v_proof_links->>0;
    update public.gla_task_time_sessions set ended_at=v_now where task_id=v_task_id and worker_id=p_actor_id and ended_at is null;
    if not found and not exists(select 1 from public.gla_task_time_sessions where task_id=v_task_id and worker_id=p_actor_id) then raise exception using errcode='22023', message='Start the task before submitting'; end if;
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
    end if;
  elsif p_action in ('approve','request_changes') then
    if v_task.status<>'waiting_approval' or p_actor_id<>v_task.approver_id then raise exception using errcode='42501', message='You are not the designated approver for this submission'; end if;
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
    if exists(select 1 from public.gla_task_events where task_id=v_task_id and event_type='work_started') then raise exception using errcode='22023', message='A task cannot be changed after work has started'; end if;
    if v_task.status in ('completed','cancelled') then raise exception using errcode='22023', message='Completed and cancelled tasks are read-only. Create a new task for further work.'; end if;
    if v_task.status='waiting_approval' then raise exception using errcode='22023', message='Task planning is frozen while waiting for approval'; end if;
    if v_task.status='needs_changes' and (p_actor_id<>v_task.task_giver_id or v_actor.gla_task_role='ADMIN') then raise exception using errcode='42501', message='Only the original giver can edit planning while changes are requested'; end if;
    if v_task.status not in ('not_started','needs_changes') then raise exception using errcode='22023', message='Task planning cannot be edited in this status'; end if;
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
      if v_task.assigned_to<>v_task.task_giver_id then
        if not (p_payload ? 'approver_id') then raise exception using errcode='22023', message='Select a destination-category manager reviewer'; end if;
        select * into v_approver from public.employee_users where id=v_approver_id and is_active and gla_task_role='MANAGER' and (p_payload->>'category')=any(coalesce(gla_task_categories,'{}'));
        if not found or (v_target.gla_task_role<>'ADMIN' and not exists(select 1 from public.gla_task_manager_memberships m where m.manager_id=v_approver_id and m.employee_id=v_task.assigned_to and m.category=p_payload->>'category' and m.is_active)) then raise exception using errcode='22023', message='Select an eligible destination-category manager reviewer'; end if;
      end if;
    end if;
    if p_payload ? 'time_needed_minutes' and coalesce((p_payload->>'time_needed_minutes')::integer,0)<=0 then raise exception using errcode='22023', message='Time needed must be positive'; end if;
    if p_payload ? 'time_needed_minutes' and (p_payload->>'time_needed_minutes')::integer>7200 then raise exception using errcode='22023', message='Time needed cannot exceed 7,200 minutes'; end if;
    if p_payload ? 'task_name' and nullif(trim(p_payload->>'task_name'),'') is not null and length(trim(p_payload->>'task_name'))>50 then raise exception using errcode='22023', message='Task name cannot exceed 50 characters'; end if;
    if p_payload ? 'submission_deadline' and nullif(p_payload->>'submission_deadline','') is null then raise exception using errcode='22023', message='Submission deadline is required'; end if;
    if p_payload ? 'approver_id' and v_actor.gla_task_role<>'ADMIN' then raise exception using errcode='42501', message='Only an admin can set the approver'; end if;
    if p_payload ? 'approver_id' then
      v_approver_id := nullif(p_payload->>'approver_id','')::uuid;
      select * into v_approver from public.employee_users where id=v_approver_id and is_active and gla_task_role in ('MANAGER','ADMIN');
      if not found or v_approver_id=v_task.assigned_to then raise exception using errcode='22023', message='Choose an active approver other than the assignee'; end if;
      if v_reason is null then raise exception using errcode='22023', message='Approver change requires a reason'; end if;
    end if;
    v_link := case when p_payload ? 'task_link' then nullif(trim(p_payload->>'task_link'),'') else v_task.task_link end;
    if v_link is not null and (length(v_link)>2048 or v_link !~* '^https?://[^/@?#[:space:]]+([/?#][^[:space:]]*)?$') then raise exception using errcode='22023', message='Task link must be HTTP or HTTPS'; end if;
    update public.gla_tasks set task_name=coalesce(nullif(trim(p_payload->>'task_name'),''),task_name),task_link=v_link,submission_deadline=case when p_payload ? 'submission_deadline' then (p_payload->>'submission_deadline')::timestamptz else submission_deadline end,time_needed_minutes=case when p_payload ? 'time_needed_minutes' then (p_payload->>'time_needed_minutes')::integer else time_needed_minutes end,category=case when p_payload ? 'category' then p_payload->>'category' else category end,assignment_membership_id=case when p_payload ? 'category' and p_payload->>'category' is distinct from category then v_membership_id else assignment_membership_id end,approver_id=case when p_payload ? 'category' and p_payload->>'category' is distinct from category and assigned_to=task_giver_id then null when p_payload ? 'approver_id' then v_approver_id else approver_id end,updated_at=v_now,version=version+1 where id=v_task_id returning * into v_task;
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
    if exists(select 1 from public.gla_task_events where task_id=v_task_id and event_type='work_started') then raise exception using errcode='22023', message='A task cannot be changed after work has started'; end if;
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
    if v_category is distinct from v_task.category and v_assignee_id<>v_task.task_giver_id and v_target.gla_task_role<>'ADMIN'
      and not (v_target.gla_task_role='MANAGER' and v_category=any(coalesce(v_target.gla_task_categories,'{}')))
      and not exists(select 1 from public.gla_task_manager_memberships m where m.employee_id=v_assignee_id and m.category=v_category and m.is_active)
    then raise exception using errcode='42501', message='The replacement is not eligible in the destination category'; end if;
    if v_actor.gla_task_role<>'ADMIN' and (v_actor.gla_task_role<>'MANAGER' or not (v_category=any(coalesce(v_actor.gla_task_categories,'{}'))) or not exists(select 1 from public.gla_task_manager_memberships m where m.manager_id=p_actor_id and m.employee_id=v_assignee_id and m.category=v_category and m.is_active)) then raise exception using errcode='42501', message='No active membership for this recipient and category'; end if;
    v_membership_id := null;
    if v_actor.gla_task_role<>'ADMIN' and v_assignee_id<>p_actor_id then
      select m.id into v_membership_id from public.gla_task_manager_memberships m where m.manager_id=p_actor_id and m.employee_id=v_assignee_id and m.category=v_category and m.is_active order by m.team_key,m.id limit 1;
    end if;
    if v_assignee_id=v_task.task_giver_id then
      v_approver_id := null;
    elsif v_category is distinct from v_task.category then
      if v_actor.gla_task_role<>'ADMIN' then raise exception using errcode='42501', message='Only an Admin can transfer categories'; end if;
      select * into v_approver from public.employee_users where id=v_approver_id and is_active and gla_task_role='MANAGER' and v_category=any(coalesce(gla_task_categories,'{}'));
      if not found or (v_target.gla_task_role<>'ADMIN' and not exists(select 1 from public.gla_task_manager_memberships m where m.manager_id=v_approver_id and m.employee_id=v_assignee_id and m.category=v_category and m.is_active)) then raise exception using errcode='22023', message='Select an eligible destination-category manager reviewer'; end if;
    else
      v_approver_id := coalesce(v_task.approver_id,v_approver_id);
      if v_approver_id is not null and (v_approver_id=v_assignee_id or not exists(select 1 from public.employee_users where id=v_approver_id and is_active and gla_task_role in ('MANAGER','ADMIN'))) then raise exception using errcode='22023', message='The existing reviewer is not eligible for the new assignee'; end if;
    end if;
    update public.gla_task_time_sessions set ended_at=v_now where task_id=v_task_id and ended_at is null;
    update public.gla_task_submissions set decision='superseded',reviewed_by=p_actor_id,reviewed_at=v_now,feedback=coalesce(feedback,'Superseded by reassignment') where task_id=v_task_id and decision is null;
    v_old := jsonb_build_object('assigned_to',v_task.assigned_to,'approver_id',v_task.approver_id,'category',v_task.category);
    update public.gla_tasks set assigned_to=v_assignee_id,approver_id=v_approver_id,assignment_membership_id=v_membership_id,category=v_category,status='not_started',updated_at=v_now,version=version+1 where id=v_task_id returning * into v_task;
    update public.gla_tasks set legacy_review_required=(category is null or time_needed_minutes is null or time_needed_minutes<=0 or (approver_id is null and task_giver_id is distinct from assigned_to)) where id=v_task_id returning * into v_task;
    insert into public.gla_task_events(task_id,actor_id,event_type,reason,details) values(v_task_id,p_actor_id,'reassigned',v_reason,jsonb_build_object('before',v_old,'after',jsonb_build_object('assigned_to',v_task.assigned_to,'approver_id',v_task.approver_id,'category',v_task.category)));
    for v_recipient in select distinct recipient_id from unnest(array[(v_old->>'assigned_to')::uuid,v_task.assigned_to,v_task.task_giver_id,(v_old->>'approver_id')::uuid,v_task.approver_id]) as recipients(recipient_id) where recipient_id is not null and recipient_id<>p_actor_id loop
      v_recipient_roles := '{}'; v_can_open := false; v_message := 'Task assignment changed.';
      if v_recipient.recipient_id=v_task.assigned_to then v_recipient_roles:=array_append(v_recipient_roles,'assignee'); v_can_open:=true; v_message:='A task has been assigned to you.'; end if;
      if v_recipient.recipient_id=(v_old->>'assigned_to')::uuid and v_recipient.recipient_id<>v_task.assigned_to then v_recipient_roles:=array_append(v_recipient_roles,'former_worker'); v_message:='This task has been reassigned to another employee.'; end if;
      if v_recipient.recipient_id=v_task.task_giver_id then v_recipient_roles:=array_append(v_recipient_roles,'task_giver'); v_can_open:=true; v_message:='A task you gave has been reassigned.'; end if;
      if v_old->>'approver_id' is not null and v_recipient.recipient_id=(v_old->>'approver_id')::uuid and v_recipient.recipient_id<>v_task.approver_id then v_recipient_roles:=array_append(v_recipient_roles,'former_reviewer'); v_message:='A task has been reassigned to another reviewer.'; end if;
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
    if v_actor.gla_task_role<>'ADMIN' then raise exception using errcode='42501', message='Admin access required to delegate approvals'; end if;
    if v_task.status<>'waiting_approval' then raise exception using errcode='22023', message='Only a pending approval can be delegated'; end if;
    select * into v_submission from public.gla_task_submissions where task_id=v_task_id and decision is null order by version desc limit 1 for update;
    if not found then raise exception using errcode='22023', message='No pending submission to delegate'; end if;
    v_approver_id := nullif(p_payload->>'approver_id','')::uuid;
    select * into v_approver from public.employee_users where id=v_approver_id and is_active and gla_task_role='MANAGER' and v_task.category=any(coalesce(gla_task_categories,'{}'));
    if not found or v_approver_id in (v_task.assigned_to,v_task.approver_id) or v_reason is null then raise exception using errcode='22023', message='Choose a different active category manager other than the assignee and provide a reason'; end if;
    v_old := jsonb_build_object('approver_id',v_task.approver_id);
    update public.gla_tasks set approver_id=v_approver_id,updated_at=v_now,version=version+1 where id=v_task_id returning * into v_task;
    update public.gla_tasks set legacy_review_required=(category is null or time_needed_minutes is null or time_needed_minutes<=0 or approver_id is null) where id=v_task_id returning * into v_task;
    insert into public.gla_task_events(task_id,actor_id,event_type,reason,details) values(v_task_id,p_actor_id,'approval_delegated',v_reason,jsonb_build_object('before',v_old,'after',jsonb_build_object('approver_id',v_approver_id)));
    if v_approver_id<>p_actor_id then perform public.gla_task_notify(v_approver_id,v_task.id,'approval_delegation','approval_delegation:'||v_task.id::text||':'||v_task.version::text||':'||v_approver_id::text,jsonb_build_object('message','A task has been delegated to you for approval.','actor_id',p_actor_id,'assigned_to',v_task.assigned_to,'recipient_roles',jsonb_build_array('new_reviewer'),'can_open',true)); end if;
    if v_task.assigned_to not in (p_actor_id,v_approver_id) then perform public.gla_task_notify(v_task.assigned_to,v_task.id,'approval_delegation','approval_delegation:'||v_task.id::text||':'||v_task.version::text||':'||v_task.assigned_to::text,jsonb_build_object('message','Your task''s approver has been changed to '||coalesce(v_approver.gla_task_display_name,v_approver.employee_name)||'.','actor_id',p_actor_id,'assigned_to',v_task.assigned_to,'recipient_roles',jsonb_build_array('assignee'),'can_open',true)); end if;
    if v_task.task_giver_id not in (p_actor_id,v_approver_id,v_task.assigned_to) then perform public.gla_task_notify(v_task.task_giver_id,v_task.id,'approval_delegation','approval_delegation:'||v_task.id::text||':'||v_task.version::text||':'||v_task.task_giver_id::text,jsonb_build_object('message','The reviewer for your assigned task has been changed to '||coalesce(v_approver.gla_task_display_name,v_approver.employee_name)||'.','actor_id',p_actor_id,'assigned_to',v_task.assigned_to,'recipient_roles',jsonb_build_array('task_giver'),'can_open',true)); end if;
    if v_old->>'approver_id' is not null and (v_old->>'approver_id')::uuid not in (p_actor_id,v_approver_id,v_task.assigned_to,v_task.task_giver_id) then perform public.gla_task_notify((v_old->>'approver_id')::uuid,v_task.id,'approval_delegation','approval_delegation:'||v_task.id::text||':'||v_task.version::text||':'||(v_old->>'approver_id'),jsonb_build_object('message','This task has been reassigned to another reviewer.','actor_id',p_actor_id,'assigned_to',v_task.assigned_to,'recipient_roles',jsonb_build_array('former_reviewer'),'can_open',false)); end if;
  elsif p_action='override_review' then
    raise exception using errcode='42501', message='Review overrides are disabled; only the designated reviewer may decide.';
  elsif p_action='comment' then
    if p_actor_id not in (v_task.task_giver_id,v_task.assigned_to,v_task.approver_id) and v_actor.gla_task_role<>'ADMIN' then raise exception using errcode='42501', message='Task participant access required'; end if;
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
returns boolean language plpgsql security definer set search_path=pg_catalog,public as $$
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
returns integer language plpgsql security definer set search_path=pg_catalog,public as $$
declare v_updated integer;
begin
  if not exists(select 1 from public.employee_users where id=p_actor_id and is_active) then raise exception using errcode='42501', message='Active account required'; end if;
  update public.gla_task_notifications set read_at=coalesce(read_at,clock_timestamp())
  where recipient_id=p_actor_id and id=any(coalesce(p_notification_ids,'{}'::uuid[]));
  get diagnostics v_updated=row_count;
  return v_updated;
end;
$$;

create or replace function public.gla_task_mark_task_badges_seen(p_actor_id uuid,p_notification_ids uuid[])
returns integer language plpgsql security definer set search_path=pg_catalog,public as $$
declare v_updated integer;
begin
  if not exists(select 1 from public.employee_users where id=p_actor_id and is_active) then raise exception using errcode='42501', message='Active account required'; end if;
  update public.gla_task_notifications n set tab_seen_at=clock_timestamp()
  where n.recipient_id=p_actor_id and n.id=any(coalesce(p_notification_ids,'{}'::uuid[])) and n.tab_seen_at is null
    and n.notification_type in ('assignment','reassignment','planning_change','approval_delegation','rework','approval','comment','deadline_soon','overdue')
    and exists(select 1 from public.gla_tasks t where t.id=n.task_id and t.assigned_to=p_actor_id and t.status not in ('completed','cancelled'));
  get diagnostics v_updated=row_count;
  return v_updated;
end;
$$;

create or replace function public.gla_task_mark_tab_events_seen(p_actor_id uuid,p_section text)
returns integer language plpgsql security definer set search_path=pg_catalog,public as $$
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
      n.details->'recipient_roles' ? 'approver' or n.details->'recipient_roles' ? 'new_reviewer'
      or (not (n.details ? 'recipient_roles') and exists(select 1 from public.gla_tasks t where t.id=n.task_id and t.approver_id=p_actor_id))
    ))
  );
  get diagnostics v_updated=row_count;
  return v_updated;
end;
$$;

create or replace function public.gla_task_emit_due_reminders()
returns integer language plpgsql security definer set search_path=pg_catalog,public as $$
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
revoke all on function public.gla_task_mark_task_badges_seen(uuid,uuid[]) from public,anon,authenticated;
revoke all on function public.gla_task_mark_tab_events_seen(uuid,text) from public,anon,authenticated;
revoke all on function public.gla_task_emit_due_reminders() from public,anon,authenticated;
grant execute on function public.gla_task_notify(uuid,uuid,text,text,jsonb) to service_role;
grant execute on function public.gla_task_mark_notifications_read(uuid,uuid[]) to service_role;
grant execute on function public.gla_task_mark_task_badges_seen(uuid,uuid[]) to service_role;
grant execute on function public.gla_task_mark_tab_events_seen(uuid,text) to service_role;
grant execute on function public.gla_task_emit_due_reminders() to service_role;

revoke all on function public.gla_task_write(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.gla_task_write(uuid,text,jsonb) to service_role;

commit;
