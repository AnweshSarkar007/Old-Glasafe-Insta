-- Recover known 550 ml bottle SKUs from Shopify variant titles when SKU is blank.
-- Raw Shopify line_items and raw_data stay unchanged; only the parsed line-item
-- string consumed by reporting is normalized. Safe to re-run.

with candidates as (
  select distinct on (s.id)
    s.id,
    case
      when coalesce(li.item->>'name', li.item->>'title', '') ilike '%(Soothing Slate)%' then 'GLS-CG-201'
      when coalesce(li.item->>'name', li.item->>'title', '') ilike '%(Tranquil Teal)%' then 'GLS-CG-202'
      when coalesce(li.item->>'name', li.item->>'title', '') ilike '%(Mellow Mist)%' then 'GLS-CG-203'
    end as inferred_sku
  from public.shopify s
  cross join lateral jsonb_array_elements(coalesce(s.line_items, '[]'::jsonb)) as li(item)
  where s.id like '%' || (li.item->>'id')
    and nullif(trim(coalesce(li.item->>'sku', '')), '') is null
    and coalesce(li.item->>'name', li.item->>'title', '') ilike any (array[
      '%(Soothing Slate)%', '%(Tranquil Teal)%', '%(Mellow Mist)%'
    ])
    and replace(trim(coalesce(s.lineitem_sku_details, '')), chr(215), 'x') ~* '^NO SKU\s*x\s*[0-9]+(\.[0-9]+)?$'
  order by s.id
)
update public.shopify s
set lineitem_sku_details = regexp_replace(s.lineitem_sku_details, '^\s*NO SKU', candidates.inferred_sku, 'i')
from candidates
where s.id = candidates.id;
