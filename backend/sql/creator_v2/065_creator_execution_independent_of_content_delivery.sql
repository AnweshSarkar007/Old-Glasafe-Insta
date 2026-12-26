-- Forward-only corrective migration.
-- Execution confirmation is the final workflow milestone. Content delivery is
-- managed outside this portal, so confirmation must not require Approach video
-- rows or move a work into the retired content-delivery stage.
--
-- Rollback would restore the obsolete content-delivery blocker and is not
-- appropriate for the confirmed workflow. If a later product decision changes,
-- ship a new forward migration with the new behavior.

begin;

drop trigger if exists creator_execution_seed_content_units
  on public.creator_work_executions;

-- This function was only used by the trigger above. Removing it also closes the
-- unintended public SECURITY DEFINER RPC surface reported by Supabase advisors.
drop function if exists public.seed_creator_content_units_after_execution();

create or replace function public.confirm_creator_work_execution(
  p_creator_work_id uuid,
  p_expected_revision integer,
  p_actor_id uuid
)
returns public.creator_work_executions
language plpgsql
security definer
set search_path = ''
as $$
declare
  work_row public.creator_works%rowtype;
  actor_row public.employee_users%rowtype;
  saved public.creator_work_executions%rowtype;
  contract_set jsonb;
begin
  select * into actor_row from public.employee_users where id = p_actor_id and is_active;
  if not found then raise exception using errcode = '42501', message = 'Active employee required'; end if;
  select * into work_row from public.creator_works where id = p_creator_work_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Creator work not found'; end if;
  if work_row.archived_at is not null or work_row.accepted_offer_id is null
     or work_row.founder_decision <> 'approved'
     or work_row.work_status not in ('negotiation_complete', 'execution') then
    raise exception using errcode = '23514', message = 'Execution requires an active, accepted and Founder-approved work';
  end if;
  select * into saved from public.creator_work_executions
  where creator_work_id = p_creator_work_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Execution draft not found'; end if;
  if saved.state <> 'draft' or saved.revision <> p_expected_revision then
    raise exception using errcode = '40001', message = 'Execution changed; reload before confirmation';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', id, 'storage_bucket', storage_bucket, 'file_name', file_name, 'storage_path', storage_path,
    'content_type', content_type, 'file_size_bytes', file_size_bytes,
    'uploaded_by', uploaded_by, 'uploaded_at', uploaded_at
  ) order by uploaded_at, id), '[]'::jsonb)
  into contract_set from public.creator_work_execution_contract_files
  where creator_work_id = p_creator_work_id;
  if jsonb_array_length(contract_set) < 1 then
    raise exception using errcode = '23514', message = 'Upload the final contract set before confirming Execution';
  end if;
  update public.creator_work_executions set
    state = 'confirmed', revision = revision + 1,
    dispatch_snapshot = jsonb_build_object(
      'no_product', no_product, 'products', products,
      'address', dispatch_address, 'courier', courier_name, 'awb', awb,
      'dispatch_date', dispatch_date, 'execution_link', execution_link,
      'execution_date', execution_date, 'contract_files', contract_set
    ),
    confirmed_by = p_actor_id, confirmed_at = now(), updated_by = p_actor_id, updated_at = now()
  where creator_work_id = p_creator_work_id returning * into saved;
  perform pg_catalog.set_config('app.creator_actor_id', p_actor_id::text, true);
  update public.creator_works set work_status = 'execution_complete', updated_at = now()
  where id = p_creator_work_id;
  return saved;
end;
$$;

revoke all on function public.confirm_creator_work_execution(uuid, integer, uuid) from public, anon, authenticated;
grant execute on function public.confirm_creator_work_execution(uuid, integer, uuid) to service_role;

commit;
