-- Record byte-verified copies of exact referenced legacy Creator documents.
-- Source objects and their existing references remain intact until cutover.
begin;

create table if not exists public.creator_legacy_document_copies (
  source_bucket text not null,
  source_path text not null,
  target_bucket text not null check (target_bucket = 'creator-private-documents'),
  target_path text not null,
  content_type text not null,
  file_size_bytes bigint not null check (file_size_bytes between 1 and 20971520),
  content_sha256 text not null check (content_sha256 ~ '^[0-9a-f]{64}$'),
  actor_attribution text not null default 'unknown_legacy'
    check (actor_attribution = 'unknown_legacy'),
  copied_at timestamptz not null default now(),
  verified_at timestamptz not null,
  primary key (source_bucket, source_path),
  unique (target_bucket, target_path)
);

alter table public.creator_legacy_document_copies enable row level security;
revoke all on public.creator_legacy_document_copies from public, anon, authenticated, service_role;
grant select, insert, update on public.creator_legacy_document_copies to service_role;

comment on table public.creator_legacy_document_copies is
  'Byte-verified copies of explicitly referenced legacy Creator objects. Keeps source and target paths plus SHA-256 without foreign keys to legacy tables.';

commit;
