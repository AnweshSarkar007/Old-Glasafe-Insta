-- Adds permanent task numbers for the Completed Tasks view.
-- Apply manually after 02_upgrade.sql. Re-running preserves all assigned numbers.
begin;
set local lock_timeout = '5s';
set local search_path = pg_catalog, public, pg_temp;

lock table public.gla_tasks in access exclusive mode;

create sequence if not exists public.gla_tasks_task_number_seq as bigint;
alter table public.gla_tasks add column if not exists task_number bigint;
-- The insert trigger assigns exactly one sequence value and overrides any
-- caller-supplied value, so explicit retries cannot reuse a prior number.
alter table public.gla_tasks alter column task_number drop default;
alter sequence public.gla_tasks_task_number_seq owned by public.gla_tasks.task_number;

-- Preserve existing numbers and fill only unnumbered rows, deterministically.
with numbered as (
  select id, row_number() over (order by created_at asc, id asc) as ordinal
  from public.gla_tasks where task_number is null
), base as (
  select coalesce(max(task_number), 0)::bigint as max_number from public.gla_tasks
)
update public.gla_tasks t
set task_number = base.max_number + numbered.ordinal
from numbered cross join base
where t.id = numbered.id;

insert into public.gla_task_events(task_id,actor_id,event_type,details)
select t.id,t.task_giver_id,'task_number_assigned',jsonb_build_object('task_number',t.task_number,'assignment','migration_backfill')
from public.gla_tasks t
where not exists(select from public.gla_task_events e where e.task_id=t.id and e.event_type='task_number_assigned');

do $sequence$
declare v_max bigint;
  v_last bigint;
  v_called boolean;
begin
  if exists (select from public.gla_tasks where task_number is null or task_number <= 0)
     or exists (select from public.gla_tasks group by task_number having count(*) > 1) then
    raise exception 'Invalid or duplicate GlaTask task_number found';
  end if;
  select coalesce(max(task_number), 0) into v_max from public.gla_tasks;
  select last_value, is_called into v_last, v_called from public.gla_tasks_task_number_seq;
  if (v_max > v_last) or (v_max = v_last and not v_called) then
    perform setval('public.gla_tasks_task_number_seq'::regclass, v_max, true);
  end if;
end;
$sequence$;

alter table public.gla_tasks alter column task_number set not null;
create unique index if not exists gla_tasks_task_number_unique on public.gla_tasks(task_number);
alter table public.gla_tasks drop constraint if exists gla_tasks_task_number_positive;
alter table public.gla_tasks add constraint gla_tasks_task_number_positive check (task_number > 0);

create or replace function public.gla_task_keep_task_number_immutable()
returns trigger language plpgsql set search_path = pg_catalog, public
as $function$
begin
  if tg_op='INSERT' then
    -- Always consume the monotonic sequence. Explicit caller values cannot
    -- reuse a number left behind by a deleted task.
    new.task_number := nextval('public.gla_tasks_task_number_seq'::regclass);
    return new;
  end if;
  if old.task_number is not null and new.task_number is distinct from old.task_number then
    raise exception using errcode='22023', message='Task number cannot be changed';
  end if;
  if old.task_number is null and (new.task_number is null or new.task_number <= 0) then
    raise exception using errcode='22023', message='A positive task number is required';
  end if;
  return new;
end;
$function$;
drop trigger if exists gla_tasks_task_number_immutable on public.gla_tasks;
create trigger gla_tasks_task_number_immutable before insert or update of task_number on public.gla_tasks
for each row execute function public.gla_task_keep_task_number_immutable();
revoke all on function public.gla_task_keep_task_number_immutable() from public, anon, authenticated;

create or replace function public.gla_task_audit_task_number()
returns trigger language plpgsql security definer set search_path=pg_catalog,public
as $function$
begin
  insert into public.gla_task_events(task_id,actor_id,event_type,details)
  values(new.id,new.task_giver_id,'task_number_assigned',jsonb_build_object('task_number',new.task_number,'assignment','task_created'));
  return new;
