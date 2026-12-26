#!/usr/bin/env node
"use strict";

const crypto = require("node:crypto");
const path = require("node:path");
const dotenv = require("dotenv");
const { createClient } = require("@supabase/supabase-js");

const TARGET_BUCKET = "creator-private-documents";
const MAX_FILE_BYTES = 20 * 1024 * 1024;
const CONCURRENCY = 4;
const inProcessHashLocks = new Map();

function fileSha256(bytes) {
  return crypto.createHash("sha256").update(bytes).digest("hex");
}

function targetObjectPath(bucket, sourcePath) {
  return `legacy-transfer/${bucket}/${sourcePath}`;
}

function normalizeReference(reference) {
  const bucket = String(reference.bucket || "").trim();
  const sourcePath = String(reference.path || "").trim().replace(/^\/+/, "");
  if (!bucket || !sourcePath || sourcePath.split("/").some(part => part === "..")) {
    throw new Error("Encountered an invalid legacy document reference.");
  }
  const expectedSize = Number(reference.file_size_bytes || reference.size || 0) || null;
  if (expectedSize !== null && (!Number.isSafeInteger(expectedSize) || expectedSize < 1 || expectedSize > MAX_FILE_BYTES)) {
    throw new Error("Encountered a legacy document reference outside the 20 MiB limit.");
  }
  return {
    source_bucket: bucket,
    source_path: sourcePath,
    target_bucket: TARGET_BUCKET,
    target_path: targetObjectPath(bucket, sourcePath),
    content_type: String(reference.content_type || "application/octet-stream"),
    file_size_bytes: expectedSize
  };
}

function addReference(map, reference) {
  const normalized = normalizeReference(reference);
  const key = `${normalized.source_bucket}\0${normalized.source_path}`;
  const current = map.get(key);
  if (current) {
    if (current.file_size_bytes && normalized.file_size_bytes && current.file_size_bytes !== normalized.file_size_bytes) {
      throw new Error(`Conflicting size metadata for ${normalized.source_bucket}/${normalized.source_path}`);
    }
    if (current.content_type === "application/octet-stream" && normalized.content_type !== "application/octet-stream") {
      current.content_type = normalized.content_type;
    }
    if (!current.file_size_bytes) current.file_size_bytes = normalized.file_size_bytes;
    return;
  }
  map.set(key, normalized);
}

async function fetchReferences(db) {
  const references = new Map();
  const [approaches, contracts, payableFiles, rightsFiles, paymentHistory] = await Promise.all([
    db.from("creator_work_approaches").select("communication_files"),
    db.from("creator_work_execution_contract_files").select("storage_bucket,storage_path,content_type,file_size_bytes"),
    db.from("creator_payable_invoice_files").select("storage_bucket,storage_path,content_type,file_size_bytes").is("deleted_at", null),
    db.from("creator_rights_purchase_invoice_files").select("storage_bucket,storage_path,content_type,file_size_bytes").is("deleted_at", null),
    db.from("creator_legacy_payment_history").select("invoice_storage_bucket,invoice_storage_path,payment_contract_storage_bucket,payment_contract_storage_path")
  ]);
  for (const result of [approaches, contracts, payableFiles, rightsFiles, paymentHistory]) {
    if (result.error) throw new Error(`Could not inventory Creator document references: ${result.error.message}`);
  }
  for (const row of approaches.data || []) {
    for (const file of Array.isArray(row.communication_files) ? row.communication_files : []) {
      addReference(references, {
        bucket: file.storage_bucket || "GlasafeOPS", path: file.path,
        content_type: file.content_type, file_size_bytes: file.size
      });
    }
  }
  for (const row of contracts.data || []) addReference(references, {
    bucket: row.storage_bucket, path: row.storage_path,
    content_type: row.content_type, file_size_bytes: row.file_size_bytes
  });
  for (const row of payableFiles.data || []) addReference(references, {
    bucket: row.storage_bucket, path: row.storage_path,
    content_type: row.content_type, file_size_bytes: row.file_size_bytes
  });
  for (const row of rightsFiles.data || []) addReference(references, {
    bucket: row.storage_bucket, path: row.storage_path,
    content_type: row.content_type, file_size_bytes: row.file_size_bytes
  });
  for (const row of paymentHistory.data || []) {
    if (row.invoice_storage_path) addReference(references, {
      bucket: row.invoice_storage_bucket || "GlasafeOPS", path: row.invoice_storage_path
    });
    if (row.payment_contract_storage_path) addReference(references, {
      bucket: row.payment_contract_storage_bucket || "GlasafeOPS", path: row.payment_contract_storage_path
    });
  }
  return [...references.values()].sort((a, b) => a.source_bucket.localeCompare(b.source_bucket) || a.source_path.localeCompare(b.source_path));
}

