const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const migrationPath = path.join(__dirname, "../sql/creator_v2/039_creator_legacy_price_decision_sync.sql");
const responsePath = path.join(__dirname, "../sql/creator_v2/004_creator_commercial_records.sql");
const syncPath = path.join(__dirname, "../sql/creator_v2/040_creator_legacy_work_status_sync.sql");
const reasonSyncPath = path.join(__dirname, "../sql/creator_v2/041_creator_rejection_reason_sync.sql");
const wrapperPath = path.join(__dirname, "../sql/creator_v2/030_creator_legacy_counter_acceptance.sql");
const cutoverPath = path.join(__dirname, "../sql/creator_v2/055_creator_legacy_approval_normalized_writes.sql");
const corePath = path.join(__dirname, "../services/influencerCore.js");
const migration = fs.readFileSync(migrationPath, "utf8");
const responseSql = fs.readFileSync(responsePath, "utf8");
const syncSql = fs.readFileSync(syncPath, "utf8");
const reasonSyncSql = fs.readFileSync(reasonSyncPath, "utf8");
const wrapperSql = fs.readFileSync(wrapperPath, "utf8");
const cutoverSql = fs.readFileSync(cutoverPath, "utf8");
const coreSource = fs.readFileSync(corePath, "utf8");

test("legacy Founder price decisions retain bundled totals and synchronize linked work state", () => {
  assert.match(migration, /founder_decision_type = 'founder_offer'[\s\S]*?founder_offer_price = p_counter_content_amount \+ coalesce\(p_counter_ad_rights_amount, 0\)/);
  assert.match(migration, /offer_mode := case when p_counter_ad_rights_amount is null then 'PACKAGE' else 'ITEMIZED' end/);
  assert.match(migration, /negotiated_rate = p_counter_content_amount \+ coalesce\(p_counter_ad_rights_amount, 0\)/);
  assert.match(migration, /negotiation_started = true, accepted_offer_id = null/);
  assert.match(responseSql, /and total_amount = work_row\.founder_offer_price/);
  assert.match(wrapperSql, /decision_result := public\.decide_creator_approval_request_legacy\(/);

  assert.doesNotMatch(migration, /update public\.creator_works set[\s\S]*?founder_decision = 'rejected'/);
  assert.match(syncSql, /when new\.quotation_status = 'declined' then 'rejected'/);
  assert.match(syncSql, /when new\.payment_done_at is not null then 'payment_complete'/);
  assert.match(syncSql, /when coalesce\(new\.payment_invoice_path, ''\) <> '' then 'payment_pending'/);
  assert.match(syncSql, /team_response_status = case when new\.quotation_status = 'declined' then null/);
  assert.match(syncSql, /accepted_offer_id = case when new\.quotation_status = 'declined' then null/);
  assert.match(syncSql, /negotiation_started = case when new\.quotation_status = 'declined' then true/);
  assert.match(reasonSyncSql, /founder_rejection_reason = case when new\.quotation_status = 'declined' then nullif\(btrim\(new\.rejection_reason\), ''\) else w\.founder_rejection_reason end/);
  assert.match(migration, /perform pg_catalog\.set_config\('app\.creator_actor_id', p_actor_id::text, true\)/);
  assert.match(migration, /revoke all on function public\.decide_creator_approval_request_legacy\([\s\S]*?from public, anon, authenticated, service_role/);
});

test("Founder decisions lock and resolve only the selected pending request", () => {
  const decide = migration.match(/create or replace function public\.decide_creator_approval_request_legacy\([\s\S]*?\n\$\$;/i)?.[0];
  assert.ok(decide, "legacy decision implementation is present");
  assert.match(decide, /from public\.creator_approval_requests\s+where id = p_request_id for update/i);
  assert.match(decide, /if request_row\.status <> 'pending'[\s\S]*?Approval request has already been decided/);
  assert.match(decide, /update public\.creator_approval_requests\s+set status = p_action[\s\S]*?revision = revision \+ 1[\s\S]*?where id = p_request_id and status = 'pending'[\s\S]*?returning \* into request_row/i);

  const responseConstraints = fs.readFileSync(responsePath, "utf8");
  assert.match(responseConstraints, /create unique index if not exists creator_approval_requests_legacy_uidx\s+on public\.creator_approval_requests \(source_kind, source_record_id\)/i);
  assert.match(responseConstraints, /create unique index if not exists creator_approval_requests_one_pending_target_uidx\s+on public\.creator_approval_requests \(creator_work_id, request_kind, target_kind, coalesce\(target_id::text, source_record_id, ''\)\)\s+where status = 'pending'/i);
});

test("legacy approval targets the exact linked work and AD Rights entry", () => {
  const decide = migration.match(/create or replace function public\.decide_creator_approval_request_legacy\([\s\S]*?\n\$\$;/i)?.[0];
  assert.ok(decide, "legacy decision implementation is present");

  const priceBranch = decide.match(/if request_row\.source_kind in \('legacy_import', 'legacy_bridge'\) and request_row\.request_kind = 'PRICE' then[\s\S]*?elsif request_row\.source_kind in \('legacy_import', 'legacy_bridge'\) and request_row\.request_kind = 'AD_RIGHTS' then/i)?.[0];
  assert.ok(priceBranch, "legacy price decision branch is present");
  assert.match(priceBranch, /from public\.creator_works\s+where id = request_row\.creator_work_id for update/i);
  assert.match(priceBranch, /from public\.influencers\s+where id = work_row\.legacy_influencer_id for update/i);

  const rightsBranch = decide.match(/elsif request_row\.source_kind in \('legacy_import', 'legacy_bridge'\) and request_row\.request_kind = 'AD_RIGHTS' then[\s\S]*?elsif request_row\.source_kind = 'native' and request_row\.request_kind = 'PRICE' then/i)?.[0];
  assert.ok(rightsBranch, "legacy AD Rights decision branch is present");
  assert.match(rightsBranch, /rights_entry_id := substring\(request_row\.source_record_id from position\(':' in request_row\.source_record_id\) \+ 1\)/);
  assert.match(rightsBranch, /where id = split_part\(request_row\.source_record_id, ':', 1\)::uuid for update/i);
  assert.match(rightsBranch, /entry\.value->>'entry_id' = rights_entry_id or entry\.value->>'id' = rights_entry_id/);
  assert.match(rightsBranch, /when entry\.value->>'entry_id' = rights_entry_id or entry\.value->>'id' = rights_entry_id[\s\S]*?then entry\.value \|\| jsonb_build_object\([\s\S]*?'status', p_action[\s\S]*?else entry\.value end/);
  assert.match(rightsBranch, /where source_kind in \('legacy_import', 'legacy_bridge'\)\s+and source_record_id = request_row\.source_record_id/i);
  assert.match(rightsBranch, /if rights_rows_updated <> 1 then[\s\S]*?Legacy AD Rights row changed concurrently/);

  assert.match(syncSql, /where w\.legacy_influencer_id = new\.id/);
});

test("Founder approval queue includes pending requests and hydrates the exact AD Rights target", () => {
  const start = coreSource.indexOf("async function listCreatorApprovalRequests(db, query = {}) {");
  const end = coreSource.indexOf("\nasync function decideCreatorApprovalRequest", start);
  assert.notEqual(start, -1, "approval request queue implementation is present");
  assert.notEqual(end, -1, "approval request decision implementation follows the queue");
  const queue = coreSource.slice(start, end);
  assert.match(queue, /from\("creator_approval_requests"\)[\s\S]*?\.eq\("status", "pending"\)/);
  assert.match(queue, /requests\.filter\(request => request\.request_kind === "AD_RIGHTS" && request\.target_kind === "RIGHTS_PURCHASE"\)[\s\S]*?\.map\(request => request\.target_id\)/);
  assert.match(queue, /rights_purchase: rightsPurchaseById\.has\(request\.target_id\)[\s\S]*?rightsPurchaseById\.get\(request\.target_id\)[\s\S]*?rightsInvoicesByPurchase\.get\(request\.target_id\)/);

  const decideStart = coreSource.indexOf("async function decideCreatorApprovalRequest(db, requestId, value, actorId) {");
  const decideEnd = coreSource.indexOf("\nasync function submitCreatorOffer", decideStart);
  const decide = coreSource.slice(decideStart, decideEnd);
  assert.match(decide, /p_request_id: requestId/);
});

test("latest approval and offer-response RPCs keep imported work actionable without legacy-table writes", () => {
  const decide = cutoverSql.match(/create or replace function public\.decide_creator_approval_request\([\s\S]*?\n\$\$;/i)?.[0];
  const respond = cutoverSql.match(/create or replace function public\.respond_to_creator_offer\([\s\S]*?\n\$\$;/i)?.[0];
  assert.ok(decide, "normalized approval decision RPC is present");
  assert.ok(respond, "normalized offer response RPC is present");
  assert.doesNotMatch(decide, /public\.influencers|influencer_followups/);
  assert.doesNotMatch(respond, /public\.influencers|influencer_followups/);
  assert.match(decide, /update public\.creator_approval_requests[\s\S]*?revision = revision \+ 1/);
  assert.match(decide, /insert into public\.creator_approval_decisions/);
  assert.match(decide, /target_kind = 'LEGACY_RIGHTS_ENTRY'[\s\S]*?source_kind in \('legacy_import', 'legacy_bridge'\)[\s\S]*?source_record_id = request_row\.source_record_id/);
  assert.match(decide, /set_config\('app\.creator_legacy_counter_request_id'/);
  assert.match(decide, /founder_decision = 'rejected'[\s\S]*?work_status = 'rejected'/);
  assert.match(respond, /update public\.creator_works set[\s\S]*?team_response_status = 'accepted'/);
  assert.match(cutoverSql, /grant execute on function public\.decide_creator_approval_request[\s\S]*?to service_role/);
});
