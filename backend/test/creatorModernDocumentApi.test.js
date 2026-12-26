const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const jwt = require("jsonwebtoken");

process.env.SUPABASE_URL = "http://127.0.0.1:1";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test-only-not-a-real-key";
process.env.JWT_SECRET = "creator-modern-document-test-secret";

const employeeId = "00000000-0000-4000-8000-000000000211";
const workId = "00000000-0000-4000-8000-000000000212";
const fileIds = {
  approach: "approach-file-1",
  execution: "00000000-0000-4000-8000-000000000213",
  payable: "00000000-0000-4000-8000-000000000214",
  rights: "00000000-0000-4000-8000-000000000215"
};
let canView = true;
let canEdit = false;
let canCreatorAccess = false;
let failContractInsert = false;
let archivedAt = null;
const signed = [];
const reads = [];
const uploaded = [];
const removed = [];
const insertedContractMetadata = [];

const rows = {
  creator_work_approaches: {
    status: "draft",
    communication_files: [{ id: fileIds.approach, path: "creator-approach-communication/brief.pdf", storage_bucket: "creator-private-documents", file_name: "brief.pdf" }]
  },
  creator_work_execution_contract_files: {
    storage_bucket: "creator-private-documents", storage_path: "creator-work-execution-contracts/contract.pdf"
  },
  creator_payable_invoice_files: {
    id: fileIds.payable, payable_id: fileIds.payable, storage_bucket: "creator-private-documents",
    storage_path: "creator-payable-invoices/invoice.pdf", file_name: "invoice.pdf", content_type: "application/pdf"
  },
  creator_rights_purchase_invoice_files: {
    id: fileIds.rights, rights_purchase_id: fileIds.rights, storage_bucket: "creator-private-documents",
    storage_path: "creator-rights-invoices/rights.pdf", file_name: "rights.pdf", content_type: "application/pdf"
  }
};

const db = {
  async rpc(name, params) {
    if (name === "register_creator_document_blob") return { data: params, error: null };
    if (name === "archive_creator_work" && params.p_creator_work_id === workId && params.p_actor_id === employeeId) {
      archivedAt = "2026-12-17T10:00:00.000Z";
      return { data: { id: workId, archived_at: archivedAt, archived_by: employeeId }, error: null };
    }
    throw new Error(`Unexpected RPC ${name}`);
  },
  from(table) {
    reads.push(table);
    const filters = {};
    let mode = "select";
    let insertedRows = [];
    return {
      select() { return this; },
      eq(column, value) { filters[column] = value; return this; },
      is(column, value) { filters[`is:${column}`] = value; return this; },
      in(column, values) { filters[`in:${column}`] = values; return this; },
      insert(rows) { mode = "insert"; insertedRows = rows; return this; },
      async maybeSingle() {
        if (table === "creator_document_path_aliases") return { data: null, error: null };
        if (table === "creator_work_executions") return { data: filters.creator_work_id === workId ? { state: "draft" } : null, error: null };
        if (table === "creator_work_approaches") {
          return { data: filters.creator_work_id === workId ? rows[table] : null, error: null };
        }
        const row = rows[table];
        if (!row) throw new Error(`Unexpected document table ${table}`);
        const expectedParent = table === "creator_work_execution_contract_files" ? "creator_work_id"
          : table === "creator_payable_invoice_files" ? "payable_id" : "rights_purchase_id";
        const expectedId = table === "creator_work_execution_contract_files" ? fileIds.execution
          : table === "creator_payable_invoice_files" ? fileIds.payable : fileIds.rights;
        const parentId = table === "creator_work_execution_contract_files" ? workId : expectedId;
        return { data: filters[expectedParent] === parentId && filters.id === expectedId ? row : null, error: null };
      },
      then(resolve, reject) {
        if (mode === "insert") {
          const response = failContractInsert
            ? { data: null, error: { code: "23514", message: "Simulated metadata insert failure" } }
            : { data: insertedRows.map((row, index) => ({ id: `new-${index}`, ...row })), error: null };
          if (!failContractInsert && table === "creator_work_execution_contract_files") {
            insertedContractMetadata.push(...insertedRows);
          }
          return Promise.resolve(response).then(resolve, reject);
        }
        return Promise.resolve({ data: [], error: null }).then(resolve, reject);
      }
    };
  },
  storage: {
    from(bucket) {
      return {
        async upload(path, bytes, options) {
          uploaded.push({ bucket, path, bytes: bytes.length, options });
          return { error: null };
        },
        async remove(paths) {
          removed.push({ bucket, paths });
          return { error: null };
        },
        async createSignedUrl(path, expiresIn, options) {
          signed.push({ bucket, path, expiresIn, options });
          return { data: { signedUrl: `https://signed.test/${encodeURIComponent(path)}` }, error: null };
        }
      };
    }
  }
};

