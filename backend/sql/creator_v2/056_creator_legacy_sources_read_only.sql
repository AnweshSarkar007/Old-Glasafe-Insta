-- Freeze the legacy Creator source tables as read-only backups.
-- Merge history is reassigned in normalized history tables; the old follow-up
-- profile identifier remains only as immutable source data and merge audit.
begin;

alter table public.influencer_followups
  drop constraint if exists influencer_followups_creator_profile_id_fkey;

revoke insert, update, delete, truncate on public.influencers, public.influencer_followups
  from public, anon, authenticated, service_role;

create or replace function public.reject_creator_legacy_source_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  raise exception using errcode = '55000',
    message = 'Legacy Creator source tables are read-only backups; use normalized Creator tables';
end;
$$;
revoke all on function public.reject_creator_legacy_source_write() from public, anon, authenticated, service_role;

drop trigger if exists zz_creator_legacy_read_only_guard on public.influencers;
create trigger zz_creator_legacy_read_only_guard
before insert or update or delete on public.influencers
for each row execute function public.reject_creator_legacy_source_write();
drop trigger if exists zz_creator_legacy_truncate_guard on public.influencers;
create trigger zz_creator_legacy_truncate_guard
before truncate on public.influencers
for each statement execute function public.reject_creator_legacy_source_write();

drop trigger if exists zz_creator_legacy_read_only_guard on public.influencer_followups;
create trigger zz_creator_legacy_read_only_guard
before insert or update or delete on public.influencer_followups
for each row execute function public.reject_creator_legacy_source_write();
drop trigger if exists zz_creator_legacy_truncate_guard on public.influencer_followups;
create trigger zz_creator_legacy_truncate_guard
before truncate on public.influencer_followups
for each statement execute function public.reject_creator_legacy_source_write();

revoke all on function public.create_influencer_with_followup(jsonb, jsonb)
  from public, anon, authenticated, service_role;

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

  delete from public.creator_profiles where id=p_source_creator_profile_id;
  return jsonb_build_object('source_creator_profile_id',p_source_creator_profile_id,
    'target_creator_profile_id',p_target_creator_profile_id,
    'transferred_accounts',transferred_accounts,'deduplicated_accounts',remapped_accounts);
end $$;
revoke all on function public.merge_creator_profiles(uuid,uuid,uuid) from public, anon, authenticated;
grant execute on function public.merge_creator_profiles(uuid,uuid,uuid) to service_role;

commit;

