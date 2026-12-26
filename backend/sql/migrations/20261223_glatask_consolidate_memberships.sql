-- Manual Supabase SQL Editor only. Back up the table first. Run the entire file.
-- Paste your own verified active GlaTask Admin UUID and the preview's review_code.
-- The DO statement is atomic. No temporary tables or separate COMMIT are needed.
do $merge$
declare
  actor constant uuid := nullif('', '')::uuid; -- paste UUID inside FIRST quotes
  reviewed constant text := ''; -- paste review_code inside quotes
  founder constant uuid := '7c78167a-0f1d-493a-abdc-d103eacfbb2d';
  rpc text;
  current_code text;
  before_grants jsonb;
  after_grants jsonb;
  pairs jsonb;
  pair record;
  old_link public.gla_task_manager_memberships%rowtype;
  old_team public.gla_task_manager_memberships%rowtype;
  retained public.gla_task_manager_memberships%rowtype;
  n integer;
  problems integer;
begin
  perform set_config('lock_timeout','5s',true);
  if actor is null or reviewed='' then raise exception 'Fill in actor and reviewed from the preview'; end if;
  perform 1 from public.employee_users where id=actor and is_active and gla_task_role='ADMIN' for share;
  if not found then raise exception 'Expected an active GlaTask Admin'; end if;
  perform 1 from public.employee_users where id=founder and is_active and gla_task_role='ADMIN' for share;
  if not found then raise exception 'Anshul must still be an active Admin'; end if;
  rpc := regexp_replace(lower(pg_get_functiondef('public.gla_task_write(uuid,text,jsonb)'::regprocedure)), '[[:space:]]+', '', 'g');
  if position('can_assign_tasks' in rpc)=0 or
     array_length(string_to_array(rpc, 'ifv_actor.gla_task_role=''admin''andp_actor_id<>''' || founder::text || '''andv_assignee_id<>p_actor_idthen'),1)<>3 then
    raise exception 'Check installed assignment rules before merging';
  end if;
  lock table public.gla_tasks, public.gla_task_manager_memberships in share row exclusive mode;
  if (select count(*) from public.gla_task_manager_memberships
      where id in ('acbd6e70-7866-42cf-948d-05aa517072e0','8f9d840c-624c-4aac-a6d3-170bbb01f02e')
        and manager_id='d3a503f3-d258-40a7-bd10-a2317fd540c1'
        and category='Socials' and team_key='content' and is_active and can_assign_tasks)<>2 then
    raise exception 'Check Pragna and Yashvi under Trishita. Both must be active Content members with assignment enabled. Refresh the preview after corrections.';
  end if;

with roster as (
  select m.id, m.manager_id, m.employee_id, m.category as stored_category,
         -- Project only the two reviewed Admin grants onto their Technology rows.
         case when m.manager_id='7c78167a-0f1d-493a-abdc-d103eacfbb2d'
           and m.category is null and m.team_key='assign_allowlist' and m.can_assign_tasks
           and ((m.employee_id='b8a8341d-f84f-4893-9ce8-95219ee6f8ce' and m.id='0b11b222-0651-4062-8f67-65f9739bcefd')
             or (m.employee_id='6fe0cf78-e265-476f-94de-e50061c66d63' and m.id='c09a2f80-74e2-4615-95f3-c9c8b924b729'))
           then 'Technology' else m.category end as category, m.team_key, m.can_assign_tasks,
         (select count(*) from public.gla_tasks t where t.assignment_membership_id=m.id) as tasks
  from public.gla_task_manager_memberships m where m.is_active
), grouped as (
  select manager_id, employee_id, category, count(*) as records,
         (array_agg(id) filter (where team_key='assign_allowlist'))[1] as old_id,
         (array_agg(id) filter (where team_key<>'assign_allowlist'))[1] as team_id,
         string_agg(team_key, ', ' order by team_key) filter (where team_key<>'assign_allowlist') as subgroup,
         bool_or(can_assign_tasks) as permission,
         max(tasks) filter (where team_key='assign_allowlist') as linked_tasks
  from roster group by manager_id,employee_id,category
), plan as (
  select *, case
    when records=1 then 'KEEP'
    when records=2 and category is not null and old_id is not null and team_id is not null
      and subgroup in ('design','content','influencer_ugc','operations','socials','tech')
      then case when linked_tasks>0 then 'MERGE + ARCHIVE' else 'MERGE' end
    else 'REVIEW' end as action
  from grouped
), snapshot as (
  select md5(jsonb_agg(to_jsonb(r) order by r.id)::text) as review_code from roster r
)
  select (select review_code from snapshot), count(*), count(*) filter(where action='REVIEW'),
         jsonb_agg(to_jsonb(p)) filter(where action like 'MERGE%')
    into current_code,n,problems,pairs from plan p;
  if n<>57 or problems<>0 then raise exception 'Unexpected roster. Review preview again'; end if;
  if pairs is null then raise notice 'No pairs remain'; return; end if;
  if current_code is distinct from reviewed or jsonb_array_length(pairs)<>32 then
    raise exception 'Expected the 32 reviewed pairs. Check preview and review_code';
  end if;
  -- Require both exact pairs, including the same employees and retained subgroup IDs.
  if (select count(*) from jsonb_to_recordset(pairs) as x(old_id uuid,team_id uuid,employee_id uuid,manager_id uuid,category text,subgroup text,permission boolean)
      where manager_id=founder and category='Technology' and subgroup='tech' and permission
        and (old_id,team_id,employee_id) in (
          ('0b11b222-0651-4062-8f67-65f9739bcefd','429c6faf-4607-4278-8391-5a48506dc775','b8a8341d-f84f-4893-9ce8-95219ee6f8ce'),
          ('c09a2f80-74e2-4615-95f3-c9c8b924b729','aa8443a9-fa20-4341-a9ee-1517852c2408','6fe0cf78-e265-476f-94de-e50061c66d63')
        ))<>2 then raise exception 'Technology pairs changed. Review the two Admin grants'; end if;
  before_grants := (select jsonb_agg(to_jsonb(g) order by g.manager_id,g.employee_id,g.category)
  from (select distinct manager_id,employee_id,
          case when manager_id=founder and id in ('0b11b222-0651-4062-8f67-65f9739bcefd','c09a2f80-74e2-4615-95f3-c9c8b924b729')
               then 'Technology' else category end as category from public.gla_task_manager_memberships
        where is_active and can_assign_tasks) g);
  for pair in select * from jsonb_to_recordset(pairs)
    as x(old_id uuid,team_id uuid,permission boolean,linked_tasks bigint)
  loop
    select * into strict old_link from public.gla_task_manager_memberships where id=pair.old_id;
    select * into strict old_team from public.gla_task_manager_memberships where id=pair.team_id;
    update public.gla_task_manager_memberships
      set can_assign_tasks=pair.permission,updated_at=clock_timestamp()
      where id=pair.team_id returning * into strict retained;
    if pair.linked_tasks>0 then
      update public.gla_task_manager_memberships set is_active=false,can_assign_tasks=false,
        updated_at=clock_timestamp() where id=pair.old_id;
    else
      delete from public.gla_task_manager_memberships where id=pair.old_id;
    end if;
    if not found then raise exception 'Failed to retire %',pair.old_id; end if;
    insert into public.gla_task_events(subject_type,subject_id,actor_id,event_type,reason,details)
      values ('membership',pair.team_id,actor,'admin_config_membership_merged',
        'Consolidate assignment permission into the active subgroup',
        jsonb_build_object('before',old_team,'allowlist_before',old_link,'after',retained,
                           'archived',pair.linked_tasks>0,'linked_tasks',pair.linked_tasks));
  end loop;
  after_grants := (select jsonb_agg(to_jsonb(g) order by g.manager_id,g.employee_id,g.category)
  from (select distinct manager_id,employee_id,category from public.gla_task_manager_memberships
        where is_active and can_assign_tasks) g);
  if before_grants is distinct from after_grants or
     (select count(*) from public.gla_task_manager_memberships where is_active)<>57 or
     exists (select 1 from public.gla_task_manager_memberships where is_active
             group by manager_id,employee_id having count(*)>1) then
    raise exception 'Post-merge checks failed. Rolling back';
  end if;
end;
$merge$;

-- Expected 57 active records. Rerun the preview for the complete roster.
select case when grouping(category)=1 then 'ALL' else coalesce(category,'Uncategorized') end as scope,count(*) as active_records,count(*) filter(where can_assign_tasks) as enabled
from public.gla_task_manager_memberships where is_active group by rollup(category)
order by scope;
