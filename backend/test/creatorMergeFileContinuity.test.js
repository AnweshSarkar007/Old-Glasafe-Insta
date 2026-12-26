"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { planCreatorDocumentAliases, verifyAssociationResolution } = require("../services/creatorDocumentDedup");

const mergeSql = fs.readFileSync(path.join(__dirname, "../sql/creator_v2/056_creator_legacy_sources_read_only.sql"), "utf8");

test("D16 merge keeps document, payable and rights associations resolvable by stable work IDs", () => {
  const merge = mergeSql.match(/create or replace function public\.merge_creator_profiles\([\s\S]*?\nend \$\$;/i)?.[0];
  assert.ok(merge, "current merge RPC exists");
  assert.match(merge, /update public\.creator_works set creator_profile_id=p_target_creator_profile_id\s+where creator_profile_id=p_source_creator_profile_id/i);
  assert.doesNotMatch(merge, /delete from public\.creator_works|set creator_work_id\s*=/i,
    "merging creator ownership leaves the work primary keys and all work-owned references unchanged");

  const workId = "work-source-1";
  const payableId = "payable-1";
  const rightsPurchaseId = "rights-1";
  const identicalBytes = Buffer.from("identical private invoice bytes");
  const differentBytes = Buffer.from("different content despite same filename");
  const associations = [
    { kind: "execution-contract", work_id: workId, payable_id: null, rights_purchase_id: null, bucket: "creator-private-documents", path: "contract/shared-name.pdf" },
    { kind: "payable-invoice", work_id: workId, payable_id: payableId, rights_purchase_id: null, bucket: "creator-private-documents", path: "payable/shared-name.pdf" },
    { kind: "rights-invoice", work_id: workId, payable_id: null, rights_purchase_id: rightsPurchaseId, bucket: "creator-private-documents", path: "rights/shared-name.pdf" }
  ];
  const aliases = planCreatorDocumentAliases([
    { bucket: associations[0].bucket, path: associations[0].path, bytes: identicalBytes, content_type: "application/pdf" },
    { bucket: associations[1].bucket, path: associations[1].path, bytes: identicalBytes, content_type: "application/pdf" },
    { bucket: associations[2].bucket, path: associations[2].path, bytes: differentBytes, content_type: "application/pdf" }
  ]);

  const aliasMap = new Map();
  const objectMap = new Set();
  for (const group of aliases) {
    objectMap.add(`${group.canonical_bucket}\0${group.canonical_path}`);
    for (const alias of group.aliases) {
      aliasMap.set(`${alias.source_bucket}\0${alias.source_path}`, { bucket: group.canonical_bucket, path: group.canonical_path });
    }
  }
  assert.equal(aliases.length, 2, "identical bytes coalesce, while same-name/different-content files stay separate");
  assert.equal(new Set(associations.map(row => row.path.split("/").pop())).size, 1,
    "all distinct files deliberately share the same filename");
  assert.deepEqual(verifyAssociationResolution(associations, aliasMap, objectMap), [],
    "contract, payable invoice and rights invoice associations all resolve through their canonical copies");
  assert.equal(associations[0].work_id, workId);
  assert.equal(associations[1].work_id, workId);
  assert.equal(associations[1].payable_id, payableId);
  assert.equal(associations[2].work_id, workId);
  assert.equal(associations[2].rights_purchase_id, rightsPurchaseId);
  assert.notEqual(aliases[0].content_sha256, aliases[1].content_sha256,
    "identical filenames do not cause different file bytes to be deduplicated");
});
