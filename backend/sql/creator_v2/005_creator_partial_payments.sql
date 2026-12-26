-- Installment payables, invoice sets, approvals, and Founder settlement.
-- Applied to GLASAFE as migration 20261217085255 (creator_partial_payments); depends on 004.
begin;

alter table public.creator_works
  add column if not exists creator_settlement_status text not null default 'unpaid'
    check (creator_settlement_status in ('unpaid', 'partially_paid', 'fully_paid'));

create table if not exists public.creator_payables (
  id uuid primary key default gen_random_uuid(),
  creator_work_id uuid not null references public.creator_works(id) on delete restrict,
  accepted_offer_id uuid not null references public.creator_offers(id) on delete restrict,
  amount numeric(12,2) not null check (amount > 0),
  creator_amount numeric(12,2) not null check (creator_amount >= 0),
  ad_rights_amount numeric(12,2) not null default 0 check (ad_rights_amount >= 0),
  handler_date date not null,
  status text not null default 'draft' check (status in ('draft', 'pending', 'approved', 'paid', 'rejected', 'invalidated')),
  created_by uuid not null references public.employee_users(id) on delete restrict,
  created_at timestamptz not null default now(),
  submitted_at timestamptz,
  approved_by uuid references public.employee_users(id) on delete restrict,
  approved_at timestamptz,
  rejected_by uuid references public.employee_users(id) on delete restrict,
  rejected_at timestamptz,
  invalidated_by uuid references public.employee_users(id) on delete restrict,
  invalidated_at timestamptz,
  revision integer not null default 1 check (revision > 0),
  check (amount = creator_amount + ad_rights_amount),
  check ((status in ('pending', 'approved', 'paid') and submitted_at is not null)
      or status in ('draft', 'rejected', 'invalidated')),
  check ((status in ('approved', 'paid') and approved_by is not null and approved_at is not null)
      or status not in ('approved', 'paid')),
  check ((status = 'rejected' and rejected_by is not null and rejected_at is not null)
      or status <> 'rejected'),
  check ((status = 'invalidated' and invalidated_by is not null and invalidated_at is not null)
      or status <> 'invalidated')
);

create index if not exists creator_payables_work_idx
  on public.creator_payables (creator_work_id, created_at, id);
create index if not exists creator_payables_pending_idx
  on public.creator_payables (created_at, id) where status = 'pending';

create table if not exists public.creator_payable_invoice_files (
  id uuid primary key default gen_random_uuid(),
  payable_id uuid not null references public.creator_payables(id) on delete restrict,
  storage_bucket text not null,
  storage_path text not null,
  file_name text not null,
  content_type text not null,
  file_size_bytes bigint not null check (file_size_bytes between 1 and 20971520),
  uploaded_by uuid not null references public.employee_users(id) on delete restrict,
  uploaded_at timestamptz not null default now(),
  deleted_by uuid references public.employee_users(id) on delete restrict,
  deleted_at timestamptz,
  delete_reason text,
  unique (storage_bucket, storage_path),
  check ((deleted_at is null and deleted_by is null)
      or (deleted_at is not null and deleted_by is not null))
);

create index if not exists creator_payable_invoice_files_payable_idx
  on public.creator_payable_invoice_files (payable_id, uploaded_at, id)
  where deleted_at is null;

create or replace function public.guard_creator_payable_invoice_files()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  payable_status text;
  actor_row public.employee_users%rowtype;
begin
  if tg_op = 'INSERT' then
    select status into payable_status from public.creator_payables where id = new.payable_id for update;
    if not found or payable_status not in ('draft', 'pending') then
      raise exception using errcode = '23514', message = 'Invoice files can be added only before payment approval';
    end if;
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if (new.id, new.payable_id, new.storage_bucket, new.storage_path, new.file_name,
        new.content_type, new.file_size_bytes, new.uploaded_by, new.uploaded_at)
       is distinct from
       (old.id, old.payable_id, old.storage_bucket, old.storage_path, old.file_name,
        old.content_type, old.file_size_bytes, old.uploaded_by, old.uploaded_at)
       or old.deleted_at is not null or new.deleted_at is null or new.deleted_by is null then
      raise exception using errcode = '23514', message = 'Invoice file metadata is immutable; only a pre-approval Founder deletion is allowed';
    end if;
    select status into payable_status from public.creator_payables where id = old.payable_id for update;
    if not found or payable_status in ('approved', 'paid') then
      raise exception using errcode = '23514', message = 'Approved invoice sets cannot be changed';
    end if;
    select * into actor_row from public.employee_users
    where id = new.deleted_by and is_active and upper(coalesce(user_role, '')) = 'ADMIN';
    if not found then raise exception using errcode = '42501', message = 'Only the Founder may delete a pre-approval invoice'; end if;
    return new;
  end if;
  raise exception using errcode = '23514', message = 'Invoice file rows cannot be deleted';
end;
$$;

