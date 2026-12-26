-- Creator Spend uses paid creator/work quotation plus paid AD Rights.
-- Product and delivery costs remain separate totals.
begin;

create or replace function public.get_influencer_metrics()
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  with latest_legacy_payment as (
    select distinct on (source_influencer_id) *
    from public.creator_legacy_payment_history
    order by source_influencer_id, source_version desc
  ),
  legacy_source as (
    select source_id, source_row
    from public.creator_legacy_latest_source_snapshot
    where source_table = 'influencers' and event_kind <> 'deleted'
  ),
  legacy_current as (
    select l.*, s.source_row
    from latest_legacy_payment l
    join legacy_source s on s.source_id = l.source_influencer_id
  ),
  modern_invoiced as (
    select coalesce(sum(p.creator_amount + p.ad_rights_amount), 0)::numeric(14,2) as amount,
           coalesce(sum(p.ad_rights_amount), 0)::numeric(14,2) as rights_amount
    from public.creator_payables p
    where p.status in ('pending', 'approved', 'paid')
      and exists (select 1 from public.creator_payable_invoice_files f
        where f.payable_id = p.id and f.deleted_at is null)
  ),
  legacy_invoiced_video as (
    select coalesce(sum(coalesce(l.video_total,
      case when coalesce(l.ad_rights_total, 0) = 0 then coalesce(l.accepted_quotation_price, l.negotiated_rate, l.quotation) end)), 0)::numeric(14,2) as amount
    from legacy_current l
    where l.invoice_storage_path is not null
      and not exists (select 1 from public.creator_payables p where p.creator_work_id = l.creator_work_id)
  ),
  legacy_invoiced_rights as (
    select coalesce(sum(case
      when nullif(btrim(invoice.value->>'invoice_path'), '') is not null
        and coalesce(invoice.value->>'rate', '') ~ '^[0-9]+([.][0-9]{1,2})?$'
        and coalesce(invoice.value->>'months', '') ~ '^[1-9][0-9]*$'
        then (invoice.value->>'rate')::numeric * (invoice.value->>'months')::numeric
      else 0 end), 0)::numeric(14,2) as amount
    from legacy_current l
    cross join lateral pg_catalog.jsonb_array_elements(case
      when pg_catalog.jsonb_typeof(l.source_row->'payment_ad_rights_invoices') = 'array'
        then l.source_row->'payment_ad_rights_invoices' else '[]'::jsonb end) invoice(value)
    where not exists (select 1 from public.creator_payables p where p.creator_work_id = l.creator_work_id)
  ),
  modern_paid as (
    select coalesce(sum(p.creator_amount + p.ad_rights_amount), 0)::numeric(14,2) as amount,
           coalesce(sum(p.ad_rights_amount), 0)::numeric(14,2) as rights_amount
    from public.creator_payables p where p.status = 'paid'
  ),
  legacy_paid_video as (
    select coalesce(sum(coalesce(l.video_total,
      case when coalesce(l.ad_rights_total, 0) = 0 then coalesce(l.accepted_quotation_price, l.negotiated_rate, l.quotation) end)), 0)::numeric(14,2) as amount
    from legacy_current l
    where l.payment_done_at is not null
      and not exists (select 1 from public.creator_payables p where p.creator_work_id = l.creator_work_id)
  ),
  legacy_paid_rights as (
    select coalesce(sum(case
      when line.value ~ '^[0-9]+([.][0-9]{1,2})?[*][1-9][0-9]*=[0-9]+([.][0-9]{1,2})?$'
        and split_part(line.value, '=', 2)::numeric =
          split_part(split_part(line.value, '=', 1), '*', 1)::numeric *
          split_part(split_part(line.value, '=', 1), '*', 2)::numeric
        then split_part(line.value, '=', 2)::numeric
      else 0 end), 0)::numeric(14,2) as amount
    from legacy_current l
    cross join lateral pg_catalog.regexp_split_to_table(coalesce(l.source_row->>'payment_ad_rights', ''), ';') line(value)
    where l.payment_done_at is not null
      and not exists (select 1 from public.creator_payables p where p.creator_work_id = l.creator_work_id)
  ),
  legacy_costs as (
    select coalesce(sum(case when coalesce(l.execution_costs->>'execution_product_cost', '') ~ '^[0-9]+([.][0-9]{1,2})?$'
      then (l.execution_costs->>'execution_product_cost')::numeric else 0 end), 0)::numeric(14,2) as product_amount,
      coalesce(sum(case when coalesce(l.execution_costs->>'execution_delivery_cost', '') ~ '^[0-9]+([.][0-9]{1,2})?$'
      then (l.execution_costs->>'execution_delivery_cost')::numeric else 0 end), 0)::numeric(14,2) as delivery_amount
    from legacy_current l
    where not exists (select 1 from public.creator_work_executions e where e.creator_work_id = l.creator_work_id)
  ),
  modern_product_cost as (
    select coalesce(sum(case
      when coalesce(product.value->>'quantity', '') ~ '^[1-9][0-9]*$'
        and coalesce(product.value->>'unit_price', '') ~ '^[0-9]+([.][0-9]{1,2})?$'
        then (product.value->>'quantity')::numeric * (product.value->>'unit_price')::numeric
      else 0 end), 0)::numeric(14,2) as amount
    from public.creator_work_executions e
    cross join lateral pg_catalog.jsonb_array_elements(case
      when pg_catalog.jsonb_typeof(e.products) = 'array' then e.products else '[]'::jsonb end) product(value)
  )
  select pg_catalog.jsonb_build_object(
    'total_creators', (select count(*)::text from public.creator_profiles where merged_into_creator_profile_id is null),
    'total_invoiced_creator_amount', (select (mi.amount + lv.amount + lr.amount)::text from modern_invoiced mi cross join legacy_invoiced_video lv cross join legacy_invoiced_rights lr),
    'total_paid_creator_amount', (select (mp.amount + lpv.amount + lpr.amount)::text from modern_paid mp cross join legacy_paid_video lpv cross join legacy_paid_rights lpr),
    'total_invoiced_ad_rights_amount', (select (mi.rights_amount + lr.amount)::text from modern_invoiced mi cross join legacy_invoiced_rights lr),
    'total_paid_ad_rights_amount', (select (mp.rights_amount + lpr.amount)::text from modern_paid mp cross join legacy_paid_rights lpr),
    'total_product_cost', (select (product_amount + modern_product_cost.amount)::text from legacy_costs cross join modern_product_cost),
    'total_delivery_cost', (select delivery_amount::text from legacy_costs),
    'ads_running_currently', (select case when count(*) = count(ads_running_currently)
      then coalesce(sum(ads_running_currently), 0)::text else null end
      from public.creator_profiles where merged_into_creator_profile_id is null)
  );
$$;

revoke all on function public.get_influencer_metrics() from public, anon, authenticated;
grant execute on function public.get_influencer_metrics() to service_role;

commit;

