-- Freeze a payable's invoice evidence when its request leaves draft.
-- Files are assembled while draft; submission and Founder review use that fixed set.
begin;

create or replace function public.guard_creator_payable_invoice_files()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  payable_status text;
  actor_row public.employee_users%rowtype;
begin
  if tg_op = 'INSERT' then
    select status into payable_status from public.creator_payables where id = new.payable_id for update;
    if not found or payable_status <> 'draft' then
      raise exception using errcode = '23514', message = 'Invoice set is frozen once the payment request is submitted';
    end if;
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if (new.id, new.payable_id, new.storage_bucket, new.storage_path, new.file_name,
        new.content_type, new.file_size_bytes, new.uploaded_by, new.uploaded_at)
       is distinct from
       (old.id, old.payable_id, old.storage_bucket, old.storage_path, old.file_name,
        old.content_type, old.file_size_bytes, old.uploaded_by, old.uploaded_at)
       or old.deleted_at is not null or new.deleted_at is null or new.deleted_by is null then
      raise exception using errcode = '23514', message = 'Invoice file metadata is immutable; only a draft Founder deletion is allowed';
    end if;
    select status into payable_status from public.creator_payables where id = old.payable_id for update;
    if not found or payable_status <> 'draft' then
      raise exception using errcode = '23514', message = 'Invoice set is frozen once the payment request is submitted';
    end if;
    select * into actor_row from public.employee_users
    where id = new.deleted_by and is_active and upper(coalesce(user_role, '')) = 'ADMIN';
    if not found then raise exception using errcode = '42501', message = 'Only the Founder may delete a draft invoice'; end if;
    return new;
  end if;
  raise exception using errcode = '23514', message = 'Invoice file rows cannot be deleted';
end;
$$;

revoke all on function public.guard_creator_payable_invoice_files() from public, anon, authenticated, service_role;

comment on function public.guard_creator_payable_invoice_files() is
  'Allows invoice attachment and Founder deletion only while a payable is draft; submitted invoice evidence is immutable.';

commit;
