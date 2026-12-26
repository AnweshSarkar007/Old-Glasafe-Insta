-- Add an optional handler-provided work deadline and brief creation RPC support.
-- Apply after 012_creator_work_followups.sql.
begin;

alter table public.creator_works add column if not exists deadline_date date;
create index if not exists creator_works_deadline_active_idx
  on public.creator_works (deadline_date, id)
  where archived_at is null and deadline_date is not null;

create or replace function public.create_creator_brief_with_deadline(
  p_title text, p_brief text default null, p_deadline_date date default null, p_created_by uuid default null
) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare saved_work public.creator_works%rowtype;
begin
  if p_title is null or length(btrim(p_title)) = 0 or length(btrim(p_title)) > 160 then
    raise exception using errcode = '23514', message = 'Invalid work title';
  end if;
  if p_brief is not null and length(btrim(p_brief)) > 4000 then
    raise exception using errcode = '23514', message = 'Work brief is too long';
  end if;
  if p_created_by is null or not exists (select 1 from public.employee_users where id = p_created_by and is_active = true) then
    raise exception using errcode = '42501', message = 'Active employee required';
  end if;
  insert into public.creator_works (
    creator_profile_id, work_number, title, work_brief, deadline_date, work_status, work_data, brief_created_by, created_by
  ) values (
    null, null, btrim(p_title), nullif(btrim(p_brief), ''), p_deadline_date, 'not_started', '{}'::jsonb, p_created_by, p_created_by
  ) returning * into saved_work;
  return pg_catalog.to_jsonb(saved_work);
end;
$$;

revoke all on function public.create_creator_brief_with_deadline(text, text, date, uuid) from public, anon, authenticated, service_role;
grant execute on function public.create_creator_brief_with_deadline(text, text, date, uuid) to service_role;

commit;
