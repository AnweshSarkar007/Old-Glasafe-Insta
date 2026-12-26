"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { sha256, validateObjectPath, normalizedInventory } = require("../scripts/backup-creator-storage");

test("Creator Storage archive hashes exact bytes", () => {
  assert.equal(sha256(Buffer.from("glasafe")), "5b01c1a8b529f514d2e5fffaf60a40d7e52a19b3496892309cfeafd43f98c1b7");
});

test("Creator Storage archive rejects unsafe object paths", () => {
  assert.equal(validateObjectPath("creator-invoices/2026/invoice.pdf"), "creator-invoices/2026/invoice.pdf");
  for (const candidate of ["../secret", "creator/../../secret", "C:\\secret", "C:relative", "/absolute/file", "creator//empty-part"]) {
    assert.throws(() => validateObjectPath(candidate));
  }
});

test("Creator Storage inventory comparison ignores list order", () => {
  const one = [{ bucket: "GlasafeOPS", path: "creator-a/a.pdf", size: 10 }, { bucket: "creator-private-documents", path: "creator-b/b.pdf", size: 20 }];
  const two = [...one].reverse();
  assert.deepEqual(normalizedInventory(one), normalizedInventory(two));
});
