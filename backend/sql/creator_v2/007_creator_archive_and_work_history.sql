-- Preserve creator and work records with explicit archives and immutable work snapshots.
-- Apply manually after creator_v2/006_creator_no_product_execution.sql.
begin;

alter table public.creator_profiles
  add column if not exists archived_at timestamptz,
  add column if not exists archived_by uuid references public.employee_users(id) on delete restrict,
  add column if not exists archive_reason text;
alter table public.creator_works
  add column if not exists created_by uuid references public.employee_users(id) on delete set null,
  add column if not exists archived_at timestamptz,
  add column if not exists archived_by uuid references public.employee_users(id) on delete restrict,
  add column if not exists archive_reason text;

create index if not exists creator_profiles_active_idx on public.creator_profiles (created_at desc, id desc) where archived_at is null;
create index if not exists creator_works_active_directory_idx on public.creator_works (created_at desc, id desc) where archived_at is null;

create table if not exists public.creator_work_events (
  id uuid primary key default gen_random_uuid(),
  creator_work_id uuid not null references public.creator_works(id) on delete restrict,
  event_kind text not null check (event_kind in ('baseline', 'created', 'updated', 'archived')),
  changed_by uuid references public.employee_users(id) on delete restrict,
  actor_attribution text not null check (actor_attribution in ('employee', 'recorded_actor', 'unknown_legacy')),
  occurred_at timestamptz not null default now(),
  before_snapshot jsonb,
  after_snapshot jsonb not null,
  reason text
);
create index if not exists creator_work_events_history_idx on public.creator_work_events (creator_work_id, occurred_at, id);

create table if not exists public.creator_profile_events (
  id uuid primary key default gen_random_uuid(),
  creator_profile_id uuid not null references public.creator_profiles(id) on delete restrict,
  event_kind text not null check (event_kind = 'archived'),
  changed_by uuid not null references public.employee_users(id) on delete restrict,
  occurred_at timestamptz not null default now(),
  snapshot jsonb not null,
  reason text
);
create index if not exists creator_profile_events_history_idx on public.creator_profile_events (creator_profile_id, occurred_at, id);

insert into public.creator_work_events (creator_work_id, event_kind, actor_attribution, occurred_at, after_snapshot)
select id, 'baseline', 'unknown_legacy', coalesce(created_at, now()), to_jsonb(w)
from public.creator_works w
where not exists (select 1 from public.creator_work_events e where e.creator_work_id = w.id);

create or replace function public.guard_creator_work_events()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  raise exception using errcode = '23514', message = 'Creator audit history is append-only';
end;
$$;
drop trigger if exists creator_work_events_immutable on public.creator_work_events;
create trigger creator_work_events_immutable before update or delete on public.creator_work_events
for each row execute function public.guard_creator_work_events();
drop trigger if exists creator_profile_events_immutable on public.creator_profile_events;
create trigger creator_profile_events_immutable before update or delete on public.creator_profile_events
for each row execute function public.guard_creator_work_events();

create or replace function public.record_creator_work_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare actor_text text; actor_id uuid; kind text;
begin
  if tg_op = 'INSERT' then
    actor_id := coalesce(new.created_by, new.brief_created_by, new.creator_assigned_by);
    insert into public.creator_work_events (creator_work_id, event_kind, changed_by, actor_attribution, occurred_at, after_snapshot)
    values (new.id, 'created', actor_id, case when actor_id is null then 'unknown_legacy' else 'employee' end,
      coalesce(new.created_at, now()), to_jsonb(new));
    return new;
  end if;
  if to_jsonb(old) is not distinct from to_jsonb(new) then return new; end if;
  actor_text := nullif(current_setting('app.creator_actor_id', true), '');
  if actor_text is not null then
    begin actor_id := actor_text::uuid; exception when invalid_text_representation then actor_id := null; end;
  end if;
  if actor_id is null and new.founder_decision_by is distinct from old.founder_decision_by then actor_id := new.founder_decision_by; end if;
  if actor_id is null and new.team_response_by is distinct from old.team_response_by then actor_id := new.team_response_by; end if;
  if actor_id is null and new.archived_by is distinct from old.archived_by then actor_id := new.archived_by; end if;
  if actor_id is null and new.creator_assigned_by is distinct from old.creator_assigned_by then actor_id := new.creator_assigned_by; end if;
  kind := case when old.archived_at is null and new.archived_at is not null then 'archived' else 'updated' end;
  insert into public.creator_work_events (creator_work_id, event_kind, changed_by, actor_attribution, occurred_at, before_snapshot, after_snapshot, reason)
  values (new.id, kind, actor_id, case when actor_id is null then 'unknown_legacy' else 'employee' end,
    coalesce(new.updated_at, now()), to_jsonb(old), to_jsonb(new), new.archive_reason);
  return new;
