#!/usr/bin/env node
"use strict";

// Read-only parity audit: aggregate the Creator History service's per-record values
// and compare them with get_influencer_metrics() on the GLASAFE main project.
const path = require("node:path");
const dotenv = require("dotenv");
const { createClient } = require("@supabase/supabase-js");
const { getCreatorHistory } = require("../services/influencerCore");

const PROJECT_REF = "srilfkxmkbpjkyryunvm";
const CONCURRENCY = 4;
const MONEY_FIELDS = [
  "invoiced_creator_spend", "paid_creator_spend", "invoiced_ad_rights_amount",
  "paid_ad_rights_amount", "execution_product_cost", "execution_delivery_cost"
];
const RPC_FIELDS = {
  invoiced_creator_spend: "total_invoiced_creator_amount",
  paid_creator_spend: "total_paid_creator_amount",
  invoiced_ad_rights_amount: "total_invoiced_ad_rights_amount",
  paid_ad_rights_amount: "total_paid_ad_rights_amount",
  execution_product_cost: "total_product_cost",
  execution_delivery_cost: "total_delivery_cost"
};

function normalizeHandle(value) {
  const handle = String(value || "").trim().replace(/^@/, "").toLowerCase();
  return /^[a-z0-9._]{1,30}$/.test(handle) ? handle : null;
}

function cents(value) {
  const raw = String(value ?? "0").trim();
  const match = raw.match(/^(\d+)(?:\.(\d{1,2}))?$/);
  if (!match) throw new Error("Creator History returned a malformed monetary value.");
  return BigInt(match[1]) * 100n + BigInt((match[2] || "").padEnd(2, "0") || "0");
}

function recordKey(record) {
  if (record.creator_work_id) return `work:${record.creator_work_id}`;
  if (record.id) return `legacy:${record.id}`;
  throw new Error("Creator History returned a record without a stable identity.");
}

function rowFingerprint(record) {
  return JSON.stringify(MONEY_FIELDS.map(field => [field, record[field] ?? null]));
}

function aggregateRecords(histories) {
  const records = new Map();
  let duplicateRows = 0;
  let conflictingDuplicates = 0;
  for (const history of histories) {
    for (const record of history.records || []) {
      const key = recordKey(record);
      const fingerprint = rowFingerprint(record);
      const existing = records.get(key);
      if (existing) {
        duplicateRows += 1;
        if (existing.fingerprint !== fingerprint) conflictingDuplicates += 1;
      } else {
        records.set(key, { fingerprint, record });
      }
    }
  }
  const totals = Object.fromEntries(MONEY_FIELDS.map(field => [field, 0n]));
  for (const { record } of records.values()) {
    for (const field of MONEY_FIELDS) totals[field] += cents(record[field]);
  }
  return { totals, recordCount: records.size, duplicateRows, conflictingDuplicates };
}

async function listAllRows(queryFactory) {
  const rows = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await queryFactory(offset);
    if (error) throw new Error("Could not read Creator identity or history data for parity audit.");
    rows.push(...(data || []));
    if (!data || data.length < 1000) return rows;
  }
}

async function runPool(items, worker) {
  let next = 0;
  const results = new Array(items.length);
  const errors = [];
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      try { results[index] = await worker(items[index]); }
      catch { errors.push(index); }
    }
  }));
  return { results, errors };
}

async function audit(db) {
  const [profiles, accounts, historyRows, rpcResult] = await Promise.all([
    listAllRows(offset => db.from("creator_profiles").select("instagram_username").range(offset, offset + 999)),
    listAllRows(offset => db.from("creator_accounts").select("instagram_username").range(offset, offset + 999)),
    listAllRows(offset => db.from("creator_legacy_latest_source_snapshot").select("source_row").eq("source_table", "influencers").neq("event_kind", "deleted").range(offset, offset + 999)),
    db.rpc("get_influencer_metrics")
  ]);
  if (rpcResult.error || !rpcResult.data || typeof rpcResult.data !== "object") throw new Error("Could not read the Creator metrics RPC for parity audit.");
  const handles = new Set();
  for (const row of [...profiles, ...accounts]) {
    const handle = normalizeHandle(row.instagram_username);
    if (handle) handles.add(handle);
  }
  for (const row of historyRows) {
    const handle = normalizeHandle(row.source_row?.instagram_username);
    if (handle) handles.add(handle);
  }
  if (!handles.size) throw new Error("No valid Creator handles were available for parity audit.");

  const fetched = await runPool([...handles], handle => getCreatorHistory(db, handle));
  const histories = fetched.results.filter(Boolean);
  const aggregate = aggregateRecords(histories);
  const comparisons = {};
  let mismatchCount = 0;
  for (const [serviceField, rpcField] of Object.entries(RPC_FIELDS)) {
    const rpcValue = cents(rpcResult.data[rpcField]);
    const serviceValue = aggregate.totals[serviceField];
    const matches = rpcValue === serviceValue;
    comparisons[serviceField] = { creator_history_cents: serviceValue.toString(), metrics_rpc_cents: rpcValue.toString(), matches };
    if (!matches) mismatchCount += 1;
  }
  return {
    project_ref: PROJECT_REF,
    unique_handles_checked: handles.size,
    histories_read: histories.length,
    handle_read_failures: fetched.errors.length,
    deduplicated_creator_records: aggregate.recordCount,
    repeated_rows_across_handles: aggregate.duplicateRows,
    conflicting_repeated_rows: aggregate.conflictingDuplicates,
    comparisons,
    mismatch_count: mismatchCount + fetched.errors.length + aggregate.conflictingDuplicates
  };
}

async function main() {
  dotenv.config({ path: path.resolve(__dirname, "../../.env"), quiet: true });
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) throw new Error("Supabase credentials are not configured in the project .env file.");
  const projectRef = new URL(process.env.SUPABASE_URL).hostname.split(".")[0];
  if (projectRef !== PROJECT_REF) throw new Error("Configured Supabase project is not GLASAFE; refusing to query Creator data.");
  const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const result = await audit(db);
  console.log(JSON.stringify(result));
  if (result.mismatch_count) process.exitCode = 1;
}

if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 1; });

module.exports = { normalizeHandle, cents, recordKey, aggregateRecords, audit };
