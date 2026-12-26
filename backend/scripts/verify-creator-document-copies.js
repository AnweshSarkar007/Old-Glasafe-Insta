#!/usr/bin/env node
"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");
const dotenv = require("dotenv");
const { createClient } = require("@supabase/supabase-js");

const PROJECT_REF = "srilfkxmkbpjkyryunvm";
const TARGET_BUCKET = "creator-private-documents";
const MAX_FILE_BYTES = 20 * 1024 * 1024;
const INVENTORY_PAGE_SIZE = 500;

async function fetchAllCreatorRows(db, table, columns, orderBy, filters = []) {
  const rows = [];
  let offset = 0;
  let expectedCount = null;
  while (true) {
    let query = db.from(table).select(columns, { count: "exact" });
    for (const filter of filters) {
      query = filter.operator === "is" ? query.is(filter.column, filter.value) : query.eq(filter.column, filter.value);
    }
    for (const column of orderBy || []) query = query.order(column, { ascending: true });
    query = query.range(offset, offset + INVENTORY_PAGE_SIZE - 1);
    const result = await query;
    if (result.error) throw new Error(`Could not page Creator inventory ${table}: ${result.error.message}`);
    if (result.count != null) {
      if (expectedCount === null) expectedCount = result.count;
      else if (result.count !== expectedCount) throw new Error(`Creator inventory changed while paging ${table}; rerun the preflight`);
    }
    const page = result.data || [];
    if (!page.length && expectedCount !== null && rows.length < expectedCount) {
      throw new Error(`Creator inventory page ended early for ${table}: expected ${expectedCount}, received ${rows.length}`);
    }
    rows.push(...page);
    if (expectedCount !== null) {
      if (rows.length >= expectedCount) break;
    } else if (page.length < INVENTORY_PAGE_SIZE) break;
    offset += page.length;
  }
  if (expectedCount !== null && rows.length !== expectedCount) {
    throw new Error(`Creator inventory count mismatch for ${table}: expected ${expectedCount}, received ${rows.length}`);
  }
  return rows;
}

function sha256(bytes) {
  return crypto.createHash("sha256").update(bytes).digest("hex");
}

function expectedTargetPath(bucket, sourcePath) {
  return `legacy-transfer/${bucket}/${sourcePath}`;
}

function normalizeReference(reference) {
  const bucket = String(reference.bucket || "").trim();
  const objectPath = String(reference.path || "").trim().replace(/^\/+/, "");
  if (!bucket || !objectPath || objectPath.split("/").some(part => part === "..")) {
    throw new Error("Encountered an invalid Creator document reference.");
  }
  const size = Number(reference.file_size_bytes || reference.size || 0) || null;
  if (size !== null && (!Number.isSafeInteger(size) || size < 1)) {
    throw new Error("Encountered a Creator document reference with an invalid file size.");
  }
  return {
    source_bucket: bucket,
    source_path: objectPath,
    file_size_bytes: size,
    reference_types: [...new Set(reference.reference_types || [])],
    association_keys: [...new Set(reference.association_keys || [])]
  };
}

function addReference(map, reference) {
  const normalized = normalizeReference(reference);
  const key = `${normalized.source_bucket}\0${normalized.source_path}`;
  const current = map.get(key);
  if (!current) {
    map.set(key, normalized);
    return;
  }
  if (current.file_size_bytes && normalized.file_size_bytes && current.file_size_bytes !== normalized.file_size_bytes) {
    throw new Error(`Conflicting size metadata for ${normalized.source_bucket}/${normalized.source_path}`);
  }
  current.file_size_bytes ||= normalized.file_size_bytes;
  current.reference_types = [...new Set([...current.reference_types, ...normalized.reference_types])];
  current.association_keys = [...new Set([...current.association_keys, ...normalized.association_keys])];
}

