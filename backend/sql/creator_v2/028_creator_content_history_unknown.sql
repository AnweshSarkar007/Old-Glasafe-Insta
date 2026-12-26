-- Preserve unknown per-video delivery history from legacy confirmed executions.
-- Applied to GLASAFE as migration creator_content_history_unknown (20261217114223).
begin;

alter table public.creator_work_content_units
  add column if not exists delivery_history_unknown boolean not null default false;

-- Legacy execution snapshots have deliverable counts, but no per-video delivery
-- events. Do not turn missing events into the assertion that every video is
-- still awaiting delivery.
update public.creator_work_content_units unit
set delivery_history_unknown = true
from public.creator_work_executions execution
where execution.creator_work_id = unit.creator_work_id
  and execution.state = 'confirmed'
  and execution.dispatch_snapshot->>'source' = 'legacy_execution_snapshot'
  and not exists (
    select 1 from public.creator_content_unit_events event
    where event.content_unit_id = unit.id
  );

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
select unit.id as content_unit_id, unit.creator_work_id, unit.ordinal, unit.label,
  event.delivered_on, coalesce(event.revisions_requested, 0) as revisions_requested,
  coalesce(event.revisions_received, 0) as revisions_received,
  coalesce(event.revisions_requested, 0) > coalesce(event.revisions_received, 0) as revision_outstanding,
  coalesce(publication.publication_count, 0) as publication_count,
  unit.delivery_history_unknown
from public.creator_work_content_units unit
left join event_totals event on event.content_unit_id = unit.id
left join publication_totals publication on publication.content_unit_id = unit.id;

create or replace view public.creator_work_content_status as
select work.id as creator_work_id,
  count(unit.content_unit_id)::integer as required_units,
  count(unit.content_unit_id) filter (where unit.delivered_on is not null)::integer as delivered_units,
  case
    when count(unit.content_unit_id) = 0 then 'deliverables_unknown'
    when count(unit.content_unit_id) filter (where unit.delivery_history_unknown) > 0 then 'delivery_history_unknown'
    when count(unit.content_unit_id) filter (where unit.delivered_on is not null) = count(unit.content_unit_id)
      and count(unit.content_unit_id) filter (where unit.revision_outstanding) = 0 then 'content_complete'
    else 'content_pending'
  end as content_status,
  count(unit.content_unit_id) filter (where unit.delivery_history_unknown)::integer as unknown_history_units
from public.creator_works work
left join public.creator_content_unit_status unit on unit.creator_work_id = work.id
group by work.id;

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
  if p_event_kind = 'DELIVERED' then
    update public.creator_work_content_units set delivery_history_unknown = false where id = p_content_unit_id;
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
      and status.content_status in ('content_pending', 'content_complete')
      and work.work_status in ('negotiation_complete', 'execution_complete', 'content_pending', 'content_complete');
  end if;
  return saved;
end;
$$;

revoke all on public.creator_content_unit_status, public.creator_work_content_status from public, anon, authenticated, service_role;
grant select on public.creator_content_unit_status, public.creator_work_content_status to service_role;
revoke all on function public.record_creator_content_unit_event(uuid, uuid, text, date, text, uuid) from public, anon, authenticated, service_role;
grant execute on function public.record_creator_content_unit_event(uuid, uuid, text, date, text, uuid) to service_role;

commit;
