-- Alias records are append-only; service_role may resolve or add mappings only.
begin;

revoke all on public.creator_legacy_document_copy_aliases
  from public, anon, authenticated, service_role;
grant select, insert on public.creator_legacy_document_copy_aliases to service_role;

commit;