async function fetchReferences(db) {
  const references = new Map();
  const [approaches, contracts, payableFiles, rightsFiles, paymentHistory, dealEvidence] = await Promise.all([
    fetchAllCreatorRows(db, "creator_work_approaches", "creator_work_id,communication_files", ["creator_work_id"]),
    fetchAllCreatorRows(db, "creator_work_execution_contract_files", "id,creator_work_id,storage_bucket,storage_path,file_size_bytes", ["id"]),
    fetchAllCreatorRows(db, "creator_payable_invoice_files", "id,payable_id,storage_bucket,storage_path,file_size_bytes,deleted_at", ["id"]),
    fetchAllCreatorRows(db, "creator_rights_purchase_invoice_files", "id,rights_purchase_id,storage_bucket,storage_path,file_size_bytes,deleted_at", ["id"]),
    fetchAllCreatorRows(db, "creator_legacy_payment_history", "source_influencer_id,source_version,invoice_storage_bucket,invoice_storage_path,payment_contract_storage_bucket,payment_contract_storage_path", ["source_influencer_id", "source_version"]),
    fetchAllCreatorRows(db, "creator_accepted_deal_reconciliations", "id,evidence_storage_bucket,evidence_storage_path,evidence_file_name", ["id"])
  ]);
  for (const row of approaches || []) {
    for (const file of Array.isArray(row.communication_files) ? row.communication_files : []) {
      addReference(references, {
        bucket: file.storage_bucket || "GlasafeOPS", path: file.path, size: file.size,
        reference_types: ["creator_work_approaches.communication_files"],
        association_keys: [`creator_work_approaches:${row.creator_work_id}:${file.id || file.path}`]
      });
    }
  }
  for (const [rows, type] of [
    [contracts, "creator_work_execution_contract_files"],
    [payableFiles, "creator_payable_invoice_files"],
    [rightsFiles, "creator_rights_purchase_invoice_files"]
  ]) {
    for (const row of rows || []) {
      const deleted = type !== "creator_work_execution_contract_files" && Boolean(row.deleted_at);
      const ownerId = row.creator_work_id || row.payable_id || row.rights_purchase_id;
      addReference(references, {
        bucket: row.storage_bucket, path: row.storage_path,
        size: row.file_size_bytes, reference_types: [deleted ? `${type}.deleted` : type],
        association_keys: [`${type}:${row.id}:${ownerId}:${deleted ? "deleted" : "active"}`]
      });
    }
  }
  for (const row of paymentHistory || []) {
    if (row.invoice_storage_path) addReference(references, {
      bucket: row.invoice_storage_bucket || "GlasafeOPS", path: row.invoice_storage_path,
      reference_types: ["creator_legacy_payment_history.invoice"],
      association_keys: [`creator_legacy_payment_history:${row.source_influencer_id}:${row.source_version}:invoice`]
    });
    if (row.payment_contract_storage_path) addReference(references, {
      bucket: row.payment_contract_storage_bucket || "GlasafeOPS", path: row.payment_contract_storage_path,
      reference_types: ["creator_legacy_payment_history.contract"],
      association_keys: [`creator_legacy_payment_history:${row.source_influencer_id}:${row.source_version}:contract`]
    });
  }
  for (const row of dealEvidence || []) {
    if (row.evidence_storage_path) addReference(references, {
      bucket: row.evidence_storage_bucket || TARGET_BUCKET, path: row.evidence_storage_path,
      reference_types: ["creator_accepted_deal_reconciliations.evidence"],
      association_keys: [`creator_accepted_deal_reconciliations:${row.id}:evidence`]
    });
  }
  return [...references.values()].sort((a, b) =>
    a.source_bucket.localeCompare(b.source_bucket) || a.source_path.localeCompare(b.source_path));
}

async function fetchLedger(db) {
  return fetchAllCreatorRows(db, "creator_legacy_document_copies",
    "source_bucket,source_path,target_bucket,target_path,file_size_bytes,content_sha256,verified_at", ["source_bucket", "source_path"]);
}

async function fetchAliases(db) {
  return fetchAllCreatorRows(db, "creator_legacy_document_copy_aliases",
    "source_bucket,source_path,canonical_source_bucket,canonical_source_path,content_sha256,file_size_bytes", ["source_bucket", "source_path"]);
}

async function readObject(db, bucket, objectPath) {
  try {
    const result = await db.storage.from(bucket).download(objectPath);
    if (result.error) return { error: result.error.message || "Download failed" };
    const bytes = Buffer.from(await result.data.arrayBuffer());
    return { bytes, sha256: sha256(bytes) };
  } catch (error) {
    return { error: error?.message || "Download failed" };
  }
}

function indexLedger(rows) {
  const index = new Map();
  for (const row of rows) {
    const key = `${row.source_bucket}\0${row.source_path}`;
    if (index.has(key)) throw new Error(`Duplicate document-copy ledger key: ${row.source_bucket}/${row.source_path}`);
    index.set(key, row);
  }
  return index;
}

