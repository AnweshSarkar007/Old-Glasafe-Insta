#!/usr/bin/env node
"use strict";

const path = require("node:path");
const crypto = require("node:crypto");
const dotenv = require("dotenv");
const { createClient } = require("@supabase/supabase-js");
const { fetchReferences, fetchAllCreatorRows } = require("./verify-creator-document-copies");
const { planCreatorDocumentAliases } = require("../services/creatorDocumentDedup");

const PROJECT_REF = "srilfkxmkbpjkyryunvm";
const TARGET_BUCKET = "creator-private-documents";

function isDeletedOnlyInvoiceReference(reference) {
  const invoiceTypes = [...reference.reference_types].filter(type => type === "creator_payable_invoice_files"
    || type === "creator_rights_purchase_invoice_files" || type.endsWith("_invoice_files.deleted"));
  return invoiceTypes.length > 0 && invoiceTypes.every(type => type.endsWith(".deleted"));
}

function aliasSourceReference(alias) {
  return { bucket: alias.source_bucket, path: alias.source_path };
}

async function findActiveInvoicePathCollisions(db) {
  const [payables, rights] = await Promise.all([
    fetchAllCreatorRows(db, "creator_payable_invoice_files", "id,payable_id,storage_bucket,storage_path", ["id"], [{ operator: "is", column: "deleted_at", value: null }]),
    fetchAllCreatorRows(db, "creator_rights_purchase_invoice_files", "id,rights_purchase_id,storage_bucket,storage_path", ["id"], [{ operator: "is", column: "deleted_at", value: null }])
  ]);
  const collisions = [];
  for (const [kind, ownerField, rows] of [
    ["payable", "payable_id", payables], ["rights_purchase", "rights_purchase_id", rights]
  ]) {
    const grouped = new Map();
    for (const row of rows) {
      const key = `${row[ownerField]}\0${row.storage_bucket}\0${row.storage_path}`;
      const group = grouped.get(key) || { kind, owner_id: row[ownerField], storage_bucket: row.storage_bucket,
        storage_path: row.storage_path, file_ids: [] };
      group.file_ids.push(row.id);
      grouped.set(key, group);
    }
    collisions.push(...[...grouped.values()].filter(group => group.file_ids.length > 1));
  }
  return collisions;
}

async function listLegacyCopyTargets(db) {
  const rows = await fetchAllCreatorRows(db, "creator_legacy_document_copies",
    "source_bucket,source_path,target_bucket,target_path,content_sha256,file_size_bytes,verified_at", ["source_bucket", "source_path"]);
  return rows.filter(row => row.verified_at && row.target_bucket && row.target_path);
}

function mergeReferences(rows, copiedTargets) {
  const references = new Map();
  for (const reference of rows) {
    const key = `${reference.source_bucket}\0${reference.source_path}`;
    const current = references.get(key) || { bucket: reference.source_bucket, path: reference.source_path, reference_types: new Set(), association_keys: new Set(), file_size_bytes: null };
    for (const type of reference.reference_types || []) current.reference_types.add(type);
    for (const association of reference.association_keys || []) current.association_keys.add(association);
    if (reference.file_size_bytes != null) current.file_size_bytes = Number(reference.file_size_bytes);
    references.set(key, current);
  }
  for (const target of copiedTargets) {
    const sourceKey = `${target.source_bucket}\0${target.source_path}`;
    const source = references.get(sourceKey) || { bucket: target.source_bucket, path: target.source_path, reference_types: new Set(), association_keys: new Set(), file_size_bytes: null };
    source.reference_types.add("creator_legacy_document_copies.source");
    source.association_keys.add(`creator_legacy_document_copies:${target.source_bucket}:${target.source_path}:source`);
    if (target.file_size_bytes != null) source.file_size_bytes = Number(target.file_size_bytes);
    references.set(sourceKey, source);
    const key = `${target.target_bucket}\0${target.target_path}`;
    const current = references.get(key) || { bucket: target.target_bucket, path: target.target_path, reference_types: new Set(), association_keys: new Set(), file_size_bytes: null };
    current.reference_types.add("creator_legacy_document_copies.target");
    current.association_keys.add(`creator_legacy_document_copies:${target.source_bucket}:${target.source_path}:target`);
    if (target.file_size_bytes != null) current.file_size_bytes = Number(target.file_size_bytes);
    references.set(key, current);
  }
  return [...references.values()].sort((a, b) => a.bucket.localeCompare(b.bucket) || a.path.localeCompare(b.path));
}

