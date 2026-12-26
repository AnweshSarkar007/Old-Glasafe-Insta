-- Protect the source-to-copy evidence after each SHA-256 verification.
begin;

revoke update, delete, truncate on public.creator_legacy_document_copies from service_role;

create or replace function public.prevent_creator_document_copy_ledger_mutation()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  raise exception using errcode = '23514', message = 'Verified legacy document copy records are immutable';
end;
$$;

drop trigger if exists creator_legacy_document_copies_immutable on public.creator_legacy_document_copies;
create trigger creator_legacy_document_copies_immutable
before update or delete on public.creator_legacy_document_copies
for each row execute function public.prevent_creator_document_copy_ledger_mutation();

revoke all on function public.prevent_creator_document_copy_ledger_mutation() from public, anon, authenticated, service_role;
commit;
