-- Add stable multi-account identity support without rewriting historical work.
-- Apply manually after creator_profiles_and_works.sql; review the target schema first.
begin;

alter table public.creator_profiles
  alter column name drop not null,
  alter column creator_team drop not null,
  alter column creator_team drop default,
  add column if not exists found_by_employee_id uuid references public.employee_users(id) on delete set null,
  add column if not exists recorded_by_employee_id uuid references public.employee_users(id) on delete set null;
alter table public.creator_profiles drop constraint if exists creator_profiles_name_check;
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.creator_profiles'::regclass
      and conname = 'creator_profiles_name_length_check'
  ) then
    alter table public.creator_profiles
      add constraint creator_profiles_name_length_check
      check (name is null or length(name) <= 120);
  end if;
end;
$$;

create table if not exists public.creator_accounts (
  id uuid primary key default gen_random_uuid(),
  creator_profile_id uuid not null references public.creator_profiles(id) on delete restrict,
  instagram_username text not null check (length(btrim(instagram_username)) between 1 and 30),
  instagram_profile_url text,
  followers_count bigint check (followers_count is null or followers_count >= 0),
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists creator_accounts_normalized_handle_uidx
  on public.creator_accounts (lower(btrim(instagram_username)));
create unique index if not exists creator_accounts_one_primary_uidx
  on public.creator_accounts (creator_profile_id) where is_primary;
create index if not exists creator_accounts_profile_idx
  on public.creator_accounts (creator_profile_id, created_at, id);

insert into public.creator_accounts (
  creator_profile_id, instagram_username, instagram_profile_url, followers_count, is_primary, created_at, updated_at
)
select id, instagram_username, instagram_profile_url, followers_count, true, created_at, now()
from public.creator_profiles
on conflict do nothing;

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
  if tg_op = 'UPDATE'
     and lower(btrim(old.instagram_username)) <> lower(btrim(new.instagram_username)) then
    update public.creator_accounts
    set is_primary = false, updated_at = now()
    where creator_profile_id = new.id and is_primary;
  end if;

  insert into public.creator_accounts (
    creator_profile_id, instagram_username, instagram_profile_url, followers_count, is_primary
  ) values (
    new.id, new.instagram_username, new.instagram_profile_url, new.followers_count, true
  ) on conflict do nothing;

  select creator_profile_id into account_owner
  from public.creator_accounts
  where lower(btrim(instagram_username)) = lower(btrim(new.instagram_username));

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
      and lower(btrim(instagram_username)) = lower(btrim(new.instagram_username));
  end if;

  update public.creator_accounts
  set is_primary = false, updated_at = now()
  where creator_profile_id = new.id and is_primary
    and lower(btrim(instagram_username)) <> lower(btrim(new.instagram_username));

  update public.creator_accounts
  set is_primary = true, instagram_profile_url = new.instagram_profile_url,
      followers_count = account_followers,
      updated_at = now()
  where creator_profile_id = new.id
    and lower(btrim(instagram_username)) = lower(btrim(new.instagram_username));

  return new;
end;
$$;

drop trigger if exists creator_profiles_primary_account_sync on public.creator_profiles;
create trigger creator_profiles_primary_account_sync
after insert or update of instagram_username, instagram_profile_url, followers_count
on public.creator_profiles
for each row execute function public.sync_creator_primary_account();

alter table public.creator_accounts enable row level security;
revoke all on public.creator_accounts from public, anon, authenticated;
grant select, insert, update on public.creator_accounts to service_role;

commit;
