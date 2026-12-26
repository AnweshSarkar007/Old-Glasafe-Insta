-- Alias verified duplicate source references to one deterministic canonical copy.
-- The original immutable copy ledger and all source objects remain untouched.
begin;

create table if not exists public.creator_legacy_document_copy_aliases (
  source_bucket text not null,
  source_path text not null,
  canonical_source_bucket text not null,
  canonical_source_path text not null,
  content_sha256 text not null check (content_sha256 ~ '^[0-9a-f]{64}$'),
  file_size_bytes bigint not null check (file_size_bytes between 1 and 20971520),
  created_at timestamptz not null default now(),
  primary key (source_bucket, source_path),
  check ((source_bucket, source_path) <> (canonical_source_bucket, canonical_source_path)),
  foreign key (canonical_source_bucket, canonical_source_path)
    references public.creator_legacy_document_copies(source_bucket, source_path) on delete restrict
);

-- Alias only rows whose verified bytes and size are equal. Lexical order chooses
-- a stable canonical source; no filenames or creator/work names participate.
with ranked as (
  select source_bucket, source_path, content_sha256, file_size_bytes,
    first_value(source_bucket) over (partition by content_sha256, file_size_bytes order by source_bucket, source_path) canonical_bucket,
    first_value(source_path) over (partition by content_sha256, file_size_bytes order by source_bucket, source_path) canonical_path,
    row_number() over (partition by content_sha256, file_size_bytes order by source_bucket, source_path) ordinal
  from public.creator_legacy_document_copies
  where verified_at is not null
)
insert into public.creator_legacy_document_copy_aliases
  (source_bucket, source_path, canonical_source_bucket, canonical_source_path, content_sha256, file_size_bytes)
select source_bucket, source_path, canonical_bucket, canonical_path, content_sha256, file_size_bytes
from ranked where ordinal > 1
on conflict (source_bucket, source_path) do nothing;

create or replace function public.prevent_creator_legacy_document_copy_alias_mutation()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  raise exception using errcode = '23514', message = 'Creator document-copy aliases are append-only';
end $$;
create or replace function public.guard_creator_legacy_document_copy_alias_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
declare canonical public.creator_legacy_document_copies%rowtype;
        source public.creator_legacy_document_copies%rowtype;
begin
  select * into canonical from public.creator_legacy_document_copies
   where source_bucket = new.canonical_source_bucket and source_path = new.canonical_source_path;
  if not found or canonical.verified_at is null or canonical.content_sha256 <> new.content_sha256
     or canonical.file_size_bytes <> new.file_size_bytes then
    raise exception using errcode = '23514', message = 'Document alias must point to a verified copy with matching hash and size';
  end if;
  select * into source from public.creator_legacy_document_copies
   where source_bucket = new.source_bucket and source_path = new.source_path;
  if found and (source.verified_at is null or source.content_sha256 <> new.content_sha256
     or source.file_size_bytes <> new.file_size_bytes) then
    raise exception using errcode = '23514', message = 'Document alias conflicts with its verified source ledger row';
  end if;
  return new;
end $$;
drop trigger if exists creator_legacy_document_copy_aliases_immutable
  on public.creator_legacy_document_copy_aliases;
create trigger creator_legacy_document_copy_aliases_immutable
before update or delete on public.creator_legacy_document_copy_aliases
for each row execute function public.prevent_creator_legacy_document_copy_alias_mutation();
drop trigger if exists creator_legacy_document_copy_aliases_guard_insert
  on public.creator_legacy_document_copy_aliases;
create trigger creator_legacy_document_copy_aliases_guard_insert
before insert on public.creator_legacy_document_copy_aliases
for each row execute function public.guard_creator_legacy_document_copy_alias_insert();

alter table public.creator_legacy_document_copy_aliases enable row level security;
revoke all on public.creator_legacy_document_copy_aliases from public, anon, authenticated;
grant select, insert on public.creator_legacy_document_copy_aliases to service_role;
revoke all on function public.prevent_creator_legacy_document_copy_alias_mutation() from public, anon, authenticated, service_role;
revoke all on function public.guard_creator_legacy_document_copy_alias_insert() from public, anon, authenticated, service_role;

commit;