drop trigger if exists creator_payable_invoice_files_guard on public.creator_payable_invoice_files;
create trigger creator_payable_invoice_files_guard
before insert or update or delete on public.creator_payable_invoice_files
for each row execute function public.guard_creator_payable_invoice_files();

create table if not exists public.creator_payments (
  id uuid primary key default gen_random_uuid(),
  payable_id uuid not null unique references public.creator_payables(id) on delete restrict,
  amount numeric(12,2) not null check (amount > 0),
  marked_paid_by uuid not null references public.employee_users(id) on delete restrict,
  marked_paid_at timestamptz not null default now(),
  note text
);

create index if not exists creator_payments_paid_at_idx
  on public.creator_payments (marked_paid_at, id);

-- Preserve legacy payment and Execution cost facts without converting a
-- timestamp or invoice path into a fabricated modern payment event. This
-- history has no FK back to influencers and remains readable after retirement.
create table if not exists public.creator_legacy_payment_history (
  source_influencer_id uuid not null,
  source_version integer not null check (source_version > 0),
  source_event text not null check (source_event in ('imported', 'updated', 'deleted')),
  creator_work_id uuid references public.creator_works(id) on delete restrict,
  creator_profile_id uuid references public.creator_profiles(id) on delete restrict,
  accepted_offer_id uuid references public.creator_offers(id) on delete restrict,
  invoice_storage_bucket text,
  invoice_storage_path text,
  payment_contract_storage_bucket text,
  payment_contract_storage_path text,
  payment_contract_date date,
  payment_terms text,
  payment_unpaid_date date,
  payment_done_at timestamptz,
  execution_costs jsonb not null default '{}'::jsonb,
  video_total numeric,
  ad_rights_total numeric,
  quotation numeric,
  negotiated_rate numeric,
  accepted_quotation_price numeric,
  source_created_at timestamptz not null,
  source_snapshot jsonb not null,
  actor_attribution text not null default 'unknown_legacy'
    check (actor_attribution = 'unknown_legacy'),
  captured_at timestamptz not null default now(),
  primary key (source_influencer_id, source_version)
);

create index if not exists creator_legacy_payment_history_work_idx
  on public.creator_legacy_payment_history (creator_work_id, source_influencer_id, source_version desc)
  where creator_work_id is not null;

-- Pause legacy writers briefly while taking the first source snapshot and
-- installing the bridge. Subsequent old-writer edits append another version.
lock table public.influencers, public.creator_works in share row exclusive mode;

insert into public.creator_legacy_payment_history (
  source_influencer_id, source_version, source_event, creator_work_id,
  creator_profile_id, accepted_offer_id, invoice_storage_bucket,
  invoice_storage_path, payment_contract_storage_bucket,
  payment_contract_storage_path, payment_contract_date, payment_terms,
  payment_unpaid_date, payment_done_at, execution_costs, video_total,
  ad_rights_total, quotation, negotiated_rate, accepted_quotation_price,
  source_created_at, source_snapshot
)
select i.id, 1, 'imported', w.id, w.creator_profile_id, accepted.id,
  case when nullif(btrim(i.payment_invoice_path), '') is not null then 'GlasafeOPS' end,
  nullif(btrim(i.payment_invoice_path), ''),
  case when nullif(btrim(i.payment_contract_path), '') is not null then 'GlasafeOPS' end,
  nullif(btrim(i.payment_contract_path), ''), i.payment_contract_date,
  i.payment_terms, i.payment_unpaid_date, i.payment_done_at,
  pg_catalog.jsonb_strip_nulls(pg_catalog.jsonb_build_object(
    'execution_product_cost', i.execution_product_cost,
    'execution_delivery_cost', i.execution_delivery_cost,
    'execution_total_cost', i.execution_total_cost,
    'execution_advance', i.execution_advance,
    'execution_remaining', i.execution_remaining
  )),
  i.video_total, i.ad_rights_total, i.quotation, i.negotiated_rate,
  i.accepted_quotation_price, i.created_at,
  pg_catalog.jsonb_strip_nulls(pg_catalog.jsonb_build_object(
    'source_influencer_id', i.id,
    'payment_invoice_path', nullif(btrim(i.payment_invoice_path), ''),
    'payment_contract_path', nullif(btrim(i.payment_contract_path), ''),
    'payment_contract_date', i.payment_contract_date,
    'payment_terms', i.payment_terms,
    'payment_unpaid_date', i.payment_unpaid_date,
    'payment_done_at', i.payment_done_at,
    'execution_product_cost', i.execution_product_cost,
    'execution_delivery_cost', i.execution_delivery_cost,
    'execution_total_cost', i.execution_total_cost,
    'execution_advance', i.execution_advance,
    'execution_remaining', i.execution_remaining,
    'video_total', i.video_total,
    'ad_rights_total', i.ad_rights_total,
    'quotation', i.quotation,
    'negotiated_rate', i.negotiated_rate,
    'accepted_quotation_price', i.accepted_quotation_price,
    'created_at', i.created_at
  ))
