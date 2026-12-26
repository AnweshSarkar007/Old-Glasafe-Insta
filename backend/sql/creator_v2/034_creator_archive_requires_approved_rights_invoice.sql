-- An approved native AD Rights purchase may receive its invoice after approval.
-- Keep its work archivable only after the complete active invoice batch exists.
begin;

create or replace function public.guard_creator_work_archive_approved_rights_invoice()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.archived_at is null
    and new.archived_at is not null then
    -- Serialize against invoice batches, whose insert guard locks this row.
    perform 1
    from public.creator_rights_purchases rp
    where rp.creator_work_id = new.id
      and rp.source_kind = 'native'
      and rp.status = 'approved'
    for update;

    if exists (
      select 1
      from public.creator_rights_purchases rp
      where rp.creator_work_id = new.id
        and rp.source_kind = 'native'
        and rp.status = 'approved'
        and not exists (
          select 1
          from public.creator_rights_purchase_invoice_files invoice_file
          where invoice_file.rights_purchase_id = rp.id
            and invoice_file.deleted_at is null
        )
    ) then
      raise exception using
        errcode = '23514',
        message = 'Attach the approved AD Rights invoice before archiving this work';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists creator_works_archive_approved_rights_invoice_guard
  on public.creator_works;
create trigger creator_works_archive_approved_rights_invoice_guard
before update of archived_at on public.creator_works
for each row
execute function public.guard_creator_work_archive_approved_rights_invoice();

revoke all on function public.guard_creator_work_archive_approved_rights_invoice()
  from public, anon, authenticated, service_role;

commit;