end;
$function$;
drop trigger if exists gla_tasks_task_number_audit on public.gla_tasks;
create trigger gla_tasks_task_number_audit after insert on public.gla_tasks
for each row execute function public.gla_task_audit_task_number();
revoke all on function public.gla_task_audit_task_number() from public,anon,authenticated;
create unique index if not exists gla_task_number_event_unique on public.gla_task_events(task_id) where event_type='task_number_assigned';
create or replace function public.gla_task_number_event_immutable()
returns trigger language plpgsql set search_path=pg_catalog,public
as $function$
begin
  if old.event_type='task_number_assigned' then
    raise exception using errcode='22023',message='Task number audit history cannot be changed or deleted';
  end if;
  return old;
end;
$function$;
drop trigger if exists gla_task_number_event_immutable on public.gla_task_events;
create trigger gla_task_number_event_immutable before update or delete on public.gla_task_events
for each row execute function public.gla_task_number_event_immutable();
revoke all on function public.gla_task_number_event_immutable() from public,anon,authenticated;

create index if not exists gla_tasks_completed_assignee_idx
  on public.gla_tasks(assigned_to, submitted_at desc, task_number desc) where status='completed';
create index if not exists gla_tasks_completed_giver_idx
  on public.gla_tasks(task_giver_id, submitted_at desc, task_number desc) where status='completed';
create index if not exists gla_tasks_completed_membership_idx
  on public.gla_tasks(assignment_membership_id, submitted_at desc, task_number desc) where status='completed';

