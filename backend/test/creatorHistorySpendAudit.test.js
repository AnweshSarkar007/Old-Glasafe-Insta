"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { normalizeHandle, cents, aggregateRecords } = require("../scripts/audit-creator-history-spend");

test("Creator spend audit normalizes only valid Instagram usernames", () => {
  assert.equal(normalizeHandle(" @Example.Name "), "example.name");
  assert.equal(normalizeHandle("https://instagram.com/example"), null);
  assert.equal(normalizeHandle(""), null);
});

test("Creator spend audit converts exact decimal money to cents", () => {
  assert.equal(cents("15000.5"), 1500050n);
  assert.equal(cents("0"), 0n);
  assert.throws(() => cents("15.555"));
});

test("Creator History audit deduplicates a work repeated across creator accounts", () => {
  const row = {
    id: "legacy-row-1", creator_work_id: "work-1", paid_creator_spend: "15000.00",
    invoiced_creator_spend: "15000.00", paid_ad_rights_amount: "5000.00",
    invoiced_ad_rights_amount: "5000.00", execution_product_cost: "1500.00",
    execution_delivery_cost: "200.00"
  };
  const result = aggregateRecords([{ records: [row] }, { records: [{ ...row }] }]);
  assert.equal(result.recordCount, 1);
  assert.equal(result.duplicateRows, 1);
  assert.equal(result.conflictingDuplicates, 0);
  assert.equal(result.totals.paid_creator_spend, 1500000n);
  assert.equal(result.totals.paid_ad_rights_amount, 500000n);
  assert.equal(result.totals.execution_product_cost, 150000n);
  assert.equal(result.totals.execution_delivery_cost, 20000n);
});

test("Creator History audit detects inconsistent projections of a repeated work", () => {
  const base = { id: "legacy-row-1", creator_work_id: "work-1", paid_creator_spend: "100.00" };
  const result = aggregateRecords([{ records: [base] }, { records: [{ ...base, paid_creator_spend: "200.00" }] }]);
  assert.equal(result.conflictingDuplicates, 1);
});
