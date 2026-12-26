-- Dedicated private storage bucket for new Creator work documents.
-- This bucket-only migration is independent of Creator table migrations 001-014.
begin;

insert into storage.buckets (
  id, name, public, file_size_limit, allowed_mime_types
) values (
  'creator-private-documents',
  'creator-private-documents',
  false,
  20971520,
  array[
    'image/jpeg',
    'image/png',
    'image/gif',
    'image/webp',
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]::text[]
)
on conflict (id) do update set
  name = excluded.name,
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

commit;