async function readCreatorObject(db, reference) {
  const result = await db.storage.from(reference.bucket).download(reference.path);
  if (result.error || !result.data) throw new Error(`Cannot hash ${reference.bucket}/${reference.path}: ${result.error?.message || "missing object"}`);
  return Buffer.from(await result.data.arrayBuffer());
}

async function putCanonical(db, group, bytes) {
  const bucket = db.storage.from(TARGET_BUCKET);
  if (!group.content_type) throw new Error(`No allowed content type is available for ${group.canonical_path}`);
  const upload = await bucket.upload(group.canonical_path, bytes, { upsert: false, contentType: group.content_type });
  if (upload.error) {
    const existing = await bucket.download(group.canonical_path);
    if (existing.error || !existing.data) throw upload.error;
    const existingBytes = Buffer.from(await existing.data.arrayBuffer());
    const digest = require("node:crypto").createHash("sha256").update(existingBytes).digest("hex");
    if (digest !== group.content_sha256 || existingBytes.length !== group.file_size_bytes) {
      throw new Error(`Existing canonical object is inconsistent: ${group.canonical_path}`);
    }
  }
  const registered = await db.rpc("register_creator_document_blob", {
    p_content_sha256: group.content_sha256, p_file_size_bytes: group.file_size_bytes,
    p_storage_bucket: TARGET_BUCKET, p_storage_path: group.canonical_path
  });
  if (registered.error) throw registered.error;
}

async function applyAliases(db, group) {
  const rows = [];
  for (const alias of group.aliases) {
    const existing = await db.from("creator_document_path_aliases")
      .select("canonical_bucket,canonical_path,content_sha256,file_size_bytes")
      .eq("source_bucket", alias.source_bucket).eq("source_path", alias.source_path).maybeSingle();
    if (existing.error) throw existing.error;
    if (existing.data) {
      if (existing.data.canonical_bucket !== group.canonical_bucket
          || existing.data.canonical_path !== group.canonical_path
          || existing.data.content_sha256 !== group.content_sha256
          || Number(existing.data.file_size_bytes) !== group.file_size_bytes) {
        throw new Error(`Existing immutable alias conflicts with verified bytes: ${alias.source_bucket}/${alias.source_path}`);
      }
      continue;
    }
    rows.push({ ...alias, canonical_bucket: group.canonical_bucket, canonical_path: group.canonical_path,
      content_sha256: group.content_sha256, file_size_bytes: group.file_size_bytes });
  }
  if (rows.length) {
    const inserted = await db.from("creator_document_path_aliases").insert(rows);
    if (inserted.error) throw inserted.error;
  }
}

