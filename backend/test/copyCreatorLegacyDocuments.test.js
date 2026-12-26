const test = require("node:test");
const assert = require("node:assert/strict");
const { copyAndVerify, normalizeReference } = require("../scripts/copy-creator-legacy-documents");

function createMemoryHarness() {
  const objects = new Map();
  const ledger = new Map();
  const aliases = new Map();
  const calls = { downloads: [], uploads: [], removes: [], deletes: [], updates: [], ledgerInserts: [] };
  const key = (bucket, path) => `${bucket}\0${path}`;
  const db = {
    storage: {
      from(bucket) {
        return {
          async download(path) {
            calls.downloads.push({ bucket, path });
            const bytes = objects.get(key(bucket, path));
            if (!bytes) return { data: null, error: { message: "Object not found" } };
            const copy = Buffer.from(bytes);
            return { data: { arrayBuffer: async () => copy, type: "application/pdf" }, error: null };
          },
          async upload(path, bytes, options) {
            calls.uploads.push({ bucket, path, options });
            if (objects.has(key(bucket, path))) return { error: { message: "Object already exists" } };
            objects.set(key(bucket, path), Buffer.from(bytes));
            return { error: null };
          },
          async remove(paths) {
            calls.removes.push({ bucket, paths });
            for (const path of paths) objects.delete(key(bucket, path));
            return { error: null };
          }
        };
      }
    },
    from(table) {
      assert.ok(["creator_legacy_document_copies", "creator_legacy_document_copy_aliases"].includes(table));
      let filters = {};
      let inserted;
      return {
        select() { return this; },
        eq(column, value) { filters[column] = value; return this; },
        async maybeSingle() {
          if (filters.content_sha256) {
            const found = [...ledger.values()].filter(row => row.content_sha256 === filters.content_sha256
              && Number(row.file_size_bytes) === Number(filters.file_size_bytes))
              .sort((a, b) => a.source_bucket.localeCompare(b.source_bucket) || a.source_path.localeCompare(b.source_path))[0];
            return { data: found || null, error: null };
          }
          const source = key(filters.source_bucket, filters.source_path);
          return { data: (table === "creator_legacy_document_copies" ? ledger.get(source) : aliases.get(source)) || null, error: null };
        },
        then(resolve, reject) {
          return Promise.resolve({ data: table === "creator_legacy_document_copies" ? [...ledger.values()] : [...aliases.values()], error: null }).then(resolve, reject);
        },
        order() { return this; },
        limit() { return this; },
        insert(row) {
          inserted = row;
          calls.ledgerInserts.push(row);
          return {
            then(resolve, reject) {
          const destination = table === "creator_legacy_document_copies" ? ledger : aliases;
          destination.set(key(inserted.source_bucket, inserted.source_path), { ...inserted });
              return Promise.resolve({ error: null }).then(resolve, reject);
            }
          };
        },
        update() { calls.updates.push(table); return this; },
        delete() { calls.deletes.push(table); return this; }
      };
    }
  };
  return { db, objects, ledger, aliases, calls, key };
}

test("Creator document copier preserves sources, retries verified targets idempotently, and fails closed on corruption", async () => {
  const harness = createMemoryHarness();
  const sourceBucket = "GlasafeOPS";
  const sourcePath = "creator-execution-contracts/aanya/contract.pdf";
  const reference = normalizeReference({ bucket: sourceBucket, path: sourcePath, content_type: "application/pdf", file_size_bytes: 16 });
  const original = Buffer.from("%PDF-1.7 offline", "utf8");
  assert.equal(original.length, reference.file_size_bytes);
  harness.objects.set(harness.key(sourceBucket, sourcePath), Buffer.from(original));

  const first = await copyAndVerify(harness.db, reference);
  assert.deepEqual(first, { bytes: original.length });
  assert.deepEqual(harness.objects.get(harness.key(sourceBucket, sourcePath)), original, "copy leaves source bytes intact");
  assert.deepEqual(harness.objects.get(harness.key(reference.target_bucket, reference.target_path)), original);
  assert.equal(harness.calls.uploads.length, 1);
  assert.equal(harness.calls.uploads[0].options.upsert, false);
  assert.equal(harness.ledger.size, 1, "ledger is recorded after target verification");

  await copyAndVerify(harness.db, reference);
  assert.equal(harness.calls.uploads.length, 1, "verified retry reuses the existing target");
  assert.equal(harness.calls.ledgerInserts.length, 1, "verified retry does not duplicate the ledger row");
  assert.deepEqual(harness.objects.get(harness.key(sourceBucket, sourcePath)), original, "retry still preserves source bytes");

  harness.objects.set(harness.key(reference.target_bucket, reference.target_path), Buffer.from("corrupt target"));
  const ledgerBefore = structuredClone([...harness.ledger.entries()]);
  const uploadsBefore = harness.calls.uploads.length;
  await assert.rejects(copyAndVerify(harness.db, reference), /Copied object hash\/size mismatch/);
  assert.deepEqual(harness.objects.get(harness.key(sourceBucket, sourcePath)), original, "corrupt target does not mutate the source");
  assert.equal(harness.calls.uploads.length, uploadsBefore, "corrupt existing target is not overwritten");
  assert.deepEqual([...harness.ledger.entries()], ledgerBefore, "corrupt target does not change its verified ledger row");
  assert.deepEqual(harness.calls.removes, [], "failure does not remove source or target objects");
  assert.deepEqual(harness.calls.deletes, []);
  assert.deepEqual(harness.calls.updates, []);
});