from public.influencers i
left join public.creator_works w on w.legacy_influencer_id = i.id
left join public.creator_offers accepted on accepted.id = w.accepted_offer_id and accepted.creator_work_id = w.id
where nullif(btrim(i.payment_invoice_path), '') is not null
   or nullif(btrim(i.payment_contract_path), '') is not null
   or i.payment_contract_date is not null
   or i.payment_terms is not null
   or i.payment_unpaid_date is not null
   or i.payment_done_at is not null
   or i.execution_product_cost is not null
   or i.execution_delivery_cost is not null
   or i.execution_total_cost is not null
   or i.execution_advance is not null
   or i.execution_remaining is not null
on conflict (source_influencer_id, source_version) do nothing;

-- Link legacy payment/Execution facts to their immutable history snapshots.
-- These remain historical records and are not converted into fabricated
-- modern payable or payment rows.
insert into public.creator_legacy_data_lineage (
  source_table, source_id, target_table, target_id, target_version,
  relation_kind, resolution_status, source_hash, resolution_note
)
select 'influencers', i.id, 'creator_legacy_payment_history',
  payment.source_influencer_id, payment.source_version,
  'legacy_payment_facts', 'mapped', source_history.source_hash,
  'Legacy payment and Execution cost facts preserved as a versioned history snapshot; not a modern payment event.'
from public.influencers i
join lateral (
  select history.source_version, history.source_influencer_id
  from public.creator_legacy_payment_history history
  where history.source_influencer_id = i.id
  order by history.source_version desc limit 1
) payment on true
join lateral (
  select history.source_hash
  from public.creator_legacy_source_history history
  where history.source_table = 'influencers' and history.source_id = i.id
  order by history.source_version desc limit 1
) source_history on true
on conflict (source_table, source_id, target_table, relation_kind) do update
set target_id = excluded.target_id,
    target_version = excluded.target_version,
    resolution_status = excluded.resolution_status,
    source_hash = excluded.source_hash,
    resolution_note = excluded.resolution_note,
    recorded_at = now();

create or replace function public.capture_creator_legacy_payment_history()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  source_row public.influencers%rowtype;
  work_row public.creator_works%rowtype;
  accepted_offer_id uuid;
  latest_version integer;
  latest_snapshot jsonb;
  next_version integer;
  next_event text;
  snapshot jsonb;
  costs jsonb;
  has_latest boolean;
  has_facts boolean;
begin
  if tg_op = 'DELETE' then source_row := old; else source_row := new; end if;
  select creator_work.id, creator_work.creator_profile_id, creator_work.accepted_offer_id
    into work_row.id, work_row.creator_profile_id, accepted_offer_id
  from public.creator_works creator_work where creator_work.legacy_influencer_id = source_row.id;

  costs := pg_catalog.jsonb_strip_nulls(pg_catalog.jsonb_build_object(
    'execution_product_cost', source_row.execution_product_cost,
    'execution_delivery_cost', source_row.execution_delivery_cost,
    'execution_total_cost', source_row.execution_total_cost,
    'execution_advance', source_row.execution_advance,
    'execution_remaining', source_row.execution_remaining
  ));
  snapshot := pg_catalog.jsonb_strip_nulls(pg_catalog.jsonb_build_object(
    'source_influencer_id', source_row.id,
    'payment_invoice_path', nullif(btrim(source_row.payment_invoice_path), ''),
    'payment_contract_path', nullif(btrim(source_row.payment_contract_path), ''),
    'payment_contract_date', source_row.payment_contract_date,
    'payment_terms', source_row.payment_terms,
    'payment_unpaid_date', source_row.payment_unpaid_date,
    'payment_done_at', source_row.payment_done_at,
    'execution_product_cost', source_row.execution_product_cost,
    'execution_delivery_cost', source_row.execution_delivery_cost,
    'execution_total_cost', source_row.execution_total_cost,
    'execution_advance', source_row.execution_advance,
    'execution_remaining', source_row.execution_remaining,
    'video_total', source_row.video_total,
    'ad_rights_total', source_row.ad_rights_total,
    'quotation', source_row.quotation,
    'negotiated_rate', source_row.negotiated_rate,
    'accepted_quotation_price', source_row.accepted_quotation_price,
    'created_at', source_row.created_at
  ));
  has_facts := nullif(btrim(source_row.payment_invoice_path), '') is not null
    or nullif(btrim(source_row.payment_contract_path), '') is not null
    or source_row.payment_contract_date is not null or source_row.payment_terms is not null
    or source_row.payment_unpaid_date is not null or source_row.payment_done_at is not null
    or costs <> '{}'::jsonb;

  select source_version, source_snapshot into latest_version, latest_snapshot
  from public.creator_legacy_payment_history
  where source_influencer_id = source_row.id
  order by source_version desc limit 1 for update;
  has_latest := found;
  if not has_latest and not has_facts then return null; end if;
  if has_latest and tg_op <> 'DELETE' and latest_snapshot = snapshot then return null; end if;

  next_version := coalesce(latest_version, 0) + 1;
  next_event := case when tg_op = 'DELETE' then 'deleted'
    when has_latest then 'updated' else 'imported' end;
  insert into public.creator_legacy_payment_history (
    source_influencer_id, source_version, source_event, creator_work_id,
    creator_profile_id, accepted_offer_id, invoice_storage_bucket,
    invoice_storage_path, payment_contract_storage_bucket,
    payment_contract_storage_path, payment_contract_date, payment_terms,
    payment_unpaid_date, payment_done_at, execution_costs, video_total,
    ad_rights_total, quotation, negotiated_rate, accepted_quotation_price,
    source_created_at, source_snapshot, actor_attribution
  ) values (
    source_row.id, next_version, next_event, work_row.id,
    work_row.creator_profile_id, accepted_offer_id,
    case when nullif(btrim(source_row.payment_invoice_path), '') is not null then 'GlasafeOPS' end,
    nullif(btrim(source_row.payment_invoice_path), ''),
    case when nullif(btrim(source_row.payment_contract_path), '') is not null then 'GlasafeOPS' end,
    nullif(btrim(source_row.payment_contract_path), ''), source_row.payment_contract_date,
    source_row.payment_terms, source_row.payment_unpaid_date, source_row.payment_done_at,
    costs, source_row.video_total, source_row.ad_rights_total, source_row.quotation,
    source_row.negotiated_rate, source_row.accepted_quotation_price,
    source_row.created_at, snapshot, 'unknown_legacy'
  );
  insert into public.creator_legacy_data_lineage (
    source_table, source_id, target_table, target_id, target_version,
    relation_kind, resolution_status, source_hash, resolution_note
  ) values (
    'influencers', source_row.id, 'creator_legacy_payment_history',
    source_row.id, next_version, 'legacy_payment_facts', 'mapped',
    pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(pg_catalog.to_jsonb(source_row)::text, 'UTF8')), 'hex'),
    'Legacy payment and Execution cost facts preserved as a versioned history snapshot; not a modern payment event.'
  ) on conflict (source_table, source_id, target_table, relation_kind) do update
  set target_id = excluded.target_id,
      target_version = excluded.target_version,
      resolution_status = excluded.resolution_status,
      source_hash = excluded.source_hash,
      resolution_note = excluded.resolution_note,
      recorded_at = now();
  return null;