async function buildCreatorDocumentDedupPlan(db) {
  const [liveReferences, legacyTargets, invoicePathCollisions] = await Promise.all([
    fetchReferences(db), listLegacyCopyTargets(db), findActiveInvoicePathCollisions(db)
  ]);
  const associations = mergeReferences(liveReferences, legacyTargets);
  const objectRows = [];
  const objectByPath = new Map();
  const unresolved = [];
  const intentionallyDeletedPaths = new Set();
  const intentionallyDeleted = [];
  for (const reference of associations) {
    try {
      const downloaded = await db.storage.from(reference.bucket).download(reference.path);
      if (downloaded.error || !downloaded.data) throw new Error(`Cannot hash ${reference.bucket}/${reference.path}: ${downloaded.error?.message || "missing object"}`);
      const content_type = downloaded.data.type || null;
      const bytes = Buffer.from(await downloaded.data.arrayBuffer());
      const file_size_bytes = bytes.length;
      const content_sha256 = crypto.createHash("sha256").update(bytes).digest("hex");
      if (reference.file_size_bytes != null && reference.file_size_bytes !== file_size_bytes) {
        unresolved.push({ bucket: reference.bucket, path: reference.path, reference_types: [...reference.reference_types],
          reason: `Stored bytes (${file_size_bytes}) do not match reference size (${reference.file_size_bytes})` });
        continue;
      }
      objectRows.push({ bucket: reference.bucket, path: reference.path, file_size_bytes, content_sha256, content_type });
      objectByPath.set(`${reference.bucket}\0${reference.path}`, { file_size_bytes, content_sha256 });
    } catch (error) {
      if (isDeletedOnlyInvoiceReference(reference)) {
        intentionallyDeletedPaths.add(`${reference.bucket}\0${reference.path}`);
        intentionallyDeleted.push({ bucket: reference.bucket, path: reference.path,
          association_keys: [...reference.association_keys], reason: "soft-deleted invoice object is absent; metadata remains as a tombstone" });
      } else {
        unresolved.push({ bucket: reference.bucket, path: reference.path, reference_types: [...reference.reference_types], reason: error.message });
      }
    }
  }
  unresolved.push(...objectRows.filter(row => !row.file_size_bytes || row.file_size_bytes > 20 * 1024 * 1024).map(row => ({
    bucket: row.bucket, path: row.path, file_size_bytes: row.file_size_bytes,
    reference_types: associations.find(reference => reference.bucket === row.bucket && reference.path === row.path)?.reference_types,
    reason: !row.file_size_bytes ? "empty object preserved without deduplication" : "historical object exceeds the new-upload limit; preserved without deduplication"
  })));
  const groups = planCreatorDocumentAliases(objectRows);
  for (const group of groups) {
    group.reference_types = group.aliases.map(alias => ({
      ...alias,
      types: associations.find(reference => reference.bucket === alias.source_bucket && reference.path === alias.source_path)
        ?.reference_types ? [...associations.find(reference => reference.bucket === alias.source_bucket && reference.path === alias.source_path).reference_types] : [],
      association_keys: associations.find(reference => reference.bucket === alias.source_bucket && reference.path === alias.source_path)
        ?.association_keys ? [...associations.find(reference => reference.bucket === alias.source_bucket && reference.path === alias.source_path).association_keys] : []
    }));
  }
  const associationRows = associations.flatMap(reference => [...reference.association_keys].map(association_key => ({
    association_key, bucket: reference.bucket, path: reference.path,
    file_size_bytes: objectByPath.get(`${reference.bucket}\0${reference.path}`)?.file_size_bytes || null,
    content_sha256: objectByPath.get(`${reference.bucket}\0${reference.path}`)?.content_sha256 || null,
    status: intentionallyDeletedPaths.has(`${reference.bucket}\0${reference.path}`) ? "intentionally_deleted_tombstone"
      : objectByPath.has(`${reference.bucket}\0${reference.path}`)
      ? objectByPath.get(`${reference.bucket}\0${reference.path}`).file_size_bytes > 0 ? objectByPath.get(`${reference.bucket}\0${reference.path}`).file_size_bytes <= 20 * 1024 * 1024 ? "resolves_after_apply" : "preserved_without_deduplication" : "preserved_without_deduplication"
      : "unresolved"
  })));
  return { associations, groups, unresolved, intentionallyDeleted, associationRows, objects: objectByPath, invoicePathCollisions };
}

