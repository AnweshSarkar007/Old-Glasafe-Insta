-- Work-scoped execution draft and one-time dispatch snapshot.
-- Apply after creator_v2/009_creator_work_approach.sql.
-- Prepared migration only; rehearse against an isolated copy before manual apply.
begin;

create table if not exists public.creator_work_executions (
  creator_work_id uuid primary key references public.creator_works(id) on delete restrict,
  state text not null default 'draft' check (state in ('draft', 'confirmed')),
  revision integer not null default 0 check (revision >= 0),
  no_product boolean not null default false,
  execution_link text,
  execution_date date,
  products jsonb not null default '[]'::jsonb check (jsonb_typeof(products) = 'array'),
  dispatch_address text,
  courier_name text,
  awb text,
  dispatch_date date,
  dispatch_snapshot jsonb,
  created_by uuid references public.employee_users(id) on delete set null,
  updated_by uuid references public.employee_users(id) on delete set null,
  confirmed_by uuid references public.employee_users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  confirmed_at timestamptz,
  constraint creator_work_execution_dispatch_check check (
    (no_product and dispatch_address is null and courier_name is null and awb is null and dispatch_date is null)
    or no_product = false
  ),
  constraint creator_work_execution_state_check check (
    (state = 'draft' and confirmed_at is null and confirmed_by is null and dispatch_snapshot is null)
    or (state = 'confirmed' and dispatch_snapshot is not null)
  )
);

create table if not exists public.creator_work_execution_contract_files (
  id uuid primary key default gen_random_uuid(),
  creator_work_id uuid not null references public.creator_work_executions(creator_work_id) on delete restrict,
  storage_bucket text not null default 'GlasafeOPS',
  file_name text,
  storage_path text not null,
  content_type text,
  file_size_bytes bigint check (file_size_bytes between 1 and 20971520),
  uploaded_by uuid references public.employee_users(id) on delete set null,
  uploaded_at timestamptz not null default now()
);

create index if not exists creator_work_execution_contract_files_work_idx
  on public.creator_work_execution_contract_files(creator_work_id, uploaded_at, id);

-- Existing execution fields are copied as historical snapshots only where the
-- old workflow recorded a completed save. No missing values are invented.
insert into public.creator_work_executions (
  creator_work_id, state, no_product, execution_link, execution_date, products,
  dispatch_address, courier_name, awb, dispatch_date, dispatch_snapshot,
  created_at, updated_at, confirmed_at
)
select w.id, 'confirmed', coalesce(i.execution_no_product, false),
  nullif(i.execution_link, ''), i.execution_date,
  case when coalesce(i.execution_no_product, false) then '[]'::jsonb
    when jsonb_typeof(i.execution_products) = 'array' then i.execution_products else '[]'::jsonb end,
  null, null, null,
  case when coalesce(i.execution_no_product, false) then null else i.execution_dispatch_date end,
  jsonb_build_object(
    'source', 'legacy_execution_snapshot',
    'execution_no_product', coalesce(i.execution_no_product, false),
    'execution_products', case when coalesce(i.execution_no_product, false) then '[]'::jsonb
      when jsonb_typeof(i.execution_products) = 'array' then i.execution_products else '[]'::jsonb end,
    'dispatch_date', case when coalesce(i.execution_no_product, false) then null else i.execution_dispatch_date end,
    'execution_link', nullif(i.execution_link, ''),
    'execution_date', i.execution_date,
    'contract_files', case when nullif(i.execution_contract_path, '') is null then '[]'::jsonb else
      jsonb_build_array(jsonb_build_object('storage_bucket', 'GlasafeOPS', 'file_name', nullif(i.execution_contract_file_name, ''),
        'storage_path', i.execution_contract_path, 'source', 'legacy_execution_snapshot')) end,
    'captured_at', i.execution_saved_at
  ),
  coalesce(i.execution_saved_at, w.created_at), coalesce(i.execution_saved_at, w.created_at),
  null
from public.creator_works w
join public.influencers i on i.id = w.legacy_influencer_id
where i.execution_saved_at is not null
on conflict (creator_work_id) do nothing;

insert into public.creator_work_execution_contract_files (
  creator_work_id, file_name, storage_path, content_type, file_size_bytes, uploaded_at
)
select e.creator_work_id,
  nullif(i.execution_contract_file_name, ''),
  i.execution_contract_path,
  null, null, coalesce(i.execution_saved_at, w.created_at)
from public.creator_work_executions e
join public.creator_works w on w.id = e.creator_work_id
join public.influencers i on i.id = w.legacy_influencer_id
where i.execution_contract_path is not null and i.execution_contract_path <> '';

create or replace function public.guard_creator_work_execution()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    raise exception using errcode = '23514', message = 'Execution records are retained';
  end if;
  if old.state = 'confirmed' then
    raise exception using errcode = '23514', message = 'Confirmed execution is immutable';
  end if;
  if new.creator_work_id <> old.creator_work_id then
    raise exception using errcode = '23514', message = 'Execution cannot move to another work';
  end if;
  return new;
end;
$$;

drop trigger if exists creator_work_execution_immutable on public.creator_work_executions;
create trigger creator_work_execution_immutable
before update or delete on public.creator_work_executions
for each row execute function public.guard_creator_work_execution();

create or replace function public.guard_creator_work_execution_contract_file()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  work_state text;
begin
  if tg_op = 'UPDATE' then
    if new.creator_work_id <> old.creator_work_id then
      raise exception using errcode = '23514', message = 'Contract files cannot move to another work';
    end if;
  end if;
  select state into work_state from public.creator_work_executions
  where creator_work_id = coalesce(new.creator_work_id, old.creator_work_id) for update;
  if work_state = 'confirmed' then
    raise exception using errcode = '23514', message = 'Confirmed contract set is immutable';
  end if;
  if tg_op = 'INSERT' and (select count(*) from public.creator_work_execution_contract_files
      where creator_work_id = new.creator_work_id) >= 50 then
    raise exception using errcode = '23514', message = 'The final contract set is limited to 50 files';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

