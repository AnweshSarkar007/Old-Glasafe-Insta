-- Release Instagram handle ownership when a creator profile is archived or merged.
-- Historical profile and account rows remain intact; only active ownership participates
-- in uniqueness checks. Apply after creator_v2 migration 042.
begin;

alter table public.creator_accounts
  add column if not exists released_at timestamptz;

-- Preserve all account rows as history while allowing their handles to be reclaimed.
update public.creator_accounts a
set released_at = coalesce(p.archived_at, p.merged_at, now()),
    updated_at = now()
from public.creator_profiles p
where p.id = a.creator_profile_id
  and (p.archived_at is not null or p.merged_into_creator_profile_id is not null)
  and a.released_at is null;

drop index if exists public.creator_profiles_normalized_username_uidx;
create unique index creator_profiles_active_canonical_username_uidx
  on public.creator_profiles (lower(btrim(instagram_username)))
  where archived_at is null and merged_into_creator_profile_id is null;

drop index if exists public.creator_accounts_normalized_handle_uidx;
create unique index creator_accounts_current_normalized_handle_uidx
  on public.creator_accounts (lower(btrim(instagram_username)))
  where released_at is null;

create or replace function public.release_creator_account_handles()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  release_time timestamptz;
begin
  if new.archived_at is not null and old.archived_at is null then
    release_time := new.archived_at;
  elsif new.merged_into_creator_profile_id is not null
        and old.merged_into_creator_profile_id is null then
    release_time := coalesce(new.merged_at, now());
  else
    return new;
  end if;

  update public.creator_accounts
  set released_at = coalesce(released_at, release_time),
      updated_at = now()
  where creator_profile_id = new.id
    and released_at is null;

  return new;
end;
$$;

revoke all on function public.release_creator_account_handles() from public, anon, authenticated, service_role;

drop trigger if exists creator_profiles_release_account_handles on public.creator_profiles;
create trigger creator_profiles_release_account_handles
after update of archived_at, merged_into_creator_profile_id
on public.creator_profiles
for each row execute function public.release_creator_account_handles();

-- The old sync trigger looked up account ownership without distinguishing released
-- history. A reused handle can now have old released rows, so resolve only its current
-- owner and create a new account row when no current owner exists.
create or replace function public.sync_creator_primary_account()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  account_owner uuid;
  account_followers bigint;
begin
  if new.archived_at is not null or new.merged_into_creator_profile_id is not null then
    return new;
  end if;

  if tg_op = 'UPDATE'
     and lower(btrim(old.instagram_username)) <> lower(btrim(new.instagram_username)) then
    update public.creator_accounts
    set is_primary = false, updated_at = now()
    where creator_profile_id = new.id and is_primary and released_at is null;
  end if;

  insert into public.creator_accounts (
    creator_profile_id, instagram_username, instagram_profile_url, followers_count,
    is_primary, released_at
  ) values (
    new.id, new.instagram_username, new.instagram_profile_url, new.followers_count,
    true, null
  ) on conflict do nothing;

  select creator_profile_id into account_owner
  from public.creator_accounts
  where lower(btrim(instagram_username)) = lower(btrim(new.instagram_username))
    and released_at is null;

  if account_owner is distinct from new.id then
    raise exception 'Instagram handle is already assigned to another creator'
      using errcode = '23505';
  end if;

  if tg_op = 'INSERT' then
    account_followers := new.followers_count;
  elsif old.followers_count is distinct from new.followers_count then
    account_followers := new.followers_count;
  else
    select followers_count into account_followers
    from public.creator_accounts
    where creator_profile_id = new.id
      and lower(btrim(instagram_username)) = lower(btrim(new.instagram_username))
      and released_at is null;
  end if;

  update public.creator_accounts
  set is_primary = false, updated_at = now()
  where creator_profile_id = new.id and is_primary and released_at is null
    and lower(btrim(instagram_username)) <> lower(btrim(new.instagram_username));

  update public.creator_accounts
  set is_primary = true, instagram_profile_url = new.instagram_profile_url,
      followers_count = account_followers, updated_at = now()
  where creator_profile_id = new.id
    and lower(btrim(instagram_username)) = lower(btrim(new.instagram_username))
    and released_at is null;

  return new;
end;
$$;

-- Replace the originally-created sync trigger so all existing deployments retain the
-- same insert/update events with the released-aware implementation above.
drop trigger if exists creator_profiles_primary_account_sync on public.creator_profiles;
create trigger creator_profiles_primary_account_sync
after insert or update of instagram_username, instagram_profile_url, followers_count
on public.creator_profiles
for each row execute function public.sync_creator_primary_account();

commit;
