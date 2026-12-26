-- Work-scoped remarks and independent scheduled follow-ups.
-- Apply after 011_creator_content_delivery.sql during the coordinated cutover.
begin;

create table if not exists public.creator_work_followups (
  id uuid primary key default gen_random_uuid(),
  creator_work_id uuid not null references public.creator_works(id) on delete restrict,
  item_kind text not null check (item_kind in ('remark', 'scheduled')),
  remark text,
  contact text,
  channel text,
  original_due_date date,
  next_due_date date,
  state text not null default 'open' check (state in ('open', 'completed', 'removed')),
  created_by uuid not null references public.employee_users(id) on delete restrict,
  created_at timestamptz not null default now(),
  completed_by uuid references public.employee_users(id) on delete restrict,
  completed_at timestamptz,
  removed_by uuid references public.employee_users(id) on delete restrict,
  removed_at timestamptz,
  check (state <> 'completed' or completed_at is not null),
  check (state <> 'removed' or removed_at is not null)
);

create table if not exists public.creator_work_followup_events (
  id uuid primary key default gen_random_uuid(),
  followup_id uuid not null references public.creator_work_followups(id) on delete restrict,
  creator_work_id uuid not null references public.creator_works(id) on delete restrict,
  event_kind text not null check (event_kind in ('created', 'edited', 'rescheduled', 'completed', 'reopened', 'removed')),
  actor_id uuid not null references public.employee_users(id) on delete restrict,
  occurred_at timestamptz not null default now(),
  before_snapshot jsonb,
  after_snapshot jsonb not null
);

-- Preserve historical follow-up rows as immutable source snapshots. Legacy
-- rows combine notes, dates and price negotiations and may be profile-only;
-- do not coerce them into a new work follow-up or invent an actor.
create table if not exists public.creator_legacy_followup_history (
  source_followup_id uuid not null,
  source_version integer not null check (source_version > 0),
  source_event text not null check (source_event in ('imported', 'updated', 'deleted')),
  creator_profile_id uuid references public.creator_profiles(id) on delete restrict,
  creator_work_id uuid references public.creator_works(id) on delete restrict,
  source_influencer_id uuid,
  topic_discussed text not null,
  quoted_price numeric,
  discussion_notes text,
  contacted_at timestamptz,
  next_followup_at timestamptz,
  legacy_status text not null,
  founder_price numeric,
  price_history jsonb not null default '[]'::jsonb,
  final_price numeric,
  finalized_at timestamptz,
  source_created_at timestamptz not null,
  source_snapshot jsonb not null,
  actor_attribution text not null default 'unknown_legacy'
    check (actor_attribution = 'unknown_legacy'),
  copied_at timestamptz not null default now(),
  primary key (source_followup_id, source_version)
);

create index if not exists creator_legacy_followup_history_profile_idx
  on public.creator_legacy_followup_history (creator_profile_id, source_created_at desc, source_followup_id, source_version desc);
create index if not exists creator_legacy_followup_history_work_idx
  on public.creator_legacy_followup_history (creator_work_id, source_created_at, source_followup_id, source_version desc)
  where creator_work_id is not null;

-- Exact legacy work IDs are retained when present. Profile-only rows remain
-- profile history. Source IDs and the complete payload are retained so the
-- original quote/finalization details survive dropping the old table later.
lock table public.influencer_followups, public.creator_works in share row exclusive mode;

insert into public.creator_legacy_followup_history (
  source_followup_id, source_version, source_event, creator_profile_id, creator_work_id, source_influencer_id,
  topic_discussed, quoted_price, discussion_notes, contacted_at, next_followup_at,
  legacy_status, founder_price, price_history, final_price, finalized_at,
  source_created_at, source_snapshot
)
select f.id,
  1,
  'imported',
  coalesce(f.creator_profile_id, w.creator_profile_id),
  w.id,
  f.influencer_id,
  f.topic_discussed,
  f.quoted_price,
  f.discussion_notes,
  f.contacted_at,
  f.next_followup_at,
  f.status,
  f.founder_price,
  coalesce(f.price_history, '[]'::jsonb),
  f.final_price,
  f.finalized_at,
  f.created_at,
  pg_catalog.to_jsonb(f)
from public.influencer_followups f
left join public.creator_works w on w.legacy_influencer_id = f.influencer_id
on conflict (source_followup_id, source_version) do nothing;

-- Resolve source lineage only when the complete source row matches the
-- versioned historical record. Profile-only follow-ups remain profile history.
insert into public.creator_legacy_data_lineage (
  source_table, source_id, target_table, target_id, target_version,
  relation_kind, resolution_status, source_hash, resolution_note
)
select 'influencer_followups', f.id, 'creator_legacy_followup_history',
  h.source_followup_id, h.source_version, 'historical_followup_snapshot',
  'mapped', pg_catalog.encode(pg_catalog.sha256(
    pg_catalog.convert_to(pg_catalog.to_jsonb(f)::text, 'UTF8')), 'hex'),
  'Exact full-row JSON match to the versioned legacy follow-up history.'
