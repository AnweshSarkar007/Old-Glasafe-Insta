-- Atomic, privileged GlaTask write boundary. Apply after the base schema or
-- workflow migration. Backend derives p_actor_id from requireAuth; browser roles
-- have no EXECUTE grant. Service-role queries must not write these tables directly.
begin;

alter table public.gla_task_notifications add column if not exists tab_seen_at timestamptz;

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
  v_reason text;
  v_feedback text;
  v_old jsonb;
  v_new jsonb;
  v_submission public.gla_task_submissions%rowtype;
  v_session public.gla_task_time_sessions%rowtype;
  v_now timestamptz := clock_timestamp();
begin
  if p_actor_id is null or p_action is null or p_payload is null then
    raise exception using errcode='22023', message='Invalid task operation';
  end if;
  select * into v_actor from public.employee_users where id=p_actor_id and is_active=true for share;
  if not found then raise exception using errcode='42501', message='Active account required'; end if;
  if v_actor.gla_task_role not in ('EMPLOYEE','MANAGER','ADMIN') then
    raise exception using errcode='42501', message='GlaTask role required';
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
    if length(trim(coalesce(p_payload->>'task_name',''))) not between 1 and 500 then
      raise exception using errcode='22023', message='Task name is required';
    end if;
    if coalesce((p_payload->>'time_needed_minutes')::integer,0) <= 0 then
      raise exception using errcode='22023', message='Time needed must be a positive number of minutes';
    end if;
    if nullif(p_payload->>'submission_deadline','') is null then
      raise exception using errcode='22023', message='Submission deadline is required';
    end if;
    select * into v_target from public.employee_users where id=v_assignee_id and is_active=true;
    if not found then raise exception using errcode='22023', message='Choose an active employee'; end if;
    if v_actor.gla_task_role<>'ADMIN' and v_assignee_id<>p_actor_id then
      if v_actor.gla_task_role<>'MANAGER' or not (v_category=any(coalesce(v_actor.gla_task_categories,'{}'))) or not exists (
        select 1 from public.gla_task_manager_memberships m
        where m.manager_id=p_actor_id and m.employee_id=v_assignee_id and m.category=v_category and m.is_active
      ) then raise exception using errcode='42501', message='No active manager membership for this employee and category'; end if;
      select m.id into v_membership_id from public.gla_task_manager_memberships m where m.manager_id=p_actor_id and m.employee_id=v_assignee_id and m.category=v_category and m.is_active order by m.team_key,m.id limit 1;
    elsif v_actor.gla_task_role<>'ADMIN' and v_assignee_id=p_actor_id then
      if v_actor.gla_task_role='MANAGER' then
        if not (v_category=any(coalesce(v_actor.gla_task_categories,'{}')) or exists (
          select 1 from public.gla_task_manager_memberships m where m.employee_id=p_actor_id and m.category=v_category and m.is_active
        )) then raise exception using errcode='42501', message='You cannot assign a task in this category'; end if;
      elsif not exists (
        select 1 from public.gla_task_manager_memberships m where m.employee_id=p_actor_id and m.category=v_category and m.is_active
      ) then raise exception using errcode='42501', message='You cannot assign a task in this category'; end if;
    end if;
    if v_actor.gla_task_role='ADMIN' then
      select id into v_admin_id from public.employee_users where id='7c78167a-0f1d-493a-abdc-d103eacfbb2d' and lower(email)='anshul@glasafe.com' and gla_task_role='ADMIN' and is_active;
      v_approver_id := coalesce(nullif(p_payload->>'approver_id','')::uuid,p_actor_id);
      if v_approver_id<>p_actor_id then
        select * into v_approver from public.employee_users where id=v_approver_id and is_active and gla_task_role='MANAGER';
        if not found or v_approver_id=v_assignee_id then raise exception using errcode='22023', message='Choose an active manager who is not the assignee'; end if;
      end if;
    elsif v_actor.gla_task_role='MANAGER' and v_assignee_id<>p_actor_id then
      v_approver_id := p_actor_id;
    elsif v_actor.gla_task_role='MANAGER' then
      select id into v_admin_id from public.employee_users where id='7c78167a-0f1d-493a-abdc-d103eacfbb2d' and lower(email)='anshul@glasafe.com' and gla_task_role='ADMIN' and is_active;
      v_approver_id := v_admin_id;
    else
      if v_assignee_id<>p_actor_id then
        raise exception using errcode='42501', message='Employees can only assign tasks to themselves';
      end if;
      v_approver_id := null;
    end if;
    if v_approver_id is null and not (v_actor.gla_task_role='EMPLOYEE' and v_assignee_id=p_actor_id) then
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
      insert into public.gla_task_events(task_id,actor_id,event_type,details) values(v_task.id,p_actor_id,'created',jsonb_build_object('assigned_to',v_assignee_id,'approver_id',v_approver_id,'category',v_category));
      perform public.gla_task_notify(v_assignee_id,v_task.id,'assignment','assignment:'||v_task.id::text||':'||v_task.version::text||':'||v_assignee_id::text,jsonb_build_object('task_name',v_task.task_name,'actor_id',p_actor_id,'assigned_to',v_assignee_id,'recipient_roles',jsonb_build_array('assignee')));
      if v_task.task_giver_id<>v_assignee_id then perform public.gla_task_notify(v_task.task_giver_id,v_task.id,'assignment','assignment:'||v_task.id::text||':'||v_task.version::text||':'||v_task.task_giver_id::text,jsonb_build_object('task_name',v_task.task_name,'actor_id',p_actor_id,'assigned_to',v_assignee_id,'recipient_roles',jsonb_build_array('task_giver'))); end if;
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
  if p_action in ('start','resume') and p_actor_id=v_task.assigned_to then
    select * into v_session from public.gla_task_time_sessions where worker_id=p_actor_id and ended_at is null;
    if found and v_session.task_id=v_task_id then return to_jsonb(v_task); end if;
  elsif p_action='pause' and p_actor_id=v_task.assigned_to and v_task.status='in_progress' then
    if not exists(select 1 from public.gla_task_time_sessions where worker_id=p_actor_id and task_id=v_task_id and ended_at is null) then return to_jsonb(v_task); end if;
  end if;
  if v_task.legacy_review_required and v_actor.gla_task_role<>'ADMIN' then raise exception using errcode='42501', message='This legacy task needs admin review before work can continue'; end if;
  if nullif(p_payload->>'version','') is null then raise exception using errcode='22023', message='Task version is required'; end if;
  if (p_payload->>'version')::integer<>v_task.version then
    raise exception using errcode='40001', message='Task changed elsewhere; reload and try again';
  end if;

  if p_action in ('start','resume') then
    if p_actor_id<>v_task.assigned_to then raise exception using errcode='42501', message='Only the current assignee can work on this task'; end if;
    if v_task.status not in ('not_started','needs_changes','in_progress') then raise exception using errcode='22023', message='This task cannot be started in its current state'; end if;
    select * into v_session from public.gla_task_time_sessions where worker_id=p_actor_id and ended_at is null for update;
    if found then
      if v_session.task_id=v_task_id then return to_jsonb(v_task); end if;
      raise exception using errcode='23505', message='Pause or submit your currently running task first';
    end if;
    insert into public.gla_task_time_sessions(task_id,worker_id,started_at) values(v_task_id,p_actor_id,v_now);
    update public.gla_tasks set status='in_progress',updated_at=v_now,version=version+1 where id=v_task_id returning * into v_task;
    insert into public.gla_task_events(task_id,actor_id,event_type) values(v_task_id,p_actor_id,'work_started');
  elsif p_action='pause' then
    if p_actor_id<>v_task.assigned_to or v_task.status<>'in_progress' then raise exception using errcode='42501', message='Only the assignee can pause active work'; end if;
    update public.gla_task_time_sessions set ended_at=v_now where task_id=v_task_id and worker_id=p_actor_id and ended_at is null;
    if not found then return to_jsonb(v_task); end if;
    update public.gla_tasks set updated_at=v_now,version=version+1 where id=v_task_id returning * into v_task;
    insert into public.gla_task_events(task_id,actor_id,event_type) values(v_task_id,p_actor_id,'work_paused');
  elsif p_action='stop_for_submission' then
    if p_actor_id<>v_task.assigned_to or v_task.status<>'in_progress' then raise exception using errcode='42501', message='Only the assignee can stop active work for submission'; end if;
    update public.gla_task_time_sessions set ended_at=v_now where task_id=v_task_id and worker_id=p_actor_id and ended_at is null;
    if not found then return to_jsonb(v_task); end if;
    update public.gla_tasks set updated_at=v_now,version=version+1 where id=v_task_id returning * into v_task;
    insert into public.gla_task_events(task_id,actor_id,event_type) values(v_task_id,p_actor_id,'submission_prepared');
  elsif p_action='submit' then
    v_request_id := nullif(p_payload->>'request_id','')::uuid;
    if v_request_id is null then raise exception using errcode='22023', message='Submission request ID is required'; end if;
    select * into v_submission from public.gla_task_submissions where task_id=v_task_id and request_id=v_request_id;
    if found then return jsonb_build_object('task',to_jsonb(v_task),'submission',to_jsonb(v_submission)); end if;
    if p_actor_id<>v_task.assigned_to or v_task.status<>'in_progress' then raise exception using errcode='42501', message='Only the assignee can submit active work'; end if;
    v_link := nullif(trim(p_payload->>'execution_link'),'');
    if v_link is null or length(v_link)>2048 or v_link !~* '^https?://[^/@?#[:space:]]+([/?#][^[:space:]]*)?$' then raise exception using errcode='22023', message='Execution Link must be a valid HTTP or HTTPS URL'; end if;
    update public.gla_task_time_sessions set ended_at=v_now where task_id=v_task_id and worker_id=p_actor_id and ended_at is null;
    if not found and not exists(select 1 from public.gla_task_time_sessions where task_id=v_task_id and worker_id=p_actor_id) then raise exception using errcode='22023', message='Start the task before submitting'; end if;
    select coalesce(max(version),0)+1 into v_submission_version from public.gla_task_submissions where task_id=v_task_id;
    insert into public.gla_task_submissions(task_id,version,execution_link,request_id,submitted_by,submitted_at)
    values(v_task_id,v_submission_version,v_link,v_request_id,p_actor_id,v_now) returning * into v_submission;
    if v_actor.gla_task_role='EMPLOYEE' and v_task.task_giver_id=p_actor_id and v_task.assigned_to=p_actor_id and v_task.approver_id is null then
      update public.gla_tasks set status='completed',submitted_at=v_now,completed_at=v_now,updated_at=v_now,version=version+1 where id=v_task_id returning * into v_task;
      insert into public.gla_task_events(task_id,actor_id,event_type,details)
      values(v_task_id,p_actor_id,'self_auto_completed',jsonb_build_object('submission_id',v_submission.id,'submission_version',v_submission.version,'completion_mode','no_approval'));
    else
      update public.gla_tasks set status='waiting_approval',submitted_at=v_now,updated_at=v_now,version=version+1 where id=v_task_id returning * into v_task;
      insert into public.gla_task_events(task_id,actor_id,event_type,details) values(v_task_id,p_actor_id,'submitted',jsonb_build_object('submission_id',v_submission.id,'submission_version',v_submission.version));
      perform public.gla_task_notify(v_task.approver_id,v_task.id,'submission','submission:'||v_submission.id::text||':'||v_task.approver_id::text,jsonb_build_object('task_name',v_task.task_name,'actor_id',p_actor_id,'submission_id',v_submission.id,'assigned_to',v_task.assigned_to,'recipient_roles',case when v_task.task_giver_id=v_task.approver_id then jsonb_build_array('approver','task_giver') else jsonb_build_array('approver') end));
      if v_task.task_giver_id<>v_task.approver_id then perform public.gla_task_notify(v_task.task_giver_id,v_task.id,'submission','submission:'||v_submission.id::text||':'||v_task.task_giver_id::text,jsonb_build_object('task_name',v_task.task_name,'actor_id',p_actor_id,'submission_id',v_submission.id,'assigned_to',v_task.assigned_to,'recipient_roles',jsonb_build_array('task_giver'))); end if;
    end if;
  elsif p_action in ('approve','request_changes') then
    if v_task.status<>'waiting_approval' or (p_actor_id<>v_task.approver_id and v_actor.gla_task_role<>'ADMIN') then raise exception using errcode='42501', message='You are not the approver for this submission'; end if;
    if p_actor_id=v_task.assigned_to and v_actor.gla_task_role<>'ADMIN' then raise exception using errcode='42501', message='You cannot approve your own work'; end if;
    if p_actor_id<>v_task.approver_id and v_reason is null then raise exception using errcode='22023', message='Admin review override requires a reason'; end if;
    select * into v_submission from public.gla_task_submissions where task_id=v_task_id and decision is null order by version desc limit 1 for update;
    if not found then raise exception using errcode='22023', message='No pending submission to review'; end if;
    v_feedback := nullif(trim(p_payload->>'feedback'),'');
    if p_action='request_changes' and v_feedback is null then raise exception using errcode='22023', message='Feedback is required when requesting changes'; end if;
    update public.gla_task_submissions set decision=case when p_action='approve' then 'approved' else 'changes_requested' end,reviewed_by=p_actor_id,reviewed_at=v_now,feedback=v_feedback where id=v_submission.id returning * into v_submission;
    update public.gla_tasks set status=case when p_action='approve' then 'completed' else 'needs_changes' end,completed_at=case when p_action='approve' then v_now else null end,updated_at=v_now,version=version+1 where id=v_task_id returning * into v_task;
    insert into public.gla_task_events(task_id,actor_id,event_type,reason,details) values(v_task_id,p_actor_id,case when v_actor.gla_task_role='ADMIN' and p_actor_id=v_task.assigned_to and p_action='approve' then 'admin_self_completed' else p_action end,v_reason,jsonb_build_object('submission_id',v_submission.id,'feedback',v_feedback,'override',p_actor_id<>v_task.approver_id));
    perform public.gla_task_notify(v_task.assigned_to,v_task.id,case when p_action='approve' then 'approval' else 'rework' end,p_action||':'||v_submission.id::text||':'||v_task.assigned_to::text,jsonb_build_object('task_name',v_task.task_name,'actor_id',p_actor_id,'feedback',v_feedback,'assigned_to',v_task.assigned_to,'recipient_roles',jsonb_build_array('assignee')));
    if p_action='approve' and v_task.task_giver_id<>v_task.assigned_to then perform public.gla_task_notify(v_task.task_giver_id,v_task.id,'approval','approve:'||v_submission.id::text||':'||v_task.task_giver_id::text,jsonb_build_object('task_name',v_task.task_name,'actor_id',p_actor_id,'assigned_to',v_task.assigned_to,'recipient_roles',jsonb_build_array('task_giver'))); end if;
  elsif p_action='update_planning' then
    if v_task.status in ('completed','cancelled') and v_actor.gla_task_role<>'ADMIN' then raise exception using errcode='22023', message='Only an admin can make an explicit change to a closed task'; end if;
    if p_actor_id<>v_task.task_giver_id and v_actor.gla_task_role<>'ADMIN' then raise exception using errcode='42501', message='Only the original giver can edit task planning'; end if;
    if p_actor_id<>v_task.task_giver_id and v_reason is null then raise exception using errcode='22023', message='Admin changes require a reason'; end if;
    v_old := jsonb_build_object('task_name',v_task.task_name,'task_link',v_task.task_link,'submission_deadline',v_task.submission_deadline,'time_needed_minutes',v_task.time_needed_minutes,'category',v_task.category);
    if ((p_payload ? 'submission_deadline' and nullif(p_payload->>'submission_deadline','')::timestamptz is distinct from v_task.submission_deadline) or (p_payload ? 'time_needed_minutes' and (p_payload->>'time_needed_minutes')::integer is distinct from v_task.time_needed_minutes)) and v_reason is null then
      raise exception using errcode='22023', message='Provide a reason for changing the deadline or estimate';
    end if;
    if p_payload ? 'category' and v_actor.gla_task_role<>'ADMIN' then raise exception using errcode='42501', message='Only an admin can correct task category'; end if;
    if p_payload ? 'category' and v_reason is null then raise exception using errcode='22023', message='Category correction requires a reason'; end if;
    if p_payload ? 'category' and coalesce(p_payload->>'category','') not in ('E-Commerce','Performance','Socials','Operations','Technology') then raise exception using errcode='22023', message='Choose a valid category'; end if;
    if p_payload ? 'time_needed_minutes' and coalesce((p_payload->>'time_needed_minutes')::integer,0)<=0 then raise exception using errcode='22023', message='Time needed must be positive'; end if;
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
    update public.gla_tasks set task_name=coalesce(nullif(trim(p_payload->>'task_name'),''),task_name),task_link=v_link,submission_deadline=case when p_payload ? 'submission_deadline' then (p_payload->>'submission_deadline')::timestamptz else submission_deadline end,time_needed_minutes=case when p_payload ? 'time_needed_minutes' then (p_payload->>'time_needed_minutes')::integer else time_needed_minutes end,category=case when p_payload ? 'category' then p_payload->>'category' else category end,assignment_membership_id=case when p_payload ? 'category' and p_payload->>'category' is distinct from category then null else assignment_membership_id end,approver_id=case when p_payload ? 'approver_id' then v_approver_id else approver_id end,updated_at=v_now,version=version+1 where id=v_task_id returning * into v_task;
    update public.gla_tasks set legacy_review_required=(category is null or time_needed_minutes is null or time_needed_minutes<=0 or (approver_id is null and task_giver_id is distinct from assigned_to)) where id=v_task_id returning * into v_task;
    v_new := jsonb_build_object('task_name',v_task.task_name,'task_link',v_task.task_link,'submission_deadline',v_task.submission_deadline,'time_needed_minutes',v_task.time_needed_minutes,'category',v_task.category);
    insert into public.gla_task_events(task_id,actor_id,event_type,reason,details) values(v_task_id,p_actor_id,'planning_changed',v_reason,jsonb_build_object('before',v_old,'after',v_new));
  elsif p_action='reassign' then
    v_assignee_id := nullif(p_payload->>'assigned_to','')::uuid;
    v_category := coalesce(p_payload->>'category',v_task.category);
    v_approver_id := nullif(p_payload->>'approver_id','')::uuid;
    if p_actor_id<>v_task.task_giver_id and v_actor.gla_task_role<>'ADMIN' then raise exception using errcode='42501', message='Only the original giver or admin can reassign'; end if;
    if v_reason is null then raise exception using errcode='22023', message='Reassignment reason is required'; end if;
    if v_task.status in ('completed','cancelled') then raise exception using errcode='22023', message='Reopen a closed task before reassigning'; end if;
    if v_category is distinct from v_task.category and v_actor.gla_task_role<>'ADMIN' then raise exception using errcode='42501', message='Only an admin can change a task category'; end if;
    select * into v_target from public.employee_users where id=v_assignee_id and is_active=true;
    if not found then raise exception using errcode='22023', message='Choose an active employee'; end if;
    if coalesce(v_category,'') not in ('E-Commerce','Performance','Socials','Operations','Technology') then raise exception using errcode='22023', message='Choose a valid category'; end if;
    if v_actor.gla_task_role<>'ADMIN' and (v_actor.gla_task_role<>'MANAGER' or not (v_category=any(coalesce(v_actor.gla_task_categories,'{}'))) or not exists(select 1 from public.gla_task_manager_memberships m where m.manager_id=p_actor_id and m.employee_id=v_assignee_id and m.category=v_category and m.is_active)) then raise exception using errcode='42501', message='No active membership for this recipient and category'; end if;
    v_membership_id := null;
    if v_actor.gla_task_role<>'ADMIN' and v_assignee_id<>p_actor_id then
      select m.id into v_membership_id from public.gla_task_manager_memberships m where m.manager_id=p_actor_id and m.employee_id=v_assignee_id and m.category=v_category and m.is_active order by m.team_key,m.id limit 1;
    end if;
    if v_assignee_id=p_actor_id then
      select id into v_admin_id from public.employee_users where id='7c78167a-0f1d-493a-abdc-d103eacfbb2d' and lower(email)='anshul@glasafe.com' and gla_task_role='ADMIN' and is_active;
      v_approver_id := coalesce(v_approver_id,v_admin_id);
    elsif v_actor.gla_task_role='ADMIN' then v_approver_id := coalesce(v_approver_id,p_actor_id);
    else v_approver_id := p_actor_id; end if;
    if v_approver_id=v_assignee_id and v_actor.gla_task_role<>'ADMIN' then raise exception using errcode='22023', message='Assignee cannot approve their own task'; end if;
    update public.gla_task_time_sessions set ended_at=v_now where task_id=v_task_id and ended_at is null;
    update public.gla_task_submissions set decision='superseded',reviewed_by=p_actor_id,reviewed_at=v_now,feedback=coalesce(feedback,'Superseded by reassignment') where task_id=v_task_id and decision is null;
    v_old := jsonb_build_object('assigned_to',v_task.assigned_to,'approver_id',v_task.approver_id,'category',v_task.category);
    update public.gla_tasks set assigned_to=v_assignee_id,approver_id=v_approver_id,assignment_membership_id=v_membership_id,category=v_category,status='not_started',updated_at=v_now,version=version+1 where id=v_task_id returning * into v_task;
    update public.gla_tasks set legacy_review_required=(category is null or time_needed_minutes is null or time_needed_minutes<=0 or (approver_id is null and task_giver_id is distinct from assigned_to)) where id=v_task_id returning * into v_task;
    insert into public.gla_task_events(task_id,actor_id,event_type,reason,details) values(v_task_id,p_actor_id,'reassigned',v_reason,jsonb_build_object('before',v_old,'after',jsonb_build_object('assigned_to',v_task.assigned_to,'approver_id',v_task.approver_id,'category',v_task.category)));
    perform public.gla_task_notify(v_task.assigned_to,v_task.id,'assignment','assignment:'||v_task.id::text||':'||v_task.version::text||':'||v_task.assigned_to::text,jsonb_build_object('task_name',v_task.task_name,'actor_id',p_actor_id,'assigned_to',v_task.assigned_to,'recipient_roles',jsonb_build_array('assignee')));
  elsif p_action='cancel' then
    if v_task.status in ('completed','cancelled') then raise exception using errcode='22023', message='Task is already closed'; end if;
    if v_reason is null then raise exception using errcode='22023', message='Cancellation reason is required'; end if;
    if p_actor_id<>v_task.task_giver_id and v_actor.gla_task_role<>'ADMIN' and not (v_task.task_giver_id=v_task.assigned_to and p_actor_id=v_task.assigned_to) then raise exception using errcode='42501', message='Only the original giver or admin can cancel'; end if;
    update public.gla_task_time_sessions set ended_at=v_now where task_id=v_task_id and ended_at is null;
    update public.gla_task_submissions set decision='superseded',reviewed_by=p_actor_id,reviewed_at=v_now,feedback=coalesce(feedback,'Closed by cancellation') where task_id=v_task_id and decision is null;
    update public.gla_tasks set status='cancelled',cancelled_at=v_now,updated_at=v_now,version=version+1 where id=v_task_id returning * into v_task;
    insert into public.gla_task_events(task_id,actor_id,event_type,reason) values(v_task_id,p_actor_id,'cancelled',v_reason);
  elsif p_action='reopen' then
    if v_actor.gla_task_role<>'ADMIN' then raise exception using errcode='42501', message='Admin access required to reopen tasks'; end if;
    if v_task.status not in ('completed','cancelled') or v_reason is null then raise exception using errcode='22023', message='Choose a closed task and provide a reopen reason'; end if;
    if coalesce(p_payload->>'new_status','') not in ('not_started','needs_changes') then raise exception using errcode='22023', message='Choose Not started or Needs changes'; end if;
    update public.gla_tasks set status=p_payload->>'new_status',updated_at=v_now,version=version+1 where id=v_task_id returning * into v_task;
    insert into public.gla_task_events(task_id,actor_id,event_type,reason,details) values(v_task_id,p_actor_id,'reopened',v_reason,jsonb_build_object('new_status',v_task.status,'previous_status',case when v_task.completed_at is not null then 'completed' else 'cancelled' end,'completed_at',v_task.completed_at,'cancelled_at',v_task.cancelled_at));
  elsif p_action='delegate_approval' then
    if v_actor.gla_task_role<>'ADMIN' then raise exception using errcode='42501', message='Admin access required to delegate approvals'; end if;
    if v_task.status<>'waiting_approval' then raise exception using errcode='22023', message='Only a pending approval can be delegated'; end if;
    v_approver_id := nullif(p_payload->>'approver_id','')::uuid;
    select * into v_approver from public.employee_users where id=v_approver_id and is_active and gla_task_role='MANAGER';
    if not found or v_approver_id=v_task.assigned_to or v_reason is null then raise exception using errcode='22023', message='Choose an active manager other than the assignee and provide a reason'; end if;
    v_old := jsonb_build_object('approver_id',v_task.approver_id);
    update public.gla_tasks set approver_id=v_approver_id,updated_at=v_now,version=version+1 where id=v_task_id returning * into v_task;
    update public.gla_tasks set legacy_review_required=(category is null or time_needed_minutes is null or time_needed_minutes<=0 or approver_id is null) where id=v_task_id returning * into v_task;
    insert into public.gla_task_events(task_id,actor_id,event_type,reason,details) values(v_task_id,p_actor_id,'approval_delegated',v_reason,jsonb_build_object('before',v_old,'after',jsonb_build_object('approver_id',v_approver_id)));
  elsif p_action='override_review' then
    if v_actor.gla_task_role<>'ADMIN' or v_reason is null or coalesce(p_payload->>'decision','') not in ('approved','changes_requested') then raise exception using errcode='42501', message='Admin override requires a reason and a valid decision'; end if;
    if v_task.status not in ('completed','needs_changes') then raise exception using errcode='22023', message='Only a prior review decision can be overridden'; end if;
    select * into v_submission from public.gla_task_submissions where task_id=v_task_id order by version desc limit 1 for update;
    if not found or v_submission.decision is null then raise exception using errcode='22023', message='A previously reviewed submission is required'; end if;
    v_feedback := nullif(trim(p_payload->>'feedback'),'');
    if p_payload->>'decision'='changes_requested' and v_feedback is null then raise exception using errcode='22023', message='Feedback is required when overriding to request changes'; end if;
    v_old := jsonb_build_object('decision',v_submission.decision,'feedback',v_submission.feedback,'reviewed_by',v_submission.reviewed_by,'reviewed_at',v_submission.reviewed_at);
    update public.gla_task_submissions set decision=case when p_payload->>'decision'='approved' then 'approved' else 'changes_requested' end,reviewed_by=p_actor_id,reviewed_at=v_now,feedback=v_feedback where id=v_submission.id returning * into v_submission;
    update public.gla_tasks set status=case when p_payload->>'decision'='approved' then 'completed' else 'needs_changes' end,completed_at=case when p_payload->>'decision'='approved' then v_now else completed_at end,updated_at=v_now,version=version+1 where id=v_task_id returning * into v_task;
    insert into public.gla_task_events(task_id,actor_id,event_type,reason,details) values(v_task_id,p_actor_id,'review_overridden',v_reason,jsonb_build_object('submission_id',v_submission.id,'previous_review',v_old,'new_decision',v_submission.decision,'new_feedback',v_feedback));
    perform public.gla_task_notify(v_task.assigned_to,v_task.id,case when v_submission.decision='approved' then 'approval' else 'rework' end,'override_review:'||v_task.id::text||':'||v_submission.version::text||':'||v_task.assigned_to::text,jsonb_build_object('task_name',v_task.task_name,'actor_id',p_actor_id,'feedback',v_feedback,'assigned_to',v_task.assigned_to,'recipient_roles',jsonb_build_array('assignee')));
    if v_submission.decision='approved' and v_task.task_giver_id<>v_task.assigned_to then perform public.gla_task_notify(v_task.task_giver_id,v_task.id,'approval','override_review:'||v_task.id::text||':'||v_submission.version::text||':'||v_task.task_giver_id::text,jsonb_build_object('task_name',v_task.task_name,'actor_id',p_actor_id,'assigned_to',v_task.assigned_to,'recipient_roles',jsonb_build_array('task_giver'))); end if;
  elsif p_action='comment' or p_action='request_change' or p_action='request_cancel' then
    if p_actor_id not in (v_task.task_giver_id,v_task.assigned_to,v_task.approver_id) and v_actor.gla_task_role<>'ADMIN' then raise exception using errcode='42501', message='Task participant access required'; end if;
    v_feedback := nullif(trim(p_payload->>'comment'),'');
    if v_feedback is null then raise exception using errcode='22023', message='Message is required'; end if;
    insert into public.gla_task_events(task_id,actor_id,event_type,reason,details) values(v_task_id,p_actor_id,p_action,case when p_action='request_change' or p_action='request_cancel' then v_reason else null end,jsonb_build_object('comment',v_feedback));
  elsif p_action='correct_session' then
    if v_actor.gla_task_role<>'ADMIN' or v_reason is null then raise exception using errcode='42501', message='Admin session correction with reason required'; end if;
    v_request_id := nullif(p_payload->>'session_id','')::uuid;
    update public.gla_task_time_sessions set ended_at=(p_payload->>'ended_at')::timestamptz,correction_reason=v_reason,corrected_by=p_actor_id where id=v_request_id and task_id=v_task_id and ended_at is null returning * into v_session;
    if not found then raise exception using errcode='P0002', message='Open session not found'; end if;
    insert into public.gla_task_events(task_id,actor_id,event_type,reason,details) values(v_task_id,p_actor_id,'session_corrected',v_reason,jsonb_build_object('session_id',v_session.id,'ended_at',v_session.ended_at));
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
  if p_recipient_id is null or p_task_id is null or p_type not in ('assignment','submission','rework','approval','deadline_soon','overdue') then return false; end if;
  if not exists(select 1 from public.employee_users where id=p_recipient_id and is_active) then return false; end if;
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
    or (p_section='to_approve' and n.notification_type='submission' and (
      n.details->'recipient_roles' ? 'approver'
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
  v_count integer := 0;
  v_now timestamptz := clock_timestamp();
  v_today date := (v_now at time zone 'Asia/Kolkata')::date;
begin
  for v_task in select id,task_giver_id,assigned_to,task_name,category,submission_deadline from public.gla_tasks
    where submission_deadline is not null and status not in ('waiting_approval','completed','cancelled')
      and ((submission_deadline at time zone 'Asia/Kolkata')::date <= v_today)
  loop
    foreach v_recipient in array array[v_task.assigned_to,v_task.task_giver_id] loop
      if (v_task.submission_deadline at time zone 'Asia/Kolkata')::date = v_today then
        if public.gla_task_notify(v_recipient,v_task.id,'deadline_soon',
          'due_today:'||v_task.id::text||':'||v_recipient::text||':'||v_today::text,
          jsonb_build_object('task_name',v_task.task_name,'category',v_task.category,'deadline',v_task.submission_deadline,
            'reminder_kind','due_today','actor_id',v_task.task_giver_id,'assigned_to',v_task.assigned_to,
            'recipient_roles',case when v_recipient=v_task.assigned_to and v_recipient=v_task.task_giver_id then jsonb_build_array('assignee','task_giver') when v_recipient=v_task.assigned_to then jsonb_build_array('assignee') else jsonb_build_array('task_giver') end)) then v_count:=v_count+1; end if;
      end if;
      if v_task.submission_deadline <= v_now then
        if public.gla_task_notify(v_recipient,v_task.id,'overdue',
          'overdue:'||v_task.id::text||':'||v_recipient::text||':'||extract(epoch from v_task.submission_deadline)::bigint::text||':'||v_today::text,
          jsonb_build_object('task_name',v_task.task_name,'category',v_task.category,'deadline',v_task.submission_deadline,
            'actor_id',v_task.task_giver_id,'assigned_to',v_task.assigned_to,
            'recipient_roles',case when v_recipient=v_task.assigned_to and v_recipient=v_task.task_giver_id then jsonb_build_array('assignee','task_giver') when v_recipient=v_task.assigned_to then jsonb_build_array('assignee') else jsonb_build_array('task_giver') end)) then v_count:=v_count+1; end if;
      end if;
    end loop;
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

commit;
