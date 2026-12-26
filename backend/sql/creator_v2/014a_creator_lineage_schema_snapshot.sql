-- Column additions with defaults change the JSON row shape without firing
-- row triggers. Append a new exact source version for those current rows.
begin;

lock table public.influencers, public.influencer_followups in share row exclusive mode;

with current_rows as (
  select 'influencers'::text source_table, i.id source_id, to_jsonb(i) source_row
  from public.influencers i
  union all
  select 'influencer_followups', f.id, to_jsonb(f)
  from public.influencer_followups f
), hashed as (
  select source_table, source_id, source_row,
    encode(sha256(convert_to(source_row::text, 'UTF8')), 'hex') source_hash
  from current_rows
), latest as (
  select distinct on (source_table, source_id)
    source_table, source_id, source_version, source_hash
  from public.creator_legacy_source_history
  order by source_table, source_id, source_version desc
), changed as (
  select h.*, coalesce(l.source_version, 0) + 1 source_version
  from hashed h
  left join latest l using (source_table, source_id)
  where l.source_id is null or l.source_hash is distinct from h.source_hash
)
insert into public.creator_legacy_source_history (
  source_table, source_id, source_version, event_kind, source_row, source_hash
)
select source_table, source_id, source_version,
  case when source_version = 1 then 'imported' else 'updated' end,
  source_row, source_hash
from changed
on conflict (source_table, source_id, source_version) do nothing;

with current_rows as (
  select 'influencers'::text source_table, i.id source_id, to_jsonb(i) source_row
  from public.influencers i
  union all
  select 'influencer_followups', f.id, to_jsonb(f)
  from public.influencer_followups f
), hashed as (
  select source_table, source_id,
    encode(sha256(convert_to(source_row::text, 'UTF8')), 'hex') source_hash
  from current_rows
)
update public.creator_legacy_data_lineage lineage
set source_hash = hashed.source_hash, recorded_at = now()
from hashed
where lineage.source_table = hashed.source_table
  and lineage.source_id = hashed.source_id
  and lineage.source_hash is distinct from hashed.source_hash;

commit;
