-- Protected, audited maintenance for GlaTask roles and relationship imports.
begin;

create or replace function public.gla_task_admin_config(p_actor_id uuid, p_action text, p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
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
    if p_payload->>'gla_task_role' not in ('EMPLOYEE','MANAGER','ADMIN') then raise exception using errcode='22023', message='Invalid GlaTask role'; end if;
    if lower(trim(coalesce(v_target.designation,''))) in ('tech','technology') and p_payload->>'gla_task_role'<>'ADMIN' then raise exception using errcode='22023', message='Tech-designated accounts must have the GlaTask Admin role'; end if;
    select coalesce(array_agg(value), '{}') into v_categories from jsonb_array_elements_text(coalesce(p_payload->'gla_task_categories','[]'::jsonb)) x(value);
    if not (v_categories <@ array['E-Commerce','Performance','Socials','Operations','Technology','Founders Office']::text[]) then raise exception using errcode='22023', message='Invalid manager category'; end if;
    if p_payload->>'gla_task_role'<>'MANAGER' and cardinality(v_categories)>0 then raise exception using errcode='22023', message='Only manager accounts can have GlaTask categories'; end if;
    if p_payload->>'gla_task_role'='EMPLOYEE' and not exists(select 1 from public.gla_task_manager_memberships m where m.employee_id=v_id and m.is_active) then raise exception using errcode='22023', message='Employee access requires at least one active Admin-maintained manager link'; end if;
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

commit;
