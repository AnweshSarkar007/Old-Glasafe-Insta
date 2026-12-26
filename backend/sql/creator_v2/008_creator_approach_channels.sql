-- Preserve multiple Approach contact channels while keeping the legacy
-- approached_via column as a single-channel compatibility projection.
-- Apply manually after creator_v2/007_creator_archive_and_work_history.sql.
begin;

alter table public.influencers
  add column if not exists approach_channels text[];

update public.influencers
set approach_channels = array[approached_via]::text[]
where approach_channels is null
  and approached_via is not null;

do $$
begin
  if not exists (
    select 1 from pg_catalog.pg_constraint
    where conrelid = 'public.influencers'::regclass
      and conname = 'influencers_approach_channels_check'
  ) then
    alter table public.influencers
      add constraint influencers_approach_channels_check
      check (
        approach_channels is null
        or (
          array_ndims(approach_channels) = 1
          and cardinality(approach_channels) > 0
          and approach_channels <@ array['Whatsapp', 'Call', 'Email', 'Instagram']::text[]
        )
      );
  end if;
end;
$$;

create or replace function public.guard_creator_approach_submission_immutable()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if coalesce(old.approach_completed, false)
     and row(
       new.approach_concept_idea, new.approach_concept_link, new.approach_script_link,
       new.approach_remarks, new.approach_date, new.approached_via,
       new.approach_channels, new.approach_communication_files,
       new.approach_saved_at, new.approach_completed,
       new.first_quote, new.video_total, new.ad_rights_total, new.quotation
     ) is distinct from row(
       old.approach_concept_idea, old.approach_concept_link, old.approach_script_link,
       old.approach_remarks, old.approach_date, old.approached_via,
       old.approach_channels, old.approach_communication_files,
       old.approach_saved_at, old.approach_completed,
       old.first_quote, old.video_total, old.ad_rights_total, old.quotation
     ) then
    raise exception using errcode = '23514', message = 'The submitted Approach and opening quote are immutable';
  end if;
  return new;
end;
$$;

drop trigger if exists creator_approach_submission_immutable on public.influencers;
create trigger creator_approach_submission_immutable
before update on public.influencers
for each row execute function public.guard_creator_approach_submission_immutable();
revoke all on function public.guard_creator_approach_submission_immutable() from public, anon, authenticated;

comment on column public.influencers.approach_channels is
  'All contact channels used for the work Approach; approached_via retains the first channel for legacy compatibility.';

commit;
