-- Make historical AD Rights invoices available through the work-scoped model.
-- The source object stays in its existing bucket; this copies only its exact
-- immutable metadata reference and records that uploader identity is unknown.
begin;

alter table public.creator_rights_purchase_invoice_files
  alter column uploaded_by drop not null,
  add column if not exists source_kind text not null default 'native'
    check (source_kind in ('native', 'legacy_import')),
  add column if not exists source_record_id text,
  add column if not exists actor_attribution text not null default 'recorded_user'
    check (actor_attribution in ('recorded_user', 'unknown_legacy'));

create unique index if not exists creator_rights_purchase_invoice_files_legacy_source_uidx
  on public.creator_rights_purchase_invoice_files (source_record_id)
  where source_kind = 'legacy_import';

create or replace function public.guard_creator_rights_purchase_invoice_files()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  purchase_row public.creator_rights_purchases%rowtype;
  actor_row public.employee_users%rowtype;
begin
  if tg_op = 'INSERT' then
    select * into purchase_row from public.creator_rights_purchases
    where id = new.rights_purchase_id for update;
    if not found then
      raise exception using errcode = '23514', message = 'Rights purchase does not exist';
    end if;
    if new.source_kind = 'legacy_import' then
      if purchase_row.source_kind <> 'legacy_import'
        or new.source_record_id is distinct from purchase_row.source_record_id
        or new.actor_attribution <> 'unknown_legacy'
        or new.uploaded_by is not null
        or new.storage_bucket <> 'creator-ad-rights-invoices'
        or new.storage_path is distinct from purchase_row.source_snapshot#>>'{legacy_invoice_entry,invoice_path}'
        or new.file_name is distinct from purchase_row.source_snapshot#>>'{legacy_invoice_entry,file_name}'
        or not exists (
          select 1 from storage.objects o
          where o.bucket_id = new.storage_bucket and o.name = new.storage_path
            and nullif(o.metadata->>'size', '')::bigint = new.file_size_bytes
        ) then
        raise exception using errcode = '23514', message = 'Legacy invoice reference does not match the imported source and stored object';
      end if;
      return new;
    end if;
    if new.source_kind <> 'native' or new.actor_attribution <> 'recorded_user' or new.uploaded_by is null
      or purchase_row.status not in ('draft', 'pending') then
      raise exception using errcode = '23514', message = 'Native rights invoices require an identified uploader before Founder approval';
    end if;
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if (new.id, new.rights_purchase_id, new.storage_bucket, new.storage_path, new.file_name,
        new.content_type, new.file_size_bytes, new.uploaded_by, new.uploaded_at,
        new.source_kind, new.source_record_id, new.actor_attribution)
       is distinct from
       (old.id, old.rights_purchase_id, old.storage_bucket, old.storage_path, old.file_name,
        old.content_type, old.file_size_bytes, old.uploaded_by, old.uploaded_at,
        old.source_kind, old.source_record_id, old.actor_attribution)
       or old.deleted_at is not null or new.deleted_at is null or new.deleted_by is null then
      raise exception using errcode = '23514', message = 'Rights invoice metadata is immutable; only a pre-approval Founder deletion is allowed';
    end if;
    select * into purchase_row from public.creator_rights_purchases
    where id = old.rights_purchase_id for update;
    if not found or purchase_row.status = 'approved' then
      raise exception using errcode = '23514', message = 'Approved rights invoice sets cannot be changed';
    end if;
    select * into actor_row from public.employee_users
    where id = new.deleted_by and is_active and upper(coalesce(user_role, '')) = 'ADMIN';
    if not found then
      raise exception using errcode = '42501', message = 'Only the Founder may delete a pre-approval rights invoice';
    end if;
    return new;
  end if;
  raise exception using errcode = '23514', message = 'Rights invoice files cannot be deleted';
end;
$$;

insert into public.creator_rights_purchase_invoice_files (
  rights_purchase_id, storage_bucket, storage_path, file_name, content_type,
  file_size_bytes, uploaded_by, uploaded_at, source_kind, source_record_id, actor_attribution
)
select rp.id, o.bucket_id, o.name,
  coalesce(nullif(rp.source_snapshot#>>'{legacy_invoice_entry,file_name}', ''), o.name),
  coalesce(nullif(rp.source_snapshot#>>'{legacy_invoice_entry,content_type}', ''), o.metadata->>'mimetype', 'application/octet-stream'),
  nullif(o.metadata->>'size', '')::bigint, null, o.created_at, 'legacy_import', rp.source_record_id, 'unknown_legacy'
from public.creator_rights_purchases rp
join storage.objects o
  on o.bucket_id = 'creator-ad-rights-invoices'
 and o.name = rp.source_snapshot#>>'{legacy_invoice_entry,invoice_path}'
where rp.source_kind = 'legacy_import'
  and nullif(rp.source_snapshot#>>'{legacy_invoice_entry,invoice_path}', '') is not null
  and nullif(o.metadata->>'size', '')::bigint between 1 and 20971520
on conflict do nothing;

revoke all on function public.guard_creator_rights_purchase_invoice_files() from public, anon, authenticated;
commit;
