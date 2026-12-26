-- Enable database-enforced normalized Instagram identity after duplicate creators
-- have been merged and preflight reconciliation finds no active collisions.
begin;

do $$
begin
  if exists (
    select public.creator_normalized_instagram_handle(instagram_username)
    from public.creator_profiles
    where archived_at is null and merged_into_creator_profile_id is null
      and public.creator_normalized_instagram_handle(instagram_username) is not null
    group by 1 having count(*) > 1
  ) then
    raise exception 'Resolve duplicate active creator Instagram usernames before enabling normalized uniqueness';
  end if;
  if exists (
    select public.creator_normalized_instagram_handle(instagram_username)
    from public.creator_accounts
    where released_at is null
      and public.creator_normalized_instagram_handle(instagram_username) is not null
    group by 1 having count(*) > 1
  ) then
    raise exception 'Resolve duplicate active Instagram account usernames before enabling normalized uniqueness';
  end if;
end;
$$;

create unique index if not exists creator_profiles_active_normalized_instagram_username_uidx
  on public.creator_profiles (public.creator_normalized_instagram_handle(instagram_username))
  where archived_at is null and merged_into_creator_profile_id is null
    and public.creator_normalized_instagram_handle(instagram_username) is not null;

create unique index if not exists creator_accounts_active_normalized_instagram_username_uidx
  on public.creator_accounts (public.creator_normalized_instagram_handle(instagram_username))
  where released_at is null
    and public.creator_normalized_instagram_handle(instagram_username) is not null;

commit;
