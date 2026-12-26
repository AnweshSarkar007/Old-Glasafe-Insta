-- Preserve complete source rows and expose transfer coverage before any
-- legacy Creator tables are retired. This migration is additive and can run
-- while the current application still reads and writes the legacy tables.
begin;

create table if not exists public.creator_legacy_source_history (
  source_table text not null check (source_table in ('influencers', 'influencer_followups')),
  source_id uuid not null,
  source_version integer not null check (source_version > 0),
  event_kind text not null check (event_kind in ('imported', 'updated', 'deleted')),
  source_row jsonb not null,
  source_hash text not null check (source_hash ~ '^[0-9a-f]{64}$'),
  actor_attribution text not null default 'unknown_legacy'
    check (actor_attribution = 'unknown_legacy'),
  recorded_at timestamptz not null default now(),
  primary key (source_table, source_id, source_version)
);

create index if not exists creator_legacy_source_history_latest_idx
  on public.creator_legacy_source_history (source_table, source_id, source_version desc);

create table if not exists public.creator_legacy_data_lineage (
  id uuid primary key default gen_random_uuid(),
  source_table text not null check (source_table in ('influencers', 'influencer_followups')),
  source_id uuid not null,
  target_table text not null,
  target_id uuid,
  target_version integer,
  relation_kind text not null,
  resolution_status text not null default 'unresolved'
    check (resolution_status in ('mapped', 'unresolved', 'intentionally_unmapped')),
  source_hash text not null check (source_hash ~ '^[0-9a-f]{64}$'),
  resolution_note text,
  recorded_at timestamptz not null default now(),
  unique (source_table, source_id, target_table, relation_kind),
  check ((resolution_status = 'mapped' and target_id is not null)
      or resolution_status <> 'mapped')
);

create index if not exists creator_legacy_data_lineage_source_idx
  on public.creator_legacy_data_lineage (source_table, source_id, resolution_status);
create index if not exists creator_legacy_data_lineage_target_idx
  on public.creator_legacy_data_lineage (target_table, target_id)
  where target_id is not null;

-- Keep source snapshots transactionally consistent with the initial copy.
lock table public.influencers, public.influencer_followups in share row exclusive mode;

insert into public.creator_legacy_source_history (
  source_table, source_id, source_version, event_kind, source_row, source_hash
)
select 'influencers', i.id, 1, 'imported', pg_catalog.to_jsonb(i),
  pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(pg_catalog.to_jsonb(i)::text, 'UTF8')), 'hex')
from public.influencers i
on conflict (source_table, source_id, source_version) do nothing;

insert into public.creator_legacy_source_history (
  source_table, source_id, source_version, event_kind, source_row, source_hash
)
select 'influencer_followups', f.id, 1, 'imported', pg_catalog.to_jsonb(f),
  pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(pg_catalog.to_jsonb(f)::text, 'UTF8')), 'hex')
from public.influencer_followups f
on conflict (source_table, source_id, source_version) do nothing;

-- Each legacy campaign row already has one stable work UUID. Preserve this
-- exact relationship as a verifiable mapping; stage fields are reconciled by
-- their domain migrations separately.
insert into public.creator_legacy_data_lineage (
  source_table, source_id, target_table, target_id, relation_kind,
  resolution_status, source_hash, resolution_note
)
select 'influencers', i.id, 'creator_works', w.id, 'campaign_work',
  'mapped', pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(pg_catalog.to_jsonb(i)::text, 'UTF8')), 'hex'),
  'Stable source-to-work identity mapping; domain fields require separate reconciliation.'
from public.influencers i
join public.creator_works w on w.legacy_influencer_id = i.id
on conflict (source_table, source_id, target_table, relation_kind) do nothing;

insert into public.creator_legacy_data_lineage (
  source_table, source_id, target_table, relation_kind,
  resolution_status, source_hash, resolution_note
)
select 'influencer_followups', f.id, 'creator_legacy_followup_history',
  'historical_followup_snapshot', 'unresolved',
  pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(pg_catalog.to_jsonb(f)::text, 'UTF8')), 'hex'),
  'Awaiting the work-followup history migration and exact payload verification.'
from public.influencer_followups f
on conflict (source_table, source_id, target_table, relation_kind) do nothing;

create or replace function public.capture_creator_legacy_source_history()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  source_row record;
  source_name text := tg_table_name;
  row_id uuid;
  row_json jsonb;
  row_hash text;
  prior_version integer;
  prior_hash text;
  next_version integer;
  next_event text;
