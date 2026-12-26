-- Read only. Inspect every row. Copy the shared review_code into the apply file.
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
select s.review_code, p.action, mgr.employee_name as manager, emp.employee_name as employee,
       p.category,p.subgroup,p.permission as can_assign_tasks,p.records,p.linked_tasks,
       p.old_id as allowlist_id,p.team_id as subgroup_id,
       (select jsonb_object_agg(employee_name || ' (' || id::text || ')',id)
        from public.employee_users where is_active and gla_task_role='ADMIN') as admin_ids
from plan p cross join snapshot s
join public.employee_users mgr on mgr.id=p.manager_id
join public.employee_users emp on emp.id=p.employee_id
order by manager,employee,p.category;
