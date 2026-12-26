const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { verifyCreatorDocumentCopies, TARGET_BUCKET, expectedTargetPath, fetchReferences, fetchAllCreatorRows } = require("../scripts/verify-creator-document-copies");

function hash(bytes) {
  return crypto.createHash("sha256").update(bytes).digest("hex");
}

function harness() {
  const tables = {
    creator_work_approaches: [{ communication_files: [
      { path: "creator-approach/a.pdf", storage_bucket: "GlasafeOPS", size: 3 },
      { path: "native/already.pdf", storage_bucket: TARGET_BUCKET, size: 3 }
    ] }],
    creator_work_execution_contract_files: [{ storage_bucket: "GlasafeOPS", storage_path: "creator-contract/b.pdf", file_size_bytes: 3 }],
    creator_payable_invoice_files: [{ storage_bucket: "GlasafeOPS", storage_path: "creator-payment/missing.pdf", file_size_bytes: 3, deleted_at: null }],
    creator_rights_purchase_invoice_files: [{ storage_bucket: "GlasafeOPS", storage_path: "creator-rights/c.pdf", file_size_bytes: 3, deleted_at: null }],
    creator_legacy_payment_history: []
  };
  const bytes = new Map();
  const ledger = ["creator-approach/a.pdf", "creator-contract/b.pdf", "creator-rights/c.pdf", "creator-orphan/extra.pdf"].map((source_path, index) => {
    const source_bucket = "GlasafeOPS";
    const data = Buffer.from("abc");
    const target_path = expectedTargetPath(source_bucket, source_path);
    bytes.set(`${source_bucket}\0${source_path}`, data);
    bytes.set(`${TARGET_BUCKET}\0${target_path}`, Buffer.from(data));
    return { source_bucket, source_path, target_bucket: TARGET_BUCKET, target_path, file_size_bytes: data.length,
      content_sha256: hash(data), verified_at: "2026-12-18T00:00:00Z" };
  });
  const aliases = [];
  // The missing-ledger reference still has a source and its expected target, so
  // the manifest can distinguish missing evidence from missing object bytes.
  const missing = Buffer.from("new");
  bytes.set("GlasafeOPS\0creator-payment/missing.pdf", missing);
  bytes.set(`${TARGET_BUCKET}\0${expectedTargetPath("GlasafeOPS", "creator-payment/missing.pdf")}`, Buffer.from(missing));
  bytes.set("GlasafeOPS\0creator-orphan/extra.pdf", Buffer.from("abc"));
  // Corrupt target bytes must be detected even though source is reachable.
  bytes.set(`${TARGET_BUCKET}\0${expectedTargetPath("GlasafeOPS", "creator-rights/c.pdf")}`, Buffer.from("bad"));

  const calls = { downloads: [], writes: [] };
  const db = {
    from(table) {
      const query = {
        filters: {},
        select() { return this; },
        is(column, value) { this.filters[column] = value; return this; },
        order() { return this; },
        range(start, end) { this.rangeStart = start; this.rangeEnd = end; return this; },
        then(resolve, reject) {
          let data = table === "creator_legacy_document_copies" ? ledger
            : table === "creator_legacy_document_copy_aliases" ? aliases : (tables[table] || []);
          if (this.filters.deleted_at === null) data = data.filter(row => row.deleted_at === null);
          return Promise.resolve({ data: data.slice(this.rangeStart || 0, (this.rangeEnd ?? 499) + 1), count: data.length, error: null }).then(resolve, reject);
        },
        insert() { calls.writes.push("insert"); throw new Error("read-only verifier attempted insert"); },
        update() { calls.writes.push("update"); throw new Error("read-only verifier attempted update"); },
        delete() { calls.writes.push("delete"); throw new Error("read-only verifier attempted delete"); }
      };
      return query;
    },
    storage: {
      from(bucket) {
        return {
          async download(objectPath) {
            calls.downloads.push({ bucket, objectPath });
            const value = bytes.get(`${bucket}\0${objectPath}`);
            if (!value) return { data: null, error: { message: "Object not found" } };
            const copy = Buffer.from(value);
            return { data: { arrayBuffer: async () => copy }, error: null };
          },
          async upload() { calls.writes.push("upload"); throw new Error("read-only verifier attempted upload"); },
          async remove() { calls.writes.push("remove"); throw new Error("read-only verifier attempted remove"); }
        };
      }
    }
  };
  return { db, calls, aliases, ledger, bytes };
}

