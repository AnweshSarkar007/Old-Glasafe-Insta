const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const migrationPath = path.join(__dirname, "../sql/creator_v2/045_creator_rights_freeze_on_approval.sql");
const legacyFreezeMigrationPath = path.join(__dirname, "../sql/creator_v2/049_creator_rights_legacy_invoice_freeze.sql");

test("approval freezes AD Rights invoices and archival no longer requires an invoice", () => {
  const sql = fs.readFileSync(migrationPath, "utf8");
  assert.match(sql, /purchase_row\.status\s+not\s+in\s*\('draft',\s*'pending'\)/i);
  assert.doesNotMatch(sql, /purchase_row\.status\s+not\s+in\s*\([^)]*'approved'/i);
  assert.match(sql, /drop trigger if exists creator_works_archive_approved_rights_invoice_guard/i);
  assert.doesNotMatch(sql, /Attach the approved AD Rights invoice before archiving this work/i);
});

test("legacy imported invoices cannot bypass the approved-status freeze", () => {
  const sql = fs.readFileSync(legacyFreezeMigrationPath, "utf8");
  const approvedGuard = sql.indexOf("purchase_row.status not in ('draft', 'pending')");
  const legacyBranch = sql.indexOf("if new.source_kind = 'legacy_import' then");
  assert.ok(approvedGuard >= 0 && legacyBranch > approvedGuard);
  assert.match(sql, /Approved rights invoice sets cannot be changed/);
  assert.match(sql, /purchase_row\.status = 'approved'/);
});