require("@supabase/supabase-js").createClient = () => db;
require("../services/authCore").loadEmployeeById = async id => id === employeeId ? {
  id, employee_name: "Viewer", user_role: "NON_ADMIN", is_active: true,
  instagram_creator_access: canCreatorAccess, instagram_creator_view_access: canView,
  instagram_creator_edit_access: canEdit,
  instagram_creator_decision_access: false,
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

test("modern Approach, Execution, payable, and AD Rights document routes sign private files for View users", async () => {
  await serve(async base => {
    const routes = [
      [`/api/creator-works/${workId}/approach-communication/${fileIds.approach}`, "creator-approach-communication/brief.pdf"],
      [`/api/creator-works/${workId}/execution-contracts/${fileIds.execution}`, "creator-work-execution-contracts/contract.pdf"],
      [`/api/creator-payables/${fileIds.payable}/invoices/${fileIds.payable}`, "creator-payable-invoices/invoice.pdf"],
      [`/api/creator-rights-purchases/${fileIds.rights}/invoices/${fileIds.rights}`, "creator-rights-invoices/rights.pdf"]
    ];
    signed.length = 0;
    reads.length = 0;
    canView = true;
    for (const [route, path] of routes) {
      const response = await fetch(`${base}${route}`, { headers: { Cookie: cookie } });
      assert.equal(response.status, 200, `${route}: ${JSON.stringify(await response.clone().json())}`);
      const body = await response.json();
      assert.match(body.data.url, /^https:\/\/signed\.test\//);
      assert.deepEqual(signed.at(-1), { bucket: "creator-private-documents", path, expiresIn: 300,
        options: route.includes("/invoices/") ? { download: route.includes("creator-rights-purchases") ? "rights.pdf" : "invoice.pdf" } : undefined });
    }
    assert.deepEqual([...new Set(reads)].sort(), [
      "creator_document_path_aliases", "creator_payable_invoice_files", "creator_rights_purchase_invoice_files",
      "creator_work_approaches", "creator_work_execution_contract_files"
    ]);

    canView = false;
    signed.length = 0;
    const readsBeforeDenied = reads.length;
    for (const [route] of routes) {
      const denied = await fetch(`${base}${route}`, { headers: { Cookie: cookie } });
      assert.equal(denied.status, 403);
    }
    assert.equal(signed.length, 0);
    assert.equal(reads.length, readsBeforeDenied);
  });
});

test("soft-archived work keeps View access to its signed Execution contract without storage mutations", async () => {
  await serve(async base => {
    const beforeUploads = uploaded.length;
    const beforeRemovals = removed.length;
    signed.length = 0;
    canEdit = true;
    canView = true;
    archivedAt = null;
    const archived = await fetch(`${base}/api/creator-works/${workId}/archive`, {
      method: "POST",
      headers: { Cookie: cookie, Origin: base, "Content-Type": "application/json" },
      body: JSON.stringify({ reason: "Archive regression fixture" })
    });
    assert.equal(archived.status, 200, JSON.stringify(await archived.clone().json()));
    assert.ok(archivedAt, "archive RPC retained a soft-archive timestamp");

    const document = await fetch(`${base}/api/creator-works/${workId}/execution-contracts/${fileIds.execution}`, {
      headers: { Cookie: cookie }
    });
    assert.equal(document.status, 200, JSON.stringify(await document.clone().json()));
    assert.match((await document.json()).data.url, /^https:\/\/signed\.test\//);
    assert.deepEqual(signed.at(-1), { bucket: "creator-private-documents", path: rows.creator_work_execution_contract_files.storage_path,
      expiresIn: 300, options: undefined });
    assert.equal(uploaded.length, beforeUploads);
    assert.equal(removed.length, beforeRemovals);
    canEdit = false;
  });
});

test("Execution contract retry reuses a content-addressed blob and binds only the successful association", async () => {
  await serve(async base => {
    canEdit = true;
    canCreatorAccess = true;
    canView = true;
    failContractInsert = true;
    uploaded.length = 0;
    removed.length = 0;
    insertedContractMetadata.length = 0;
    const form = new FormData();
    form.append("contracts", new Blob(["%PDF-1.7 test"], { type: "application/pdf" }), "contract.pdf");
    const firstResponse = await fetch(`${base}/api/creator-works/${workId}/execution-contracts`, {
      method: "POST", headers: { Cookie: cookie, Origin: base }, body: form
    });
    const firstBody = await firstResponse.json();
    assert.equal(firstResponse.status, 400, JSON.stringify(firstBody));
    assert.equal(uploaded.length, 1);
    assert.deepEqual(removed, [], "the shared content-addressed object is retained after metadata failure");
    assert.match(uploaded[0].path, /^content-addressed\/[0-9a-f]{2}\/[0-9a-f]{64}$/);

    failContractInsert = false;
    const retryResponse = await fetch(`${base}/api/creator-works/${workId}/execution-contracts`, {
      method: "POST", headers: { Cookie: cookie, Origin: base }, body: form
    });
    const retryBody = await retryResponse.json();
    assert.equal(retryResponse.status, 201, JSON.stringify(retryBody));
    assert.equal(uploaded.length, 2);
    assert.equal(uploaded[0].path, uploaded[1].path, "retry reuses the exact-byte object");
    assert.deepEqual(removed, [], "retry never deletes a canonical object that another association can reference");
    assert.equal(insertedContractMetadata.length, 1, "only the successful retry is bound to metadata");
    assert.equal(insertedContractMetadata[0].storage_path, uploaded[1].path);
    assert.equal(retryBody.data.length, 1);

    canEdit = false;
    canCreatorAccess = false;
  });
});