end;
$$;

drop trigger if exists influencers_creator_legacy_payment_history on public.influencers;
create trigger influencers_creator_legacy_payment_history
after insert or update of payment_invoice_path, payment_contract_path,
  payment_contract_date, payment_terms, payment_unpaid_date, payment_done_at,
  execution_product_cost, execution_delivery_cost, execution_total_cost,
  execution_advance, execution_remaining, video_total, ad_rights_total,
  quotation, negotiated_rate, accepted_quotation_price
or delete on public.influencers
for each row execute function public.capture_creator_legacy_payment_history();

create or replace view public.creator_legacy_payment_reconciliation as
with current_source as (
  select i.*,
    (nullif(btrim(i.payment_invoice_path), '') is not null
      or nullif(btrim(i.payment_contract_path), '') is not null
      or i.payment_contract_date is not null or i.payment_terms is not null
      or i.payment_unpaid_date is not null or i.payment_done_at is not null
      or i.execution_product_cost is not null or i.execution_delivery_cost is not null
      or i.execution_total_cost is not null or i.execution_advance is not null
      or i.execution_remaining is not null) as history_required
  from public.influencers i
), latest_history as (
  select distinct on (source_influencer_id) *
  from public.creator_legacy_payment_history
  order by source_influencer_id, source_version desc
)
select i.id as source_influencer_id,
  i.history_required,
  h.source_version as target_version,
  h.source_version is not null as target_history_exists,
  case when not i.history_required and h.source_version is null then true
    when h.source_version is null then false else h.source_snapshot =
    pg_catalog.jsonb_strip_nulls(pg_catalog.jsonb_build_object(
      'source_influencer_id', i.id,
      'payment_invoice_path', nullif(btrim(i.payment_invoice_path), ''),
      'payment_contract_path', nullif(btrim(i.payment_contract_path), ''),
      'payment_contract_date', i.payment_contract_date,
      'payment_terms', i.payment_terms,
      'payment_unpaid_date', i.payment_unpaid_date,
      'payment_done_at', i.payment_done_at,
      'execution_product_cost', i.execution_product_cost,
      'execution_delivery_cost', i.execution_delivery_cost,
      'execution_total_cost', i.execution_total_cost,
      'execution_advance', i.execution_advance,
      'execution_remaining', i.execution_remaining,
      'video_total', i.video_total,
      'ad_rights_total', i.ad_rights_total,
      'quotation', i.quotation,
      'negotiated_rate', i.negotiated_rate,
      'accepted_quotation_price', i.accepted_quotation_price,
      'created_at', i.created_at
    )) end as current_payment_payload_matches_target,
  lineage.resolution_status as history_lineage_status,
  lineage.target_version as lineage_target_version,
  case when lineage.resolution_status <> 'mapped' then false
    else lineage.target_version = h.source_version end as lineage_points_to_latest_history
