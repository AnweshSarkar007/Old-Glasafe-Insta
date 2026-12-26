-- Replace alias-only creator merges with an atomic reassignment and source deletion.
-- Before apply, run the read-only FK inventory in docs/creator-followups/08-DATABASE-ARCHITECTURE.md
-- and reconcile each direct FK. Rehearse with a transaction fixture; rollback is a single
-- transaction because profile/account/work/history reassignments and audit are atomic.
-- The audit row is also the transaction-scoped authorization marker for the owner guard.
begin;

create table if not exists public.creator_profile_merge_audit (
  id bigint generated always as identity primary key,
  source_creator_profile_id uuid not null,
  target_creator_profile_id uuid not null,
  actor_id uuid,
  merged_at timestamptz not null default now(),
  transaction_id bigint not null,
  source_profile jsonb not null,
  target_profile jsonb not null,
  source_accounts jsonb not null default '[]'::jsonb,
  conflicting_profile_values jsonb not null default '{}'::jsonb,
  unique (transaction_id, source_creator_profile_id, target_creator_profile_id)
);
alter table public.creator_profile_merge_audit enable row level security;
revoke all on public.creator_profile_merge_audit from public, anon, authenticated;
grant select on public.creator_profile_merge_audit to service_role;

create or replace function public.creator_normalized_instagram_handle(p_value text)
returns text language plpgsql immutable strict set search_path = '' as $$
declare value text := btrim(p_value); parsed text;
begin
  if value ~* '^https?://(www\.)?instagram\.com/' then
    if value !~* '^https?://(www\.)?instagram\.com/[A-Za-z0-9._]+/?([?#].*)?$' then return null; end if;
    parsed := regexp_replace(value, '^https?://(www\.)?instagram\.com/', '', 'i');
    parsed := regexp_replace(parsed, '/?[?#].*$', '');
    parsed := regexp_replace(parsed, '/$', '');
  elsif value ~* '^https?://' then
    return null;
  else
    parsed := regexp_replace(value, '^@', '');
  end if;
  if parsed !~ '^[A-Za-z0-9._]{1,30}$'
     or parsed ~* '^(p|reel|reels|stories|explore|accounts|direct|tv|about|developer|legal|privacy|api|challenge|oauth|emails|press)$' then return null; end if;
  return lower(parsed);
end
$$;
revoke all on function public.creator_normalized_instagram_handle(text) from public, anon, authenticated;
grant execute on function public.creator_normalized_instagram_handle(text) to service_role;

-- Profile events are immutable except for identity-only reassignment during the
-- audited merge transaction. Work-event rows remain strictly append-only.
create or replace function public.guard_creator_work_events()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if tg_table_name = 'creator_profile_events'
     and tg_op = 'UPDATE'
     and (to_jsonb(new) - 'creator_profile_id') is not distinct from (to_jsonb(old) - 'creator_profile_id')
     and exists (
       select 1 from public.creator_profile_merge_audit a
       where a.transaction_id = txid_current()
         and a.source_creator_profile_id = old.creator_profile_id
         and a.target_creator_profile_id = new.creator_profile_id
     ) then
    return new;
  end if;
  raise exception using errcode = '23514', message = 'Creator audit history is append-only';
end $$;
revoke all on function public.guard_creator_work_events() from public, anon, authenticated, service_role;

create or replace function public.prevent_creator_work_owner_replacement()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if old.creator_profile_id is not null and new.creator_profile_id is distinct from old.creator_profile_id
     and not exists (
       select 1 from public.creator_profile_merge_audit a
       where a.transaction_id = txid_current()
         and a.source_creator_profile_id = old.creator_profile_id
         and a.target_creator_profile_id = new.creator_profile_id
     ) then
    raise exception 'A creator cannot be replaced on an existing work; create a new work' using errcode = '23514';
  end if;
  if old.creator_account_id is not null and new.creator_account_id is distinct from old.creator_account_id
     and not exists (
       select 1 from public.creator_profile_merge_audit a
       where a.transaction_id = txid_current()
         and a.source_creator_profile_id = old.creator_profile_id
         and a.target_creator_profile_id = new.creator_profile_id
     ) then
    raise exception 'The assigned Instagram account cannot be replaced on an existing work' using errcode = '23514';
  end if;
  return new;
end $$;
revoke all on function public.prevent_creator_work_owner_replacement() from public, anon, authenticated, service_role;

