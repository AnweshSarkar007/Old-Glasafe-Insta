const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const creatorCore = require("../services/influencerCore");

const workId = "00000000-0000-4000-8000-000000000311";
const migration = fs.readFileSync(path.join(__dirname, "../sql/creator_v2/057_creator_accepted_deals_historical_only.sql"), "utf8");

test("legacy accepted-deal reconciliation is disabled without making a database call", async () => {
  let called = false;
  const db = { async rpc() { called = true; return { data: null, error: null }; } };
  await assert.rejects(
    creatorCore.reconcileCreatorAcceptedDeal(db, workId, {
      accepted_total: "15000", creator_amount: "10000", ad_rights_amount: "5000"
    }),
    error => error instanceof creatorCore.CreatorError && error.status === 409 && /historical only/.test(error.message)
  );
  assert.equal(called, false);
});

test("migration preserves unresolved legacy terms while making the 71 records historical-only", () => {
  assert.match(migration, /add column if not exists historical_only boolean not null default false/i);
  assert.match(migration, /where source_kind = 'legacy_import'[\s\S]*transfer_reconciliation_status not in \('linked', 'native_accepted'\)/i);
  assert.match(migration, /<> 71/i);
  assert.match(migration, /historical_only[\s\S]*cannot be reconciled or made payable/i);
  assert.match(migration, /coalesce\(d\.historical_only, false\) then 'historical_only'/i);
  assert.match(migration, /before insert or update on public\.creator_payables/i);
  assert.match(migration, /revoke all on function public\.reconcile_creator_accepted_deal[\s\S]*from public, anon, authenticated, service_role/i);
  assert.doesNotMatch(migration, /update public\.creator_accepted_deals[\s\S]*set\s+(accepted_total|creator_amount|ad_rights_amount)\s*=/i);
});
