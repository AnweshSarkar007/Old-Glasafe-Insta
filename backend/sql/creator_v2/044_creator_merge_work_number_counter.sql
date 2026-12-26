-- Preserve a monotonic work-number counter when profile history is merged.
-- Works remain attached to their original creator profile; only the canonical
-- profile's next number advances past every existing work in the identity.
begin;

create or replace function public.advance_creator_work_number_after_merge()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  identity_work_number integer;
begin
  if old.merged_into_creator_profile_id is not null
     or new.merged_into_creator_profile_id is null
     or old.merged_into_creator_profile_id is not distinct from new.merged_into_creator_profile_id then
    return new;
  end if;

  select greatest(
    coalesce((
      select max(profile.last_work_number)
      from public.creator_profiles profile
      where profile.id = new.merged_into_creator_profile_id
         or profile.merged_into_creator_profile_id = new.merged_into_creator_profile_id
    ), 0),
    coalesce((
      select max(work.work_number)
      from public.creator_works work
      join public.creator_profiles profile on profile.id = work.creator_profile_id
      where profile.id = new.merged_into_creator_profile_id
         or profile.merged_into_creator_profile_id = new.merged_into_creator_profile_id
    ), 0)
  ) into identity_work_number;

  update public.creator_profiles
  set last_work_number = greatest(last_work_number, identity_work_number)
  where id = new.merged_into_creator_profile_id;

  return new;
end;
$$;

revoke all on function public.advance_creator_work_number_after_merge() from public, anon, authenticated;
grant execute on function public.advance_creator_work_number_after_merge() to service_role;

drop trigger if exists creator_profiles_advance_work_number_after_merge on public.creator_profiles;
create trigger creator_profiles_advance_work_number_after_merge
after update of merged_into_creator_profile_id on public.creator_profiles
for each row
when (old.merged_into_creator_profile_id is distinct from new.merged_into_creator_profile_id
  and new.merged_into_creator_profile_id is not null)
execute function public.advance_creator_work_number_after_merge();

-- Existing historical aliases keep their original work numbers. Advance only
-- the canonical counter so future work cannot reuse an alias's number.
with identity_work_numbers as (
  select canonical.id as creator_profile_id,
    greatest(
      coalesce(max(identity.last_work_number), 0),
      coalesce(max(work.work_number), 0)
    ) as maximum_number
  from public.creator_profiles canonical
  left join public.creator_profiles identity
    on identity.id = canonical.id
    or identity.merged_into_creator_profile_id = canonical.id
  left join public.creator_works work on work.creator_profile_id = identity.id
  where canonical.merged_into_creator_profile_id is null
  group by canonical.id
)
update public.creator_profiles canonical
set last_work_number = greatest(canonical.last_work_number, identity_work_numbers.maximum_number)
from identity_work_numbers
where identity_work_numbers.creator_profile_id = canonical.id
  and canonical.last_work_number < identity_work_numbers.maximum_number;

commit;