from public.influencer_followups f
join lateral (
  select history.source_followup_id, history.source_version
  from public.creator_legacy_followup_history history
  where history.source_followup_id = f.id
    and history.source_snapshot = pg_catalog.to_jsonb(f)
  order by history.source_version desc
  limit 1
) h on true
on conflict (source_table, source_id, target_table, relation_kind) do update
set target_id = excluded.target_id,
    target_version = excluded.target_version,
    resolution_status = excluded.resolution_status,
    source_hash = excluded.source_hash,
    resolution_note = excluded.resolution_note,
    recorded_at = now();

-- Keep a lossless change trail while old application writers are still live.
-- The final cutover drops this compatibility trigger only after readers and
-- writers use creator_legacy_followup_history/new follow-up tables.
create or replace function public.capture_creator_legacy_followup_history()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  source_row public.influencer_followups%rowtype;
  work_row public.creator_works%rowtype;
  latest_version integer;
  latest_snapshot jsonb;
  next_version integer;
  next_event text;
begin
  if tg_op = 'DELETE' then
    source_row := old;
    next_event := 'deleted';
  else
    source_row := new;
    next_event := case when tg_op = 'INSERT' then 'imported' else 'updated' end;
  end if;

  select source_version, source_snapshot into latest_version, latest_snapshot
  from public.creator_legacy_followup_history
  where source_followup_id = source_row.id
  order by source_version desc limit 1 for update;

  if found and tg_op <> 'DELETE' and latest_snapshot = pg_catalog.to_jsonb(source_row) then
    return null;
  end if;

  next_version := coalesce(latest_version, 0) + 1;
  if latest_version is not null then next_event := case when tg_op = 'DELETE' then 'deleted' else 'updated' end; end if;
  select * into work_row from public.creator_works where legacy_influencer_id = source_row.influencer_id;

  insert into public.creator_legacy_followup_history (
    source_followup_id, source_version, source_event, creator_profile_id, creator_work_id,
    source_influencer_id, topic_discussed, quoted_price, discussion_notes,
    contacted_at, next_followup_at, legacy_status, founder_price, price_history,
    final_price, finalized_at, source_created_at, source_snapshot, actor_attribution
  ) values (
    source_row.id, next_version, next_event, coalesce(source_row.creator_profile_id, work_row.creator_profile_id),
    work_row.id, source_row.influencer_id, source_row.topic_discussed, source_row.quoted_price,
    source_row.discussion_notes, source_row.contacted_at, source_row.next_followup_at,
    source_row.status, source_row.founder_price, coalesce(source_row.price_history, '[]'::jsonb),
    source_row.final_price, source_row.finalized_at, source_row.created_at,
    pg_catalog.to_jsonb(source_row), 'unknown_legacy'
  );
  insert into public.creator_legacy_data_lineage (
    source_table, source_id, target_table, target_id, target_version,
    relation_kind, resolution_status, source_hash, resolution_note
  ) values (
    'influencer_followups', source_row.id, 'creator_legacy_followup_history',
    source_row.id, next_version, 'historical_followup_snapshot', 'mapped',
    pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(pg_catalog.to_jsonb(source_row)::text, 'UTF8')), 'hex'),
    'Exact full-row JSON match to the versioned legacy follow-up history.'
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

drop trigger if exists influencer_followups_creator_history_bridge on public.influencer_followups;
create trigger influencer_followups_creator_history_bridge
after insert or update or delete on public.influencer_followups
for each row execute function public.capture_creator_legacy_followup_history();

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

create index if not exists creator_work_followups_work_idx on public.creator_work_followups (creator_work_id, state, next_due_date, created_at);
create index if not exists creator_work_followup_events_history_idx on public.creator_work_followup_events (followup_id, occurred_at, id);

create or replace function public.guard_creator_work_followup_events()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  raise exception using errcode = '23514', message = 'Creator follow-up history is append-only';
end;
$$;
drop trigger if exists creator_work_followup_events_immutable on public.creator_work_followup_events;
create trigger creator_work_followup_events_immutable before update or delete on public.creator_work_followup_events
for each row execute function public.guard_creator_work_followup_events();

create or replace function public.create_creator_work_followup(
  p_creator_work_id uuid, p_item_kind text, p_remark text, p_contact text,
  p_channel text, p_due_date date, p_actor_id uuid
) returns public.creator_work_followups
language plpgsql security definer set search_path = '' as $$
declare work_row public.creator_works%rowtype; item public.creator_work_followups%rowtype;
begin
  select * into work_row from public.creator_works where id = p_creator_work_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Creator work not found'; end if;
  if work_row.archived_at is not null then raise exception using errcode = '23514', message = 'Archived work is read-only'; end if;
  if not exists (select 1 from public.employee_users where id = p_actor_id and is_active = true) then
    raise exception using errcode = '42501', message = 'Active employee required';
  end if;
  if p_item_kind not in ('remark', 'scheduled') then
    raise exception using errcode = '22023', message = 'Valid follow-up type is required';
  end if;
  insert into public.creator_work_followups (creator_work_id, item_kind, remark, contact, channel, original_due_date, next_due_date, created_by)
  values (p_creator_work_id, p_item_kind, nullif(btrim(p_remark), ''), nullif(btrim(p_contact), ''), nullif(btrim(p_channel), ''),
    case when p_item_kind = 'scheduled' then p_due_date end, case when p_item_kind = 'scheduled' then p_due_date end, p_actor_id)
  returning * into item;
  insert into public.creator_work_followup_events (followup_id, creator_work_id, event_kind, actor_id, after_snapshot)
  values (item.id, item.creator_work_id, 'created', p_actor_id, pg_catalog.to_jsonb(item));
  return item;