test("Creator document reference validation rejects traversal and files above the private bucket limit", () => {
  assert.throws(() => normalizeReference({ bucket: "GlasafeOPS", path: "creator/../other/invoice.pdf" }), /invalid legacy document reference/i);
  assert.throws(() => normalizeReference({ bucket: "GlasafeOPS", path: "creator/invoice.pdf", file_size_bytes: 20 * 1024 * 1024 + 1 }), /outside the 20 MiB limit/i);
  assert.deepEqual(normalizeReference({ bucket: "GlasafeOPS", path: "/creator/invoice.pdf", file_size_bytes: 1024 }), {
    source_bucket: "GlasafeOPS",
    source_path: "creator/invoice.pdf",
    target_bucket: "creator-private-documents",
    target_path: "legacy-transfer/GlasafeOPS/creator/invoice.pdf",
    content_type: "application/octet-stream",
    file_size_bytes: 1024
  });
});

test("identical source bytes reuse one canonical target while distinct source references remain addressable", async () => {
  const harness = createMemoryHarness();
  const one = normalizeReference({ bucket: "GlasafeOPS", path: "creator/a.pdf" });
  const two = normalizeReference({ bucket: "GlasafeOPS", path: "invoice/b.pdf" });
  const bytes = Buffer.from("same file bytes");
  harness.objects.set(harness.key(one.source_bucket, one.source_path), bytes);
  harness.objects.set(harness.key(two.source_bucket, two.source_path), bytes);
  await copyAndVerify(harness.db, one);
  await copyAndVerify(harness.db, two);
  assert.equal(harness.ledger.size, 1, "only the canonical target requires a copy-ledger row");
  assert.equal(harness.aliases.size, 1, "second source path gets its own alias row");
  assert.equal(harness.calls.uploads.length, 1, "the duplicate bytes are not uploaded twice");
  assert.equal(harness.aliases.get(harness.key(two.source_bucket, two.source_path)).canonical_source_path, one.source_path);
  assert.deepEqual(harness.objects.get(harness.key(one.target_bucket, one.target_path)), bytes);
  const sameNameDifferentBytes = Buffer.from("different file bytes");
  assert.notEqual(require("../scripts/copy-creator-legacy-documents").fileSha256(bytes), require("../scripts/copy-creator-legacy-documents").fileSha256(sameNameDifferentBytes));
});

test("rerunning after a raced duplicate ledger copy creates a canonical alias", async () => {
  const harness = createMemoryHarness();
  const originalRef = normalizeReference({ bucket: "GlasafeOPS", path: "zeta/contract.pdf" });
  const duplicateRef = normalizeReference({ bucket: "GlasafeOPS", path: "alpha/invoice.pdf" });
  const bytes = Buffer.from("raced duplicate bytes");
  const digest = require("../scripts/copy-creator-legacy-documents").fileSha256(bytes);
  for (const reference of [originalRef, duplicateRef]) {
    harness.objects.set(harness.key(reference.source_bucket, reference.source_path), bytes);
    harness.objects.set(harness.key(reference.target_bucket, reference.target_path), bytes);
    harness.ledger.set(harness.key(reference.source_bucket, reference.source_path), {
      source_bucket: reference.source_bucket, source_path: reference.source_path,
      target_bucket: reference.target_bucket, target_path: reference.target_path,
      file_size_bytes: bytes.length, content_sha256: digest, verified_at: "2026-12-18T00:00:00Z"
    });
  }

  await copyAndVerify(harness.db, originalRef);
  const alias = harness.aliases.get(harness.key(originalRef.source_bucket, originalRef.source_path));
  assert.equal(alias.canonical_source_bucket, duplicateRef.source_bucket);
  assert.equal(alias.canonical_source_path, duplicateRef.source_path, "lexical ordering selects a stable canonical row");
  assert.equal(harness.ledger.size, 2, "existing ledger rows remain intact");
  assert.equal(harness.calls.removes.length, 0, "neither duplicate target nor source is deleted");
});