end;
$$;
drop trigger if exists creator_works_record_change on public.creator_works;
create trigger creator_works_record_change after insert or update on public.creator_works
for each row execute function public.record_creator_work_change();

create or replace function public.guard_archived_creator_records()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if tg_table_name = 'creator_profiles' then
    if old.archived_at is not null then
      if (to_jsonb(new) - array['relationship_status','updated_at']) is distinct from
         (to_jsonb(old) - array['relationship_status','updated_at']) then
        raise exception using errcode = '23514', message = 'Archived creator profiles are read-only';
      end if;
      return new;
    end if;
    if new.archived_at is not null and
       (to_jsonb(new) - array['archived_at','archived_by','archive_reason','updated_at']) is distinct from
       (to_jsonb(old) - array['archived_at','archived_by','archive_reason','updated_at']) then
      raise exception using errcode = '23514', message = 'Archiving cannot also change creator profile details';
    end if;
    return new;
  end if;
  if old.archived_at is not null then
    raise exception using errcode = '23514', message = 'Archived creator works are read-only';
  end if;
  return new;
end;
$$;
create or replace function public.guard_creator_profile_assignment()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.creator_profile_id is not null and exists (
    select 1 from public.creator_profiles where id = new.creator_profile_id and archived_at is not null
  ) then raise exception using errcode = '23514', message = 'An archived creator cannot be assigned to a work'; end if;
  return new;
end;
$$;
create or replace function public.guard_creator_archived_work_write()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.creator_works where id = new.creator_work_id and archived_at is not null) then
    raise exception using errcode = '23514', message = 'Archived creator work cannot receive new or changed commercial records';
  end if;
  return new;
end;
$$;
create or replace function public.guard_archived_work_invoice_file_write()
returns trigger language plpgsql security definer set search_path = '' as $$
declare work_id uuid; parent_id uuid;
begin
  if tg_table_name = 'creator_payable_invoice_files' then
    parent_id := case when tg_op = 'DELETE' then old.payable_id else new.payable_id end;
    select creator_work_id into work_id from public.creator_payables where id = parent_id;
  else
    parent_id := case when tg_op = 'DELETE' then old.rights_purchase_id else new.rights_purchase_id end;
    select creator_work_id into work_id from public.creator_rights_purchases where id = parent_id;
  end if;
  if work_id is not null and exists (
    select 1 from public.creator_works where id = work_id and archived_at is not null
  ) then
    raise exception using errcode = '23514', message = 'Archived creator work files are read-only';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
create or replace function public.guard_archived_legacy_creator_write()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.creator_works where legacy_influencer_id = old.id and archived_at is not null) then
    raise exception using errcode = '23514', message = 'Archived creator work is read-only';
  end if;
  return new;
