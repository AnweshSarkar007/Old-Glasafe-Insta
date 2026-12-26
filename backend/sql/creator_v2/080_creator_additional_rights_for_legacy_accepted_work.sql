-- Allow additional AD Rights purchases for legacy works whose quote was
-- Founder-approved and accepted before normalized offer IDs were introduced.
begin;

create or replace function public.create_creator_rights_purchase(
  p_creator_work_id uuid,
  p_monthly_rate numeric,
  p_whole_months integer,
  p_execution_link text,
  p_actor_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  saved public.creator_rights_purchases%rowtype;
  work_row public.creator_works%rowtype;
  actor_row public.employee_users%rowtype;
begin
  select * into actor_row from public.employee_users where id = p_actor_id and is_active;
  if not found then raise exception using errcode = '42501', message = 'Active employee required'; end if;
  if p_monthly_rate is null or p_monthly_rate <= 0 or p_whole_months is null or p_whole_months < 1 then
    raise exception using errcode = '22023', message = 'Enter a positive monthly rate and whole-month duration';
  end if;
  if p_execution_link is null or p_execution_link !~* '^https?://' then
    raise exception using errcode = '22023', message = 'Execution link is required for an additional AD Rights purchase';
  end if;
  select * into work_row from public.creator_works where id = p_creator_work_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Creator work not found'; end if;
  if work_row.accepted_offer_id is null and not (
    work_row.founder_decision = 'approved' and work_row.team_response_status = 'accepted'
  ) then
    raise exception using errcode = '23514', message = 'A Founder-approved and accepted work is required before adding AD Rights';
  end if;
  insert into public.creator_rights_purchases (
    creator_work_id, purchase_kind, monthly_rate, whole_months, execution_link, created_by, status
  ) values (work_row.id, 'ADDITIONAL', p_monthly_rate, p_whole_months, btrim(p_execution_link), p_actor_id, 'draft')
  returning * into saved;
  return to_jsonb(saved);
end;
$$;

revoke all on function public.create_creator_rights_purchase(uuid, numeric, integer, text, uuid) from public, anon, authenticated;
grant execute on function public.create_creator_rights_purchase(uuid, numeric, integer, text, uuid) to service_role;
commit;