async function download(db, bucket, objectPath) {
  const result = await db.storage.from(bucket).download(objectPath);
  if (result.error) throw new Error(`Could not download a referenced object from ${bucket}: ${result.error.message}`);
  const bytes = Buffer.from(await result.data.arrayBuffer());
  return { bytes, contentType: result.data.type || "application/octet-stream" };
}

async function copyAndVerify(db, reference) {
  const source = await download(db, reference.source_bucket, reference.source_path);
  const sourceHash = fileSha256(source.bytes);
  if (reference.file_size_bytes && reference.file_size_bytes !== source.bytes.length) {
    throw new Error(`Source size mismatch for ${reference.source_bucket}/${reference.source_path}`);
  }
  if (source.bytes.length < 1 || source.bytes.length > MAX_FILE_BYTES) {
    throw new Error(`Source size is outside the private-bucket limit for ${reference.source_bucket}/${reference.source_path}`);
  }
  const hashKey = `${sourceHash}\0${source.bytes.length}`;
  const previous = inProcessHashLocks.get(hashKey) || Promise.resolve();
  let release;
  const lock = new Promise(resolve => { release = resolve; });
  const queued = previous.then(() => lock);
  inProcessHashLocks.set(hashKey, queued);
  await previous;
  try {
    return await copyAndVerifyLocked(db, reference, source, sourceHash);
  } finally {
    release();
    if (inProcessHashLocks.get(hashKey) === queued) inProcessHashLocks.delete(hashKey);
  }
}

async function copyAndVerifyLocked(db, reference, source, sourceHash) {

  const aliasResult = await db.from("creator_legacy_document_copy_aliases")
    .select("canonical_source_bucket,canonical_source_path,content_sha256,file_size_bytes")
    .eq("source_bucket", reference.source_bucket).eq("source_path", reference.source_path).maybeSingle();
  if (aliasResult.error && !/does not exist|schema cache/i.test(aliasResult.error.message || "")) {
    throw new Error(`Could not read document-copy aliases: ${aliasResult.error.message}`);
  }
  const alias = aliasResult.data || null;
  if (alias && (alias.content_sha256 !== sourceHash || Number(alias.file_size_bytes) !== source.bytes.length)) {
    throw new Error(`Document-copy alias source bytes changed for ${reference.source_bucket}/${reference.source_path}`);
  }

  const mapped = await db.from("creator_legacy_document_copies")
    .select("target_bucket,target_path,file_size_bytes,content_sha256")
    .eq("source_bucket", reference.source_bucket).eq("source_path", reference.source_path).maybeSingle();
  if (mapped.error) throw new Error(`Could not read document-copy ledger: ${mapped.error.message}`);
  if (mapped.data && !alias && (mapped.data.target_bucket !== TARGET_BUCKET || mapped.data.target_path !== reference.target_path)) {
    throw new Error(`Document-copy ledger path conflict for ${reference.source_bucket}/${reference.source_path}`);
  }

  let canonicalLedger = null;
  let targetPath = mapped.data?.target_path || reference.target_path;
  if (alias) {
    const canonical = await db.from("creator_legacy_document_copies")
      .select("target_bucket,target_path,file_size_bytes,content_sha256")
      .eq("source_bucket", alias.canonical_source_bucket).eq("source_path", alias.canonical_source_path).maybeSingle();
    if (canonical.error || !canonical.data) throw new Error("Canonical document-copy alias has no verified ledger row");
    canonicalLedger = canonical.data;
    targetPath = canonicalLedger.target_path;
  } else {
    const duplicate = await db.from("creator_legacy_document_copies")
      .select("source_bucket,source_path,target_bucket,target_path,file_size_bytes,content_sha256")
      .eq("content_sha256", sourceHash).eq("file_size_bytes", source.bytes.length)
      .order("source_bucket", { ascending: true }).order("source_path", { ascending: true }).limit(1).maybeSingle();
    if (duplicate.error) throw new Error(`Could not find matching verified document copy: ${duplicate.error.message}`);
    if (duplicate.data && (duplicate.data.source_bucket !== reference.source_bucket || duplicate.data.source_path !== reference.source_path)) {
      canonicalLedger = duplicate.data;
      targetPath = canonicalLedger.target_path;
      const aliasInsert = await db.from("creator_legacy_document_copy_aliases").insert({
        source_bucket: reference.source_bucket, source_path: reference.source_path,
        canonical_source_bucket: canonicalLedger.source_bucket, canonical_source_path: canonicalLedger.source_path,
        content_sha256: sourceHash, file_size_bytes: source.bytes.length
      });
      if (aliasInsert.error && !/duplicate|unique/i.test(aliasInsert.error.message || "")) {
        throw new Error(`Could not record document-copy alias: ${aliasInsert.error.message}`);
      }
    }
  }

  let target;
  try {
    target = await download(db, TARGET_BUCKET, targetPath);
  } catch (error) {
    if (canonicalLedger || alias) throw new Error(`Canonical document copy is unreachable for ${reference.source_bucket}/${reference.source_path}`);
    const result = await db.storage.from(TARGET_BUCKET).upload(targetPath, source.bytes, {
      contentType: reference.content_type === "application/octet-stream" ? source.contentType : reference.content_type,
      cacheControl: "3600",
      upsert: false
    });
    if (result.error && !/already exists|duplicate/i.test(result.error.message || "")) {
      throw new Error(`Could not copy a referenced object to the private bucket: ${result.error.message}`);
    }
    target = await download(db, TARGET_BUCKET, targetPath);
  }
  const targetHash = fileSha256(target.bytes);
  if (target.bytes.length !== source.bytes.length || targetHash !== sourceHash) {
    throw new Error(`Copied object hash/size mismatch for ${reference.source_bucket}/${reference.source_path}`);
  }
  if (mapped.data && (mapped.data.file_size_bytes !== source.bytes.length || mapped.data.content_sha256 !== sourceHash)) {
    throw new Error(`Previously recorded document hash differs for ${reference.source_bucket}/${reference.source_path}`);
  }

  if (!mapped.data && !canonicalLedger && !alias) {
    const ledger = await db.from("creator_legacy_document_copies").insert({
      source_bucket: reference.source_bucket,
      source_path: reference.source_path,
      target_bucket: TARGET_BUCKET,
      target_path: reference.target_path,
      content_type: reference.content_type === "application/octet-stream" ? source.contentType : reference.content_type,
      file_size_bytes: source.bytes.length,
      content_sha256: sourceHash,
      actor_attribution: "unknown_legacy",
      verified_at: new Date().toISOString()
    });
    if (ledger.error) throw new Error(`Could not record a verified copy: ${ledger.error.message}`);
  }
  return { bytes: source.bytes.length };
}

