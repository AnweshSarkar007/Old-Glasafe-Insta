# ABC retention-window rollout

This change gives the retention campaign the first 30 hours after an ABC lead is created. Existing assigned ABC tickets remain visible and savable during rollout. New or unassigned tickets are shown only when they are older than 30 hours and have no matching Shopify order during the lead's first 30 hours.

## Before applying

1. Confirm the application version containing the updated `server.js`, `abc-workspace.html`, and SQL files is deployed or ready to deploy.
2. Confirm no live SQL session is currently changing `abc_leads` or `shopify`.
3. Record the count of currently assigned ABC leads for a post-apply comparison.
4. Export or save the current definitions of the ABC listing and save functions if a rollback is required.

## Apply in Supabase SQL Editor

Run the files in this order, each as a complete script:

1. `backend/sql/abc_retention_window.sql`
2. `backend/sql/get_abc_workspace_orders_paginated.sql`
3. `backend/sql/assign_abc_workspace_tickets.sql`
4. `backend/sql/save_abc_workspace_case.sql`

The first script creates the Shopify contact/time indexes. The next two replace the list and assignment behavior. The final script protects saves while allowing already assigned tickets to finish.

## Post-apply checks

- Refresh ABC in an existing agent tab and confirm currently assigned tickets are still present.
- Confirm a lead younger than 30 hours cannot be newly claimed.
- Confirm an eligible lead older than 30 hours can be claimed.
- Confirm a phone-only and an email-only Shopify match are hidden from the unassigned queue.
- Confirm a currently assigned recent ticket can be saved and then disappears after release if it is still ineligible.
- Confirm ABC totals and pagination match the visible rows.
- Run `notify pgrst, 'reload schema';` if the API reports a stale function schema cache.

## Application cache

After the SQL is applied, restart or redeploy the app version that clears ABC cache after Shopify sync. Agents should refresh the ABC page once after rollout.

Do not run live SQL, backfills, or deployment steps until explicitly requested.

## Shopify sync timeout remediation (prepared)

The Shopify order trigger also maintains `abc_retention_matches`. Its original lookup applied `COALESCE`/date parsing and several `OR` comparisons across `abc_leads` for every inserted order. The prepared replacement keeps the same 30-hour email/phone match rules, splits contact lookups into indexable branches, and adds an index for the last-10-digit phone expression. The migration is `backend/sql/optimize_abc_retention_shopify_trigger.sql`.

Applied to GLASAFE OPS on 2026-12-14 through the connected Supabase migration workflow. Postflight confirmed the `idx_abc_leads_phone_last10_created_id` expression index and updated function body. A read-only completeness audit found 9,461 matching leads and zero missing cache entries across current Shopify rows; all 97,310 ABC leads had normalized creation timestamps. The Shopify trigger was updated to skip UPDATEs when creation date and all four contact fields are unchanged, and its live function body was verified. A one-day backfill on 2026-12-14 completed 659 orders and 1,533 rows in nine batches. `updateMasterOrders` processed all 659 orders, reported eight changed orders, and refreshed report facts without failure. No matching trigger timeout entries appeared in queried Postgres logs after the backfill began. This is evidence for a bounded window only, not for a full historical backfill.

After the database change, run the desired bounded Shopify order backfill and inspect the script's final order/row totals plus the `update_master_orders` result. Review Supabase logs for additional `57014` errors in `capture_abc_retention_matches_from_shopify`. If rollback is needed, restore the function definition saved before applying; the added index can remain harmlessly or be dropped in a separately reviewed SQL operation.