end;
$$;
drop trigger if exists creator_offers_archived_work_guard on public.creator_offers;
create trigger creator_offers_archived_work_guard before insert or update on public.creator_offers for each row execute function public.guard_creator_archived_work_write();
drop trigger if exists creator_rights_purchases_archived_work_guard on public.creator_rights_purchases;
create trigger creator_rights_purchases_archived_work_guard before insert or update on public.creator_rights_purchases for each row execute function public.guard_creator_archived_work_write();
drop trigger if exists creator_payables_archived_work_guard on public.creator_payables;
create trigger creator_payables_archived_work_guard before insert or update on public.creator_payables for each row execute function public.guard_creator_archived_work_write();
drop trigger if exists creator_approval_requests_archived_work_guard on public.creator_approval_requests;
create trigger creator_approval_requests_archived_work_guard before insert or update on public.creator_approval_requests for each row execute function public.guard_creator_archived_work_write();
drop trigger if exists creator_payable_invoice_files_archived_work_guard on public.creator_payable_invoice_files;
create trigger creator_payable_invoice_files_archived_work_guard before insert or update or delete on public.creator_payable_invoice_files for each row execute function public.guard_archived_work_invoice_file_write();
drop trigger if exists creator_rights_invoice_files_archived_work_guard on public.creator_rights_purchase_invoice_files;
create trigger creator_rights_invoice_files_archived_work_guard before insert or update or delete on public.creator_rights_purchase_invoice_files for each row execute function public.guard_archived_work_invoice_file_write();
drop trigger if exists influencers_archived_work_guard on public.influencers;
create trigger influencers_archived_work_guard before update on public.influencers for each row execute function public.guard_archived_legacy_creator_write();
drop trigger if exists creator_profiles_archive_guard on public.creator_profiles;
create trigger creator_profiles_archive_guard before update on public.creator_profiles
for each row execute function public.guard_archived_creator_records();
drop trigger if exists creator_works_archive_guard on public.creator_works;
create trigger creator_works_archive_guard before update on public.creator_works
for each row execute function public.guard_archived_creator_records();
drop trigger if exists creator_works_archive_assignment_guard on public.creator_works;
create trigger creator_works_archive_assignment_guard before insert or update of creator_profile_id on public.creator_works
for each row when (new.creator_profile_id is not null)
execute function public.guard_creator_profile_assignment();

create or replace function public.reassign_creator_work(p_creator_work_id uuid, p_assigned_team_member_id uuid, p_assigned_by uuid)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare work_row public.creator_works%rowtype; changed_at timestamptz := now();
begin
  select * into work_row from public.creator_works where id = p_creator_work_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Creator work not found'; end if;
  if work_row.archived_at is not null then raise exception using errcode = '23514', message = 'Archived work cannot be reassigned'; end if;
  if p_assigned_team_member_id is not null and not exists (select 1 from public.employee_users where id = p_assigned_team_member_id and is_active = true) then
    raise exception using errcode = '23514', message = 'Select an active team member';
  end if;
  if work_row.assigned_team_member_id is not distinct from p_assigned_team_member_id then return pg_catalog.to_jsonb(work_row); end if;
  if p_assigned_by is null then raise exception using errcode = '42501', message = 'Assignment actor is required'; end if;
  perform set_config('app.creator_actor_id', coalesce(p_assigned_by::text, ''), true);
  update public.creator_work_assignment_history set ended_at = changed_at
    where creator_work_id = p_creator_work_id and ended_at is null;
  update public.creator_works set assigned_team_member_id = p_assigned_team_member_id, updated_at = changed_at
    where id = p_creator_work_id returning * into work_row;
  insert into public.creator_work_assignment_history (creator_work_id, assigned_team_member_id, assigned_by, assigned_at)
    values (p_creator_work_id, p_assigned_team_member_id, p_assigned_by, changed_at);
  return pg_catalog.to_jsonb(work_row);
end;
$$;

