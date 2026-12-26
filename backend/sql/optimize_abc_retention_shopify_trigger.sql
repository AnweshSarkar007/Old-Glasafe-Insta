-- Reduce per-row Shopify upsert work in the ABC retention match trigger.
-- Apply manually to the configured Supabase project, then verify with the
-- postflight queries below. This does not backfill Shopify orders.

create index if not exists idx_abc_leads_phone_last10_created_id
  on public.abc_leads (right(phone_normalized, 10), lead_created_at, id);

create or replace function public.capture_abc_retention_matches_from_shopify()
returns trigger
language plpgsql
set search_path to public, extensions, pg_temp
as $$
declare
  v_email text := nullif(lower(trim(coalesce(new.email, ''))), '');
  v_phone text := nullif(right(regexp_replace(coalesce(new.phone, ''), '[^0-9]', '', 'g'), 10), '');
  v_billing_phone text := nullif(right(regexp_replace(coalesce(new.billing_phone, ''), '[^0-9]', '', 'g'), 10), '');
  v_shipping_phone text := nullif(right(regexp_replace(coalesce(new.shipping_phone, ''), '[^0-9]', '', 'g'), 10), '');
  v_window_start timestamptz;
begin
  if tg_op = 'UPDATE'
     and new.created_at is not distinct from old.created_at
     and new.email is not distinct from old.email
     and new.phone is not distinct from old.phone
     and new.billing_phone is not distinct from old.billing_phone
     and new.shipping_phone is not distinct from old.shipping_phone then
    return new;
  end if;

  if new.created_at is null then
    return new;
  end if;

  v_window_start := new.created_at - interval '30 hours';

  insert into public.abc_retention_matches (abc_lead_id)
  select matches.id
  from (
    select l.id
    from public.abc_leads l
    where v_email is not null
      and l.email_normalized = v_email
      and (
        l.lead_created_at between v_window_start and new.created_at
        or (l.lead_created_at is null
            and public.parse_abc_created_at(l.lead_created_at_raw) between v_window_start and new.created_at)
      )

    union

    select l.id
    from public.abc_leads l
    where v_phone is not null
      and right(l.phone_normalized, 10) = v_phone
      and (
        l.lead_created_at between v_window_start and new.created_at
        or (l.lead_created_at is null
            and public.parse_abc_created_at(l.lead_created_at_raw) between v_window_start and new.created_at)
      )

    union

    select l.id
    from public.abc_leads l
    where v_billing_phone is not null
      and right(l.phone_normalized, 10) = v_billing_phone
      and (
        l.lead_created_at between v_window_start and new.created_at
        or (l.lead_created_at is null
            and public.parse_abc_created_at(l.lead_created_at_raw) between v_window_start and new.created_at)
      )

    union

    select l.id
    from public.abc_leads l
    where v_shipping_phone is not null
      and right(l.phone_normalized, 10) = v_shipping_phone
      and (
        l.lead_created_at between v_window_start and new.created_at
        or (l.lead_created_at is null
            and public.parse_abc_created_at(l.lead_created_at_raw) between v_window_start and new.created_at)
      )
  ) matches
  on conflict (abc_lead_id) do nothing;

  return new;
end;
$$;

-- Read-only postflight: confirm the index and function are present.
select indexname, indexdef
from pg_indexes
where schemaname = 'public'
  and indexname = 'idx_abc_leads_phone_last10_created_id';

select pg_get_functiondef('public.capture_abc_retention_matches_from_shopify()'::regprocedure);
