-- Run this whole file once in Supabase SQL Editor. Enter your GlaTask Admin email below.
-- All changes run in one atomic DO statement.
do $migration$
declare
  v_actor_email text := 'YOUR_ADMIN_EMAIL';
  actor uuid;
  sweta public.employee_users%rowtype;
  installed text;
  definition text;
  old_guard constant text := $guard$v_categories <@ array['E-Commerce','Performance','Socials','Operations','Technology']::text[]$guard$;
  new_guard constant text := $guard$v_categories <@ array['E-Commerce','Performance','Socials','Operations','Technology','Founders Office']::text[]$guard$;
begin
  set local lock_timeout = '5s';
  set local search_path = pg_catalog, public, pg_temp;
  lock table public.employee_users in share row exclusive mode;
  select (array_agg(id))[1] into actor from public.employee_users
  where is_active and gla_task_role='ADMIN' and lower(trim(email))=lower(trim(v_actor_email))
  having count(*)=1;
  if actor is null then
    raise exception 'Enter the exact email of one active GlaTask Admin in v_actor_email';
  end if;

  select * into sweta from public.employee_users
  where id='7477e25a-9724-4fa0-9498-891204d2e064' and lower(trim(employee_name))='sweta thapa'
    and is_active and gla_task_role='MANAGER' and 'Operations'=any(gla_task_categories);
  if not found then raise exception 'Expected Sweta Thapa as active Operations manager. Review account.'; end if;
  if exists (select 1 from public.employee_users where is_active and id<>sweta.id
      and 'Founders Office'=any(gla_task_categories)) then
    raise exception 'Another active account already has Founders Office. Review before changing.';
  end if;

  -- Compare the actual check directly, accounting for PostgreSQL's text casts.
  select pg_get_expr(conbin,conrelid) into installed from pg_constraint
    where conrelid='public.employee_users'::regclass and contype='c'
      and conname='employee_users_gla_task_categories_check';
  installed := replace(replace(replace(installed,'::text[]',''),'::text',''),', ', ',');
  if installed = $check$(gla_task_categories <@ ARRAY['E-Commerce','Performance','Socials','Operations','Technology'])$check$ then
    alter table public.employee_users drop constraint employee_users_gla_task_categories_check,
      add constraint employee_users_gla_task_categories_check
      check (gla_task_categories <@ array['E-Commerce','Performance','Socials','Operations','Technology','Founders Office']::text[]);
  elsif installed is distinct from $check$(gla_task_categories <@ ARRAY['E-Commerce','Performance','Socials','Operations','Technology','Founders Office'])$check$ then
    raise exception 'Unexpected employee category constraint: %', coalesce(installed,'missing');
  end if;

  -- Preserve the installed function body, permissions and membership logic.
  definition := pg_get_functiondef('public.gla_task_admin_config(uuid,text,jsonb)'::regprocedure);
  if cardinality(string_to_array(definition,old_guard))=2 and strpos(definition,new_guard)=0 then
    execute replace(definition,old_guard,new_guard);
  elsif strpos(definition,old_guard)>0 or cardinality(string_to_array(definition,new_guard))<>2 then
    raise exception 'Unexpected manager validation in gla_task_admin_config. Review the installed function.';
  end if;

  if array_position(sweta.gla_task_categories,'Founders Office') is null then
    perform public.gla_task_admin_config(actor,'set_user_role',jsonb_build_object(
      'user_id',sweta.id,'gla_task_role',sweta.gla_task_role,
      'gla_task_categories',array_append(sweta.gla_task_categories,'Founders Office'),
      'gla_task_display_name',sweta.gla_task_display_name,
      'reason','Add Sweta Thapa to the Founders Office roster and retain Operations'
    ));
  end if;
  if not exists (select 1 from public.employee_users where id=sweta.id and is_active
      and gla_task_role='MANAGER' and gla_task_categories @> sweta.gla_task_categories
      and 'Founders Office'=any(gla_task_categories)) then
    raise exception 'Sweta category verification failed';
  end if;
end;
$migration$;

select employee_name, gla_task_role, gla_task_categories
from public.employee_users where is_active and 'Founders Office'=any(gla_task_categories);