create or replace function public.merge_creator_profiles(
  p_source_creator_profile_id uuid, p_target_creator_profile_id uuid, p_merged_by uuid default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  source_profile public.creator_profiles%rowtype;
  target_profile public.creator_profiles%rowtype;
  account_row record;
  survivor_account_id uuid;
  same_handle text;
  transferred_accounts integer := 0;
  remapped_accounts integer := 0;
begin
  if p_source_creator_profile_id is null or p_target_creator_profile_id is null
     or p_source_creator_profile_id = p_target_creator_profile_id then
    raise exception 'Choose two different creator profiles' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    least(p_source_creator_profile_id::text,p_target_creator_profile_id::text)||':'||
    greatest(p_source_creator_profile_id::text,p_target_creator_profile_id::text),0));
  select * into source_profile from public.creator_profiles where id=p_source_creator_profile_id for update;
  if not found or source_profile.merged_into_creator_profile_id is not null then
    raise exception 'Active source creator profile not found' using errcode='23514';
  end if;
  select * into target_profile from public.creator_profiles where id=p_target_creator_profile_id for update;
  if not found or target_profile.merged_into_creator_profile_id is not null then
    raise exception 'Active target creator profile not found' using errcode='23514';
  end if;
  if public.creator_normalized_instagram_handle(source_profile.instagram_username) is null
     or public.creator_normalized_instagram_handle(source_profile.instagram_username)
       is distinct from public.creator_normalized_instagram_handle(target_profile.instagram_username) then
    raise exception 'Instagram usernames must match to merge creators' using errcode='23514';
  end if;

  if exists(select 1 from public.creator_profiles where merged_into_creator_profile_id=p_source_creator_profile_id) then
    raise exception 'Merge the canonical source identity first' using errcode='23514';
  end if;
  if exists (
    select 1 from public.creator_works w
    join public.creator_accounts a on a.id = w.creator_account_id
    where a.creator_profile_id = p_source_creator_profile_id
      and w.creator_profile_id is distinct from p_source_creator_profile_id
  ) then
    raise exception 'A source Instagram account is assigned to a work owned by another profile; reconcile that work first' using errcode='23514';
  end if;
  insert into public.creator_profile_merge_audit (
    source_creator_profile_id,target_creator_profile_id,actor_id,transaction_id,
    source_profile,target_profile,source_accounts,conflicting_profile_values
  ) values (
    p_source_creator_profile_id,p_target_creator_profile_id,p_merged_by,txid_current(),
    to_jsonb(source_profile),to_jsonb(target_profile),
    coalesce((select jsonb_agg(to_jsonb(a)) from public.creator_accounts a where a.creator_profile_id=p_source_creator_profile_id),'[]'::jsonb),
    jsonb_build_object(
      'name',case when source_profile.name is distinct from target_profile.name then to_jsonb(source_profile.name) end,
      'contact_number',case when source_profile.contact_number is distinct from target_profile.contact_number then to_jsonb(source_profile.contact_number) end,
      'email',case when source_profile.email is distinct from target_profile.email then to_jsonb(source_profile.email) end,
      'city',case when source_profile.city is distinct from target_profile.city then to_jsonb(source_profile.city) end)
  );

  -- Move each source account; duplicate normalized handles remain separate in audit,
  -- while work references are remapped to the survivor's existing account row.
  for account_row in select * from public.creator_accounts where creator_profile_id=p_source_creator_profile_id for update loop
    same_handle := public.creator_normalized_instagram_handle(account_row.instagram_username);
    select id into survivor_account_id from public.creator_accounts
      where creator_profile_id=p_target_creator_profile_id
        and public.creator_normalized_instagram_handle(instagram_username)=same_handle
      order by (released_at is null) desc, is_primary desc, created_at, id limit 1;
    if survivor_account_id is not null then
      update public.creator_works
        set creator_profile_id=p_target_creator_profile_id,
            creator_account_id=survivor_account_id
        where creator_account_id=account_row.id;
      delete from public.creator_accounts where id=account_row.id;
      remapped_accounts:=remapped_accounts+1;
    else
      update public.creator_accounts set creator_profile_id=p_target_creator_profile_id,
        is_primary=false, updated_at=now() where id=account_row.id;
      transferred_accounts:=transferred_accounts+1;
    end if;
    survivor_account_id:=null;
  end loop;

  update public.creator_works set creator_profile_id=p_target_creator_profile_id
    where creator_profile_id=p_source_creator_profile_id;
  update public.creator_accounts set is_primary=false where creator_profile_id=p_target_creator_profile_id;
  update public.creator_accounts set is_primary=true, released_at=null
    where creator_profile_id=p_target_creator_profile_id
      and public.creator_normalized_instagram_handle(instagram_username)=
        public.creator_normalized_instagram_handle(target_profile.instagram_username)
      and released_at is null;

  update public.creator_profile_events set creator_profile_id=p_target_creator_profile_id where creator_profile_id=p_source_creator_profile_id;
  update public.creator_legacy_followup_history set creator_profile_id=p_target_creator_profile_id where creator_profile_id=p_source_creator_profile_id;
  update public.creator_legacy_payment_history set creator_profile_id=p_target_creator_profile_id where creator_profile_id=p_source_creator_profile_id;
  update public.influencer_followups set creator_profile_id=p_target_creator_profile_id where creator_profile_id=p_source_creator_profile_id;

  delete from public.creator_profiles where id=p_source_creator_profile_id;
  return jsonb_build_object('source_creator_profile_id',p_source_creator_profile_id,
    'target_creator_profile_id',p_target_creator_profile_id,
    'transferred_accounts',transferred_accounts,'deduplicated_accounts',remapped_accounts);
end $$;
revoke all on function public.merge_creator_profiles(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.merge_creator_profiles(uuid,uuid,uuid) to service_role;

commit;
