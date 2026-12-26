-- Apply manually in the GLASAFE Supabase SQL editor before deploying this feature.
-- Records when staff mark a creator work's payment as done; this does not initiate a transfer.
alter table public.influencers
  add column if not exists payment_done_at timestamptz;

comment on column public.influencers.payment_done_at is
  'UTC timestamp when staff marked payment done for this creator work.';
