const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const jwt = require("jsonwebtoken");

process.env.SUPABASE_URL = "http://127.0.0.1:1";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test-only-not-a-real-key";
process.env.JWT_SECRET = "creator-document-test-secret";

const employeeId = "00000000-0000-4000-8000-000000000201";
const creatorId = "00000000-0000-4000-8000-000000000202";
let canView = true;
let copyVerified = true;
let legacyDocumentPath = "creator-execution-contracts/original.pdf";
let aliasSourcePath = null;
let normalizedAliasSourcePath = null;
const signed = [];
const serviceReads = [];
const db = {
  from(table) {
    serviceReads.push(table);
    let filters = {};
    return {
      select() { return this; },
      eq(column, value) { filters[column] = value; return this; },
      async maybeSingle() {
        if (table === "creator_document_path_aliases") return {
          data: filters.source_path === normalizedAliasSourcePath
            ? { canonical_bucket: "creator-private-documents", canonical_path: "content-addressed/ab/" + "a".repeat(64) }
            : null,
          error: null
        };
        if (table === "creator_legacy_latest_source_snapshot") return {
          data: { source_id: creatorId, event_kind: "upsert", source_row: { execution_contract_path: legacyDocumentPath } }, error: null
        };
        if (table === "creator_legacy_document_copy_aliases") return {
          data: filters.source_bucket === "GlasafeOPS" && filters.source_path === aliasSourcePath
            ? { canonical_source_bucket: "GlasafeOPS", canonical_source_path: "creator-execution-contracts/original.pdf" }
            : null,
          error: null
        };
        if (table === "creator_legacy_document_copies") return {
          data: copyVerified && filters.source_bucket === "GlasafeOPS" && filters.source_path === "creator-execution-contracts/original.pdf"
            ? { target_bucket: "creator-private-documents", target_path: "creator-execution-contracts/copied.pdf", verified_at: "2026-12-17T00:00:00Z" }
            : null,
          error: null
        };
        throw new Error(`Unexpected Creator document query: ${table}`);
      }
    };
  },
  storage: {
    from(bucket) {
      return {
        async createSignedUrl(path, expiresIn) {
          signed.push({ bucket, path, expiresIn });
          return { data: { signedUrl: "https://signed.test/private-file" }, error: null };
        }
      };
    }
  }
};

require("@supabase/supabase-js").createClient = () => db;
require("../services/authCore").loadEmployeeById = async id => id === employeeId ? {
  id, employee_name: "Viewer", user_role: "NON_ADMIN", is_active: true,
  instagram_creator_access: false, instagram_creator_view_access: canView,
  instagram_creator_edit_access: false, instagram_creator_decision_access: false,
  instagram_creator_execution_access: false
} : null;
const app = require("../server");
const cookie = `glasafe_auth=${jwt.sign({ id: employeeId }, process.env.JWT_SECRET)}`;

async function serve(callback) {
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  try { await callback(`http://127.0.0.1:${server.address().port}`); }
  finally { await new Promise(resolve => server.close(resolve)); }
}

test("Creator document route requires View access and signs only verified private copies", async () => {
  await serve(async base => {
    const url = `${base}/api/influencers/${creatorId}/execution-contract`;
    const headers = { Cookie: cookie };
    signed.length = 0;
    serviceReads.length = 0;

    canView = false;
    const denied = await fetch(url, { headers });
    assert.equal(denied.status, 403);
    assert.equal(serviceReads.length, 0);
    assert.equal(signed.length, 0);

    canView = true;
    copyVerified = false;
    const missingCopy = await fetch(url, { headers });
    assert.equal(missingCopy.status, 404);
    assert.equal(signed.length, 0);

    copyVerified = true;
    const served = await fetch(url, { headers });
    assert.equal(served.status, 200);
    assert.deepEqual(signed, [{
      bucket: "creator-private-documents", path: "creator-execution-contracts/copied.pdf", expiresIn: 300
    }]);
  });
});

test("Creator document reads resolve normalized exact-byte aliases without changing the source reference", async () => {
  legacyDocumentPath = "legacy-transfer/GlasafeOPS/duplicate.pdf";
  normalizedAliasSourcePath = legacyDocumentPath;
  signed.length = 0;
  await serve(async base => {
    const response = await fetch(`${base}/api/influencers/${creatorId}/execution-contract`, { headers: { Cookie: cookie } });
    assert.equal(response.status, 200);
    assert.deepEqual(signed.at(-1), {
      bucket: "creator-private-documents", path: "content-addressed/ab/" + "a".repeat(64), expiresIn: 300
    });
  });
  legacyDocumentPath = "creator-execution-contracts/original.pdf";
  normalizedAliasSourcePath = null;
});

test("Creator document route resolves exact-content aliases through their canonical verified copy", async () => {
  await serve(async base => {
    legacyDocumentPath = "creator-execution-contracts/duplicate-content.pdf";
    aliasSourcePath = legacyDocumentPath;
    copyVerified = true;
    signed.length = 0;
    const response = await fetch(`${base}/api/influencers/${creatorId}/execution-contract`, { headers: { Cookie: cookie } });
    assert.equal(response.status, 200);
    assert.deepEqual(signed.at(-1), {
      bucket: "creator-private-documents", path: "creator-execution-contracts/copied.pdf", expiresIn: 300
    });
  });
  legacyDocumentPath = "creator-execution-contracts/original.pdf";
  aliasSourcePath = null;
});
