#!/usr/bin/env node
"use strict";

// Read-only archive of Creator Storage objects from the GLASAFE main project.
// Output is written outside the repository under the current user's LocalAppData.
const crypto = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const dotenv = require("dotenv");
const { createClient } = require("@supabase/supabase-js");

const PROJECT_REF = "srilfkxmkbpjkyryunvm";
const SHARED_BUCKET = "GlasafeOPS";
const ALL_BUCKETS = ["creator-private-documents", "creator-ad-rights-invoices"];
const PAGE_SIZE = 1000;
const CONCURRENCY = 4;

function sha256(bytes) { return crypto.createHash("sha256").update(bytes).digest("hex"); }

function validateObjectPath(value) {
  const objectPath = String(value || "");
  const parts = objectPath.split("/");
  if (!objectPath || path.posix.isAbsolute(objectPath) || parts.some(part => !part || part === "." || part === ".." || part.includes(":")) || objectPath.includes("\\")) {
    throw new Error("Storage returned an unsafe object path; refusing to write it locally.");
  }
  return objectPath;
}

function restrictDirectory(directory) {
  if (process.platform !== "win32") throw new Error("Creator Storage backup requires Windows ACL support.");
  const userSid = execFileSync("powershell.exe", ["-NoProfile", "-Command", "[System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value"], { encoding: "utf8", windowsHide: true }).trim();
  if (!/^S-1-5-21-/.test(userSid)) throw new Error("Could not identify the current Windows user for backup ACLs.");
  const icacls = path.join(process.env.SystemRoot || "C:\\Windows", "System32", "icacls.exe");
  execFileSync(icacls, [directory, "/inheritance:r", "/grant:r", `*${userSid}:(OI)(CI)F`, "*S-1-5-18:(OI)(CI)F"], { stdio: "ignore", windowsHide: true });
}

async function listBucketObjects(storage, bucket) {
  const objects = [];
  async function walk(prefix) {
    for (let offset = 0; ; offset += PAGE_SIZE) {
      const { data, error } = await storage.from(bucket).list(prefix, { limit: PAGE_SIZE, offset, sortBy: { column: "name", order: "asc" } });
      if (error) throw new Error(`Could not list Storage inventory for ${bucket}.`);
      for (const entry of data || []) {
        const fullPath = validateObjectPath(prefix ? `${prefix}/${entry.name}` : entry.name);
        if (entry.id === null) await walk(fullPath);
        else objects.push({ bucket, path: fullPath, size: Number(entry.metadata?.size ?? entry.metadata?.contentLength ?? 0), contentType: entry.metadata?.mimetype || null, lastModified: entry.updated_at || entry.created_at || null, etag: entry.metadata?.eTag || entry.metadata?.etag || null });
      }
      if (!data || data.length < PAGE_SIZE) break;
    }
  }
  await walk("");
  return objects;
}

async function runPool(items, worker) {
  let next = 0;
  const failures = [];
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      try { await worker(items[index]); }
      catch { failures.push(index); }
    }
  }));
  return failures;
}

async function downloadObject(storage, root, item) {
  const { data, error } = await storage.from(item.bucket).download(item.path);
  if (error || !data) throw new Error("Storage download failed.");
  const bytes = Buffer.from(await data.arrayBuffer());
  if (!Number.isSafeInteger(item.size) || item.size !== bytes.byteLength) throw new Error("Downloaded object size differs from Storage inventory.");
  const destination = path.join(root, item.bucket, ...item.path.split("/"));
  if (!destination.startsWith(`${root}${path.sep}`)) throw new Error("Refusing to write outside backup directory.");
  await fs.mkdir(path.dirname(destination), { recursive: true });
  await fs.writeFile(destination, bytes, { flag: "wx" });
  item.sha256 = sha256(bytes);
}

function normalizedInventory(objects) {
  return objects.map(({ bucket, path: objectPath, size, etag, lastModified }) => ({ bucket, path: objectPath, size, etag: etag || null, lastModified: lastModified || null }))
    .sort((a, b) => `${a.bucket}\0${a.path}`.localeCompare(`${b.bucket}\0${b.path}`));
}