end;
$$;

create or replace function public.transition_creator_work_followup(
  p_creator_work_id uuid, p_followup_id uuid, p_action text, p_payload jsonb, p_actor_id uuid
) returns public.creator_work_followups
language plpgsql security definer set search_path = '' as $$
declare item public.creator_work_followups%rowtype; work_row public.creator_works%rowtype; before_row jsonb; next_date date; event_name text;
begin
  select * into item from public.creator_work_followups where id = p_followup_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Follow-up not found'; end if;
  if item.creator_work_id <> p_creator_work_id then raise exception using errcode = 'P0002', message = 'Follow-up not found for this work'; end if;
  if not exists (select 1 from public.employee_users where id = p_actor_id and is_active = true) then
    raise exception using errcode = '42501', message = 'Active employee required';
  end if;
  select * into work_row from public.creator_works where id = item.creator_work_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Creator work not found'; end if;
  if work_row.archived_at is not null then raise exception using errcode = '23514', message = 'Archived work is read-only'; end if;
  if item.state = 'removed' then raise exception using errcode = '23514', message = 'Removed follow-up cannot be changed'; end if;
  before_row := pg_catalog.to_jsonb(item);
  if p_action = 'edit' then
    update public.creator_work_followups set
      remark = case when p_payload ? 'remark' then nullif(btrim(p_payload->>'remark'), '') else remark end,
      contact = case when p_payload ? 'contact' then nullif(btrim(p_payload->>'contact'), '') else contact end,
      channel = case when p_payload ? 'channel' then nullif(btrim(p_payload->>'channel'), '') else channel end
    where id = p_followup_id returning * into item;
    event_name := 'edited';
  elsif p_action = 'reschedule' then
    if item.item_kind <> 'scheduled' then raise exception using errcode = '23514', message = 'Only scheduled items can be rescheduled'; end if;
    begin next_date := (p_payload->>'next_due_date')::date; exception when others then next_date := null; end;
    if next_date is null then raise exception using errcode = '22023', message = 'A valid next due date is required'; end if;
    update public.creator_work_followups set next_due_date = next_date where id = p_followup_id returning * into item;
    event_name := 'rescheduled';
  elsif p_action = 'complete' then
    update public.creator_work_followups set state = 'completed', completed_by = p_actor_id, completed_at = now()
    where id = p_followup_id and state = 'open' returning * into item;
    if not found then raise exception using errcode = '23514', message = 'Only open follow-ups can be completed'; end if;
    event_name := 'completed';
  elsif p_action = 'reopen' then
    update public.creator_work_followups set state = 'open', completed_by = null, completed_at = null
    where id = p_followup_id and state = 'completed' returning * into item;
    if not found then raise exception using errcode = '23514', message = 'Only completed follow-ups can be reopened'; end if;
    event_name := 'reopened';
  elsif p_action = 'remove' then
    update public.creator_work_followups set state = 'removed', removed_by = p_actor_id, removed_at = now()
    where id = p_followup_id returning * into item;
    event_name := 'removed';
  else
    raise exception using errcode = '22023', message = 'Unknown follow-up action';
  end if;
  insert into public.creator_work_followup_events (followup_id, creator_work_id, event_kind, actor_id, before_snapshot, after_snapshot)
  values (item.id, item.creator_work_id, event_name, p_actor_id, before_row, pg_catalog.to_jsonb(item));
  return item;
end;
$$;

alter table public.creator_work_followups enable row level security;
alter table public.creator_work_followup_events enable row level security;
alter table public.creator_legacy_followup_history enable row level security;
revoke all on public.creator_work_followups, public.creator_work_followup_events, public.creator_legacy_followup_history from public, anon, authenticated, service_role;
grant select on public.creator_work_followups, public.creator_work_followup_events, public.creator_legacy_followup_history to service_role;
revoke all on public.creator_legacy_followup_reconciliation from public, anon, authenticated, service_role;
grant select on public.creator_legacy_followup_reconciliation to service_role;
revoke all on function public.capture_creator_legacy_followup_history() from public, anon, authenticated, service_role;
revoke all on function public.guard_creator_work_followup_events() from public, anon, authenticated, service_role;
revoke all on function public.create_creator_work_followup(uuid, text, text, text, text, date, uuid) from public, anon, authenticated, service_role;
revoke all on function public.transition_creator_work_followup(uuid, uuid, text, jsonb, uuid) from public, anon, authenticated, service_role;
grant execute on function public.create_creator_work_followup(uuid, text, text, text, text, date, uuid) to service_role;
grant execute on function public.transition_creator_work_followup(uuid, uuid, text, jsonb, uuid) to service_role;

commit;
