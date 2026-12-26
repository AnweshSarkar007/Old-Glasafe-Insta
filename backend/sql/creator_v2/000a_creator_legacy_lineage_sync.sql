-- Keep the applied source snapshot and source-to-work lineage current while
-- legacy writers remain active, including both work-first and source-first
-- creation order.
begin;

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

  select source_version, source_hash into prior_version, prior_hash
  from public.creator_legacy_source_history
  where source_table = source_name and source_id = row_id
  order by source_version desc limit 1 for update;

  if found and tg_op <> 'DELETE' and prior_hash = row_hash then return null; end if;
  next_version := coalesce(prior_version, 0) + 1;
  next_event := case when tg_op = 'DELETE' then 'deleted'
    when prior_version is null then 'imported' else 'updated' end;

  insert into public.creator_legacy_source_history (
    source_table, source_id, source_version, event_kind, source_row, source_hash
  ) values (source_name, row_id, next_version, next_event, row_json, row_hash);

  update public.creator_legacy_data_lineage
  set source_hash = row_hash, recorded_at = now()
  where source_table = source_name and source_id = row_id;

  if source_name = 'influencers' and tg_op <> 'DELETE' then
    insert into public.creator_legacy_data_lineage (
      source_table, source_id, target_table, target_id, relation_kind,
      resolution_status, source_hash, resolution_note
    )
    select 'influencers', row_id, 'creator_works', work.id, 'campaign_work',
      'mapped', row_hash,
      'Stable source-to-work identity mapping; domain fields require separate reconciliation.'
    from public.creator_works work where work.legacy_influencer_id = row_id
    on conflict (source_table, source_id, target_table, relation_kind) do update
    set target_id = excluded.target_id,
        resolution_status = excluded.resolution_status,
        source_hash = excluded.source_hash,
        resolution_note = excluded.resolution_note,
        recorded_at = now();
  end if;
  return null;
end;
$$;

create or replace function public.link_creator_work_legacy_lineage()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare source_hash text;
begin
  if new.legacy_influencer_id is null then return new; end if;
  select pg_catalog.encode(pg_catalog.sha256(
    pg_catalog.convert_to(pg_catalog.to_jsonb(source_row)::text, 'UTF8')), 'hex')
  into source_hash
  from public.influencers source_row where source_row.id = new.legacy_influencer_id;
  if not found then return new; end if;

  insert into public.creator_legacy_data_lineage (
    source_table, source_id, target_table, target_id, relation_kind,
    resolution_status, source_hash, resolution_note
  ) values (
    'influencers', new.legacy_influencer_id, 'creator_works', new.id,
    'campaign_work', 'mapped', source_hash,
    'Stable source-to-work identity mapping; domain fields require separate reconciliation.'
  ) on conflict (source_table, source_id, target_table, relation_kind) do update
  set target_id = excluded.target_id,
      resolution_status = excluded.resolution_status,
      source_hash = excluded.source_hash,
      resolution_note = excluded.resolution_note,
      recorded_at = now();
  return new;
end;
$$;

drop trigger if exists creator_works_legacy_source_lineage on public.creator_works;
create trigger creator_works_legacy_source_lineage
after insert or update of legacy_influencer_id on public.creator_works
for each row execute function public.link_creator_work_legacy_lineage();

-- Repair lineage hashes for any rows changed between the initial capture and
-- this bridge installation. Preserve target UUIDs and reviewed relations.
update public.creator_legacy_data_lineage lineage
set source_hash = pg_catalog.encode(pg_catalog.sha256(
      pg_catalog.convert_to(pg_catalog.to_jsonb(source_row)::text, 'UTF8')), 'hex'),
    recorded_at = now()
from public.influencers source_row
where lineage.source_table = 'influencers'
  and lineage.source_id = source_row.id;

insert into public.creator_legacy_data_lineage (
  source_table, source_id, target_table, target_id, relation_kind,
  resolution_status, source_hash, resolution_note
)
select 'influencers', i.id, 'creator_works', w.id, 'campaign_work',
  'mapped', pg_catalog.encode(pg_catalog.sha256(
    pg_catalog.convert_to(pg_catalog.to_jsonb(i)::text, 'UTF8')), 'hex'),
  'Stable source-to-work identity mapping; domain fields require separate reconciliation.'
from public.influencers i
join public.creator_works w on w.legacy_influencer_id = i.id
on conflict (source_table, source_id, target_table, relation_kind) do update
set target_id = excluded.target_id,
    resolution_status = excluded.resolution_status,
    source_hash = excluded.source_hash,
    resolution_note = excluded.resolution_note,
    recorded_at = now();

revoke all on function public.capture_creator_legacy_source_history()
  from public, anon, authenticated, service_role;
revoke all on function public.link_creator_work_legacy_lineage()
  from public, anon, authenticated, service_role;

commit;