from current_source i
left join latest_history h on h.source_influencer_id = i.id
left join public.creator_legacy_data_lineage lineage
  on lineage.source_table = 'influencers'
  and lineage.source_id = i.id
  and lineage.target_table = 'creator_legacy_payment_history'
  and lineage.relation_kind = 'legacy_payment_facts';

create or replace view public.creator_payable_balances as
select w.id as creator_work_id,
       w.accepted_offer_id,
       coalesce(o.total_amount, 0)::numeric(12,2) as accepted_total,
       coalesce(o.content_amount, 0)::numeric(12,2) as accepted_creator_total,
       coalesce(o.ad_rights_amount, 0)::numeric(12,2) as accepted_ad_rights_total,
       coalesce(sum(case when p.status = 'paid' then p.amount else 0 end), 0)::numeric(12,2) as paid_total,
       coalesce(sum(case when p.status = 'paid' then p.creator_amount else 0 end), 0)::numeric(12,2) as paid_creator_amount,
       coalesce(sum(case when p.status = 'paid' then p.ad_rights_amount else 0 end), 0)::numeric(12,2) as paid_ad_rights_amount,
       greatest(coalesce(o.content_amount, 0) - coalesce(sum(case when p.status = 'paid' then p.creator_amount else 0 end), 0), 0)::numeric(12,2) as outstanding_creator_amount,
       greatest(coalesce(o.ad_rights_amount, 0) - coalesce(sum(case when p.status = 'paid' then p.ad_rights_amount else 0 end), 0), 0)::numeric(12,2) as outstanding_ad_rights_amount,
       coalesce(sum(case when p.status in ('draft', 'pending', 'approved') then p.amount else 0 end), 0)::numeric(12,2) as reserved_total,
       greatest(coalesce(o.total_amount, 0) - coalesce(sum(case when p.status = 'paid' then p.amount else 0 end), 0), 0)::numeric(12,2) as outstanding_balance,
       case
         when coalesce(o.total_amount, 0) > 0
          and coalesce(sum(case when p.status = 'paid' then p.amount else 0 end), 0) >= o.total_amount then 'fully_paid'
         when coalesce(sum(case when p.status = 'paid' then p.amount else 0 end), 0) > 0 then 'partially_paid'
         else 'unpaid'
       end as settlement_status
from public.creator_works w
left join public.creator_offers o on o.id = w.accepted_offer_id
left join public.creator_payables p on p.creator_work_id = w.id
group by w.id, w.accepted_offer_id, o.total_amount, o.content_amount, o.ad_rights_amount;

-- Replace the legacy spend total with invoice-backed creator spend. Rights,
-- product, delivery, and un-invoiced amounts never enter these report fields.
create or replace function public.get_influencer_metrics()
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  with latest_legacy_payment as (
    select distinct on (source_influencer_id) *
    from public.creator_legacy_payment_history
    order by source_influencer_id, source_version desc
  ),
  modern_invoiced as (
    select coalesce(sum(p.creator_amount), 0)::numeric(14,2) as amount
    from public.creator_payables p
    where p.status in ('pending', 'approved', 'paid')
      and exists (select 1 from public.creator_payable_invoice_files f
        where f.payable_id = p.id and f.deleted_at is null)
  ),
  legacy_invoiced as (
    select coalesce(sum(coalesce(l.video_total,
      case when coalesce(l.ad_rights_total, 0) = 0 then coalesce(l.accepted_quotation_price, l.negotiated_rate, l.quotation) end)), 0)::numeric(14,2) as amount
    from latest_legacy_payment l
    where l.source_event <> 'deleted'
      and nullif(btrim(l.invoice_storage_path), '') is not null
      and not exists (select 1 from public.creator_payables p where p.creator_work_id = l.creator_work_id)
  ),
  modern_paid as (
    select coalesce(sum(p.creator_amount), 0)::numeric(14,2) as amount
    from public.creator_payables p where p.status = 'paid'
  ),
  legacy_paid as (
    select coalesce(sum(coalesce(l.video_total,
      case when coalesce(l.ad_rights_total, 0) = 0 then coalesce(l.accepted_quotation_price, l.negotiated_rate, l.quotation) end)), 0)::numeric(14,2) as amount
    from latest_legacy_payment l
    where l.source_event <> 'deleted'
      and l.payment_done_at is not null
      and not exists (select 1 from public.creator_payables p where p.creator_work_id = l.creator_work_id)
  )
  select pg_catalog.jsonb_build_object(
    'total_creators', (select count(*)::text from public.creator_profiles where merged_into_creator_profile_id is null),
    'total_invoiced_creator_amount', (select (m.amount + l.amount)::text from modern_invoiced m cross join legacy_invoiced l),
    'total_paid_creator_amount', (select (m.amount + l.amount)::text from modern_paid m cross join legacy_paid l),
    'ads_running_currently', (select case when count(*) = count(ads_running_currently)
      then coalesce(sum(ads_running_currently), 0)::text else null end
      from public.creator_profiles where merged_into_creator_profile_id is null)
  );
