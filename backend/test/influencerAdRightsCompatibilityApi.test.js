const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const jwt = require("jsonwebtoken");

process.env.SUPABASE_URL = "http://127.0.0.1:1";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test-only-not-a-real-key";
process.env.JWT_SECRET = "legacy-ad-rights-compatibility-test-secret";

const creatorId = "00000000-0000-4000-8000-000000000321";
const employeeId = "00000000-0000-4000-8000-000000000322";
const entryId = "00000000-0000-4000-8000-000000000323";
const calls = [];
const uploaded = [];
const removed = [];
let userRole = "ADMIN";

const db = {
  from(table) { calls.push({ table }); throw new Error(`Unexpected legacy database access: ${table}`); },
  async rpc(name) { calls.push({ name }); throw new Error(`Unexpected legacy RPC call: ${name}`); },
  storage: { from(bucket) {
    return {
      async upload(path) { uploaded.push({ bucket, path }); return { error: null }; },
      async remove(paths) { removed.push(...paths.map(path => ({ bucket, path }))); return { error: null }; }
    };
  } }
};

require("@supabase/supabase-js").createClient = () => db;
require("../services/authCore").loadEmployeeById = async id => id === employeeId ? {
  id, employee_name: "Legacy Rights Staff", user_role: userRole, is_active: true,
  instagram_creator_access: true, instagram_creator_view_access: true,
  instagram_creator_edit_access: true, instagram_creator_decision_access: true,
  instagram_creator_payment_access: true
} : null;
const app = require("../server");
const cookie = `glasafe_auth=${jwt.sign({ id: employeeId }, process.env.JWT_SECRET)}`;

async function serve(t) {
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  return `http://127.0.0.1:${server.address().port}`;
}

test("legacy AD Rights invoice mutation routes are retired before touching read-only source data or storage", async t => {
  const base = await serve(t);
  calls.length = 0; uploaded.length = 0; removed.length = 0;
  const headers = { Cookie: cookie, Origin: base };
  const invoiceForm = new FormData();
  invoiceForm.append("ad_rights_invoice_version", "1");
  invoiceForm.append("ad_rights_entries", JSON.stringify([{ entry_id: entryId, rate: "7000", months: "1" }]));
  invoiceForm.append(`ad_rights_invoice_${entryId}`, new Blob(["%PDF-1.7 fixture"], { type: "application/pdf" }), "rights.pdf");

  const requests = [
    fetch(`${base}/api/influencers/${creatorId}/ad-rights-invoices/${entryId}`, { method: "DELETE", headers }),
    fetch(`${base}/api/influencers/${creatorId}/ad-rights`, { method: "PATCH", headers, body: invoiceForm }),
    fetch(`${base}/api/influencers/${creatorId}/payment`, { method: "PATCH", headers, body: invoiceForm }),
    fetch(`${base}/api/influencers/${creatorId}/ad-rights-approvals`, {
      method: "POST", headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ entry_id: entryId, rate: "7000", months: "1" })
    }),
    fetch(`${base}/api/influencers/${creatorId}/ad-rights-approvals/${entryId}`, {
      method: "PATCH", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify({ action: "approve" })
    })
  ];
  const responses = await Promise.all(requests);
  assert.deepEqual(responses.map(response => response.status), [410, 410, 410, 410, 410]);
  for (const response of responses) assert.match((await response.json()).error, /read-only|normalized/i);
  assert.deepEqual(calls, []);
  assert.deepEqual(uploaded, []);
  assert.deepEqual(removed, []);
});
