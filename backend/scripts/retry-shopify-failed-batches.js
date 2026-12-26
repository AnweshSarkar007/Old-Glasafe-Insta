const path = require("path");
require("dotenv").config({
  path: require("fs").existsSync(path.join(__dirname, "..", ".env"))
    ? path.join(__dirname, "..", ".env")
    : path.join(__dirname, "..", "..", ".env")
});

const { createClient } = require("@supabase/supabase-js");
const { updateMasterOrders } = require("../services/updateMasterOrders");

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const MAX_RECORDS = 20;

async function retryFailedShopifyBatches() {
  const expiryCleanup = await supabase
    .from("shopify_sync_failed_batches")
    .update({
      rows: [],
      status: "expired",
      last_attempt_error: "Payload cleared after 30-day retention period."
    })
    .lte("expires_at", new Date().toISOString())
    .neq("status", "expired");

  if (expiryCleanup.error) throw new Error(`Could not clear expired Shopify retry payloads: ${expiryCleanup.error.message}`);

  const staleAttemptBefore = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
  const { error: reclaimError } = await supabase
    .from("shopify_sync_failed_batches")
    .update({ status: "pending", last_attempt_error: "Recovered stale retry claim after process interruption." })
    .eq("status", "retrying")
    .lt("last_attempt_at", staleAttemptBefore);

  if (reclaimError) throw new Error(`Could not reclaim stale Shopify retry records: ${reclaimError.message}`);

  const { data: batches, error } = await supabase
    .from("shopify_sync_failed_batches")
    .select("id, rows, attempts")
    .eq("status", "pending")
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: true })
    .limit(MAX_RECORDS);

  if (error) throw new Error(`Could not load failed Shopify batches: ${error.message}`);

  let resolved = 0;
  let failed = 0;
  for (const batch of batches || []) {
    if (!Array.isArray(batch.rows) || batch.rows.length === 0) {
      failed += 1;
      await supabase
        .from("shopify_sync_failed_batches")
        .update({ rows: [], status: "expired", last_attempt_error: "Stored retry payload is empty or invalid." })
        .eq("id", batch.id)
        .eq("status", "pending");
      console.error(`Failed Shopify batch ${batch.id} has no valid row payload.`);
      continue;
    }
    const attemptAt = new Date().toISOString();
    const claim = await supabase
      .from("shopify_sync_failed_batches")
      .update({ status: "retrying", attempts: batch.attempts + 1, last_attempt_at: attemptAt })
      .eq("id", batch.id)
      .eq("status", "pending")
      .select("id")
      .maybeSingle();

    if (claim.error || !claim.data) {
      failed += 1;
      continue;
    }

    const upsert = await supabase
      .from("shopify")
      .upsert(batch.rows, { onConflict: "id" });

    if (upsert.error) {
      failed += 1;
      await supabase
        .from("shopify_sync_failed_batches")
        .update({
          status: "pending",
          last_attempt_error: `Retry upsert failed. Error code ${upsert.error.code || "unknown"}.`
        })
        .eq("id", batch.id)
        .eq("status", "retrying");
      console.error(`Failed Shopify batch ${batch.id} remains pending. Error code ${upsert.error.code || "unknown"}.`);
      continue;
    }

    const orderIds = [...new Set(batch.rows.map(row => row.order_id_clean).filter(Boolean))];
    if (orderIds.length > 0) {
      try {
        const downstream = await updateMasterOrders(orderIds);
        if (downstream.refreshFailed) throw new Error("Report facts refresh failed");
      } catch (downstreamError) {
        failed += 1;
        await supabase
          .from("shopify_sync_failed_batches")
          .update({
            status: "pending",
            last_attempt_error: "Downstream order refresh failed during retry."
          })
          .eq("id", batch.id)
          .eq("status", "retrying");
        console.error(`Shopify batch ${batch.id} was upserted, but downstream processing failed. It remains pending.`);
        continue;
      }
    }

    const markResolved = await supabase
      .from("shopify_sync_failed_batches")
      .update({ status: "resolved", resolved_at: new Date().toISOString(), last_attempt_error: null })
      .eq("id", batch.id)
      .eq("status", "retrying");

    if (markResolved.error) {
      failed += 1;
      console.error(`Shopify batch ${batch.id} was replayed but its record could not be resolved.`);
      continue;
    }

    resolved += 1;
    console.log(`Recovered Shopify batch ${batch.id} (${batch.rows.length} rows).`);
  }

  console.log(`Shopify failed-batch retry finished. Resolved: ${resolved}. Failed: ${failed}.`);
  if (failed > 0) process.exitCode = 1;
}

retryFailedShopifyBatches().catch(error => {
  console.error("Failed Shopify batch recovery stopped:", error.message || error);
  process.exitCode = 1;
});
