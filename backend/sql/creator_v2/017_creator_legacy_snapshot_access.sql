-- Expose the latest full legacy snapshots from the versioned transfer ledger.
-- This lets application readers leave the source tables while legacy writers
-- remain available during the staged cutover. Keep the lineage table after
-- source-table retirement so historical values stay auditable.
begin;

create or replace view public.creator_legacy_latest_source_snapshot
with (security_invoker = true)
as
select distinct on (source_table, source_id)
  source_table,
  source_id,
  source_version,
  event_kind,
  source_row,
  source_hash,
  actor_attribution,
  recorded_at
from public.creator_legacy_source_history
order by source_table, source_id, source_version desc;

revoke all on public.creator_legacy_latest_source_snapshot
  from public, anon, authenticated, service_role;
grant select on public.creator_legacy_latest_source_snapshot to service_role;

commit;