async function verifyAppliedDedup(db, expectedAssociationKeys) {
  const current = await buildCreatorDocumentDedupPlan(db);
  const [aliasRows, blobRows] = await Promise.all([
    fetchAllCreatorRows(db, "creator_document_path_aliases", "source_bucket,source_path,canonical_bucket,canonical_path,content_sha256,file_size_bytes", ["source_bucket", "source_path"]),
    fetchAllCreatorRows(db, "creator_document_blobs", "content_sha256,file_size_bytes,storage_bucket,storage_path", ["content_sha256"])
  ]);
  const aliases = new Map(aliasRows.map(row => [`${row.source_bucket}\0${row.source_path}`, row]));
  const blobs = new Map(blobRows.map(row => [row.content_sha256, row]));
  const expected = [...expectedAssociationKeys].sort();
  const actual = current.associationRows.map(row => row.association_key).sort();
  const issues = [];
  if (JSON.stringify(expected) !== JSON.stringify(actual)) {
    issues.push({ reason: "association_key_set_changed", expected_count: expected.length, actual_count: actual.length });
  }
  const canonicalObjects = new Map();
  const associations = [];
  for (const reference of current.associations) {
    const key = `${reference.bucket}\0${reference.path}`;
    const metadata = current.objects.get(key);
    if (!metadata) {
      if (isDeletedOnlyInvoiceReference(reference)) {
        associations.push({ bucket: reference.bucket, path: reference.path, association_keys: [...reference.association_keys], status: "intentionally_deleted_tombstone" });
        continue;
      }
      associations.push({ bucket: reference.bucket, path: reference.path, association_keys: [...reference.association_keys], status: "unresolved" });
      issues.push({ bucket: reference.bucket, path: reference.path, reason: "source_object_unreachable" });
      continue;
    }
    if (!metadata.file_size_bytes || metadata.file_size_bytes > 20 * 1024 * 1024) {
      associations.push({ bucket: reference.bucket, path: reference.path, association_keys: [...reference.association_keys], status: "preserved_without_deduplication" });
      continue;
    }
    const expectedPath = `content-addressed/${metadata.content_sha256.slice(0, 2)}/${metadata.content_sha256}`;
    const alias = aliases.get(key);
    const targetBucket = alias?.canonical_bucket || reference.bucket;
    const targetPath = alias?.canonical_path || reference.path;
    const blob = blobs.get(metadata.content_sha256);
    const targetIsValid = targetBucket === TARGET_BUCKET && targetPath === expectedPath
      && blob && Number(blob.file_size_bytes) === metadata.file_size_bytes
      && blob.storage_bucket === TARGET_BUCKET && blob.storage_path === expectedPath;
    const aliasIsValid = !alias || (alias.content_sha256 === metadata.content_sha256
      && Number(alias.file_size_bytes) === metadata.file_size_bytes);
    if (!targetIsValid || !aliasIsValid) {
      associations.push({ bucket: reference.bucket, path: reference.path, association_keys: [...reference.association_keys], status: "alias_or_registry_mismatch" });
      issues.push({ bucket: reference.bucket, path: reference.path, reason: "alias_or_registry_mismatch" });
      continue;
    }
    canonicalObjects.set(expectedPath, { bucket: TARGET_BUCKET, path: expectedPath,
      content_sha256: metadata.content_sha256, file_size_bytes: metadata.file_size_bytes });
    associations.push({ bucket: reference.bucket, path: reference.path, association_keys: [...reference.association_keys],
      target_bucket: targetBucket, target_path: targetPath, status: "resolved" });
  }
  const verifiedCanonicalObjects = [];
  for (const canonical of canonicalObjects.values()) {
    try {
      const bytes = await readCreatorObject(db, canonical);
      const sha256 = crypto.createHash("sha256").update(bytes).digest("hex");
      const verified = bytes.length === canonical.file_size_bytes && sha256 === canonical.content_sha256;
      verifiedCanonicalObjects.push({ path: canonical.path, file_size_bytes: bytes.length, content_sha256: sha256, verified });
      if (!verified) issues.push({ path: canonical.path, reason: "canonical_object_hash_or_size_mismatch" });
    } catch (error) {
      verifiedCanonicalObjects.push({ path: canonical.path, verified: false, error: error.message });
      issues.push({ path: canonical.path, reason: "canonical_object_unreachable" });
    }
  }
  return {
    association_count: actual.length,
    association_key_set_unchanged: JSON.stringify(expected) === JSON.stringify(actual),
    resolved_association_count: associations.filter(row => row.status === "resolved").reduce((total, row) => total + row.association_keys.length, 0),
    preserved_without_deduplication_count: associations.filter(row => row.status === "preserved_without_deduplication").reduce((total, row) => total + row.association_keys.length, 0),
    intentionally_deleted_tombstone_count: associations.filter(row => row.status === "intentionally_deleted_tombstone").reduce((total, row) => total + row.association_keys.length, 0),
    issue_count: issues.length, issues, associations, verified_canonical_objects: verifiedCanonicalObjects
  };
}

