-- Read-only. Run before and after 02_upgrade.sql in the same existing Supabase project.
-- STOP = incompatible prerequisite. UPDATE = expected to change in 02.
-- REVIEW = separate operational issue, not fixed automatically. INFO = compare before / after.
-- One result set. No RPC calls, task contents, employee names, or proof URLs.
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
),
release(signature,body_checksum) as (values
  ('public.gla_task_write(uuid,text,jsonb)','ec659bdd0a13edeb3ba1c4edfd2cbd45'),
  ('public.gla_task_admin_config(uuid,text,jsonb)','29c0ca003158c44cf51f527babacdc4b'),
  ('public.gla_task_notify(uuid,uuid,text,text,jsonb)','1cd618b2ff73aeec5a5c0b9955dc5805'),
  ('public.gla_task_mark_notifications_read(uuid,uuid[])','00f769212d5a45253b6ad5ea37638098'),
  ('public.gla_task_mark_tab_events_seen(uuid,text)','98176a43ced2ebd14bbdcca2acf77a0c'),
  ('public.gla_task_emit_due_reminders()','deb1df495cf533c15cac1eeef7cf5f8a')
), routines as (
  select r.*, p.oid, p.prosecdef, p.proconfig, p.prosrc,
    (select count(*) from pg_proc q where q.pronamespace='public'::regnamespace
      and q.proname=split_part(split_part(r.signature,'.',2),'(',1)) as variants
  from release r left join pg_proc p on p.oid=to_regprocedure(r.signature)
), workbook(manager,worker,team,category) as (values
  ('496c29e7-5879-4da1-bc32-be3eea772ff6','b1ac8bdd-c081-4102-937d-702dd5c360c0','design','Performance'),
  ('496c29e7-5879-4da1-bc32-be3eea772ff6','ac15b3cb-3872-4fd5-8008-662541d0ca73','design','Performance'),
  ('496c29e7-5879-4da1-bc32-be3eea772ff6','6c7bc3d0-fbc7-4be6-82f0-62f9bb346a9d','design','Performance'),
  ('496c29e7-5879-4da1-bc32-be3eea772ff6','c83aaacf-2fed-42d6-93a6-d471b25db7d8','content','Performance'),
  ('496c29e7-5879-4da1-bc32-be3eea772ff6','d3a503f3-d258-40a7-bd10-a2317fd540c1','content','Performance'),
  ('496c29e7-5879-4da1-bc32-be3eea772ff6','acc4f9de-a3a6-47f9-a970-39c77dcdf428','content','Performance'),
  ('496c29e7-5879-4da1-bc32-be3eea772ff6','81a42bae-2f53-48f1-b56f-a86958322ee8','content','Performance'),
  ('496c29e7-5879-4da1-bc32-be3eea772ff6','6b459695-2df0-4271-b8d7-61de68550860','influencer_ugc','Performance'),
  ('496c29e7-5879-4da1-bc32-be3eea772ff6','24fc0ec2-1d6b-4f93-a4e7-273588c9b393','influencer_ugc','Performance'),
  ('38149885-07f6-445e-a2bc-9f8dac5749f8','b1ac8bdd-c081-4102-937d-702dd5c360c0','design','E-Commerce'),
  ('38149885-07f6-445e-a2bc-9f8dac5749f8','ac15b3cb-3872-4fd5-8008-662541d0ca73','design','E-Commerce'),
  ('38149885-07f6-445e-a2bc-9f8dac5749f8','6c7bc3d0-fbc7-4be6-82f0-62f9bb346a9d','design','E-Commerce'),
  ('38149885-07f6-445e-a2bc-9f8dac5749f8','81a42bae-2f53-48f1-b56f-a86958322ee8','content','E-Commerce'),
  ('38149885-07f6-445e-a2bc-9f8dac5749f8','acc4f9de-a3a6-47f9-a970-39c77dcdf428','content','E-Commerce'),
  ('38149885-07f6-445e-a2bc-9f8dac5749f8','23e2a282-8b64-4703-8c8e-89d11e9d6f6c','operations','E-Commerce'),
  ('d3a503f3-d258-40a7-bd10-a2317fd540c1','b1ac8bdd-c081-4102-937d-702dd5c360c0','design','Socials'),
  ('d3a503f3-d258-40a7-bd10-a2317fd540c1','ac15b3cb-3872-4fd5-8008-662541d0ca73','design','Socials'),
  ('d3a503f3-d258-40a7-bd10-a2317fd540c1','6c7bc3d0-fbc7-4be6-82f0-62f9bb346a9d','design','Socials'),
  ('d3a503f3-d258-40a7-bd10-a2317fd540c1','df1ec7d7-0867-4afb-86b8-f2d5bd3bccf2','socials','Socials'),
  ('d3a503f3-d258-40a7-bd10-a2317fd540c1','6b459695-2df0-4271-b8d7-61de68550860','influencer_ugc','Socials'),
  ('d3a503f3-d258-40a7-bd10-a2317fd540c1','acc4f9de-a3a6-47f9-a970-39c77dcdf428','socials','Socials'),
  ('d3a503f3-d258-40a7-bd10-a2317fd540c1','24fc0ec2-1d6b-4f93-a4e7-273588c9b393','influencer_ugc','Socials'),
  ('d3a503f3-d258-40a7-bd10-a2317fd540c1','81a42bae-2f53-48f1-b56f-a86958322ee8','socials','Socials'),
  ('d3a503f3-d258-40a7-bd10-a2317fd540c1','0c5b29ac-cce6-45cf-8252-2cf3962f32f1','socials','Socials'),
  ('7477e25a-9724-4fa0-9498-891204d2e064','6c7bc3d0-fbc7-4be6-82f0-62f9bb346a9d','design','Operations'),
  ('7477e25a-9724-4fa0-9498-891204d2e064','b1ac8bdd-c081-4102-937d-702dd5c360c0','design','Operations'),
  ('7477e25a-9724-4fa0-9498-891204d2e064','ac15b3cb-3872-4fd5-8008-662541d0ca73','design','Operations'),
  ('7477e25a-9724-4fa0-9498-891204d2e064','23e2a282-8b64-4703-8c8e-89d11e9d6f6c','operations','Operations'),
  ('7477e25a-9724-4fa0-9498-891204d2e064','dca7ecf1-9195-4bb4-a0a6-832279d3b479','operations','Operations'),
  ('7477e25a-9724-4fa0-9498-891204d2e064','9e3dec02-da52-4fd7-b9da-55de71c904c2','operations','Operations'),
  ('7477e25a-9724-4fa0-9498-891204d2e064','064f6102-ac64-4e0d-9c32-aacc36c2afa0','operations','Operations'),
  ('7477e25a-9724-4fa0-9498-891204d2e064','497eff0a-7a7c-49f4-a30e-d9ad4e3bc788','operations','Operations'),
  ('7477e25a-9724-4fa0-9498-891204d2e064','448de71c-418c-4410-bbec-4de13176a2d6','operations','Operations'),
  ('7477e25a-9724-4fa0-9498-891204d2e064','3e94f2cb-eb17-43c1-8f3b-a6192c9e6646','operations','Operations'),
  ('7c78167a-0f1d-493a-abdc-d103eacfbb2d','b8a8341d-f84f-4893-9ce8-95219ee6f8ce','tech','Technology'),
  ('7c78167a-0f1d-493a-abdc-d103eacfbb2d','6fe0cf78-e265-476f-94de-e50061c66d63','tech','Technology')
), roster as (
  select count(*) as active,
    count(*) filter (where team_key='assign_allowlist') as allowlist_rows,
    count(*) filter (where category is null and team_key<>'assign_allowlist') as other_uncategorised,
    count(*) filter (where to_jsonb(m)->>'can_assign_tasks'='true') as assignment_enabled
  from public.gla_task_manager_memberships m where is_active
), storage_check as (
  select array['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','text/csv','text/plain']::text[] as required
), issues as (
  select count(*) as bad_reviewers from public.gla_tasks t
  where t.status not in ('completed','cancelled') and (
    (t.approver_id is null and (t.assigned_to<>t.task_giver_id or t.status='waiting_approval'))
    or t.approver_id=t.assigned_to
    or (t.approver_id is not null and not exists (select from public.employee_users u
      where u.id=t.approver_id and u.is_active and u.gla_task_role in ('MANAGER','ADMIN'))))
), results(status,item,detail) as (
  select case when missing and col in ('proof_text','proof_links','attachment_path','attachment_name','attachment_content_type','attachment_size','deadline_at_submission','tab_seen_at') then 'UPDATE' else 'STOP' end,
    'Schema',problem from incompatible
  union all select 'STOP','Missing unique index',problem from missing_indexes
  union all select 'OK','Schema','Expected columns, types and unique indexes present'
    where not exists(select from incompatible) and not exists(select from missing_indexes)
  union all select 'STOP','Optional task field is required',attname::text from pg_attribute
    where attrelid='public.gla_tasks'::regclass and attname in ('task_link','approver_id') and attnotnull
  union all select 'UPDATE','Allow text and file proof','execution_link is required' from pg_attribute
    where attrelid='public.gla_task_submissions'::regclass and attname='execution_link' and attnotnull
  union all select 'UPDATE','Submission without a link',
    'The installed write function still requires an execution URL. Making the column nullable alone will not fix it.'
    from routines where signature='public.gla_task_write(uuid,text,jsonb)'
    and prosrc ilike '%Execution Link must be a valid HTTP or HTTPS URL%'
  union all select 'UPDATE','GlaTask role','Enable NULL for revocation and remove implicit role default' from pg_attribute
    where attrelid='public.employee_users'::regclass and attname='gla_task_role' and (attnotnull or atthasdef)
  union all select case when count(*)=0 then 'OK' else 'UPDATE' end,'Existing task reviewers',
    count(*)::text||' task rows do not yet point to their task giver (self-assigned tasks should have no reviewer)'
    from public.gla_tasks t where t.approver_id is distinct from
      case when t.task_giver_id=t.assigned_to then null else t.task_giver_id end
  union all select case when exists(select 1 from public.employee_users where id='7c78167a-0f1d-493a-abdc-d103eacfbb2d' and lower(email)='anshul@glasafe.com' and is_active and gla_task_role='ADMIN') then 'OK' else 'STOP' end,
    'Anshul assignment account','Expected active GlaTask Admin account is required for the special assignment permission'
  union all select 'STOP','Check legacy proof constraint',pg_get_constraintdef(oid) from pg_constraint
    where conrelid='public.gla_task_submissions'::regclass and contype='c'
    and pg_get_constraintdef(oid) ~* 'execution_link[ )]+IS NOT NULL'
  union all select 'STOP','Check legacy notification constraint',pg_get_constraintdef(c.oid) from pg_constraint c
    where conrelid='public.gla_task_notifications'::regclass and contype='c'
    and pg_get_constraintdef(c.oid) like '%notification_type%'
    and exists (select from unnest(array['assignment','submission','rework','approval','approval_delegation','reassignment','planning_change','cancellation','comment','deadline_soon','overdue']) n(kind)
      where strpos(pg_get_constraintdef(c.oid),quote_literal(n.kind))=0)
  union all select
    case when variants>1 or (variants=1 and oid is null) then 'STOP'
         when oid is null or md5(replace(prosrc,chr(13),''))<>body_checksum then 'UPDATE'
         when not prosecdef or not coalesce(proconfig @> array['search_path=pg_catalog, public, pg_temp'],false)
           or has_function_privilege('anon',oid,'execute') or has_function_privilege('authenticated',oid,'execute')
           or not has_function_privilege('service_role',oid,'execute') then 'UPDATE'
         else 'OK' end,
    signature, case when variants>1 or (variants=1 and oid is null) then 'Inspect unexpected signatures'
         when oid is null then 'Missing function'
         when md5(replace(prosrc,chr(13),''))<>body_checksum then 'Body differs from this release (including formatting)'
         else 'Body matches. Status includes caller privileges and search path.' end from routines
  union all select 'STOP','Table access',c.relname::text from pg_class c
    join expected e on c.relname=e.rel and e.rel<>'employee_users'
    where c.relnamespace='public'::regnamespace and (not c.relrowsecurity
      or not has_table_privilege('service_role',c.oid,'select')
      or has_table_privilege('service_role',c.oid,'insert,update,delete,truncate')
      or has_table_privilege('anon',c.oid,'select,insert,update,delete,truncate')
      or has_table_privilege('authenticated',c.oid,'select,insert,update,delete,truncate'))
  union all select case when b.public then 'STOP'
      when b.id is null or b.public is distinct from false or b.file_size_limit is distinct from 2097152
        or b.allowed_mime_types is null or not (b.allowed_mime_types @> required and b.allowed_mime_types <@ required)
      then 'REVIEW' else 'OK' end,'Storage: gla-task-attachments',
    case when b.id is null then 'Missing private bucket. File uploads unavailable.'
      else format('public=%s, bytes=%s, MIME=%s',b.public,b.file_size_limit,b.allowed_mime_types) end
    from storage_check left join storage.buckets b on b.id='gla-task-attachments'
  union all select 'INFO','Active memberships',format('total=%s, assign_allowlist=%s, other uncategorised=%s, can assign=%s',
    active,allowlist_rows,other_uncategorised,assignment_enabled) from roster
  union all select case when count(*)=0 then 'OK' else 'REVIEW' end,'Workbook mappings',
    format('%s of 36 missing or inactive. Other memberships are allowed.',count(*)) from workbook w
    where not exists(select from public.gla_task_manager_memberships m where m.manager_id=w.manager::uuid
      and m.employee_id=w.worker::uuid and m.team_key=w.team and m.category=w.category and m.is_active)
  union all select case when count(*)=0 then 'OK' else 'REVIEW' end,'Tech accounts without Admin role',count(*)::text
    from public.employee_users where is_active and lower(trim(designation)) in ('tech','technology') and gla_task_role is distinct from 'ADMIN'
  union all select case when bad_reviewers>0 then 'REVIEW' else 'OK' end,'Open tasks with missing, invalid or self reviewer',bad_reviewers::text from issues
  union all select 'INFO','Tasks / submissions / open timers',format('%s / %s / %s',
    (select count(*) from public.gla_tasks),(select count(*) from public.gla_task_submissions),
    (select count(*) from public.gla_task_time_sessions where ended_at is null))
  union all select 'INFO','In progress with no timer (use Start)',count(*)::text from public.gla_tasks t
    where status='in_progress' and not exists(select from public.gla_task_time_sessions s
      where s.task_id=t.id and s.worker_id=t.assigned_to and s.ended_at is null)
  union all select case when count(*)>0 then 'UPDATE' else 'OK' end,'Legacy proof links to copy',count(*)::text
    from public.gla_task_submissions s where nullif(btrim(s.execution_link),'') is not null
    and coalesce(to_jsonb(s)->>'proof_links','[]')='[]' and to_jsonb(s)->>'proof_text' is null
    and to_jsonb(s)->>'attachment_path' is null
)
select status,item,detail from results
order by case status when 'STOP' then 1 when 'UPDATE' then 2 when 'REVIEW' then 3 when 'OK' then 4 else 5 end,item,detail;
