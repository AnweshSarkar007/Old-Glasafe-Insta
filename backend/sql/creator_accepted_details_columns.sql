-- Apply manually in the GLASAFE Supabase SQL editor before using accepted creator details.
-- Adds the two columns confirmed missing from the live influencers table.
alter table public.influencers
  add column if not exists active_domain text,
  add column if not exists active_language text;

comment on column public.influencers.active_domain is
  'Domain associated with the accepted creator partnership.';

comment on column public.influencers.active_language is
  'Content language for the accepted creator partnership.';
