-- Content-addressed objects for normalized Creator uploads. Existing metadata
-- rows and storage objects remain untouched; new uploads can share one object
-- while retaining their separate work/invoice associations.
begin;

create table if not exists public.creator_document_blobs (
  content_sha256 text primary key check (content_sha256 ~ '^[0-9a-f]{64}$'),
  file_size_bytes bigint not null check (file_size_bytes between 1 and 20971520),
  storage_bucket text not null check (storage_bucket = 'creator-private-documents'),
  storage_path text not null unique,
  created_at timestamptz not null default now(),
  check (storage_path = 'content-addressed/' || substr(content_sha256, 1, 2) || '/' || content_sha256)
);

-- Existing association rows remain immutable. Exact-byte duplicates are
-- redirected at read time through this append-only path map; source objects
-- and per-work/per-invoice metadata rows are retained for audit and rollback.
create table if not exists public.creator_document_path_aliases (
  source_bucket text not null,
  source_path text not null,
  canonical_bucket text not null check (canonical_bucket = 'creator-private-documents'),
  canonical_path text not null,
  content_sha256 text not null,
  file_size_bytes bigint not null check (file_size_bytes between 1 and 20971520),
  created_at timestamptz not null default now(),
  primary key (source_bucket, source_path),
  check ((source_bucket, source_path) <> (canonical_bucket, canonical_path)),
  foreign key (content_sha256) references public.creator_document_blobs(content_sha256) on delete restrict
);

alter table public.creator_document_blobs enable row level security;
revoke all on public.creator_document_blobs from public, anon, authenticated, service_role;
grant select, insert on public.creator_document_blobs to service_role;
alter table public.creator_document_path_aliases enable row level security;
revoke all on public.creator_document_path_aliases from public, anon, authenticated, service_role;
grant select, insert on public.creator_document_path_aliases to service_role;

create or replace function public.prevent_creator_document_blob_mutation()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  raise exception using errcode = '23514', message = 'Creator content-addressed blob registry is append-only';
end $$;
drop trigger if exists creator_document_blobs_immutable on public.creator_document_blobs;
create trigger creator_document_blobs_immutable
before update or delete on public.creator_document_blobs
for each row execute function public.prevent_creator_document_blob_mutation();
revoke all on function public.prevent_creator_document_blob_mutation() from public, anon, authenticated, service_role;

create or replace function public.register_creator_document_blob(
  p_content_sha256 text,
  p_file_size_bytes bigint,
  p_storage_bucket text,
  p_storage_path text
) returns public.creator_document_blobs
language plpgsql security invoker set search_path = '' as $$
declare saved public.creator_document_blobs%rowtype;
begin
  if p_content_sha256 !~ '^[0-9a-f]{64}$'
     or p_file_size_bytes not between 1 and 20971520
     or p_storage_bucket <> 'creator-private-documents'
     or p_storage_path <> 'content-addressed/' || substr(p_content_sha256, 1, 2) || '/' || p_content_sha256 then
    raise exception using errcode = '22023', message = 'Invalid content-addressed Creator document';
  end if;
  insert into public.creator_document_blobs(content_sha256, file_size_bytes, storage_bucket, storage_path)
    values (p_content_sha256, p_file_size_bytes, p_storage_bucket, p_storage_path)
    on conflict (content_sha256) do nothing;
  select * into saved from public.creator_document_blobs where content_sha256 = p_content_sha256;
  if saved.file_size_bytes <> p_file_size_bytes
     or saved.storage_bucket <> p_storage_bucket or saved.storage_path <> p_storage_path then
    raise exception using errcode = '23514', message = 'Creator document hash is already registered with different metadata';
  end if;
  return saved;
end $$;
revoke all on function public.register_creator_document_blob(text, bigint, text, text) from public, anon, authenticated;
grant execute on function public.register_creator_document_blob(text, bigint, text, text) to service_role;

create or replace function public.guard_creator_document_path_alias()
returns trigger language plpgsql security definer set search_path = '' as $$
declare blob public.creator_document_blobs%rowtype;
begin
  select * into blob from public.creator_document_blobs where content_sha256 = new.content_sha256;
  if not found or blob.file_size_bytes <> new.file_size_bytes
     or blob.storage_bucket <> new.canonical_bucket or blob.storage_path <> new.canonical_path then
    raise exception using errcode = '23514', message = 'Creator document alias must target a registered blob with matching hash and size';
  end if;
  return new;
end $$;
drop trigger if exists creator_document_path_aliases_guard on public.creator_document_path_aliases;
create trigger creator_document_path_aliases_guard before insert on public.creator_document_path_aliases
for each row execute function public.guard_creator_document_path_alias();
create or replace function public.prevent_creator_document_path_alias_mutation()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  raise exception using errcode = '23514', message = 'Creator document path aliases are append-only';
end $$;
drop trigger if exists creator_document_path_aliases_immutable on public.creator_document_path_aliases;
create trigger creator_document_path_aliases_immutable before update or delete on public.creator_document_path_aliases
for each row execute function public.prevent_creator_document_path_alias_mutation();
revoke all on function public.guard_creator_document_path_alias() from public, anon, authenticated, service_role;
revoke all on function public.prevent_creator_document_path_alias_mutation() from public, anon, authenticated, service_role;

-- Association rows stay distinct by id/owner even when they share one object.
-- Remove the old path uniqueness constraints, which would discard distinct
-- invoice/document associations that happen to contain identical bytes.
-- Rollback note: do not restore global bucket/path uniqueness while canonical
-- blobs are shared across owners. Use corrective/roll-forward migration, or
-- first restore owner-specific physical paths and verify every association.
alter table public.creator_payable_invoice_files
  drop constraint if exists creator_payable_invoice_files_storage_bucket_storage_path_key;
alter table public.creator_rights_purchase_invoice_files
  drop constraint if exists creator_rights_purchase_invoice_files_storage_bucket_storage_path_key;

do $$
begin
  if exists (
    select 1 from public.creator_payable_invoice_files
    where deleted_at is null
    group by payable_id, storage_bucket, storage_path having count(*) > 1
  ) or exists (
    select 1 from public.creator_rights_purchase_invoice_files
    where deleted_at is null
    group by rights_purchase_id, storage_bucket, storage_path having count(*) > 1
  ) then
    raise exception 'Cannot enable Creator invoice dedup: an active payable or rights purchase already contains duplicate path associations';
  end if;
end $$;

create unique index if not exists creator_payable_invoice_files_owner_path_uidx
  on public.creator_payable_invoice_files(payable_id, storage_bucket, storage_path)
  where deleted_at is null;
create unique index if not exists creator_rights_purchase_invoice_files_owner_path_uidx
  on public.creator_rights_purchase_invoice_files(rights_purchase_id, storage_bucket, storage_path)
  where deleted_at is null;

commit;