create or replace function public.archive_creator_profile(p_creator_profile_id uuid, p_actor_id uuid, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare saved public.creator_profiles%rowtype; actor_row public.employee_users%rowtype; archived_time timestamptz := now();
begin
  select * into actor_row from public.employee_users where id = p_actor_id and is_active;
  if not found then raise exception using errcode = '42501', message = 'Active employee required'; end if;
  select * into saved from public.creator_profiles where id = p_creator_profile_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Creator profile not found'; end if;
  if saved.merged_into_creator_profile_id is not null then raise exception using errcode = '23514', message = 'Archive the canonical creator profile'; end if;
  if saved.archived_at is not null then raise exception using errcode = '23514', message = 'Creator profile is already archived'; end if;
  update public.creator_profiles set archived_at = archived_time, archived_by = p_actor_id,
    archive_reason = nullif(btrim(p_reason), ''), updated_at = archived_time where id = saved.id;
  insert into public.creator_profile_events (creator_profile_id, event_kind, changed_by, occurred_at, snapshot, reason)
  select id, 'archived', p_actor_id, archived_time, to_jsonb(profile_row), nullif(btrim(p_reason), '')
  from public.creator_profiles profile_row where id = saved.id;
  return jsonb_build_object('id', saved.id, 'archived_at', archived_time, 'archived_by', p_actor_id);
end;
$$;

create or replace function public.archive_creator_work(p_creator_work_id uuid, p_actor_id uuid, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare saved public.creator_works%rowtype; actor_row public.employee_users%rowtype; archived_time timestamptz := now();
begin
  select * into actor_row from public.employee_users where id = p_actor_id and is_active;
  if not found then raise exception using errcode = '42501', message = 'Active employee required'; end if;
  select * into saved from public.creator_works where id = p_creator_work_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Creator work not found'; end if;
  if saved.archived_at is not null then raise exception using errcode = '23514', message = 'Creator work is already archived'; end if;
  if saved.work_status not in ('payment_complete', 'cancelled', 'rejected') then
    raise exception using errcode = '23514', message = 'Only completed, cancelled or rejected work can be archived';
  end if;
  if exists (select 1 from public.creator_payable_balances where creator_work_id = saved.id and outstanding_balance > 0) then
    raise exception using errcode = '23514', message = 'Work with an outstanding payment balance cannot be archived';
  end if;
  if exists (select 1 from public.creator_payables where creator_work_id = saved.id and status in ('draft', 'pending', 'approved'))
     or exists (select 1 from public.creator_rights_purchases where creator_work_id = saved.id and status in ('draft', 'pending')) then
    raise exception using errcode = '23514', message = 'Resolve open payment and rights records before archiving this work';
  end if;
  if exists (select 1 from public.creator_approval_requests where creator_work_id = saved.id and status = 'pending') then
    raise exception using errcode = '23514', message = 'Resolve pending Founder requests before archiving this work';
  end if;
  perform set_config('app.creator_actor_id', p_actor_id::text, true);
  update public.creator_works set archived_at = archived_time, archived_by = p_actor_id,
    archive_reason = nullif(btrim(p_reason), ''), updated_at = archived_time where id = saved.id;
  return jsonb_build_object('id', saved.id, 'archived_at', archived_time, 'archived_by', p_actor_id);
end;
$$;

create or replace function public.archive_legacy_creator(p_influencer_id uuid, p_actor_id uuid, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare profile_id uuid;
begin
  select coalesce(p.merged_into_creator_profile_id, w.creator_profile_id) into profile_id
  from public.creator_works w join public.creator_profiles p on p.id = w.creator_profile_id
  where w.legacy_influencer_id = p_influencer_id;
  if profile_id is null then raise exception using errcode = 'P0002', message = 'Creator profile not found'; end if;
  return public.archive_creator_profile(profile_id, p_actor_id, p_reason);
end;
$$;

revoke all on function public.guard_creator_work_events() from public, anon, authenticated;
revoke all on function public.record_creator_work_change() from public, anon, authenticated;
revoke all on function public.guard_archived_creator_records() from public, anon, authenticated;
revoke all on function public.guard_creator_profile_assignment() from public, anon, authenticated;
revoke all on function public.guard_creator_archived_work_write() from public, anon, authenticated;
revoke all on function public.guard_archived_work_invoice_file_write() from public, anon, authenticated;
revoke all on function public.guard_archived_legacy_creator_write() from public, anon, authenticated;
revoke all on function public.archive_creator_profile(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.archive_creator_work(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.archive_legacy_creator(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.archive_creator_profile(uuid, uuid, text) to service_role;
grant execute on function public.archive_creator_work(uuid, uuid, text) to service_role;
grant execute on function public.archive_legacy_creator(uuid, uuid, text) to service_role;
revoke all on function public.reassign_creator_work(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.reassign_creator_work(uuid, uuid, uuid) to service_role;

alter table public.creator_work_events enable row level security;
alter table public.creator_profile_events enable row level security;
revoke all on public.creator_work_events, public.creator_profile_events from public, anon, authenticated, service_role;
grant select, insert on public.creator_work_events to service_role;
grant select, insert on public.creator_profile_events to service_role;
revoke delete on public.creator_profiles, public.creator_works from public, anon, authenticated, service_role;

create or replace function public.delete_influencer_with_followups(p_influencer_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  raise exception using errcode = '23514', message = 'Creator deletion is disabled; use the archive workflow';
end;
$$;
revoke all on function public.delete_influencer_with_followups(uuid) from public, anon, authenticated, service_role;
grant execute on function public.delete_influencer_with_followups(uuid) to service_role;

commit;