begin
  if source_name not in ('influencers', 'influencer_followups') then
    raise exception using errcode = '22023', message = 'Unsupported legacy Creator source table';
  end if;

  if tg_op = 'DELETE' then source_row := old; else source_row := new; end if;
  row_id := source_row.id;
  row_json := pg_catalog.to_jsonb(source_row);
  row_hash := pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(row_json::text, 'UTF8')), 'hex');

  select source_version, source_hash
    into prior_version, prior_hash
  from public.creator_legacy_source_history
  where source_table = source_name and source_id = row_id
  order by source_version desc
  limit 1
  for update;

  if found and tg_op <> 'DELETE' and prior_hash = row_hash then return null; end if;
  next_version := coalesce(prior_version, 0) + 1;
  next_event := case when tg_op = 'DELETE' then 'deleted'
    when prior_version is null then 'imported' else 'updated' end;

  insert into public.creator_legacy_source_history (
    source_table, source_id, source_version, event_kind, source_row, source_hash
  ) values (source_name, row_id, next_version, next_event, row_json, row_hash);

  return null;
end;
$$;

drop trigger if exists influencers_creator_legacy_source_history on public.influencers;
create trigger influencers_creator_legacy_source_history
after insert or update or delete on public.influencers
for each row execute function public.capture_creator_legacy_source_history();

drop trigger if exists influencer_followups_creator_legacy_source_history on public.influencer_followups;
create trigger influencer_followups_creator_legacy_source_history
after insert or update or delete on public.influencer_followups
for each row execute function public.capture_creator_legacy_source_history();


create or replace view public.creator_legacy_migration_reconciliation as
with source_rows as (
  select 'influencers'::text as source_table, i.id as source_id,
         pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(pg_catalog.to_jsonb(i)::text, 'UTF8')), 'hex') as current_hash
  from public.influencers i
  union all
  select 'influencer_followups', f.id,
         pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(pg_catalog.to_jsonb(f)::text, 'UTF8')), 'hex')
  from public.influencer_followups f
), latest_history as (
  select distinct on (source_table, source_id)
         source_table, source_id, source_version, event_kind, source_hash
  from public.creator_legacy_source_history
  order by source_table, source_id, source_version desc
), source_summary as (
  select s.source_table,
    count(*)::bigint as current_source_rows,
    count(h.source_id)::bigint as rows_with_history,
    count(*) filter (where h.source_id is null or h.source_hash <> s.current_hash)::bigint as snapshot_mismatches
  from source_rows s
  left join latest_history h on h.source_table = s.source_table and h.source_id = s.source_id
  group by s.source_table
), lineage_summary as (
  select source_table,
    count(distinct source_id) filter (where resolution_status = 'mapped')::bigint as mapped_source_rows,
    count(distinct source_id) filter (where resolution_status = 'unresolved')::bigint as unresolved_source_rows,
    count(*) filter (
      where resolution_status = 'mapped' and target_table = 'creator_works'
        and not exists (select 1 from public.creator_works w where w.id = target_id)
    )::bigint as missing_work_targets
  from public.creator_legacy_data_lineage
  group by source_table
)
select s.source_table, s.current_source_rows, s.rows_with_history,
  s.snapshot_mismatches,
  coalesce(l.mapped_source_rows, 0)::bigint as mapped_source_rows,
  coalesce(l.unresolved_source_rows, 0)::bigint as unresolved_source_rows,
  coalesce(l.missing_work_targets, 0)::bigint as missing_work_targets,
  greatest(s.current_source_rows - coalesce(l.mapped_source_rows, 0), 0)::bigint as source_rows_without_mapped_target
from source_summary s
left join lineage_summary l using (source_table);

alter table public.creator_legacy_source_history enable row level security;
alter table public.creator_legacy_data_lineage enable row level security;
revoke all on public.creator_legacy_source_history, public.creator_legacy_data_lineage
  from public, anon, authenticated, service_role;
grant select on public.creator_legacy_source_history, public.creator_legacy_data_lineage
  to service_role;
revoke all on function public.capture_creator_legacy_source_history()
  from public, anon, authenticated, service_role;
revoke all on public.creator_legacy_migration_reconciliation
  from public, anon, authenticated, service_role;
grant select on public.creator_legacy_migration_reconciliation to service_role;

commit;
