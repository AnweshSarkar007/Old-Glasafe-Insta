-- Keep reconciliation scoped to the follow-up lineage relation so unrelated
-- legacy lineage rows are not reported as missing follow-up-history targets.
begin;

create or replace view public.creator_legacy_followup_reconciliation as
select coalesce(f.id, lineage.source_id) as source_followup_id,
  f.id is not null as source_row_exists,
  lineage.resolution_status,
  lineage.target_version,
  history.source_version is not null as target_history_exists,
  case when f.id is null or history.source_version is null then false
    else history.source_snapshot = pg_catalog.to_jsonb(f) end as current_payload_matches_target,
  lineage.source_hash,
  case when f.id is null then null
    else pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(pg_catalog.to_jsonb(f)::text, 'UTF8')), 'hex')
  end as current_source_hash
from public.influencer_followups f
full outer join (
  select * from public.creator_legacy_data_lineage
  where source_table = 'influencer_followups'
    and target_table = 'creator_legacy_followup_history'
    and relation_kind = 'historical_followup_snapshot'
) lineage on lineage.source_id = f.id
left join public.creator_legacy_followup_history history
  on history.source_followup_id = lineage.source_id
  and history.source_version = lineage.target_version;

commit;
