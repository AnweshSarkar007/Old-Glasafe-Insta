const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { contentAddressedPath } = require("../services/creatorDocumentDedup");
const { buildCreatorDocumentDedupPlan, verifyAppliedDedup } = require("../scripts/creator-document-dedup");

function harness({ corruptCanonical = false } = {}) {
  const bytes = Buffer.from("a preserved contract");
  const hash = crypto.createHash("sha256").update(bytes).digest("hex");
  const source = { bucket: "creator-private-documents", path: "legacy-transfer/contract.pdf" };
  const canonicalPath = contentAddressedPath(hash);
  const objects = new Map([
    [`${source.bucket}\0${source.path}`, bytes],
    [`creator-private-documents\0${canonicalPath}`, corruptCanonical ? Buffer.from("changed") : bytes]
  ]);
  const association = {
    id: "contract-file-id", creator_work_id: "work-id", storage_bucket: source.bucket,
    storage_path: source.path, file_size_bytes: bytes.length
  };
  const alias = {
    source_bucket: source.bucket, source_path: source.path,
    canonical_bucket: "creator-private-documents", canonical_path: canonicalPath,
    content_sha256: hash, file_size_bytes: bytes.length
  };
  const blob = { content_sha256: hash, file_size_bytes: bytes.length,
    storage_bucket: "creator-private-documents", storage_path: canonicalPath };
  const tables = {
    creator_work_approaches: [], creator_work_execution_contract_files: [association],
    creator_payable_invoice_files: [], creator_rights_purchase_invoice_files: [],
    creator_legacy_payment_history: [], creator_accepted_deal_reconciliations: [],
    creator_legacy_document_copies: [], creator_document_path_aliases: [alias], creator_document_blobs: [blob]
  };
  const db = {
    from(table) {
      const query = {
        select() { return this; },
        is() { return this; },
        eq() { return this; },
        order() { return this; },
        range() { return this; },
        maybeSingle() { return Promise.resolve({ data: null, error: null }); },
        then(resolve, reject) { const data = tables[table] || []; return Promise.resolve({ data, count: data.length, error: null }).then(resolve, reject); }
      };
      return query;
    },
    storage: { from(bucket) { return { async download(objectPath) {
      const data = objects.get(`${bucket}\0${objectPath}`);
      return data ? { data: { arrayBuffer: async () => Buffer.from(data) }, error: null } : { data: null, error: { message: "missing" } };
    } }; } }
  };
  return { db, associationKey: "creator_work_execution_contract_files:contract-file-id:work-id:active", canonicalPath };
}

test("postflight preserves association keys and verifies aliases, registry rows, and unique canonical bytes", async () => {
  const { db, associationKey, canonicalPath } = harness();
  const report = await verifyAppliedDedup(db, [associationKey]);
  assert.equal(report.association_key_set_unchanged, true);
  assert.equal(report.association_count, 1);
  assert.equal(report.resolved_association_count, 1);
  assert.equal(report.issue_count, 0);
  assert.deepEqual(report.verified_canonical_objects.map(row => row.path), [canonicalPath]);
  assert.equal(report.verified_canonical_objects[0].verified, true);
});

test("postflight reports a canonical object whose content no longer matches its registered digest", async () => {
  const { db, associationKey } = harness({ corruptCanonical: true });
  const report = await verifyAppliedDedup(db, [associationKey]);
  assert.equal(report.issue_count, 1);
  assert.equal(report.issues[0].reason, "canonical_object_hash_or_size_mismatch");
});

test("missing bytes for a soft-deleted invoice remain a non-blocking metadata tombstone", async () => {
  const id = "deleted-invoice-id";
  const purchase = "rights-purchase-id";
  const db = {
    from(table) {
      const query = {
        select() { return this; }, is() { return this; }, eq() { return this; }, order() { return this; }, range() { return this; },
        then(resolve, reject) {
          const data = table === "creator_rights_purchase_invoice_files" ? [{
            id, rights_purchase_id: purchase, storage_bucket: "creator-private-documents",
            storage_path: "historical/deleted.png", file_size_bytes: 10,
            deleted_at: "2026-12-17T00:00:00Z"
          }] : [];
          return Promise.resolve({ data, count: data.length, error: null }).then(resolve, reject);
        }
      };
      return query;
    },
    storage: { from() { return { async download() { return { data: null, error: { message: "removed" } }; } }; } }
  };
  const plan = await buildCreatorDocumentDedupPlan(db);
  assert.equal(plan.unresolved.length, 0);
  assert.equal(plan.intentionallyDeleted.length, 1);
  assert.equal(plan.associationRows[0].status, "intentionally_deleted_tombstone");
});
