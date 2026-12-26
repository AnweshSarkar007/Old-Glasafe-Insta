"use strict";

const crypto = require("node:crypto");

function contentAddressedPath(sha256) {
  if (!/^[0-9a-f]{64}$/.test(String(sha256))) throw new Error("A lowercase SHA-256 digest is required");
  return `content-addressed/${sha256.slice(0, 2)}/${sha256}`;
}

function planCreatorDocumentAliases(objects) {
  const byContent = new Map();
  for (const object of objects || []) {
    const bytes = object.bytes ? Buffer.from(object.bytes) : null;
    const size = Number(object.file_size_bytes ?? bytes?.length);
    const sha256 = object.content_sha256 || (bytes ? crypto.createHash("sha256").update(bytes).digest("hex") : null);
    if (!sha256 || !/^[0-9a-f]{64}$/.test(sha256) || !size || size > 20 * 1024 * 1024) continue;
    const groupKey = `${sha256}:${size}`;
    const group = byContent.get(groupKey) || { sha256, file_size_bytes: size, objects: [] };
    if (group.file_size_bytes !== size) throw new Error(`Conflicting file sizes for hash ${sha256}`);
    group.objects.push({ bucket: object.bucket, path: object.path, content_type: object.content_type || null });
    byContent.set(groupKey, group);
  }
  return [...byContent.values()]
    .filter(group => group.objects.length > 1 || group.objects[0]?.path !== contentAddressedPath(group.sha256)
      || group.objects[0]?.bucket !== "creator-private-documents")
    .map(group => {
      const contentTypes = [...new Set(group.objects.map(item => item.content_type).filter(Boolean))];
      const allowedContentTypes = ["image/jpeg", "image/png", "image/gif", "image/webp", "application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"];
      const observedAllowedContentTypes = contentTypes.filter(type => allowedContentTypes.includes(type));
      const contentTypeConflict = observedAllowedContentTypes.length > 1;
      const contentType = !contentTypeConflict ? observedAllowedContentTypes[0] || null : null;
      return {
        content_sha256: group.sha256,
        file_size_bytes: group.file_size_bytes,
        canonical_bucket: "creator-private-documents",
        canonical_path: contentAddressedPath(group.sha256),
        content_type: contentType,
        content_type_conflict: contentTypeConflict,
        observed_content_types: contentTypes,
        aliases: group.objects.filter(item => item.bucket !== "creator-private-documents"
          || item.path !== contentAddressedPath(group.sha256))
          .map(item => ({ source_bucket: item.bucket, source_path: item.path }))
          .sort((a, b) => a.source_bucket.localeCompare(b.source_bucket) || a.source_path.localeCompare(b.source_path))
      };
    })
    .sort((a, b) => a.content_sha256.localeCompare(b.content_sha256));
}

function verifyAssociationResolution(associations, aliasMap, objectMap) {
  const failures = [];
  for (const association of associations || []) {
    const key = `${association.bucket}\0${association.path}`;
    const target = aliasMap.get(key) || { bucket: association.bucket, path: association.path };
    if (!objectMap.has(`${target.bucket}\0${target.path}`)) failures.push({ ...association, status: "unresolved" });
  }
  return failures;
}

module.exports = { contentAddressedPath, planCreatorDocumentAliases, verifyAssociationResolution };
