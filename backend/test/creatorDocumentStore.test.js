const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const {
  describeCreatorDocument,
  ensureCreatorDocumentBlob
} = require("../services/creatorDocumentStore");

test("Creator content-addressed paths deduplicate exact bytes independently of filename", () => {
  const bytes = Buffer.from("same invoice bytes");
  const first = describeCreatorDocument(bytes);
  const second = describeCreatorDocument(Buffer.from(bytes));
  assert.deepEqual(first, second);
  assert.equal(first.content_sha256, crypto.createHash("sha256").update(bytes).digest("hex"));
  assert.equal(first.storage_path, `content-addressed/${first.content_sha256.slice(0, 2)}/${first.content_sha256}`);
});

test("Creator content-addressed paths keep different bytes separate even with the same filename", () => {
  const first = describeCreatorDocument(Buffer.from("invoice version A"));
  const second = describeCreatorDocument(Buffer.from("invoice version B"));
  assert.notEqual(first.content_sha256, second.content_sha256);
  assert.notEqual(first.storage_path, second.storage_path);
});

test("Creator document store verifies an existing canonical object before reusing it", async () => {
  const bytes = Buffer.from("existing canonical bytes");
  const descriptor = describeCreatorDocument(bytes);
  const calls = [];
  const storage = {
    from(bucket) {
      assert.equal(bucket, "creator-private-documents");
      return {
        async upload(objectPath, body) {
          calls.push(["upload", objectPath, body]);
          return { error: { message: "already exists" } };
        },
        async download(objectPath) {
          calls.push(["download", objectPath]);
          return { data: new Blob([bytes]), error: null };
        }
      };
    }
  };
  const db = {
    async rpc(name, args) {
      calls.push(["rpc", name, args]);
      return { data: descriptor, error: null };
    }
  };
  const saved = await ensureCreatorDocumentBlob(db, storage, bytes, "application/pdf");
  assert.equal(saved.storage_path, descriptor.storage_path);
  assert.deepEqual(calls.map(call => call[0]), ["upload", "download", "rpc"]);
  assert.equal(calls[2][1], "register_creator_document_blob");
});

test("Creator document store refuses to alias an existing path with corrupt bytes", async () => {
  const bytes = Buffer.from("expected bytes");
  const storage = {
    from() {
      return {
        async upload() { return { error: { message: "already exists" } }; },
        async download() { return { data: new Blob(["corrupt bytes"]), error: null }; }
      };
    }
  };
  const db = { async rpc() { assert.fail("Corrupt object must not reach the database registry"); } };
  await assert.rejects(() => ensureCreatorDocumentBlob(db, storage, bytes, "application/pdf"), /SHA-256 verification/);
});

test("Creator document migration preserves per-invoice associations and freezes blobs and aliases", () => {
  const sql = fs.readFileSync(path.join(__dirname, "../sql/creator_v2/060_creator_document_content_blobs.sql"), "utf8");
  assert.match(sql, /create table if not exists public\.creator_document_blobs/i);
  assert.match(sql, /register_creator_document_blob/i);
  assert.match(sql, /creator_document_blobs_immutable/i);
  assert.match(sql, /create table if not exists public\.creator_document_path_aliases/i);
  assert.match(sql, /creator_document_path_aliases_immutable/i);
  assert.match(sql, /drop constraint if exists creator_payable_invoice_files_storage_bucket_storage_path_key/i);
  assert.match(sql, /drop constraint if exists creator_rights_purchase_invoice_files_storage_bucket_storage_path_key/i);
  assert.match(sql, /creator_payable_invoice_files_owner_path_uidx/i);
  assert.match(sql, /creator_rights_purchase_invoice_files_owner_path_uidx/i);
  assert.match(sql, /having count\(\*\) > 1/i);
  assert.doesNotMatch(sql, /delete from public\.(creator_payable_invoice_files|creator_rights_purchase_invoice_files|creator_work_execution_contract_files)/i);
});
