-- Mark the owner-confirmed imported Creator/work baseline as historical.
-- Main-database preflight found 203 legacy-linked works, all within the
-- supplied historical dataset and created no later than 2026-12-16. Native
-- work creation omits this field, so future operational work stays current.
begin;

alter table public.creator_works
  add column if not exists is_historical boolean not null default false;

update public.creator_works
set is_historical = true
where not is_historical
  and legacy_influencer_id is not null
  and created_at <= timestamptz '2026-12-16 12:54:20.280459+00';

update public.creator_profiles profile
set previously_worked = true
where exists (
  select 1 from public.creator_works work
  where work.creator_profile_id = profile.id
    and work.is_historical
    and work.work_status not in ('cancelled', 'rejected')
)
and not profile.previously_worked;

create or replace function public.refresh_creator_profile_relationship_status(p_creator_profile_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  has_current_work boolean;
  has_prior_work boolean;
begin
  select exists (
    select 1
    from public.creator_works work
    left join public.creator_work_content_status content
      on content.creator_work_id = work.id
    where work.creator_profile_id = p_creator_profile_id
      and not work.is_historical
      and work.archived_at is null
      and (
        coalesce(work.work_status, 'not_started') not in ('payment_complete', 'content_complete', 'cancelled', 'rejected')
        or (work.work_status = 'payment_complete'
          and content.content_status is not null
          and content.content_status <> 'content_complete')
        or (work.work_status = 'content_complete'
          and case
            when work.creator_settlement_status in ('unpaid', 'partially_paid', 'fully_paid')
              then work.creator_settlement_status <> 'fully_paid'
            else nullif(work.work_data ->> 'payment_done_at', '') is null
          end)
      )
  ) into has_current_work;

  select exists (
    select 1 from public.creator_works work
    where work.creator_profile_id = p_creator_profile_id
      and work.work_status not in ('cancelled', 'rejected')
  ) into has_prior_work;

  update public.creator_profiles profile
  set relationship_status = case
        when has_current_work then 'currently_working'
        when has_prior_work or profile.previously_worked then 'previously_worked'
        else 'not_worked_yet'
      end,
      updated_at = now()
  where profile.id = p_creator_profile_id
    and profile.merged_into_creator_profile_id is null
    and profile.relationship_status is distinct from case
      when has_current_work then 'currently_working'
      when has_prior_work or profile.previously_worked then 'previously_worked'
      else 'not_worked_yet'
    end;
end;
$$;

create or replace function public.refresh_creator_profile_relationship_status_from_work()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    perform public.refresh_creator_profile_relationship_status(old.creator_profile_id);
    return old;
  end if;

  if tg_op = 'UPDATE' and old.creator_profile_id is distinct from new.creator_profile_id then
    perform public.refresh_creator_profile_relationship_status(old.creator_profile_id);
  end if;
  perform public.refresh_creator_profile_relationship_status(new.creator_profile_id);
  return new;
end;
$$;

revoke all on function public.refresh_creator_profile_relationship_status(uuid) from public, anon, authenticated;
revoke all on function public.refresh_creator_profile_relationship_status_from_work() from public, anon, authenticated;

drop trigger if exists creator_work_refresh_profile_relationship on public.creator_works;
create trigger creator_work_refresh_profile_relationship
after insert or delete or update of creator_profile_id, is_historical, work_status,
  creator_settlement_status, work_data, archived_at
on public.creator_works
for each row execute function public.refresh_creator_profile_relationship_status_from_work();

do $$
declare
  profile_id uuid;
begin
  for profile_id in select id from public.creator_profiles where merged_into_creator_profile_id is null loop
    perform public.refresh_creator_profile_relationship_status(profile_id);
  end loop;
end;
$$;

commit;