drop trigger if exists creator_work_execution_contract_file_immutable on public.creator_work_execution_contract_files;
create trigger creator_work_execution_contract_file_immutable
before insert or update or delete on public.creator_work_execution_contract_files
for each row execute function public.guard_creator_work_execution_contract_file();

create or replace function public.save_creator_work_execution_draft(
  p_creator_work_id uuid,
  p_expected_revision integer,
  p_no_product boolean,
  p_execution_link text,
  p_execution_date date,
  p_products jsonb,
  p_dispatch_address text,
  p_courier_name text,
  p_awb text,
  p_dispatch_date date,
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
  product_row jsonb;
begin
  select * into actor_row from public.employee_users where id = p_actor_id and is_active;
  if not found then raise exception using errcode = '42501', message = 'Active employee required'; end if;
  select * into work_row from public.creator_works where id = p_creator_work_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Creator work not found'; end if;
  if work_row.archived_at is not null then raise exception using errcode = '23514', message = 'Archived work is read-only'; end if;
  if work_row.accepted_offer_id is null or work_row.founder_decision <> 'approved'
     or work_row.work_status not in ('negotiation_complete', 'execution') then
    raise exception using errcode = '23514', message = 'Execution requires an accepted, Founder-approved offer';
  end if;
  if p_products is null or jsonb_typeof(p_products) <> 'array' or jsonb_array_length(p_products) > 50 then
    raise exception using errcode = '22023', message = 'Products must be an array with at most 50 rows';
  end if;
  if not coalesce(p_no_product, false) then
    if jsonb_array_length(p_products) < 1 or nullif(btrim(p_dispatch_address), '') is null or p_dispatch_date is null then
      raise exception using errcode = '23514', message = 'Product jobs require products, dispatch address and dispatch date';
    end if;
  elsif jsonb_array_length(p_products) <> 0 or p_dispatch_address is not null or p_courier_name is not null or p_awb is not null or p_dispatch_date is not null then
    raise exception using errcode = '23514', message = 'No-product work cannot contain dispatch details';
  end if;
  for product_row in select value from jsonb_array_elements(p_products)
  loop
    if nullif(btrim(product_row->>'name'), '') is null
       or coalesce((product_row->>'quantity')::numeric, 0) <= 0
       or (product_row->>'quantity')::numeric > 1000000
       or (product_row->>'quantity')::numeric <> trunc((product_row->>'quantity')::numeric)
       or coalesce((product_row->>'unit_price')::numeric, -1) < 0
       or (product_row->>'unit_price')::numeric > 9999999999.99
       or ((product_row->>'unit_price')::numeric * (product_row->>'quantity')::numeric) > 9999999999.99 then
      raise exception using errcode = '23514', message = 'Each product needs a name, positive quantity and non-negative unit price';
    end if;
  end loop;
  select * into saved from public.creator_work_executions where creator_work_id = p_creator_work_id for update;
  if found then
    if saved.state <> 'draft' or saved.revision <> p_expected_revision then
      raise exception using errcode = '40001', message = 'Execution changed; reload before saving';
    end if;
    update public.creator_work_executions set
      revision = revision + 1, no_product = coalesce(p_no_product, false),
      execution_link = nullif(btrim(p_execution_link), ''), execution_date = p_execution_date,
      products = p_products, dispatch_address = nullif(btrim(p_dispatch_address), ''),
      courier_name = nullif(btrim(p_courier_name), ''), awb = nullif(btrim(p_awb), ''),
      dispatch_date = p_dispatch_date, updated_by = p_actor_id, updated_at = now()
    where creator_work_id = p_creator_work_id returning * into saved;
  else
    if p_expected_revision <> 0 then raise exception using errcode = '40001', message = 'Execution draft changed; reload before saving'; end if;
    insert into public.creator_work_executions (
      creator_work_id, no_product, execution_link, execution_date, products,
      dispatch_address, courier_name, awb, dispatch_date, revision, created_by, updated_by
    ) values (
      p_creator_work_id, coalesce(p_no_product, false), nullif(btrim(p_execution_link), ''), p_execution_date,
      p_products, nullif(btrim(p_dispatch_address), ''), nullif(btrim(p_courier_name), ''),
      nullif(btrim(p_awb), ''), p_dispatch_date, 1, p_actor_id, p_actor_id
    ) returning * into saved;
  end if;
  return saved;
end;
$$;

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
  update public.creator_works set work_status = 'content_pending', updated_at = now()
  where id = p_creator_work_id;
  return saved;
end;
$$;

alter table public.creator_work_executions enable row level security;
alter table public.creator_work_execution_contract_files enable row level security;
revoke all on public.creator_work_executions, public.creator_work_execution_contract_files from public, anon, authenticated;
revoke all on public.creator_work_executions, public.creator_work_execution_contract_files from service_role;
grant select on public.creator_work_executions, public.creator_work_execution_contract_files to service_role;
grant insert on public.creator_work_execution_contract_files to service_role;
revoke all on function public.save_creator_work_execution_draft(uuid, integer, boolean, text, date, jsonb, text, text, text, date, uuid) from public, anon, authenticated;
grant execute on function public.save_creator_work_execution_draft(uuid, integer, boolean, text, date, jsonb, text, text, text, date, uuid) to service_role;
revoke all on function public.confirm_creator_work_execution(uuid, integer, uuid) from public, anon, authenticated;
grant execute on function public.confirm_creator_work_execution(uuid, integer, uuid) to service_role;

commit;