async function main() {
  const verifyArg = process.argv.indexOf("--verify");
  if (verifyArg >= 0) {
    const archivePath = path.resolve(process.argv[verifyArg + 1] || "");
    const result = await verifyArchive(archivePath);
    console.log(JSON.stringify(result));
    if (result.failures) process.exitCode = 1;
    return;
  }
  if (process.platform !== "win32" || !process.env.LOCALAPPDATA) throw new Error("Run this utility on Windows with LOCALAPPDATA configured.");
  dotenv.config({ path: path.resolve(__dirname, "../../.env"), quiet: true });
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) throw new Error("Supabase credentials are not configured in the project .env file.");
  const projectRef = new URL(process.env.SUPABASE_URL).hostname.split(".")[0];
  if (projectRef !== PROJECT_REF) throw new Error("Configured Supabase project is not GLASAFE; refusing to read Storage.");
  const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

  const inventories = await Promise.all([SHARED_BUCKET, ...ALL_BUCKETS].map(bucket => listBucketObjects(db.storage, bucket)));
  const shared = inventories[0];
  const creatorShared = shared.filter(item => item.path.split("/")[0].toLowerCase().startsWith("creator-"));
  const excludedShared = shared.filter(item => !item.path.split("/")[0].toLowerCase().startsWith("creator-"));
  const selected = [...creatorShared, ...inventories.slice(1).flat()];
  if (!selected.length) throw new Error("No Creator Storage objects were found; refusing to create an empty archive.");

  const outputRoot = path.join(process.env.LOCALAPPDATA, "GlasafeOps", "creator-storage-backups");
  await fs.mkdir(outputRoot, { recursive: true });
  restrictDirectory(outputRoot);
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/Z$/, "Z");
  const finalPath = path.join(outputRoot, `creator-storage-${stamp}`);
  const partialPath = `${finalPath}.partial`;
  await fs.mkdir(partialPath);
  restrictDirectory(partialPath);

  const failures = await runPool(selected, item => downloadObject(db.storage, partialPath, item));
  if (failures.length) throw new Error(`${failures.length} Storage object(s) could not be downloaded or verified; incomplete .partial archive retained.`);

  const verification = await Promise.all([SHARED_BUCKET, ...ALL_BUCKETS].map(bucket => listBucketObjects(db.storage, bucket)));
  const afterShared = verification[0];
  const afterSelected = [...afterShared.filter(item => item.path.split("/")[0].toLowerCase().startsWith("creator-")), ...verification.slice(1).flat()];
  if (JSON.stringify(normalizedInventory(selected)) !== JSON.stringify(normalizedInventory(afterSelected))) {
    throw new Error("Creator Storage inventory changed during backup; incomplete .partial archive retained.");
  }

  const manifest = {
    project_ref: PROJECT_REF,
    created_at: new Date().toISOString(),
    scope: { shared_bucket: SHARED_BUCKET, shared_bucket_rule: "All root prefixes beginning creator-", dedicated_buckets: ALL_BUCKETS },
    object_count: selected.length,
    total_bytes: selected.reduce((sum, item) => sum + item.size, 0),
    excluded_shared_object_count: excludedShared.length,
    excluded_shared_total_bytes: excludedShared.reduce((sum, item) => sum + item.size, 0),
    inventory_unchanged_after_download: true,
    objects: selected.map(item => ({ ...item }))
  };
  await fs.writeFile(path.join(partialPath, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`, { flag: "wx" });
  restrictDirectory(partialPath);
  await fs.rename(partialPath, finalPath);
  const manifestHash = sha256(await fs.readFile(path.join(finalPath, "manifest.json")));
  console.log(JSON.stringify({ project_ref: PROJECT_REF, archive_path: finalPath, object_count: selected.length, total_bytes: manifest.total_bytes, excluded_shared_object_count: excludedShared.length, excluded_shared_total_bytes: manifest.excluded_shared_total_bytes, manifest_sha256: manifestHash, inventory_unchanged_after_download: true }));
}

async function verifyArchive(archivePath) {
  const outputRoot = path.resolve(process.env.LOCALAPPDATA || "", "GlasafeOps", "creator-storage-backups");
  if (!process.env.LOCALAPPDATA || !path.isAbsolute(archivePath) || archivePath.endsWith(".partial")) {
    throw new Error("Verification path must point to a completed archive in the protected LocalAppData backup directory.");
  }
  const [rootRealPath, archiveRealPath] = await Promise.all([fs.realpath(outputRoot), fs.realpath(archivePath)]);
  const relativeArchivePath = path.relative(rootRealPath, archiveRealPath);
  if (!relativeArchivePath || relativeArchivePath.startsWith("..") || path.isAbsolute(relativeArchivePath)) {
    throw new Error("Verification path must resolve beneath the protected LocalAppData backup directory.");
  }
  const manifestPath = path.join(archivePath, "manifest.json");
  const manifestBytes = await fs.readFile(manifestPath);
  const manifest = JSON.parse(manifestBytes.toString("utf8"));
  if (manifest.project_ref !== PROJECT_REF || !Array.isArray(manifest.objects)) throw new Error("Backup manifest is invalid or belongs to another project.");
  const expected = new Set(["manifest.json"]);
  let totalBytes = 0;
  let failures = 0;
  for (const item of manifest.objects) {
    const objectPath = validateObjectPath(item.path);
    const relative = path.join(item.bucket, ...objectPath.split("/"));
    expected.add(relative.toLowerCase());
    const fullPath = path.join(archivePath, relative);
    try {
      const bytes = await fs.readFile(fullPath);
      if (bytes.byteLength !== item.size || sha256(bytes) !== item.sha256) failures += 1;
      totalBytes += bytes.byteLength;
    } catch { failures += 1; }
  }
  let actualFiles = 0;
  async function walk(directory, prefix = "") {
    for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
      const relative = path.join(prefix, entry.name);
      if (entry.isDirectory()) await walk(path.join(directory, entry.name), relative);
      else { actualFiles += 1; if (!expected.has(relative.toLowerCase())) failures += 1; }
    }
  }
  await walk(archivePath);
  if (actualFiles !== expected.size || totalBytes !== manifest.total_bytes || manifest.objects.length !== manifest.object_count) failures += 1;
  return { project_ref: manifest.project_ref, archive_path: archivePath, object_count: manifest.objects.length, files_checked: actualFiles - 1, total_bytes: totalBytes, manifest_sha256: sha256(manifestBytes), failures };
}

if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 1; });

module.exports = { sha256, validateObjectPath, normalizedInventory, verifyArchive };
