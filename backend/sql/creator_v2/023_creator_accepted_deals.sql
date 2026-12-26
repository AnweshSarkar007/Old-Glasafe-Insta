-- Separate accepted commercial terms from negotiation offer history.
-- Applied to GLASAFE as migration 20261217105358 (creator_accepted_deals).
-- Legacy acceptance can be valid even when its accepted total is not present in
-- the immutable round ledger. Unknown itemization and settlement stay unknown.
begin;

lock table public.influencers, public.creator_works,
  public.creator_legacy_source_history, public.creator_legacy_payment_history
  in share row exclusive mode;

create unique index if not exists creator_offers_id_work_uidx
  on public.creator_offers (id, creator_work_id);

create table if not exists public.creator_accepted_deals (
  id uuid primary key default gen_random_uuid(),
  creator_work_id uuid not null references public.creator_works(id) on delete restrict,
  accepted_offer_id uuid,
  source_kind text not null check (source_kind in ('native', 'legacy_import', 'legacy_bridge')),
  source_record_id text not null unique,
  source_influencer_id uuid,
  source_version integer check (source_version is null or source_version > 0),
  source_hash text check (source_hash is null or source_hash ~ '^[0-9a-f]{64}$'),
  accepted_total numeric check (accepted_total is null or accepted_total >= 0),
  creator_amount numeric check (creator_amount is null or creator_amount >= 0),
  ad_rights_amount numeric check (ad_rights_amount is null or ad_rights_amount >= 0),
  amount_status text not null check (amount_status in ('known', 'unknown')),
  allocation_status text not null check (allocation_status in ('itemized', 'unallocated', 'unknown')),
  transfer_reconciliation_status text not null,
  accepted_at timestamptz,
  accepted_by uuid references public.employee_users(id) on delete set null,
  source_snapshot jsonb not null default '{}'::jsonb,
  is_current boolean not null default true,
  superseded_at timestamptz,
  created_at timestamptz not null default now(),
  constraint creator_accepted_deals_offer_work_fkey
    foreign key (accepted_offer_id, creator_work_id)
    references public.creator_offers (id, creator_work_id) on delete restrict,
  check ((amount_status = 'known' and accepted_total is not null)
      or (amount_status = 'unknown' and accepted_total is null)),
  check (
    (allocation_status = 'itemized' and amount_status = 'known'
      and creator_amount is not null and ad_rights_amount is not null
      and creator_amount + ad_rights_amount = accepted_total)
    or (allocation_status = 'unallocated' and amount_status = 'known'
      and creator_amount is null and ad_rights_amount is null)
    or (allocation_status = 'unknown' and amount_status = 'unknown'
      and creator_amount is null and ad_rights_amount is null)
  ),
  check ((is_current and superseded_at is null) or (not is_current and superseded_at is not null)),
  check ((source_kind = 'legacy_import' and source_influencer_id is not null
        and source_version is not null and source_hash is not null)
      or source_kind <> 'legacy_import')
);

create unique index if not exists creator_accepted_deals_one_current_work_uidx
  on public.creator_accepted_deals (creator_work_id) where is_current;
create index if not exists creator_accepted_deals_work_history_idx
  on public.creator_accepted_deals (creator_work_id, created_at, id);
create unique index if not exists creator_accepted_deals_legacy_source_uidx
  on public.creator_accepted_deals (source_influencer_id, source_version)
  where source_kind = 'legacy_import';

create or replace function public.guard_creator_accepted_deal_mutation()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    raise exception using errcode = '23514', message = 'Accepted deal records cannot be deleted';
  end if;
  if (new.id, new.creator_work_id, new.accepted_offer_id, new.source_kind, new.source_record_id,
      new.source_influencer_id, new.source_version, new.source_hash, new.accepted_total,
      new.creator_amount, new.ad_rights_amount, new.amount_status, new.allocation_status,
      new.transfer_reconciliation_status, new.accepted_at, new.accepted_by, new.source_snapshot,
      new.created_at)
     is distinct from
     (old.id, old.creator_work_id, old.accepted_offer_id, old.source_kind, old.source_record_id,
      old.source_influencer_id, old.source_version, old.source_hash, old.accepted_total,
      old.creator_amount, old.ad_rights_amount, old.amount_status, old.allocation_status,
      old.transfer_reconciliation_status, old.accepted_at, old.accepted_by, old.source_snapshot,
      old.created_at)
     or not old.is_current or new.is_current or new.superseded_at is null then
    raise exception using errcode = '23514', message = 'Accepted deal terms are immutable; only one-time supersession is allowed';
  end if;
  return new;
end;
$$;

drop trigger if exists creator_accepted_deals_immutable on public.creator_accepted_deals;
create trigger creator_accepted_deals_immutable
before update or delete on public.creator_accepted_deals
for each row execute function public.guard_creator_accepted_deal_mutation();

