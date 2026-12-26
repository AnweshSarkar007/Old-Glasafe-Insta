-- Per-video delivery and publication history; apply after 010_creator_execution_dispatch.sql.
-- Applied to GLASAFE as migration 20261217085422 (creator_content_delivery).
begin;

create table if not exists public.creator_work_content_units (
  id uuid primary key default gen_random_uuid(),
  creator_work_id uuid not null references public.creator_works(id) on delete restrict,
  ordinal integer not null check (ordinal > 0),
  source_video_number integer,
  label text not null,
  created_at timestamptz not null default now(),
  unique (creator_work_id, ordinal),
  unique (creator_work_id, id)
);

create table if not exists public.creator_content_unit_events (
  id uuid primary key default gen_random_uuid(),
  creator_work_id uuid not null,
  content_unit_id uuid not null,
  event_kind text not null check (event_kind in ('DELIVERED', 'FEEDBACK', 'REVISION_REQUESTED', 'REVISION_RECEIVED')),
  event_date date not null,
  note text,
  created_by uuid references public.employee_users(id) on delete set null,
  recorded_at timestamptz not null default now(),
  foreign key (creator_work_id, content_unit_id)
    references public.creator_work_content_units(creator_work_id, id) on delete restrict
);

create table if not exists public.creator_content_publications (
  id uuid primary key default gen_random_uuid(),
  creator_work_id uuid not null,
  content_unit_id uuid not null,
  publication_url text not null check (publication_url ~* '^https?://'),
  published_on date not null,
  created_by uuid references public.employee_users(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (creator_work_id, content_unit_id)
    references public.creator_work_content_units(creator_work_id, id) on delete restrict,
  unique (content_unit_id, publication_url, published_on)
);

create index if not exists creator_content_units_work_idx
  on public.creator_work_content_units(creator_work_id, ordinal, id);
create index if not exists creator_content_events_timeline_idx
  on public.creator_content_unit_events(creator_work_id, content_unit_id, recorded_at, id);
create index if not exists creator_content_publications_unit_idx
  on public.creator_content_publications(creator_work_id, content_unit_id, published_on, id);

-- Each saved Approach video row becomes one independently tracked content unit.
insert into public.creator_work_content_units (creator_work_id, ordinal, source_video_number, label, created_at)
select e.creator_work_id, video.ordinality::integer,
  case when (video.value->>'video_number') ~ '^[0-9]+$' then (video.value->>'video_number')::integer else null end,
  'Video ' || video.ordinality::text, coalesce(e.confirmed_at, e.created_at)
from public.creator_work_executions e
join public.creator_work_approaches a on a.creator_work_id = e.creator_work_id and a.status = 'submitted'
cross join lateral jsonb_array_elements(case
  when jsonb_typeof(a.approach_payload->'quote'->'videos') = 'array' then a.approach_payload->'quote'->'videos'
  else '[]'::jsonb end) with ordinality as video(value, ordinality)
where e.state = 'confirmed'
on conflict (creator_work_id, ordinal) do nothing;

create or replace view public.creator_content_unit_status as
with event_totals as (
  select content_unit_id,
    min(event_date) filter (where event_kind = 'DELIVERED') as delivered_on,
    count(*) filter (where event_kind = 'REVISION_REQUESTED')::integer as revisions_requested,
    count(*) filter (where event_kind = 'REVISION_RECEIVED')::integer as revisions_received
  from public.creator_content_unit_events group by content_unit_id
), publication_totals as (
  select content_unit_id, count(*)::integer as publication_count
  from public.creator_content_publications group by content_unit_id
)
select u.id as content_unit_id, u.creator_work_id, u.ordinal, u.label,
  e.delivered_on, coalesce(e.revisions_requested, 0) as revisions_requested,
  coalesce(e.revisions_received, 0) as revisions_received,
  coalesce(e.revisions_requested, 0) > coalesce(e.revisions_received, 0) as revision_outstanding,
  coalesce(p.publication_count, 0) as publication_count
from public.creator_work_content_units u
left join event_totals e on e.content_unit_id = u.id
left join publication_totals p on p.content_unit_id = u.id;

create or replace view public.creator_work_content_status as
select w.id as creator_work_id, count(u.content_unit_id)::integer as required_units,
  count(u.content_unit_id) filter (where u.delivered_on is not null)::integer as delivered_units,
  case when count(u.content_unit_id) = 0 then 'deliverables_unknown'
    when count(u.content_unit_id) filter (where u.delivered_on is not null) = count(u.content_unit_id)
      and count(u.content_unit_id) filter (where u.revision_outstanding) = 0 then 'content_complete'
    else 'content_pending' end as content_status
from public.creator_works w
left join public.creator_content_unit_status u on u.creator_work_id = w.id
group by w.id;

create or replace function public.seed_creator_content_units_after_execution()
returns trigger language plpgsql security definer set search_path = '' as $$
declare quote_videos jsonb;
begin
  if old.state = 'draft' and new.state = 'confirmed' then
    select approach_payload->'quote'->'videos' into quote_videos
    from public.creator_work_approaches where creator_work_id = new.creator_work_id and status = 'submitted';
    if quote_videos is null or jsonb_typeof(quote_videos) <> 'array' or jsonb_array_length(quote_videos) = 0 then
      raise exception using errcode = '23514', message = 'Submitted Approach video rows are required for delivery tracking';
    end if;
    insert into public.creator_work_content_units (creator_work_id, ordinal, source_video_number, label)
    select new.creator_work_id, item.ordinality::integer,
      case when (item.value->>'video_number') ~ '^[0-9]+$' then (item.value->>'video_number')::integer else null end,
      'Video ' || item.ordinality::text
    from jsonb_array_elements(quote_videos) with ordinality as item(value, ordinality)
    on conflict (creator_work_id, ordinal) do nothing;
  end if;
  return new;
end;
$$;
drop trigger if exists creator_execution_seed_content_units on public.creator_work_executions;
create trigger creator_execution_seed_content_units after update of state on public.creator_work_executions
for each row execute function public.seed_creator_content_units_after_execution();

create or replace function public.guard_creator_content_ledger()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception using errcode = '23514', message = 'Content events and publications are append-only';
end;
$$;
drop trigger if exists creator_content_events_append_only on public.creator_content_unit_events;
create trigger creator_content_events_append_only before update or delete on public.creator_content_unit_events
for each row execute function public.guard_creator_content_ledger();
drop trigger if exists creator_content_publications_append_only on public.creator_content_publications;
create trigger creator_content_publications_append_only before update or delete on public.creator_content_publications
for each row execute function public.guard_creator_content_ledger();

create or replace function public.record_creator_content_unit_event(
  p_creator_work_id uuid, p_content_unit_id uuid, p_event_kind text,
  p_event_date date, p_note text, p_actor_id uuid
)
returns public.creator_content_unit_events
language plpgsql security definer set search_path = '' as $$
declare
  work_row public.creator_works%rowtype;
  actor_row public.employee_users%rowtype;
  unit_row public.creator_work_content_units%rowtype;
  saved public.creator_content_unit_events%rowtype;
  prior_deliveries integer;
  requested_revisions integer;
  received_revisions integer;
begin
  select * into actor_row from public.employee_users where id = p_actor_id and is_active;
  if not found then raise exception using errcode = '42501', message = 'Active employee required'; end if;
  select * into work_row from public.creator_works where id = p_creator_work_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Creator work not found'; end if;
  if work_row.archived_at is not null then raise exception using errcode = '23514', message = 'Archived work is read-only'; end if;
  if p_event_kind not in ('DELIVERED', 'FEEDBACK', 'REVISION_REQUESTED', 'REVISION_RECEIVED')
    or p_event_kind is null or p_event_date is null then
    raise exception using errcode = '22023', message = 'Choose a content event and its date';
  end if;
  select * into unit_row from public.creator_work_content_units
  where id = p_content_unit_id and creator_work_id = p_creator_work_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Content unit not found for this work';
  end if;
  if not exists (select 1 from public.creator_work_executions where creator_work_id = p_creator_work_id and state = 'confirmed') then
    raise exception using errcode = '23514', message = 'Confirm Execution before recording content';
  end if;
  if p_event_kind in ('FEEDBACK', 'REVISION_REQUESTED') and nullif(btrim(p_note), '') is null then
    raise exception using errcode = '22023', message = 'Enter feedback or revision details';
  end if;
  select count(*) into prior_deliveries from public.creator_content_unit_events
  where content_unit_id = p_content_unit_id and event_kind = 'DELIVERED';
  select count(*) filter (where event_kind = 'REVISION_REQUESTED'),
         count(*) filter (where event_kind = 'REVISION_RECEIVED')
    into requested_revisions, received_revisions
  from public.creator_content_unit_events where content_unit_id = p_content_unit_id;
  if p_event_kind = 'DELIVERED' and prior_deliveries > 0 then
    raise exception using errcode = '23514', message = 'Initial delivery is already recorded; log revisions separately';
  elsif p_event_kind in ('FEEDBACK', 'REVISION_REQUESTED') and prior_deliveries = 0 then
    raise exception using errcode = '23514', message = 'Record the first delivery before feedback or revision requests';
  elsif p_event_kind = 'REVISION_RECEIVED' and requested_revisions <= received_revisions then
    raise exception using errcode = '23514', message = 'There is no outstanding revision request for this video';
  end if;
  insert into public.creator_content_unit_events
    (creator_work_id, content_unit_id, event_kind, event_date, note, created_by)
  values
    (p_creator_work_id, p_content_unit_id, p_event_kind, p_event_date, nullif(btrim(p_note), ''), p_actor_id)
  returning * into saved;
  if p_event_kind in ('DELIVERED', 'REVISION_REQUESTED', 'REVISION_RECEIVED') then
    perform pg_catalog.set_config('app.creator_actor_id', p_actor_id::text, true);
    update public.creator_works work set work_status = status.content_status, updated_at = now()
    from public.creator_work_content_status status
    where status.creator_work_id = p_creator_work_id and work.id = p_creator_work_id
      and work.work_status in ('negotiation_complete', 'execution_complete', 'content_pending', 'content_complete');
  end if;
  return saved;
end;
$$;

create or replace function public.add_creator_content_publication(
  p_creator_work_id uuid, p_content_unit_id uuid, p_publication_url text,
  p_published_on date, p_actor_id uuid
)
returns public.creator_content_publications
language plpgsql security definer set search_path = '' as $$
declare
  work_row public.creator_works%rowtype;
  actor_row public.employee_users%rowtype;
  saved public.creator_content_publications%rowtype;
begin
  select * into actor_row from public.employee_users where id = p_actor_id and is_active;
  if not found then raise exception using errcode = '42501', message = 'Active employee required'; end if;
  select * into work_row from public.creator_works where id = p_creator_work_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Creator work not found'; end if;
  if work_row.archived_at is not null then raise exception using errcode = '23514', message = 'Archived work is read-only'; end if;
  if p_publication_url is null or p_publication_url !~* '^https?://' or p_published_on is null then
    raise exception using errcode = '22023', message = 'Publication URL and date are required';
  end if;
  if not exists (select 1 from public.creator_work_content_units where id = p_content_unit_id and creator_work_id = p_creator_work_id) then
    raise exception using errcode = 'P0002', message = 'Content unit not found for this work';
  end if;
  if not exists (select 1 from public.creator_content_unit_events where content_unit_id = p_content_unit_id and event_kind = 'DELIVERED') then
    raise exception using errcode = '23514', message = 'Publication requires a delivered video';
  end if;
  insert into public.creator_content_publications
    (creator_work_id, content_unit_id, publication_url, published_on, created_by)
  values
    (p_creator_work_id, p_content_unit_id, btrim(p_publication_url), p_published_on, p_actor_id)
  returning * into saved;
  return saved;
end;
$$;

alter table public.creator_work_content_units enable row level security;
alter table public.creator_content_unit_events enable row level security;
alter table public.creator_content_publications enable row level security;
revoke all on public.creator_work_content_units, public.creator_content_unit_events, public.creator_content_publications from public, anon, authenticated;
revoke all on public.creator_work_content_units, public.creator_content_unit_events, public.creator_content_publications from service_role;
grant select on public.creator_work_content_units, public.creator_content_unit_events,
  public.creator_content_publications, public.creator_content_unit_status, public.creator_work_content_status to service_role;
revoke all on function public.record_creator_content_unit_event(uuid, uuid, text, date, text, uuid) from public, anon, authenticated;
grant execute on function public.record_creator_content_unit_event(uuid, uuid, text, date, text, uuid) to service_role;
revoke all on function public.add_creator_content_publication(uuid, uuid, text, date, uuid) from public, anon, authenticated;
grant execute on function public.add_creator_content_publication(uuid, uuid, text, date, uuid) to service_role;

commit;