$$;

revoke all on function public.get_influencer_metrics() from public, anon, authenticated;
grant execute on function public.get_influencer_metrics() to service_role;

create or replace function public.create_creator_payable(
  p_creator_work_id uuid,
  p_creator_amount numeric,
  p_ad_rights_amount numeric,
  p_handler_date date,
  p_actor_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  work_row public.creator_works%rowtype;
  accepted_offer public.creator_offers%rowtype;
  actor_row public.employee_users%rowtype;
  reserved numeric(12,2);
  reserved_creator numeric(12,2);
  reserved_rights numeric(12,2);
  payable_total numeric(12,2);
  saved public.creator_payables%rowtype;
begin
  select * into actor_row from public.employee_users where id = p_actor_id and is_active;
  if not found then raise exception using errcode = '42501', message = 'Active employee required'; end if;
  if p_creator_amount is null or p_creator_amount < 0 or coalesce(p_ad_rights_amount, 0) < 0
     or p_creator_amount + coalesce(p_ad_rights_amount, 0) <= 0 then
    raise exception using errcode = '22023', message = 'Enter a positive creator or AD Rights installment amount';
  end if;
  payable_total := p_creator_amount + coalesce(p_ad_rights_amount, 0);
  if p_handler_date is null then raise exception using errcode = '22023', message = 'Enter the date recorded by the handler'; end if;
  select * into work_row from public.creator_works where id = p_creator_work_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Creator work not found'; end if;
  if work_row.accepted_offer_id is null then raise exception using errcode = '23514', message = 'A Founder-approved accepted offer is required before requesting payment'; end if;
  select * into accepted_offer from public.creator_offers where id = work_row.accepted_offer_id and creator_work_id = work_row.id;
  if not found then raise exception using errcode = '23514', message = 'Accepted offer is missing'; end if;
  if accepted_offer.content_amount is null then raise exception using errcode = '23514', message = 'Accepted offer is missing its creator amount allocation'; end if;
  select coalesce(sum(amount), 0) into reserved from public.creator_payables
  where creator_work_id = work_row.id and status in ('draft', 'pending', 'approved', 'paid');
  select coalesce(sum(creator_amount), 0), coalesce(sum(ad_rights_amount), 0)
    into reserved_creator, reserved_rights from public.creator_payables
    where creator_work_id = work_row.id and status in ('draft', 'pending', 'approved', 'paid');
  if reserved + payable_total > accepted_offer.total_amount
     or reserved_creator + p_creator_amount > accepted_offer.content_amount
     or reserved_rights + coalesce(p_ad_rights_amount, 0) > coalesce(accepted_offer.ad_rights_amount, 0) then
    raise exception using errcode = '23514', message = 'Payment requests cannot exceed the remaining approved amount';
  end if;
  insert into public.creator_payables (creator_work_id, accepted_offer_id, amount, creator_amount, ad_rights_amount, handler_date, created_by)
  values (work_row.id, accepted_offer.id, payable_total, p_creator_amount, coalesce(p_ad_rights_amount, 0), p_handler_date, p_actor_id)
  returning * into saved;
  return jsonb_build_object('payable', to_jsonb(saved), 'accepted_total', accepted_offer.total_amount,
    'reserved_before', reserved, 'outstanding_after_reservation', accepted_offer.total_amount - reserved - payable_total);
end;
$$;

create or replace function public.submit_creator_payable(p_payable_id uuid, p_actor_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  payable_row public.creator_payables%rowtype;
  actor_row public.employee_users%rowtype;
  request_id uuid;
  recorded_at timestamptz := now();
begin
  select * into actor_row from public.employee_users where id = p_actor_id and is_active;
  if not found then raise exception using errcode = '42501', message = 'Active employee required'; end if;
  select * into payable_row from public.creator_payables where id = p_payable_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Payable not found'; end if;
  if payable_row.status <> 'draft' then raise exception using errcode = '23514', message = 'Only a draft payable can be submitted'; end if;
  if payable_row.created_by <> p_actor_id then raise exception using errcode = '42501', message = 'Only the payable handler can submit it'; end if;
  if not exists (select 1 from public.creator_payable_invoice_files where payable_id = payable_row.id and deleted_at is null) then
    raise exception using errcode = '23514', message = 'Upload at least one invoice file before submitting for Founder approval';
  end if;
  update public.creator_payables set status = 'pending', submitted_at = recorded_at, revision = revision + 1
  where id = payable_row.id;
  insert into public.creator_approval_requests (
    creator_work_id, request_kind, target_kind, target_id, source_kind,
    requested_by, requested_at, terms_snapshot
  ) values (
    payable_row.creator_work_id, 'PAYMENT', 'PAYABLE', payable_row.id, 'native',
    p_actor_id, recorded_at,
    jsonb_build_object('payable_id', payable_row.id, 'amount', payable_row.amount,
      'creator_amount', payable_row.creator_amount, 'ad_rights_amount', payable_row.ad_rights_amount,
      'handler_date', payable_row.handler_date, 'accepted_offer_id', payable_row.accepted_offer_id)
  ) returning id into request_id;
  return jsonb_build_object('payable_id', payable_row.id, 'approval_request_id', request_id,
    'status', 'pending', 'submitted_at', recorded_at);
end;
$$;

create or replace function public.discard_creator_payable(p_payable_id uuid, p_actor_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  payable_row public.creator_payables%rowtype;
  actor_row public.employee_users%rowtype;
  recorded_at timestamptz := now();
begin
  select * into actor_row from public.employee_users where id = p_actor_id and is_active;
  if not found then raise exception using errcode = '42501', message = 'Active employee required'; end if;
  select * into payable_row from public.creator_payables where id = p_payable_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Payable not found'; end if;
  if payable_row.created_by <> p_actor_id or payable_row.status <> 'draft' then
    raise exception using errcode = '23514', message = 'Only the handler may discard an unsubmitted draft payable';
  end if;
  if exists (select 1 from public.creator_payable_invoice_files where payable_id = payable_row.id and deleted_at is null) then
    raise exception using errcode = '23514', message = 'Ask the Founder to delete attached invoice files before discarding the draft';
  end if;
  update public.creator_payables set status = 'invalidated', invalidated_by = p_actor_id,
    invalidated_at = recorded_at, revision = revision + 1 where id = payable_row.id;
  return jsonb_build_object('payable_id', payable_row.id, 'status', 'invalidated', 'invalidated_at', recorded_at);
end;
$$;

create or replace function public.decide_creator_payable(
  p_request_id uuid,
  p_action text,
  p_actor_id uuid,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  request_row public.creator_approval_requests%rowtype;
  payable_row public.creator_payables%rowtype;
  actor_row public.employee_users%rowtype;
  recorded_at timestamptz := now();
begin
  if p_action not in ('approved', 'rejected') or p_action is null then
    raise exception using errcode = '22023', message = 'Choose approve or reject';
  end if;
  select * into actor_row from public.employee_users
  where id = p_actor_id and is_active and upper(coalesce(user_role, '')) = 'ADMIN';
  if not found then raise exception using errcode = '42501', message = 'Active Admin access is required'; end if;
  select * into request_row from public.creator_approval_requests where id = p_request_id for update;
  if not found or request_row.request_kind <> 'PAYMENT' or request_row.target_kind <> 'PAYABLE' or request_row.source_kind <> 'native' then
    raise exception using errcode = 'P0002', message = 'Payment approval request not found';
  end if;
  if request_row.status <> 'pending' then raise exception using errcode = '23514', message = 'Payment request has already been decided'; end if;
  select * into payable_row from public.creator_payables where id = request_row.target_id for update;
  if not found or payable_row.status <> 'pending' then raise exception using errcode = '23514', message = 'Payable is no longer pending'; end if;
  if p_action = 'approved' and not exists (
    select 1 from public.creator_payable_invoice_files where payable_id = payable_row.id and deleted_at is null
  ) then raise exception using errcode = '23514', message = 'The invoice set is missing'; end if;

  update public.creator_approval_requests set status = p_action, decided_by = p_actor_id,
    decided_at = recorded_at, decision_reason = nullif(btrim(p_reason), ''),
    revision = revision + 1, updated_at = recorded_at where id = request_row.id;
  insert into public.creator_approval_decisions (
    creator_approval_request_id, action, actor_id, reason, terms_snapshot, recorded_at
  ) values (request_row.id, p_action, p_actor_id, nullif(btrim(p_reason), ''),
    jsonb_build_object('payable_id', payable_row.id, 'amount', payable_row.amount,
      'creator_amount', payable_row.creator_amount, 'ad_rights_amount', payable_row.ad_rights_amount), recorded_at);
  if p_action = 'approved' then
    update public.creator_payables set status = 'approved', approved_by = p_actor_id,
      approved_at = recorded_at, revision = revision + 1 where id = payable_row.id;
  else
    update public.creator_payables set status = 'rejected', rejected_by = p_actor_id,
      rejected_at = recorded_at, revision = revision + 1 where id = payable_row.id;
  end if;
  return jsonb_build_object('request_id', request_row.id, 'payable_id', payable_row.id,
    'status', p_action, 'decided_by', p_actor_id, 'decided_at', recorded_at);
end;
$$;

create or replace function public.mark_creator_payable_paid(p_payable_id uuid, p_actor_id uuid, p_note text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  payable_row public.creator_payables%rowtype;
  actor_row public.employee_users%rowtype;
  balance_row public.creator_payable_balances%rowtype;
  recorded_at timestamptz := now();
  payment_id uuid;
  next_status text;
begin
  select * into actor_row from public.employee_users
  where id = p_actor_id and is_active and upper(coalesce(user_role, '')) = 'ADMIN';
  if not found then raise exception using errcode = '42501', message = 'Active Admin access is required to mark payment paid'; end if;
  select * into payable_row from public.creator_payables where id = p_payable_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Payable not found'; end if;
  if payable_row.status <> 'approved' then raise exception using errcode = '23514', message = 'Only a Founder-approved payable can be marked paid'; end if;
  perform 1 from public.creator_works where id = payable_row.creator_work_id for update;
  select * into balance_row from public.creator_payable_balances where creator_work_id = payable_row.creator_work_id;
  if not found or balance_row.paid_total + payable_row.amount > balance_row.accepted_total then
    raise exception using errcode = '23514', message = 'Payment exceeds the approved offer balance';
  end if;
  insert into public.creator_payments (payable_id, amount, marked_paid_by, marked_paid_at, note)
  values (payable_row.id, payable_row.amount, p_actor_id, recorded_at, nullif(btrim(p_note), ''))
  returning id into payment_id;
  update public.creator_payables set status = 'paid', revision = revision + 1 where id = payable_row.id;
  next_status := case when balance_row.paid_total + payable_row.amount >= balance_row.accepted_total
    then 'fully_paid' else 'partially_paid' end;
  perform set_config('app.creator_actor_id', p_actor_id::text, true);
  update public.creator_works set creator_settlement_status = next_status, updated_at = recorded_at
  where id = payable_row.creator_work_id;
  if next_status = 'fully_paid' then
    update public.influencers set payment_done_at = recorded_at
    where id = (select legacy_influencer_id from public.creator_works where id = payable_row.creator_work_id);
  end if;
  return jsonb_build_object('payment_id', payment_id, 'payable_id', payable_row.id,
    'amount_paid', payable_row.amount, 'outstanding_balance', balance_row.outstanding_balance - payable_row.amount,
    'settlement_status', next_status, 'marked_paid_by', p_actor_id, 'marked_paid_at', recorded_at);
end;
$$;

create or replace function public.prevent_creator_paid_completion_with_balance()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  balance_row public.creator_payable_balances%rowtype;
begin
  if new.work_status = 'payment_complete' and old.work_status is distinct from new.work_status then
    select * into balance_row from public.creator_payable_balances where creator_work_id = new.id;
    if found and balance_row.accepted_total > 0 and balance_row.outstanding_balance > 0 then
      raise exception using errcode = '23514', message = 'Work cannot be completed with an outstanding payment balance';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists creator_work_prevent_unpaid_completion on public.creator_works;
create trigger creator_work_prevent_unpaid_completion
before update of work_status on public.creator_works
for each row execute function public.prevent_creator_paid_completion_with_balance();

alter table public.creator_payables enable row level security;
alter table public.creator_payable_invoice_files enable row level security;
alter table public.creator_payments enable row level security;
alter table public.creator_legacy_payment_history enable row level security;
revoke all on public.creator_payables, public.creator_payable_invoice_files, public.creator_payments, public.creator_legacy_payment_history from public, anon, authenticated, service_role;
revoke all on public.creator_legacy_payment_reconciliation from public, anon, authenticated, service_role;
grant select on public.creator_payables to service_role;
grant select, insert, update on public.creator_payable_invoice_files to service_role;
grant select on public.creator_legacy_payment_history to service_role;
grant select on public.creator_payments to service_role;
grant select on public.creator_legacy_payment_reconciliation to service_role;
grant select on public.creator_payable_balances to service_role;
revoke all on function public.create_creator_payable(uuid, numeric, numeric, date, uuid) from public, anon, authenticated;
revoke all on function public.submit_creator_payable(uuid, uuid) from public, anon, authenticated;
revoke all on function public.discard_creator_payable(uuid, uuid) from public, anon, authenticated;
revoke all on function public.decide_creator_payable(uuid, text, uuid, text) from public, anon, authenticated;
revoke all on function public.mark_creator_payable_paid(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.prevent_creator_paid_completion_with_balance() from public, anon, authenticated;
revoke all on function public.guard_creator_payable_invoice_files() from public, anon, authenticated;
revoke all on function public.capture_creator_legacy_payment_history() from public, anon, authenticated, service_role;
grant execute on function public.create_creator_payable(uuid, numeric, numeric, date, uuid) to service_role;
grant execute on function public.submit_creator_payable(uuid, uuid) to service_role;
grant execute on function public.discard_creator_payable(uuid, uuid) to service_role;
grant execute on function public.decide_creator_payable(uuid, text, uuid, text) to service_role;
grant execute on function public.mark_creator_payable_paid(uuid, uuid, text) to service_role;

commit;