-- Backfill every explicit legacy acceptance. Accepted totals come only from
-- accepted_quotation_price; itemization comes only from an exact offer match
-- or exact source content/right components. No approval actor is invented.
with legacy_source as (
  select source_id, source_version, source_hash, source_row
  from public.creator_legacy_latest_source_snapshot
  where source_table = 'influencers'
), accepted as (
  select
    r.creator_work_id,
    r.source_influencer_id,
    r.source_version,
    r.source_hash,
    r.accepted_price,
    r.accepted_round,
    r.candidate_offer_id,
    r.negotiation_decision,
    r.quotation_status,
    r.negotiation_completed,
    r.reconciliation_status,
    w.work_status,
    s.source_row,
    nullif(s.source_row->>'video_total', '')::numeric as source_creator_amount,
    nullif(s.source_row->>'ad_rights_total', '')::numeric as source_rights_amount,
    nullif(s.source_row->>'founder_confirmed_at', '')::timestamptz as source_accepted_at
  from public.creator_legacy_acceptance_reconciliation r
  join public.creator_works w on w.id = r.creator_work_id
  join legacy_source s on s.source_id = r.source_influencer_id
    and s.source_version = r.source_version and s.source_hash = r.source_hash
), unallocated_offer as (
  select a.creator_work_id,
    case when count(o.id) = 1 then min(o.id::text)::uuid end as offer_id
  from accepted a
  left join public.creator_offers o on o.creator_work_id = a.creator_work_id
    and o.round_number = a.accepted_round
    and o.content_amount is null
    and o.legacy_reported_total = a.accepted_price
  group by a.creator_work_id
), transfer_rows as (
  select
    a.*,
    coalesce(a.candidate_offer_id, u.offer_id) as source_offer_id,
    case
      when a.candidate_offer_id is not null then exact_offer.content_amount
      when a.accepted_price is not null
        and a.source_creator_amount is not null
        and a.source_rights_amount is not null
        and a.source_creator_amount + a.source_rights_amount = a.accepted_price
        then a.source_creator_amount
    end as creator_amount,
    case
      when a.candidate_offer_id is not null then exact_offer.ad_rights_amount
      when a.accepted_price is not null
        and a.source_creator_amount is not null
        and a.source_rights_amount is not null
        and a.source_creator_amount + a.source_rights_amount = a.accepted_price
        then a.source_rights_amount
    end as ad_rights_amount
  from accepted a
  left join unallocated_offer u using (creator_work_id)
  left join public.creator_offers exact_offer on exact_offer.id = a.candidate_offer_id
), prepared as (
  select
    creator_work_id,
    source_influencer_id,
    source_version,
    source_hash,
    accepted_price,
    source_offer_id,
    creator_amount,
    ad_rights_amount,
    reconciliation_status,
    source_accepted_at,
    source_row,
    case when accepted_price is null then 'unknown' else 'known' end as amount_status,
    case
      when accepted_price is null then 'unknown'
      when creator_amount is not null and ad_rights_amount is not null then 'itemized'
      else 'unallocated'
    end as allocation_status
  from transfer_rows
)
insert into public.creator_accepted_deals (
  creator_work_id, accepted_offer_id, source_kind, source_record_id,
  source_influencer_id, source_version, source_hash, accepted_total,
  creator_amount, ad_rights_amount, amount_status, allocation_status,
  transfer_reconciliation_status, accepted_at, source_snapshot
)
select
  creator_work_id,
  source_offer_id,
  'legacy_import',
  'legacy-accepted-deal:' || source_influencer_id::text || ':' || source_version::text,
  source_influencer_id,
  source_version,
  source_hash,
  accepted_price,
  creator_amount,
  ad_rights_amount,
  amount_status,
  allocation_status,
  reconciliation_status,
  source_accepted_at,
  pg_catalog.jsonb_strip_nulls(pg_catalog.jsonb_build_object(
    'accepted_quotation_price', source_row->>'accepted_quotation_price',
    'accepted_quotation_number', source_row->>'accepted_quotation_number',
    'quotation_status', source_row->>'quotation_status',
    'negotiation_decision', source_row->>'negotiation_decision',
    'negotiation_completed', source_row->>'negotiation_completed',
    'founder_confirmed_at', source_row->>'founder_confirmed_at',
    'video_total', source_row->>'video_total',
    'ad_rights_total', source_row->>'ad_rights_total',
    'negotiated_rate', source_row->>'negotiated_rate',
    'quotation', source_row->>'quotation'
  ))
from prepared
on conflict (source_record_id) do nothing;

do $$
begin
  if (select count(*) from public.creator_accepted_deals where source_kind = 'legacy_import') <> 73 then
    raise exception 'Expected 73 explicit legacy accepted deals after backfill';
  end if;
  if (select count(*) from public.creator_accepted_deals where source_kind = 'legacy_import' and amount_status = 'known') <> 57 then
    raise exception 'Expected 57 legacy accepted totals with an explicit accepted quotation price';
  end if;
  if (select count(*) from public.creator_accepted_deals where source_kind = 'legacy_import' and allocation_status = 'itemized') <> 4 then
    raise exception 'Expected 4 legacy accepted deals with source-verified content and AD Rights allocations';
  end if;
end;
$$;

alter table public.creator_accepted_deals enable row level security;
revoke all on public.creator_accepted_deals from public, anon, authenticated, service_role;
grant select, insert, update on public.creator_accepted_deals to service_role;
revoke all on function public.guard_creator_accepted_deal_mutation() from public, anon, authenticated, service_role;

comment on table public.creator_accepted_deals is
  'Immutable accepted commercial terms, stored separately from negotiation round history. Historical totals and allocations may remain unknown; only evidenced fields are populated.';

commit;