async function runPool(items, worker) {
  let cursor = 0;
  let copied = 0;
  let bytes = 0;
  const failures = [];
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++;
      try {
        const result = await worker(items[index]);
        copied += 1;
        bytes += result.bytes || 0;
      } catch (error) {
        failures.push({ index, message: error.message });
      }
    }
  }));
  return { copied, bytes, failures };
}

async function verifySignedReads(db) {
  const result = await db.from("creator_legacy_document_copies")
    .select("source_bucket,source_path,target_bucket,target_path");
  if (result.error) throw new Error(`Could not read document-copy ledger: ${result.error.message}`);
  const checks = await runPool(result.data || [], async row => {
    const signed = await db.storage.from(row.target_bucket).createSignedUrl(row.target_path, 60);
    if (signed.error || !signed.data?.signedUrl) {
      throw new Error(`Could not sign the private copy for ${row.source_bucket}/${row.source_path}`);
    }
    return { bytes: 0 };
  });
  console.log(JSON.stringify({ mode: "verify-signed-reads", references: result.data?.length || 0,
    signedReadLinksCreated: checks.copied, failures: checks.failures }, null, 2));
  if (checks.failures.length) process.exitCode = 1;
}

async function main(db, argv, project) {
  if (argv.includes("--verify-signed-reads")) {
    await verifySignedReads(db);
    return;
  }
  const references = await fetchReferences(db);
  if (!references.length) throw new Error("No referenced Creator documents were found.");
  if (!argv.includes("--apply")) {
    console.log(JSON.stringify({ mode: "preview", project, referencedObjects: references.length, destinationBucket: TARGET_BUCKET }, null, 2));
    console.log("No objects or database rows were changed. Re-run with --apply to copy, hash-check, and record them.");
    return;
  }
  const result = await runPool(references, reference => copyAndVerify(db, reference));
  console.log(JSON.stringify({ mode: "apply", referencedObjects: references.length, copiedAndVerified: result.copied,
    totalBytes: result.bytes, sha256Verified: result.copied, failures: result.failures }, null, 2));
  if (result.failures.length) process.exitCode = 1;
}

async function runCli() {
  dotenv.config({ path: path.resolve(__dirname, "../../.env"), quiet: true });
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    console.error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.");
    process.exit(2);
  }
  const url = new URL(process.env.SUPABASE_URL);
  if (url.hostname.split(".")[0] !== "srilfkxmkbpjkyryunvm") {
    console.error("Refusing to run: configured Supabase project is not GLASAFE.");
    process.exit(2);
  }
  const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  await main(db, process.argv, url.hostname.split(".")[0]);
}

if (require.main === module) {
  runCli().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = { TARGET_BUCKET, normalizeReference, targetObjectPath, fileSha256, copyAndVerify };