-- Keep authorization, filters, totals, and the 20-row page in PostgreSQL.
-- p_actor_id is supplied only by the authenticated Express route using req.user.id.
drop function if exists public.gla_task_completed_list(uuid,integer,text,text,uuid,date,date);
create or replace function public.gla_task_completed_list(
  p_actor_id uuid, p_page integer, p_query text, p_category text,
  p_team text, p_person uuid, p_from date, p_to date
) returns jsonb
language plpgsql
security invoker
set search_path=pg_catalog,public
as $function$
declare v_role text;
begin
  select gla_task_role into v_role from public.employee_users where id=p_actor_id and is_active;
  if v_role is null or v_role not in ('EMPLOYEE','MANAGER','ADMIN') then
    raise exception using errcode='42501', message='Active GlaTask account required';
  end if;
  if coalesce(p_page,1)<1 or coalesce(p_page,1)>100000 then
    raise exception using errcode='22023', message='Invalid page';
  end if;
  if p_category is not null and p_category not in ('E-Commerce','Performance','Socials','Operations','Technology') then
    raise exception using errcode='22023', message='Invalid category filter';
  end if;
  if p_team is not null and p_team not in ('content','design','influencer_ugc','operations','socials','tech') then
    raise exception using errcode='22023', message='Invalid team filter';
  end if;
  return (
    with base as (
      select t.id,t.task_number,t.created_at,t.updated_at,t.task_giver_id,t.assigned_to,t.approver_id,
        t.assignment_membership_id,t.category,t.task_name,t.task_link,t.submission_deadline,t.original_deadline_at,
        t.time_needed_minutes,t.original_time_needed_minutes,t.status,t.submitted_at,t.completed_at,t.cancelled_at,
        t.version,t.legacy_review_required,
        case when m.team_key in ('content','design','influencer_ugc','operations','socials','tech') then m.team_key else null end as team_key,
        coalesce(g.gla_task_display_name,g.employee_name,'Unknown') as task_giver_name,
        coalesce(a.gla_task_display_name,a.employee_name,'Unknown') as assigned_to_name,
        coalesce(ap.gla_task_display_name,ap.employee_name,'Unknown') as approver_name,
        final.submitted_at as final_submission_at,
        coalesce(work.actual_seconds,0)::numeric as actual_seconds
      from public.gla_tasks t
      left join public.employee_users g on g.id=t.task_giver_id
      left join public.employee_users a on a.id=t.assigned_to
      left join public.employee_users ap on ap.id=t.approver_id
      left join public.gla_task_manager_memberships m on m.id=t.assignment_membership_id
      left join lateral (
        select s.submitted_at from public.gla_task_submissions s
        where s.task_id=t.id and (s.decision='approved' or (t.task_giver_id=t.assigned_to and s.decision is null))
        order by s.version desc limit 1
      ) final on true
      left join lateral (
        select sum(greatest(0,extract(epoch from (ts.ended_at-ts.started_at)))) as actual_seconds
        from public.gla_task_time_sessions ts where ts.task_id=t.id and ts.ended_at is not null
      ) work on true
      where t.status='completed'
        and (case when v_role='EMPLOYEE' then t.assigned_to=p_actor_id else (t.task_giver_id=p_actor_id or t.assigned_to=p_actor_id) end)
        and (p_category is null or t.category=p_category)
    ), scoped as (
      select b.* from base b
      where (p_from is null or (b.final_submission_at at time zone 'Asia/Kolkata')::date>=p_from)
        and (p_to is null or (b.final_submission_at at time zone 'Asia/Kolkata')::date<=p_to)
        and (p_team is null or b.team_key=p_team)
        and (nullif(trim(p_query),'') is null
          or position(lower(replace(trim(p_query),'#','')) in lower(b.task_number::text))>0
          or position(lower(trim(p_query)) in lower(b.task_name))>0)
    ), filtered as (
      select s.* from scoped s where p_person is null or s.assigned_to=p_person
    ), ordered as (
      select f.*, case when f.original_time_needed_minutes>0 and f.actual_seconds>0
        then (f.original_time_needed_minutes::numeric*60/f.actual_seconds)*100 else null end as productivity_percent
      from filtered f
    ), summary as (
      select count(*)::integer as completed_count,
        coalesce(sum(original_time_needed_minutes::numeric*60) filter(where original_time_needed_minutes>0),0) as estimated_seconds,
        coalesce(sum(actual_seconds) filter(where actual_seconds>0),0) as actual_seconds,
        case when coalesce(sum(actual_seconds) filter(where original_time_needed_minutes>0 and actual_seconds>0),0)>0
          then sum(original_time_needed_minutes::numeric*60) filter(where original_time_needed_minutes>0 and actual_seconds>0)
            /sum(actual_seconds) filter(where original_time_needed_minutes>0 and actual_seconds>0)*100
          else null end as productivity_percent
      from ordered
    ), page_rows as (
      select * from ordered
      order by final_submission_at desc nulls last, task_number desc
      limit 20 offset ((coalesce(p_page,1)-1)*20)
    ), people as (
      select distinct assigned_to as id,assigned_to_name as name from scoped
    ), teams as (
      select team_key as value,
        case team_key when 'content' then 'Content' when 'design' then 'Design'
          when 'influencer_ugc' then 'Influencer/UGC' when 'operations' then 'Operations'
          when 'socials' then 'Socials' when 'tech' then 'Tech' end as name
      from base where team_key is not null group by team_key
    )
    select jsonb_build_object(
      'rows',coalesce((select jsonb_agg(to_jsonb(page_rows) || jsonb_build_object('task_number',task_number::text,'submitted_at',final_submission_at)) from page_rows),'[]'::jsonb),
      'summary',(select to_jsonb(summary) from summary),
      'people',coalesce((select jsonb_agg(to_jsonb(people) order by name,id) from people),'[]'::jsonb),
      'teams',coalesce((select jsonb_agg(to_jsonb(teams) order by name,value) from teams),'[]'::jsonb),
      'page',coalesce(p_page,1),'pageSize',20,
      'total',(select completed_count from summary),
      'hasMore',(select coalesce(p_page,1)*20<completed_count from summary)
    )
  );
end;
$function$;
revoke all on function public.gla_task_completed_list(uuid,integer,text,text,text,uuid,date,date) from public,anon,authenticated;
grant execute on function public.gla_task_completed_list(uuid,integer,text,text,text,uuid,date,date) to service_role;

notify pgrst, 'reload schema';
commit;