async function run({ db, apply = false }) {
  const { associations, groups, unresolved, intentionallyDeleted, associationRows, invoicePathCollisions } = await buildCreatorDocumentDedupPlan(db);
  const associationKeysBeforeApply = associationRows.map(row => row.association_key);
  const report = {
    mode: apply ? "apply" : "read-only-preflight",
    association_object_count: associations.length,
    association_count: associationRows.length,
    association_reconciliation: {
      resolvable_after_apply: associationRows.filter(row => row.status !== "unresolved").length,
      unresolved_count: associationRows.filter(row => row.status === "unresolved").length,
      intentionally_deleted_tombstone_count: associationRows.filter(row => row.status === "intentionally_deleted_tombstone").length,
      references: associationRows
    },
    duplicate_content_group_count: groups.filter(group => group.aliases.length > 0).length,
    alias_count: groups.reduce((total, group) => total + group.aliases.length, 0),
    unsupported_content_type_group_count: groups.filter(group => !group.content_type).length,
    conflicting_content_type_group_count: groups.filter(group => group.content_type_conflict).length,
    invoice_path_collision_count: invoicePathCollisions.length,
    invoice_path_collisions: invoicePathCollisions,
    unresolved,
    intentionally_deleted_tombstones: intentionallyDeleted,
    groups: groups.map(({ content_sha256, file_size_bytes, canonical_bucket, canonical_path, content_type, content_type_conflict, observed_content_types, reference_types, aliases }) => ({
      content_sha256, file_size_bytes, canonical_bucket, canonical_path, content_type, content_type_conflict,
      observed_content_types, alias_count: aliases.length, reference_types
    }))
  };
  if (apply) {
    if (report.unsupported_content_type_group_count || report.conflicting_content_type_group_count) throw new Error("Refusing to apply document aliases: at least one content group has no MIME type allowed or has conflicting allowed MIME labels");
    if (invoicePathCollisions.length) throw new Error("Refusing to apply document aliases while active same-owner invoice path collisions exist");
    for (const group of groups) {
      const alias = group.aliases[0];
      if (!alias) throw new Error(`No source alias found for ${group.content_sha256}`);
      const bytes = await readCreatorObject(db, aliasSourceReference(alias));
      if (bytes.length !== group.file_size_bytes || crypto.createHash("sha256").update(bytes).digest("hex") !== group.content_sha256) {
        throw new Error(`Representative bytes changed after preflight: ${alias.source_bucket}/${alias.source_path}`);
      }
      await putCanonical(db, group, bytes);
      await applyAliases(db, group);
    }
    report.applied = true;
    report.postflight = await verifyAppliedDedup(db, associationKeysBeforeApply);
  }
  return report;
}

async function main() {
  dotenv.config({ path: path.resolve(__dirname, "../../.env"), quiet: true });
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required");
  const url = new URL(process.env.SUPABASE_URL);
  if (url.hostname.split(".")[0] !== PROJECT_REF) throw new Error("Refusing to run: configured project is not GLASAFE");
  const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const report = await run({ db, apply: process.argv.includes("--apply") });
  console.log(JSON.stringify(report, null, 2));
  if (report.postflight?.issue_count) process.exitCode = 1;
}

if (require.main === module) main().catch(error => { console.error(error.stack || error.message); process.exitCode = 1; });

module.exports = { aliasSourceReference, putCanonical, mergeReferences, isDeletedOnlyInvoiceReference, buildCreatorDocumentDedupPlan, findActiveInvoicePathCollisions, verifyAppliedDedup, run };
