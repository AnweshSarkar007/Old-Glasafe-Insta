# Product mapping categories

`public.product_map_items` maps Shopify order SKUs to reportable product components. Its `category` field is the canonical category consumed by Founder Products; `component_name` retains the size and color variant used for SKU-level reporting.

## Bottle category invariant

All glass water bottle sizes belong to category `bottles`. Component names include both size and color so 550 ml and 750 ml sales remain distinguishable in SKU-level reporting:

| Component SKU | Component name | Category |
| --- | --- | --- |
| `GLS-CG-001` | `glass_bottles_750_grey` | `bottles` |
| `GLS-CG-002` | `glass_bottles_750_blue` | `bottles` |
| `GLS-CG-003` | `glass_bottles_750_green` | `bottles` |
| `GLS-CG-201` | `glass_bottles_550_grey` | `bottles` |
| `GLS-CG-202` | `glass_bottles_550_blue` | `bottles` |
| `GLS-CG-203` | `glass_bottles_550_green` | `bottles` |

A live check constraint, `product_map_items_no_legacy_glass_bottles_category`, prevents the old category value `glass_bottles` from being entered again. `product_map_bottle_component_name_chk` enforces the size-and-color name for these six component SKUs. Founder Products also normalizes a legacy `glass_bottles` value to `bottles` as a read-side compatibility guard. That guard protects reporting if old values appear in another source or cached result.

## Updates and verification

Product-map category and component-name changes are database changes; changing a report query alone does not correct the source mapping. The category normalization and constraint are recorded in [product_map_bottle_category_invariant.sql](../backend/sql/product_map_bottle_category_invariant.sql). The size/color naming correction, constraint, and cached-label synchronization are recorded in [product_map_bottle_component_names.sql](../backend/sql/product_map_bottle_component_names.sql). Both are idempotent and validate the canonical source mapping.

The 550 ml color SKUs are `GLS-CG-201` (Soothing Slate), `GLS-CG-202` (Tranquil Teal), and `GLS-CG-203` (Mellow Mist). If Shopify omits a variant SKU, order sync infers these codes from the parenthesized color in the line-item name; existing rows can be normalized with [backfill_shopify_blank_550ml_bottle_skus.sql](../backend/sql/backfill_shopify_blank_550ml_bottle_skus.sql). Raw Shopify `line_items` and `raw_data` remain unchanged. Founder Products keeps its title fallback for historical rows that have no matching line-item JSON.

Three Shopify two-bottle bundles map to component bottle rows: `GLS-CG-202-203` is one blue plus one green; `GLS-CG-201-203` is one grey plus one green; `GLS-CG-201*2` is two grey bottles. Founder Products multiplies the ordered set quantity by each component quantity, so one `GLS-CG-201*2` set contributes two grey units. These mappings are in [map_550ml_bottle_bundle_skus.sql](../backend/sql/map_550ml_bottle_bundle_skus.sql); refresh cached completed months after applying.

The Founder Products monthly cache stores SKU names, quantities, and category totals. After a category-only correction, confirm cached months contain a single `bottles` category row. After a component-name correction, synchronize saved `skuSales` labels; quantities and category totals should remain unchanged. Never change component SKU codes or map quantities as part of a naming correction.
