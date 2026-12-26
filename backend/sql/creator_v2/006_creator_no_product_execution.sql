-- Explicit no-product creator work execution flag.
-- Prepared migration only; apply after creator_v2/005_creator_partial_payments.sql.
begin;

alter table public.influencers
  add column if not exists execution_no_product boolean not null default false;

commit;
