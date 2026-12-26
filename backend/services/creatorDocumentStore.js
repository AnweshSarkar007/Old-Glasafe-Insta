"use strict";

const crypto = require("node:crypto");

const CREATOR_DOCUMENT_BUCKET = "creator-private-documents";
const MAX_CREATOR_DOCUMENT_BYTES = 20 * 1024 * 1024;

function describeCreatorDocument(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 1 || bytes.length > MAX_CREATOR_DOCUMENT_BYTES) {
    throw new Error("Creator documents must be between 1 byte and 20 MiB");
  }
  const sha256 = crypto.createHash("sha256").update(bytes).digest("hex");
  return {
    content_sha256: sha256,
    file_size_bytes: bytes.length,
    storage_bucket: CREATOR_DOCUMENT_BUCKET,
    storage_path: `content-addressed/${sha256.slice(0, 2)}/${sha256}`
  };
}

async function ensureCreatorDocumentBlob(db, storage, bytes, contentType) {
  const descriptor = describeCreatorDocument(bytes);
  const bucket = storage.from(descriptor.storage_bucket);
  const uploaded = await bucket.upload(descriptor.storage_path, bytes, { contentType, upsert: false });
  if (uploaded.error) {
    // A same-hash object may already exist because another work/invoice uploaded
    // these bytes. Verify its bytes before treating a duplicate-key response as
    // an idempotent success.
    const existing = await bucket.download(descriptor.storage_path);
    if (existing.error || !existing.data) throw uploaded.error;
    const existingBytes = Buffer.from(await existing.data.arrayBuffer());
    if (existingBytes.length !== descriptor.file_size_bytes
        || crypto.createHash("sha256").update(existingBytes).digest("hex") !== descriptor.content_sha256) {
      throw new Error("Existing content-addressed Creator file failed SHA-256 verification");
    }
  }

  const registered = await db.rpc("register_creator_document_blob", {
    p_content_sha256: descriptor.content_sha256,
    p_file_size_bytes: descriptor.file_size_bytes,
    p_storage_bucket: descriptor.storage_bucket,
    p_storage_path: descriptor.storage_path
  });
  if (registered.error) throw registered.error;
  return descriptor;
}

module.exports = {
  CREATOR_DOCUMENT_BUCKET,
  MAX_CREATOR_DOCUMENT_BYTES,
  describeCreatorDocument,
  ensureCreatorDocumentBlob
};