test("read-only Creator document verifier checks references, ledger and bytes without writes", async () => {
  const { db, calls } = harness();
  const manifest = await verifyCreatorDocumentCopies(db, { now: () => "2026-12-18T00:00:00Z" });
  assert.equal(manifest.mode, "read-only-storage-verification");
  assert.equal(manifest.summary.reference_count, 5);
  assert.equal(manifest.summary.ledger_count, 4);
  assert.equal(manifest.summary.verified_count, 2);
  assert.equal(manifest.summary.private_source_skipped_count, 1);
  assert.equal(manifest.summary.issue_count, 3);
  const statuses = Object.fromEntries(manifest.objects.map(row => [row.source_path, row.status]));
  assert.equal(statuses["creator-approach/a.pdf"], "verified");
  assert.equal(statuses["creator-contract/b.pdf"], "verified");
  assert.equal(statuses["creator-payment/missing.pdf"], "missing_ledger");
  assert.equal(statuses["creator-rights/c.pdf"], "mismatch");
  assert.equal(statuses["creator-orphan/extra.pdf"], "orphan_ledger");
  assert.equal(statuses["native/already.pdf"], "skipped_private_source");
  assert.equal(calls.writes.length, 0);
  assert.ok(calls.downloads.length >= 10);
  assert.ok(calls.downloads.every(call => call.bucket !== TARGET_BUCKET || !call.objectPath.startsWith("legacy-transfer/creator-private-documents/")));
});

test("legacy payment-history references use the composite source identity, not a nonexistent id", async () => {
  const rows = await fetchReferences({
    from(table) {
      return {
        select() { return this; },
        is() { return this; },
        order() { return this; },
        range() { return this; },
        then(resolve, reject) {
          const data = table === "creator_legacy_payment_history" ? [{
            source_influencer_id: "legacy-creator", source_version: 4,
            invoice_storage_bucket: "GlasafeOPS", invoice_storage_path: "invoice.pdf",
            payment_contract_storage_bucket: "GlasafeOPS", payment_contract_storage_path: "contract.pdf"
          }] : [];
          return Promise.resolve({ data, error: null }).then(resolve, reject);
        }
      };
    }
  });
  assert.deepEqual(rows.map(row => row.association_keys).flat().sort(), [
    "creator_legacy_payment_history:legacy-creator:4:contract",
    "creator_legacy_payment_history:legacy-creator:4:invoice"
  ]);
});

test("Creator inventory paginates beyond the PostgREST row cap and checks exact counts", async () => {
  const allRows = Array.from({ length: 1003 }, (_, index) => ({ id: index }));
  const ranges = [];
  const rows = await fetchAllCreatorRows({
    from() {
      const query = {
        select() { return this; }, order() { return this; },
        range(start, end) { ranges.push([start, end]); this.start = start; this.end = end; return this; },
        then(resolve, reject) { return Promise.resolve({ data: allRows.slice(this.start, this.end + 1), count: allRows.length, error: null }).then(resolve, reject); }
      };
      return query;
    }
  }, "large_reference_table", "id", ["id"]);
  assert.equal(rows.length, 1003);
  assert.deepEqual(ranges.map(([start]) => start), [0, 500, 1000]);
});

test("Creator inventory aborts when its exact row count changes during pagination", async () => {
  let call = 0;
  await assert.rejects(() => fetchAllCreatorRows({
    from() {
      const query = {
        select() { return this; }, order() { return this; }, range() { return this; },
        then(resolve, reject) {
          call += 1;
          const count = call === 1 ? 1001 : 1002;
          const data = Array.from({ length: 500 }, (_, index) => ({ id: (call - 1) * 500 + index }));
          return Promise.resolve({ data, count, error: null }).then(resolve, reject);
        }
      };
      return query;
    }
  }, "changing_reference_table", "id", ["id"]), /changed while paging/);
});

test("read-only verifier resolves duplicate source references through canonical alias and checks both byte streams", async () => {
  const { db, aliases, ledger, bytes, calls } = harness();
  const canonical = ledger.find(row => row.source_path === "creator-approach/a.pdf");
  const aliasSource = "creator-payment/missing.pdf";
  const duplicate = Buffer.from("abc");
  bytes.set(`GlasafeOPS\0${aliasSource}`, duplicate);
  bytes.set(`${TARGET_BUCKET}\0${expectedTargetPath("GlasafeOPS", aliasSource)}`, duplicate);
  aliases.push({ source_bucket: "GlasafeOPS", source_path: aliasSource,
    canonical_source_bucket: canonical.source_bucket, canonical_source_path: canonical.source_path,
    content_sha256: canonical.content_sha256, file_size_bytes: canonical.file_size_bytes });
  const manifest = await verifyCreatorDocumentCopies(db);
  const row = manifest.objects.find(item => item.source_path === aliasSource);
  assert.equal(row.status, "verified");
  assert.equal(row.alias_present, true);
  assert.equal(row.target_path, canonical.target_path);
  assert.ok(calls.writes.length === 0);
});

test("read-only Creator document verifier reports unreachable source and target objects", async () => {
  const { db } = harness();
  const originalFrom = db.storage.from;
  db.storage.from = bucket => {
    const adapter = originalFrom(bucket);
    if (bucket !== "GlasafeOPS") return adapter;
    return { ...adapter, async download(objectPath) {
      if (objectPath === "creator-approach/a.pdf") return { data: null, error: { message: "source unavailable" } };
      return adapter.download(objectPath);
    } };
  };
  const manifest = await verifyCreatorDocumentCopies(db);
  const row = manifest.objects.find(item => item.source_path === "creator-approach/a.pdf");
  assert.equal(row.status, "object_unreachable");
  assert.match(row.source_error, /source unavailable/);
});