async function verifyCreatorDocumentCopies(db, { now = () => new Date().toISOString() } = {}) {
  const references = await fetchReferences(db);
  const ledgerRows = await fetchLedger(db);
  const aliasRows = await fetchAliases(db);
  const ledger = indexLedger(ledgerRows);
  const aliases = indexLedger(aliasRows);
  const referenceKeys = new Set();
  const results = [];

  for (const reference of references) {
    const key = `${reference.source_bucket}\0${reference.source_path}`;
    referenceKeys.add(key);
    if (reference.source_bucket === TARGET_BUCKET) {
      results.push({ ...reference, status: "skipped_private_source", detail: "Already stored in the private bucket" });
      continue;
    }
    const entry = ledger.get(key) || null;
    const alias = aliases.get(key) || null;
    const canonical = alias ? ledger.get(`${alias.canonical_source_bucket}\0${alias.canonical_source_path}`) || null : null;
    const targetPath = canonical?.target_path || entry?.target_path || expectedTargetPath(reference.source_bucket, reference.source_path);
    const row = {
      ...reference,
      target_bucket: entry?.target_bucket || TARGET_BUCKET,
      target_path: targetPath,
      ledger_present: Boolean(entry || alias),
      alias_present: Boolean(alias),
      canonical_source_bucket: alias?.canonical_source_bucket || null,
      canonical_source_path: alias?.canonical_source_path || null,
      ledger_verified_at: entry?.verified_at || null,
      status: entry || (alias && canonical) ? "verified" : "missing_ledger"
    };
    const source = await readObject(db, reference.source_bucket, reference.source_path);
    const target = await readObject(db, row.target_bucket, row.target_path);
    if (source.error) row.source_error = source.error;
    if (target.error) row.target_error = target.error;
    if (source.bytes) {
      row.source_size_bytes = source.bytes.length;
      row.source_sha256 = source.sha256;
      if (reference.file_size_bytes && reference.file_size_bytes !== source.bytes.length) row.source_size_matches_reference = false;
      else row.source_size_matches_reference = true;
      if (source.bytes.length > MAX_FILE_BYTES) row.source_over_limit = true;
    }
    if (target.bytes) {
      row.target_size_bytes = target.bytes.length;
      row.target_sha256 = target.sha256;
    }
    const proof = alias || entry;
    if (proof) {
      row.target_path_matches_expected = alias
        ? Boolean(canonical && canonical.target_bucket === TARGET_BUCKET && canonical.target_path === targetPath)
        : proof.target_bucket === TARGET_BUCKET && proof.target_path === expectedTargetPath(reference.source_bucket, reference.source_path);
      row.source_size_matches_ledger = Boolean(source.bytes) && source.bytes.length === Number(proof.file_size_bytes);
      row.target_size_matches_ledger = Boolean(target.bytes) && target.bytes.length === Number(proof.file_size_bytes);
      row.source_hash_matches_ledger = Boolean(source.bytes) && source.sha256 === proof.content_sha256;
      row.target_hash_matches_ledger = Boolean(target.bytes) && target.sha256 === proof.content_sha256;
    }
    row.source_target_bytes_match = Boolean(source.bytes && target.bytes)
      && source.bytes.length === target.bytes.length && source.sha256 === target.sha256;
    const deletedInvoiceOnly = reference.reference_types.some(type => type.endsWith(".deleted"))
      && reference.reference_types.filter(type => type.startsWith("creator_payable_invoice_files")
        || type.startsWith("creator_rights_purchase_invoice_files")).every(type => type.endsWith(".deleted"));
    const targetMatchesRecordedCopy = Boolean(proof && target.bytes)
      && target.bytes.length === Number(proof.file_size_bytes) && target.sha256 === proof.content_sha256;
    if (source.error && deletedInvoiceOnly && (!proof || targetMatchesRecordedCopy || target.error)) row.status = "intentionally_deleted_tombstone";
    else if (source.error || target.error) row.status = "object_unreachable";
    else if (row.source_size_matches_reference === false || row.source_over_limit
      || row.target_path_matches_expected === false || row.source_size_matches_ledger === false
      || row.target_size_matches_ledger === false || row.source_hash_matches_ledger === false
      || row.target_hash_matches_ledger === false || !row.source_target_bytes_match) row.status = "mismatch";
    results.push(row);
  }

  for (const [key, entry] of ledger) {
    if (referenceKeys.has(key)) continue;
    const source = await readObject(db, entry.source_bucket, entry.source_path);
    const target = await readObject(db, entry.target_bucket, entry.target_path);
    const row = {
      source_bucket: entry.source_bucket,
      source_path: entry.source_path,
      reference_types: [],
      target_bucket: entry.target_bucket,
      target_path: entry.target_path,
      ledger_present: true,
      ledger_verified_at: entry.verified_at || null,
      status: "orphan_ledger"
    };
    if (source.error) row.source_error = source.error;
    if (target.error) row.target_error = target.error;
    if (source.bytes) {
      row.source_size_bytes = source.bytes.length;
      row.source_sha256 = source.sha256;
      row.source_size_matches_ledger = source.bytes.length === Number(entry.file_size_bytes);
      row.source_hash_matches_ledger = source.sha256 === entry.content_sha256;
    }
    if (target.bytes) {
      row.target_size_bytes = target.bytes.length;
      row.target_sha256 = target.sha256;
      row.target_size_matches_ledger = target.bytes.length === Number(entry.file_size_bytes);
      row.target_hash_matches_ledger = target.sha256 === entry.content_sha256;
    }
    row.source_target_bytes_match = Boolean(source.bytes && target.bytes)
      && source.bytes.length === target.bytes.length && source.sha256 === target.sha256;
    if (source.error || target.error) row.status = "orphan_unreachable";
    else if (!row.source_size_matches_ledger || !row.target_size_matches_ledger
      || !row.source_hash_matches_ledger || !row.target_hash_matches_ledger || !row.source_target_bytes_match) row.status = "orphan_mismatch";
    results.push(row);
  }

  for (const [key, alias] of aliases) {
    if (referenceKeys.has(key) || ledger.has(key)) continue;
    const canonical = ledger.get(`${alias.canonical_source_bucket}\0${alias.canonical_source_path}`);
    const source = await readObject(db, alias.source_bucket, alias.source_path);
    const target = canonical ? await readObject(db, canonical.target_bucket, canonical.target_path) : { error: "Canonical ledger row missing" };
    const row = { source_bucket: alias.source_bucket, source_path: alias.source_path, reference_types: [],
      target_bucket: canonical?.target_bucket || TARGET_BUCKET, target_path: canonical?.target_path || null,
      alias_present: true, canonical_source_bucket: alias.canonical_source_bucket,
      canonical_source_path: alias.canonical_source_path, status: "orphan_alias" };
    if (source.error) row.source_error = source.error;
    if (target.error) row.target_error = target.error;
    row.source_target_bytes_match = Boolean(source.bytes && target.bytes)
      && source.bytes.length === target.bytes.length && source.sha256 === target.sha256;
    if (source.error || target.error) row.status = "orphan_unreachable";
    else if (!source.bytes || !target.bytes || source.sha256 !== alias.content_sha256 || target.sha256 !== alias.content_sha256
      || source.bytes.length !== Number(alias.file_size_bytes) || target.bytes.length !== Number(alias.file_size_bytes)
      || !row.source_target_bytes_match) row.status = "orphan_mismatch";
    results.push(row);
  }

  const counts = results.reduce((total, row) => {
    total[row.status] = (total[row.status] || 0) + 1;
    return total;
  }, {});
  const failures = Object.entries(counts).filter(([status]) => status !== "verified" && status !== "skipped_private_source"
    && status !== "intentionally_deleted_tombstone");
  return {
    generated_at: now(),
    mode: "read-only-storage-verification",
    source_classes: ["creator_work_approaches.communication_files", "creator_work_execution_contract_files", "creator_payable_invoice_files (active and deleted history)", "creator_rights_purchase_invoice_files (active and deleted history)", "creator_legacy_payment_history", "creator_accepted_deal_reconciliations.evidence"],
    target_bucket: TARGET_BUCKET,
    summary: {
      reference_count: references.length,
      ledger_count: ledgerRows.length,
      alias_count: aliasRows.length,
      verified_count: counts.verified || 0,
      private_source_skipped_count: counts.skipped_private_source || 0,
      issue_count: failures.reduce((sum, [, count]) => sum + count, 0),
      counts
    },
    objects: results
  };
}

