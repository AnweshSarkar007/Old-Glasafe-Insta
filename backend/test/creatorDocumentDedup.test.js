const test = require("node:test");
const assert = require("node:assert/strict");
const { contentAddressedPath, planCreatorDocumentAliases } = require("../services/creatorDocumentDedup");
const { aliasSourceReference, putCanonical, mergeReferences, isDeletedOnlyInvoiceReference, run } = require("../scripts/creator-document-dedup");

test("dedup apply reads its representative from the original source object path", () => {
  assert.deepEqual(aliasSourceReference({ source_bucket: "legacy", source_path: "documents/invoice.pdf" }), {
    bucket: "legacy", path: "documents/invoice.pdf"
  });
});

test("dedup planner aliases exact bytes while preserving separate object references", () => {
  const same = Buffer.from("identical PDF bytes");
  const plan = planCreatorDocumentAliases([
    { bucket: "creator-private-documents", path: "legacy-transfer/one.pdf", bytes: same, content_type: "application/pdf" },
    { bucket: "creator-private-documents", path: "legacy-transfer/two.pdf", bytes: same, content_type: "application/pdf" },
    { bucket: "creator-private-documents", path: "legacy-transfer/same-name.pdf", bytes: Buffer.from("different bytes"), content_type: "application/pdf" }
  ]);
  assert.equal(plan.length, 2);
  const duplicate = plan.find(row => row.file_size_bytes === same.length);
  assert.equal(duplicate.aliases.length, 2);
  assert.equal(duplicate.canonical_path, contentAddressedPath(duplicate.content_sha256));
  assert.equal(duplicate.content_type, "application/pdf");
  assert.equal(new Set(duplicate.aliases.map(row => `${row.source_bucket}/${row.source_path}`)).size, 2);
  assert.notEqual(plan[0].content_sha256, plan[1].content_sha256);
});

test("canonical upload propagates an allowed source MIME type", async () => {
  const bytes = Buffer.from("same PDF content");
  const [group] = planCreatorDocumentAliases([
    { bucket: "creator-private-documents", path: "legacy-transfer/first.pdf", bytes, content_type: "application/pdf" },
    { bucket: "creator-private-documents", path: "legacy-transfer/second.pdf", bytes, content_type: null }
  ]);
  assert.equal(group.content_type, "application/pdf");
  const uploads = [];
  const db = { async rpc() { return { data: {}, error: null }; }, storage: { from(bucket) { return { async upload(path, body, options) {
    uploads.push({ bucket, path, size: body.length, options });
    return { error: null };
  } }; } } };
  await putCanonical(db, { ...group, content_type: group.content_type }, bytes);
  assert.deepEqual(uploads, [{ bucket: "creator-private-documents", path: group.canonical_path,
    size: bytes.length, options: { upsert: false, contentType: "application/pdf" } }]);
});

test("unsupported source MIME types appear in preflight and block apply before storage writes", async () => {
  const sourceFile = { id: "file-1", payable_id: "payable-1", storage_bucket: "legacy", storage_path: "invoice.bin",
    file_size_bytes: 7, deleted_at: null };
  const tables = {
    creator_work_approaches: [], creator_work_execution_contract_files: [], creator_payable_invoice_files: [sourceFile],
    creator_rights_purchase_invoice_files: [], creator_legacy_payment_history: [], creator_accepted_deal_reconciliations: [],
    creator_legacy_document_copies: []
  };
  const writes = [];
  let sourceContentType = "application/x-custom";
  const db = {
    from(table) {
      let insertRows = null;
      const query = {
        select() { return this; }, eq() { return this; }, is() { return this; }, order() { return this; }, range() { return this; },
        insert(rows) { insertRows = rows; writes.push({ table, rows }); return this; },
        then(resolve, reject) { const data = tables[table] || []; return Promise.resolve({ data, count: data.length, error: null }).then(resolve, reject); }
      };
      return query;
    },
    async rpc() { writes.push({ kind: "rpc" }); return { data: {}, error: null }; },
    storage: { from() { return {
      async download() { return { data: { type: sourceContentType, arrayBuffer: async () => Buffer.from("payload") }, error: null }; },
      async upload() { writes.push({ kind: "upload" }); return { error: null }; }
    }; } }
  };
  const preflight = await run({ db, apply: false });
  assert.equal(preflight.unsupported_content_type_group_count, 1);
  assert.equal(preflight.groups[0].content_type, null);
  assert.equal(preflight.groups[0].reference_types[0].source_path, "invoice.bin");
  await assert.rejects(() => run({ db, apply: true }), /no MIME type allowed or has conflicting allowed MIME labels/);
  assert.deepEqual(writes, [], "unsupported source MIME prevents canonical uploads, registry writes, and alias inserts");
  sourceContentType = "application/pdf";
  const allowedPreflight = await run({ db, apply: false });
  assert.equal(allowedPreflight.unsupported_content_type_group_count, 0);
  assert.equal(allowedPreflight.groups[0].content_type, "application/pdf", "downloaded source Content-Type reaches the alias plan");
});

test("dedup planner leaves empty and over-limit historical objects untouched", () => {
  assert.deepEqual(planCreatorDocumentAliases([{ bucket: "b", path: "empty", bytes: Buffer.alloc(0) }]), []);
  assert.deepEqual(planCreatorDocumentAliases([{ bucket: "b", path: "large", bytes: Buffer.alloc(20 * 1024 * 1024 + 1) }]), []);
});

test("dedup planner refuses canonical uploads when identical bytes have conflicting MIME labels", () => {
  const bytes = Buffer.from("ambiguous document bytes");
  const [group] = planCreatorDocumentAliases([
    { bucket: "GlasafeOPS", path: "same-a", bytes, content_type: "application/pdf" },
    { bucket: "creator-private-documents", path: "same-b", bytes, content_type: "image/jpeg" }
  ]);
  assert.equal(group.content_type, null);
  assert.equal(group.content_type_conflict, true);
  assert.deepEqual(group.observed_content_types, ["application/pdf", "image/jpeg"]);
});

test("reference merge preserves every invoice attachment association and recognizes deleted-only tombstones", () => {
  const [reference] = mergeReferences([
    { source_bucket: "creator-private-documents", source_path: "same.pdf", reference_types: ["creator_payable_invoice_files"], association_keys: ["payable:file-a"] },
    { source_bucket: "creator-private-documents", source_path: "same.pdf", reference_types: ["creator_payable_invoice_files.deleted"], association_keys: ["payable:file-b:deleted"] }
  ], []);
  assert.equal(reference.association_keys.size, 2);
  assert.equal(isDeletedOnlyInvoiceReference(reference), false, "one active association keeps the shared path actionable");
  const [tombstone] = mergeReferences([
    { source_bucket: "creator-private-documents", source_path: "gone.pdf", reference_types: ["creator_rights_purchase_invoice_files.deleted"], association_keys: ["rights:file-c:deleted"] }
  ], []);
  assert.equal(isDeletedOnlyInvoiceReference(tombstone), true);
});
