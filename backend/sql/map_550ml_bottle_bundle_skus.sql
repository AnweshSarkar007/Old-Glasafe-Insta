-- Map three Shopify 550 ml bottle bundle SKUs to their component bottles.
-- Component names, categories, and prices are copied from the existing
-- single-bottle mappings. Safe to re-run.

begin;

do $$
declare
  v_missing_components integer;
  v_conflicts integer;
begin
  with incoming(sku_code, component_sku_code, quantity) as (
    values
      ('GLS-CG-202-203', 'GLS-CG-202', 1),
      ('GLS-CG-202-203', 'GLS-CG-203', 1),
      ('GLS-CG-201-203', 'GLS-CG-201', 1),
      ('GLS-CG-201-203', 'GLS-CG-203', 1),
      ('GLS-CG-201*2', 'GLS-CG-201', 2)
  )
  select count(*) into v_missing_components
  from incoming i
  where not exists (
    select 1
    from public.product_map_items c
    where c.sku_code = i.component_sku_code
      and c.component_sku_code = i.component_sku_code
  );

  if v_missing_components > 0 then
    raise exception 'Cannot map bottle bundles: % component SKU mappings are missing', v_missing_components;
  end if;

  with incoming(sku_code, component_sku_code, quantity) as (
    values
      ('GLS-CG-202-203', 'GLS-CG-202', 1),
      ('GLS-CG-202-203', 'GLS-CG-203', 1),
      ('GLS-CG-201-203', 'GLS-CG-201', 1),
      ('GLS-CG-201-203', 'GLS-CG-203', 1),
      ('GLS-CG-201*2', 'GLS-CG-201', 2)
  ),
  expected as (
    select i.sku_code, i.component_sku_code, c.component_name,
           i.quantity, c.category, c.db_price
    from incoming i
    join public.product_map_items c
      on c.sku_code = i.component_sku_code
     and c.component_sku_code = i.component_sku_code
  )
  select count(*) into v_conflicts
  from expected e
  join public.product_map_items m
    on m.sku_code = e.sku_code
   and m.component_sku_code = e.component_sku_code
  where m.component_name is distinct from e.component_name
     or m.quantity is distinct from e.quantity
     or m.category is distinct from e.category
     or m.db_price is distinct from e.db_price;

  if v_conflicts > 0 then
    raise exception 'Found % conflicting bottle bundle mapping rows', v_conflicts;
  end if;
end;
$$;

with incoming(sku_code, component_sku_code, quantity) as (
  values
    ('GLS-CG-202-203', 'GLS-CG-202', 1),
    ('GLS-CG-202-203', 'GLS-CG-203', 1),
    ('GLS-CG-201-203', 'GLS-CG-201', 1),
    ('GLS-CG-201-203', 'GLS-CG-203', 1),
    ('GLS-CG-201*2', 'GLS-CG-201', 2)
),
expected as (
  select i.sku_code, i.component_sku_code, c.component_name,
         i.quantity, c.category, c.db_price
  from incoming i
  join public.product_map_items c
    on c.sku_code = i.component_sku_code
   and c.component_sku_code = i.component_sku_code
)
insert into public.product_map_items
  (sku_code, component_sku_code, component_name, quantity, category, db_price)
select e.sku_code, e.component_sku_code, e.component_name,
       e.quantity, e.category, e.db_price
from expected e
where not exists (
  select 1
  from public.product_map_items m
  where m.sku_code = e.sku_code
    and m.component_sku_code = e.component_sku_code
);

do $$
declare
  v_invalid integer;
begin
  with expected(sku_code, component_sku_code, component_name, quantity, category) as (
    values
      ('GLS-CG-202-203', 'GLS-CG-202', 'glass_bottles_550_blue', 1, 'bottles'),
      ('GLS-CG-202-203', 'GLS-CG-203', 'glass_bottles_550_green', 1, 'bottles'),
      ('GLS-CG-201-203', 'GLS-CG-201', 'glass_bottles_550_grey', 1, 'bottles'),
      ('GLS-CG-201-203', 'GLS-CG-203', 'glass_bottles_550_green', 1, 'bottles'),
      ('GLS-CG-201*2', 'GLS-CG-201', 'glass_bottles_550_grey', 2, 'bottles')
  )
  select count(*) into v_invalid
  from (
    select e.sku_code, e.component_sku_code
    from expected e
    left join public.product_map_items m
      on m.sku_code = e.sku_code
     and m.component_sku_code = e.component_sku_code
    group by e.sku_code, e.component_sku_code, e.component_name, e.quantity, e.category
    having count(m.sku_code) <> 1
        or count(*) filter (
          where m.component_name = e.component_name
            and m.quantity = e.quantity
            and m.category = e.category
        ) <> 1
  ) invalid_rows;

  if coalesce(v_invalid, 0) > 0 then
    raise exception 'Bottle bundle mapping postflight failed for % mapping rows', v_invalid;
  end if;
end;
$$;

commit;