function manifestArgument(argv) {
  const index = argv.indexOf("--manifest");
  if (index === -1) return null;
  if (!argv[index + 1] || argv[index + 1].startsWith("--")) throw new Error("--manifest requires a file path");
  return path.resolve(argv[index + 1]);
}

async function runCli() {
  dotenv.config({ path: path.resolve(__dirname, "../../.env"), quiet: true });
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    console.error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.");
    process.exit(2);
  }
  const url = new URL(process.env.SUPABASE_URL);
  if (url.hostname.split(".")[0] !== PROJECT_REF) {
    console.error("Refusing to run: configured Supabase project is not GLASAFE.");
    process.exit(2);
  }
  const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const manifest = await verifyCreatorDocumentCopies(db);
  const output = JSON.stringify(manifest, null, 2);
  const manifestPath = manifestArgument(process.argv.slice(2));
  if (manifestPath) await fs.writeFile(manifestPath, `${output}\n`, { flag: "wx" });
  console.log(output);
  if (manifest.summary.issue_count) process.exitCode = 1;
}

if (require.main === module) {
  runCli().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = {
  TARGET_BUCKET,
  expectedTargetPath,
  fetchAliases,
  normalizeReference,
  fetchAllCreatorRows,
  fetchReferences,
  verifyCreatorDocumentCopies
};
