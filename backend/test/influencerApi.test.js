const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const jwt = require("jsonwebtoken");

process.env.SUPABASE_URL = "http://127.0.0.1:1";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test-only-not-a-real-key";
process.env.JWT_SECRET = "test-only-not-a-real-secret";
const employeeId = "00000000-0000-4000-8000-000000000001";
const savedId = "00000000-0000-4000-8000-000000000002";
const savedFollowupId = "00000000-0000-4000-8000-000000000003";
const calls = [];
const storageCalls = [];
let rpcError = null;
let creatorAccess = true;
let creatorViewAccess = true;
let creatorEditAccess = true;
let creatorStageAccess = true;
let employeeRole = "NON_ADMIN";
let payableSettlementResults = null;
let payableInvoiceStatus = "draft";
let modernRightsPurchaseHarness = null;
let rightsInvoiceHarness = null;
let founderApprovalQueueHarness = null;
let creatorOfferResponseHarness = null;
let creatorSnapshotHarness = null;
let executionCatalogGuardHarness = null;
const db = {
  async rpc(name, params) {
    calls.push({ kind: "rpc", name, params });
    if (rightsInvoiceHarness && name === "submit_creator_rights_purchase") {
      if (rightsInvoiceHarness.purchaseStatus !== "draft") return { data: null, error: { code: "23514", message: "Purchase is not a draft" } };
      rightsInvoiceHarness.purchaseStatus = "pending";
      return { data: { rights_purchase_id: params.p_rights_purchase_id, approval_request_id: "00000000-0000-4000-8000-000000000049", status: "pending" }, error: null };
    }
    if (rightsInvoiceHarness && name === "decide_creator_approval_request") {
      if (rightsInvoiceHarness.purchaseStatus !== "pending") return { data: null, error: { code: "23514", message: "Purchase is not pending" } };
      rightsInvoiceHarness.purchaseStatus = params.p_action;
      return { data: { request_id: params.p_request_id, status: params.p_action, decided_by: params.p_actor_id }, error: null };
    }
    if (name === "decide_creator_approval_request" && founderApprovalQueueHarness) {
      return founderApprovalQueueHarness.decide(params);
    }
    if (name === "respond_to_creator_offer" && creatorOfferResponseHarness) {
      return creatorOfferResponseHarness.respond(params);
    }
    if (modernRightsPurchaseHarness && ["create_creator_rights_purchase", "submit_creator_rights_purchase", "decide_creator_approval_request"].includes(name)) {
      return modernRightsPurchaseHarness.rpc(name, params);
    }
    if (name === "mark_creator_payable_paid" && payableSettlementResults?.length) {
      const settlement_status = payableSettlementResults.shift();
      return { data: {
        payable_id: params.p_payable_id, settlement_status,
        outstanding_balance: settlement_status === "fully_paid" ? "0.00" : "500.00"
      }, error: null };
    }
    if (name === "create_creator_work_native") return { data: { id: savedId, creator_profile_id: params.p_creator_profile_id, title: params.p_title }, error: null };
    if (name === "list_influencers_page") return { data: { data: [{ id: savedId, name: "Aanya", instagram_username: "aanya", followers_count: "9007199254740993" }], total: 1, hasMore: false }, error: null };
    if (name === "list_influencer_followups_page") return { data: { data: [{ id: "followup", influencer_id: savedId, quoted_price: "12000.50" }], total: 1, hasMore: false }, error: null };
    return rpcError ? { data: null, error: rpcError } : {
      data: { profile: { id: savedId, ...params.p_profile }, followup: params.p_followup ? { id: "followup", ...params.p_followup } : null },
      error: null
    };
  },
  from(table) {
    calls.push({ kind: "from", table });
    if (executionCatalogGuardHarness && table === "creator_work_executions") return {
      select() { return this; }, eq() { return this; },
      async maybeSingle() { return { data: executionCatalogGuardHarness.execution, error: null }; }
    };
    if (executionCatalogGuardHarness && table === "product_map_items") return {
      select() { return this; },
      then(resolve, reject) { return Promise.resolve({ data: executionCatalogGuardHarness.catalog, error: null }).then(resolve, reject); }
    };
    if (creatorSnapshotHarness && table === "creator_legacy_latest_source_snapshot") {
      const filters = {};
      const query = {
        select() { return this; },
        order() { return this; },
        limit() { return this; },
        in() { return this; },
        eq(column, value) { filters[column] = value; return this; },
        async maybeSingle() {
          creatorSnapshotHarness.lookups.push({ ...filters });
          return { data: creatorSnapshotHarness.snapshot, error: null };
        },
        then(resolve, reject) {
          creatorSnapshotHarness.lookups.push({ ...filters });
          return Promise.resolve({ data: creatorSnapshotHarness.snapshotRows || [], error: null }).then(resolve, reject);
        }
      };
      return query;
    }
    if (rightsInvoiceHarness && table === "creator_rights_purchase_invoice_files") {
      const filters = {};
      let mode = "read";
      let payload = null;
      const query = {
        select() { return this; },
        eq(column, value) { filters[column] = value; return this; },
        is(column, value) { filters[`is:${column}`] = value; return this; },
        insert(rows) { mode = "insert"; payload = rows; return this; },
        update(value) { mode = "update"; payload = value; return this; },
        async maybeSingle() {
          if (mode === "update") {
            rightsInvoiceHarness.mutations.push({ kind: "delete", id: filters.id, actor: payload.deleted_by });
            if (rightsInvoiceHarness.purchaseStatus === "approved") return { data: null, error: { code: "23514", message: "Approved rights invoice sets cannot be changed" } };
            const files = rightsInvoiceHarness.files || (rightsInvoiceHarness.file ? [rightsInvoiceHarness.file] : []);
            rightsInvoiceHarness.files = files;
            const file = files.find(item => item.id === filters.id);
            if (!file || file.deleted_at) return { data: null, error: null };
            Object.assign(file, { deleted_at: payload.deleted_at, deleted_by: payload.deleted_by });
            return { data: { ...file }, error: null };
          }
          const files = rightsInvoiceHarness.files || (rightsInvoiceHarness.file ? [rightsInvoiceHarness.file] : []);
          rightsInvoiceHarness.files = files;
          const file = files.find(item => item.id === filters.id && item.rights_purchase_id === rightsInvoiceHarness.purchaseId && !item.deleted_at);
          return { data: file ? { ...file } : null, error: null };
        },
        then(resolve, reject) {
          if (mode === "insert") {
            rightsInvoiceHarness.mutations.push({ kind: "upload", rows: payload });
            if (rightsInvoiceHarness.purchaseStatus === "approved") {
              return Promise.resolve({ data: null, error: { code: "23514", message: "Approved rights invoice sets cannot be changed" } }).then(resolve, reject);
            }
            if (rightsInvoiceHarness.purchaseStatus === "rejected") {
              return Promise.resolve({ data: null, error: { code: "23514", message: "Rejected rights purchases cannot accept invoices" } }).then(resolve, reject);
            }
            const files = rightsInvoiceHarness.files || (rightsInvoiceHarness.file ? [rightsInvoiceHarness.file] : []);
            rightsInvoiceHarness.files = files;
            if (files.some(file => !file.deleted_at)) {
              return Promise.resolve({ data: null, error: { code: "23514", message: "The AD Rights invoice set already exists" } }).then(resolve, reject);
            }
            const inserted = payload.map((row, index) => ({ id: "00000000-0000-4000-8000-" + String(43 + files.length + index).padStart(12, "0"), ...row }));
            files.push(...inserted);
            if (inserted[0]) rightsInvoiceHarness.file = { ...inserted[0], deleted_at: null };
            return Promise.resolve({ data: inserted, error: null }).then(resolve, reject);
          }
          const files = rightsInvoiceHarness.files || (rightsInvoiceHarness.file ? [rightsInvoiceHarness.file] : []);
          const data = mode === "read" ? files.filter(file => file.rights_purchase_id === filters.rights_purchase_id && !file.deleted_at) : [];
          return Promise.resolve({ data, error: null }).then(resolve, reject);
        }
      };
      return query;
    }
    if (rightsInvoiceHarness && table === "creator_rights_purchases") return {
      select() { return this; }, eq(column, value) { assert.equal(column, "id"); assert.equal(value, rightsInvoiceHarness.purchaseId); return this; },
      async maybeSingle() { return { data: { id: rightsInvoiceHarness.purchaseId, status: rightsInvoiceHarness.purchaseStatus }, error: null }; }
    };
    if (table === "creator_payable_invoice_files") {
      let mode = "read";
      let payload = [];
      return {
        select() { return this; }, eq() { return this; }, is() { return this; },
        insert(rows) { mode = "insert"; payload = rows; return this; },
        then(resolve, reject) {
          const data = mode === "insert" ? payload.map((row, index) => ({ id: `payable-file-${index}`, ...row })) : [];
          return Promise.resolve({ data, error: null }).then(resolve, reject);
        }
      };
    }
    if (table === "creator_payables") return {
      select() { return this; }, eq(column, value) { assert.equal(column, "id"); assert.equal(value, savedId); return this; },
      async maybeSingle() { return { data: { id: savedId, status: payableInvoiceStatus }, error: null }; }
    };
    if (table === "creator_approval_requests" && founderApprovalQueueHarness) {
      return {
        select() { return this; },
        eq(column, value) { assert.equal(column, "status"); assert.equal(value, "pending"); return this; },
        order() { return this; },
        range(offset, end) {
          const pending = founderApprovalQueueHarness.requests.filter(request => request.status === "pending");
          return Promise.resolve({ data: pending.slice(offset, end + 1), count: pending.length, error: null });
        }
      };
    }
    if (creatorOfferResponseHarness && table === "creator_approval_requests") return {
      select() { return this; }, eq() { return this; }, in() { return this; }, order() { return this; }, limit() { return this; },
      maybeSingle() { return Promise.resolve({ data: creatorOfferResponseHarness.approvalRequests[0] || null, error: null }); },
      then(resolve, reject) { return Promise.resolve({ data: creatorOfferResponseHarness.approvalRequests, error: null }).then(resolve, reject); }
    };
    if (creatorOfferResponseHarness && table === "creator_works") return {
      select() { return this; }, eq() { return this; },
      async maybeSingle() { return { data: { ...creatorOfferResponseHarness.work }, error: null }; }
    };
    if (creatorOfferResponseHarness && table === "creator_offers") {
      let summary = false;
      return {
        select() { return this; }, eq() { return this; }, in() { return this; },
        limit() { summary = true; return this; }, order() { return this; },
        then(resolve, reject) {
          const offers = creatorOfferResponseHarness.offers;
          const data = summary ? offers.filter(offer => ["TEAM", "FOUNDER"].includes(offer.offer_party)).slice(0, 1).map(offer => ({ id: offer.id })) : offers;
          return Promise.resolve({ data, error: null }).then(resolve, reject);
        }
      };
    }
    return {
      select() { return this; }, order() { return this; }, eq() { return this; }, is() { return this; },
      in() { return this; },
      range() { return Promise.resolve({ data: [{ id: savedId, name: "Aanya", instagram_username: "aanya", followers_count: "1500" }], count: 1, error: null }); },
      insert(payload) { calls.push({ kind: "insert", table, payload }); return this; },
      delete() { calls.push({ kind: "delete", table }); return this; },
      single() { return Promise.resolve({ data: { id: "followup", influencer_id: savedId }, error: null }); },
      maybeSingle() { return Promise.resolve({ data: { id: savedFollowupId, influencer_id: savedId }, error: null }); },
      then(resolve, reject) { return Promise.resolve({ data: [], error: null }).then(resolve, reject); }
    };
  },
  storage: {
    from(bucket) {
      return {
        async upload(path, _body, options) { storageCalls.push({ action: "upload", bucket, path, options }); return { error: null }; },
        async remove(paths) { storageCalls.push({ action: "remove", bucket, paths }); return { error: null }; },
        async createSignedUrl(path, expiresIn) { storageCalls.push({ action: "sign", bucket, path, expiresIn }); return { data: { signedUrl: "https://signed.test/file" }, error: null }; }
      };
    }
  }
};
require("@supabase/supabase-js").createClient = () => db;
require("../services/authCore").loadEmployeeById = async id => id === employeeId
  ? { id, employee_name: "Staff", user_role: employeeRole, instagram_creator_access: creatorAccess, instagram_creator_view_access: creatorViewAccess, instagram_creator_edit_access: creatorEditAccess, instagram_creator_decision_access: creatorStageAccess, instagram_creator_approach_access: creatorStageAccess, instagram_creator_negotiation_access: creatorStageAccess, instagram_creator_execution_access: creatorStageAccess, instagram_creator_payment_access: creatorStageAccess, is_active: true } : null;
const app = require("../server");
const cookie = `glasafe_auth=${jwt.sign({ id: employeeId }, process.env.JWT_SECRET)}`;

async function serve(callback) {
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  try { return await callback(`http://127.0.0.1:${server.address().port}`); }
  finally { await new Promise(resolve => server.close(resolve)); }
}

const profile = { name: " Aanya ", instagram_username: "AANYA", followers_count: "1500", previously_worked: false };
const followup = { topic_discussed: "Launch", quoted_price: "12000.50", status: "pending" };

test("legacy Creator Approach mutation is blocked in favor of the work-scoped route", async () => {
  calls.length = 0;
  await serve(async base => {
    const response = await fetch(`${base}/api/influencers/${savedId}/approach`, {
      method: "PATCH",
      headers: { Cookie: cookie, Origin: base, "Content-Type": "application/json" },
      body: JSON.stringify({ remarks: "must not write a legacy row" })
    });
    assert.equal(response.status, 410);
    assert.match((await response.json()).error, /read-only here.*Work List/i);
    assert.equal(calls.some(call => call.kind === "from" && call.table === "influencers"), false);
    assert.equal(calls.some(call => call.kind === "rpc" && call.name === "submit_creator_work_approach"), false);
  });
});

test("legacy generic Creator edit endpoint cannot write to influencers", async () => {
  calls.length = 0;
  await serve(async base => {
    const response = await fetch(`${base}/api/influencers/${savedId}`, {
      method: "PATCH",
      headers: { Cookie: cookie, Origin: base, "Content-Type": "application/json" },
      body: JSON.stringify({ profile: { relationship_status: "previously_worked" } })
    });
    assert.equal(response.status, 410);
    assert.match((await response.json()).error, /read-only here.*normalized Creator/i);
    assert.equal(calls.some(call => call.kind === "from" && call.table === "influencers"), false);
  });
});

test("GET Creator by legacy ID returns snapshot-shaped row and denies View Access users", async () => {
  const row = { name: "Aanya", instagram_username: "aanya", followers_count: 1500, team: "Socials" };
  creatorSnapshotHarness = {
    snapshot: { source_id: savedId, event_kind: "updated", source_row: row },
    lookups: []
  };
  try {
    await serve(async base => {
      calls.length = 0;
      const response = await fetch(`${base}/api/influencers/${savedId}`, { headers: { Cookie: cookie } });
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), { success: true, data: { ...row, id: savedId } });
      assert.deepEqual(creatorSnapshotHarness.lookups, [{ source_table: "influencers", source_id: savedId }]);
      assert.equal(calls.some(call => call.table === "influencers"), false);

      creatorViewAccess = false;
      creatorEditAccess = false;
      calls.length = 0;
      const denied = await fetch(`${base}/api/influencers/${savedId}`, { headers: { Cookie: cookie } });
      assert.equal(denied.status, 403);
      assert.match((await denied.json()).error, /View Access required/);
      assert.deepEqual(calls, []);
    });
  } finally {
    creatorSnapshotHarness = null;
    creatorViewAccess = true;
    creatorEditAccess = true;
  }
});

test("Creator username lookup returns latest normalized legacy snapshot without broadening identity", async () => {
  const older = { id: "old-row", name: "Aanya Old", instagram_username: "aanya", created_at: "2026-01-01T00:00:00Z" };
  const latest = { id: "latest-row", name: "Aanya Latest", instagram_username: "aanya", created_at: "2026-02-01T00:00:00Z" };
  creatorSnapshotHarness = {
    snapshotRows: [
      { source_id: older.id, event_kind: "upsert", source_row: older },
      { source_id: latest.id, event_kind: "upsert", source_row: latest }
    ],
    lookups: []
  };
  try {
    await serve(async base => {
      calls.length = 0;
      const response = await fetch(`${base}/api/influencers/lookup?instagram_username=%40AANYA`, { headers: { Cookie: cookie } });
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), { success: true, data: latest });
      assert.equal(creatorSnapshotHarness.lookups.length, 1);
      assert.deepEqual(creatorSnapshotHarness.lookups[0], {
        source_table: "influencers", "source_row->>instagram_username": "aanya"
      });
      assert.equal(calls.some(call => call.table === "creator_accounts"), false);
      assert.equal(calls.some(call => call.table === "influencers"), false);

      creatorViewAccess = false;
      creatorEditAccess = false;
      calls.length = 0;
      const denied = await fetch(`${base}/api/influencers/lookup?instagram_username=aanya`, { headers: { Cookie: cookie } });
      assert.equal(denied.status, 403);
      assert.match((await denied.json()).error, /View Access required/);
      assert.deepEqual(calls, []);
    });
  } finally {
    creatorSnapshotHarness = null;
    creatorViewAccess = true;
    creatorEditAccess = true;
  }
});

test("Save Work creates one work via the authenticated RPC without uploading files", async () => {
  try {
    await serve(async base => {
      const headers = { Cookie: cookie, Origin: base, "Content-Type": "application/json" };
      for (employeeRole of ["NON_ADMIN", "ADMIN"]) {
        calls.length = 0;
        const response = await fetch(`${base}/api/creator-profiles/${savedFollowupId}/works`, {
          method: "POST", headers, body: JSON.stringify({ title: "Launch", brief: "One video" })
        });
        assert.equal(response.status, 201);
        assert.equal((await response.json()).data.id, savedId);
        assert.deepEqual(calls, [{ kind: "rpc", name: "create_creator_work_native", params: {
          p_creator_profile_id: savedFollowupId, p_title: "Launch", p_brief: "One video", p_created_by: employeeId
        } }]);
      }
    });
  } finally { employeeRole = "NON_ADMIN"; }
});

test("creator save access is explicit while signed-in staff can still read", async () => {
  creatorEditAccess = false;
  creatorViewAccess = true;
  creatorStageAccess = false;
  try {
    await serve(async base => {
      const headers = { Cookie: cookie, Origin: base, "Content-Type": "application/json" };
      for (const role of ["NON_ADMIN", "ADMIN"]) {
        employeeRole = role;
        calls.length = 0;
        const list = await fetch(`${base}/api/influencers`, { headers: { Cookie: cookie } });
        assert.equal(list.status, 200);
        const history = await fetch(`${base}/api/influencers/${savedId}/followups`, { headers: { Cookie: cookie } });
        assert.equal(history.status, 410);
        calls.length = 0;
        const create = await fetch(`${base}/api/influencers`, { method: "POST", headers, body: JSON.stringify({ profile }) });
        assert.equal(create.status, role === "ADMIN" ? 410 : 403);
        const add = await fetch(`${base}/api/influencers/${savedId}/followups`, { method: "POST", headers, body: JSON.stringify(followup) });
        assert.equal(add.status, role === "ADMIN" ? 410 : 403);
        const negotiation = await fetch(`${base}/api/influencers/${savedId}/negotiation`, { method: "PATCH", headers, body: JSON.stringify({ negotiation_decision: "team_accepted" }) });
        assert.equal(negotiation.status, role === "ADMIN" ? 410 : 403);
        const remove = await fetch(`${base}/api/influencers/${savedId}/followups/${savedFollowupId}`, { method: "DELETE", headers });
        assert.equal(remove.status, role === "ADMIN" ? 410 : 403);
        assert.deepEqual(calls, []);
      }
    });
  } finally {
    creatorAccess = true;
    creatorViewAccess = true;
    creatorEditAccess = true;
    creatorStageAccess = true;
    employeeRole = "NON_ADMIN";
  }
});

test("modern work-scoped content writes allow Edit users and deny View-only users", async () => {
  creatorViewAccess = true;
  creatorEditAccess = true;
  creatorStageAccess = false;
  employeeRole = "NON_ADMIN";
  try {
    await serve(async base => {
      const headers = { Cookie: cookie, Origin: base, "Content-Type": "application/json" };
      calls.length = 0;
      const modern = await fetch(`${base}/api/creator-works/${savedId}/content-units/${savedFollowupId}/events`, {
        method: "POST", headers, body: JSON.stringify({ event_kind: "DELIVERED", event_date: "2026-12-17" })
      });
      assert.equal(modern.status, 201);
      assert.equal(calls.some(call => call.kind === "rpc" && call.name === "record_creator_content_unit_event"), true);

      creatorEditAccess = false;
      creatorStageAccess = true;
      calls.length = 0;
      const viewer = await fetch(`${base}/api/creator-works/${savedId}/content-units/${savedFollowupId}/events`, {
        method: "POST", headers, body: JSON.stringify({ event_kind: "DELIVERED", event_date: "2026-12-17" })
      });
      assert.equal(viewer.status, 403);
      assert.equal(calls.length, 0);
    });
  } finally {
    creatorViewAccess = true;
    creatorEditAccess = true;
    creatorStageAccess = true;
    employeeRole = "NON_ADMIN";
  }
});

test("work-scoped Approach and Execution uploads use the private Creator bucket", async () => {
  creatorEditAccess = true;
  creatorStageAccess = false;
  employeeRole = "NON_ADMIN";
  storageCalls.length = 0;
  try {
    await serve(async base => {
      creatorEditAccess = false;
      const viewOnlyForm = new FormData();
      viewOnlyForm.append("contracts", new Blob([Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10])], { type: "image/png" }), "view-only.png");
      const viewOnlyResponse = await fetch(`${base}/api/creator-works/${savedId}/execution-contracts`, {
        method: "POST", headers: { Cookie: cookie, Origin: base }, body: viewOnlyForm
      });
      assert.equal(viewOnlyResponse.status, 403, "View-only access cannot upload execution contracts");
      assert.equal(storageCalls.length, 0, "denied upload must not write to storage");
      creatorEditAccess = true;

      const form = new FormData();
      form.append("contracts", new Blob([Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10])], { type: "image/png" }), "contract.png");
      form.append("contracts", new Blob([Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10])], { type: "image/png" }), "signed-addendum.png");
      const response = await fetch(`${base}/api/creator-works/${savedId}/execution-contracts`, {
        method: "POST", headers: { Cookie: cookie, Origin: base }, body: form
      });
      assert.equal(response.status, 201);
      assert.deepEqual(storageCalls.map(call => call.action), ["upload", "upload"]);
      assert.ok(storageCalls.every(call => call.bucket === "creator-private-documents"));
      assert.ok(storageCalls.every(call => /^content-addressed\/[0-9a-f]{2}\/[0-9a-f]{64}$/.test(call.path)));
      assert.equal(storageCalls[0].path, storageCalls[1].path, "identical bytes from distinct filenames share one stored object");

      storageCalls.length = 0;
      const approach = new FormData();
      approach.append("approach_date", "2026-12-17");
      approach.append("approached_via", "whatsapp");
      approach.append("quote", JSON.stringify({ videos: [{ video_cost: "1500" }], ad_rights: [] }));
      approach.append("communication_files", new Blob([Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10])], { type: "image/png" }), "brief.png");
      const approachResponse = await fetch(`${base}/api/creator-works/${savedId}/approach-draft`, {
        method: "PUT", headers: { Cookie: cookie, Origin: base }, body: approach
      });
      assert.equal(approachResponse.status, 200);
      assert.equal(storageCalls[0].bucket, "creator-private-documents");
      assert.match(storageCalls[0].path, /^content-addressed\/[0-9a-f]{2}\/[0-9a-f]{64}$/);

      storageCalls.length = 0;
      const invoice = new FormData();
      invoice.append("invoices", new Blob([Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10])], { type: "image/png" }), "invoice.png");
      const invoiceResponse = await fetch(`${base}/api/creator-payables/${savedId}/invoices`, {
        method: "POST", headers: { Cookie: cookie, Origin: base }, body: invoice
      });
      assert.equal(invoiceResponse.status, 201);
      assert.equal(storageCalls[0].bucket, "creator-private-documents");
      assert.match(storageCalls[0].path, /^content-addressed\/[0-9a-f]{2}\/[0-9a-f]{64}$/);
    });
  } finally {
    creatorEditAccess = true;
    creatorStageAccess = true;
    employeeRole = "NON_ADMIN";
  }
});

test("modern contract and invoice uploads enforce the D8 20 MiB per-file limit before storage writes", async () => {
  creatorEditAccess = true;
  creatorStageAccess = false;
  employeeRole = "NON_ADMIN";
  calls.length = 0;
  storageCalls.length = 0;
  const oversized = Buffer.alloc(20 * 1024 * 1024 + 1, 65);
  try {
    await serve(async base => {
      const uploads = [
        { url: `/api/creator-works/${savedId}/execution-contracts`, field: "contracts", name: "oversized-contract.pdf" },
        { url: `/api/creator-payables/${savedId}/invoices`, field: "invoices", name: "oversized-payable.pdf" },
        { url: `/api/creator-rights-purchases/${savedId}/invoices`, field: "invoices", name: "oversized-rights.pdf" }
      ];
      for (const upload of uploads) {
        const form = new FormData();
        form.append(upload.field, new Blob([oversized], { type: "application/pdf" }), upload.name);
        const response = await fetch(`${base}${upload.url}`, {
          method: "POST", headers: { Cookie: cookie, Origin: base }, body: form
        });
        const body = await response.json();
        assert.equal(response.status, 400, upload.url);
        assert.match(body.error, /20 MB or smaller/i, upload.url);
      }
      assert.equal(storageCalls.length, 0, "oversized files are rejected before storage writes");
      assert.equal(calls.filter(call => call.kind === "insert" && call.table === "creator_payable_invoice_files").length, 0,
        "oversized files are rejected before invoice metadata writes");
    });
  } finally {
    creatorEditAccess = true;
    creatorStageAccess = true;
    employeeRole = "NON_ADMIN";
  }
});

test("payable invoice upload is rejected before storage once the payable is submitted", async () => {
  creatorEditAccess = true;
  employeeRole = "NON_ADMIN";
  payableInvoiceStatus = "pending";
  calls.length = 0;
  storageCalls.length = 0;
  try {
    await serve(async base => {
      const form = new FormData();
      form.append("invoices", new Blob(["invoice"], { type: "application/pdf" }), "pending.pdf");
      const response = await fetch(`${base}/api/creator-payables/${savedId}/invoices`, {
        method: "POST", headers: { Cookie: cookie, Origin: base }, body: form
      });
      const body = await response.json();
      assert.equal(response.status, 409);
      assert.match(body.error, /invoice set is frozen/i);
      assert.equal(storageCalls.length, 0, "submitted invoice sets are blocked before object upload");
      assert.equal(calls.filter(call => call.kind === "insert" && call.table === "creator_payable_invoice_files").length, 0,
        "submitted invoice sets are blocked before file-row insertion");
    });
  } finally {
    payableInvoiceStatus = "draft";
    creatorEditAccess = true;
    creatorStageAccess = true;
    employeeRole = "NON_ADMIN";
  }
});

test("Execution confirmation checks current catalog prices and returns a coded conflict", async () => {
  creatorEditAccess = true;
  creatorStageAccess = false;
  employeeRole = "NON_ADMIN";
  calls.length = 0;
  executionCatalogGuardHarness = {
    execution: { state: "draft", revision: 7, no_product: false, products: [{ name: "Serum", quantity: 1, unit_price: "20.00", source: "catalog" }] },
    catalog: [{ component_name: "Serum", db_price: "21.00" }]
  };
  try {
    await serve(async base => {
      const response = await fetch(`${base}/api/creator-works/${savedId}/execution/confirm`, {
        method: "POST", headers: { Cookie: cookie, Origin: base, "Content-Type": "application/json" },
        body: JSON.stringify({ expected_revision: 7 })
      });
      const body = await response.json();
      assert.equal(response.status, 409);
      assert.equal(body.code, "EXECUTION_CATALOG_PRICE_CHANGED");
      assert.equal(calls.some(call => call.kind === "from" && call.table === "creator_work_executions"), true);
      assert.equal(calls.some(call => call.kind === "from" && call.table === "product_map_items"), true);
      assert.equal(calls.some(call => call.kind === "rpc" && call.name === "confirm_creator_work_execution"), false);
    });
  } finally {
    executionCatalogGuardHarness = null;
    creatorEditAccess = true;
    creatorStageAccess = true;
    employeeRole = "NON_ADMIN";
  }
});

test("Instagram Founders Dashboard creator APIs are admin-only", async () => {
  employeeRole = "NON_ADMIN";
  try {
    await serve(async base => {
      const headers = { Cookie: cookie };
      for (const path of [
        "/api/influencers/metrics",
        "/api/influencers/quotation-status/availability",
        "/api/influencers/founder-price/availability",
        "/api/creator-approval-requests/pending-count"
      ]) {
        calls.length = 0;
        const response = await fetch(`${base}${path}`, { headers });
        assert.equal(response.status, 403, path);
        assert.match((await response.json()).error, /admin access required/i);
        assert.equal(calls.length, 0, path);
      }
    });
  } finally {
    employeeRole = "NON_ADMIN";
  }
});

test("legacy profile-level Founder negotiation writes are retired without touching the source tables", async () => {
  employeeRole = "ADMIN";
  creatorViewAccess = true;
  creatorEditAccess = true;
  creatorStageAccess = true;
  try {
    await serve(async base => {
      const headers = { Cookie: cookie, Origin: base, "Content-Type": "application/json" };
      calls.length = 0;
      const responses = await Promise.all([
        fetch(`${base}/api/influencers`, { method: "POST", headers, body: JSON.stringify({ profile, followup }) }),
        fetch(`${base}/api/influencers/${savedId}/followups`, { headers: { Cookie: cookie } }),
        fetch(`${base}/api/influencers/followup-summaries?ids=${savedId}`, { headers: { Cookie: cookie } }),
        fetch(`${base}/api/influencers/quotation-status/availability`, { headers: { Cookie: cookie } }),
        fetch(`${base}/api/influencers/${savedId}/quotation-status`, { method: "PATCH", headers, body: JSON.stringify({ quotation_status: "accepted" }) }),
        fetch(`${base}/api/influencers/founder-price/availability`, { headers }),
        fetch(`${base}/api/influencers/team-negotiations/availability`, { headers }),
        fetch(`${base}/api/influencers/team-negotiations`, { headers }),
        fetch(`${base}/api/influencers/${savedId}/followups/${savedFollowupId}/founder-price`, {
          method: "PATCH", headers, body: JSON.stringify({ founder_price: "1000" })
        }),
        fetch(`${base}/api/influencers/${savedId}/followups/${savedFollowupId}/team-response`, {
          method: "PATCH", headers, body: JSON.stringify({ action: "accept" })
        })
      ]);
      assert.deepEqual(responses.map(response => response.status), [410, 410, 410, 410, 410, 410, 410, 410, 410, 410]);
      for (const response of responses) assert.match((await response.json()).error, /work/i);
      assert.deepEqual(calls, []);
    });
  } finally {
    creatorViewAccess = true;
    creatorEditAccess = true;
    creatorStageAccess = true;
    employeeRole = "NON_ADMIN";
  }
});

test("every legacy Creator mutation route is blocked before any source-table or storage write", async () => {
  employeeRole = "ADMIN";
  creatorViewAccess = true;
  creatorEditAccess = true;
  creatorStageAccess = true;
  calls.length = 0;
  storageCalls.length = 0;
  try {
    await serve(async base => {
      const headers = { Cookie: cookie, Origin: base, "Content-Type": "application/json" };
      const requests = [
        ["POST", "/api/influencers"],
        ["PATCH", `/api/influencers/${savedId}`],
        ["DELETE", `/api/influencers/${savedId}`],
        ["PATCH", `/api/influencers/${savedId}/negotiation`],
        ["PATCH", `/api/influencers/${savedId}/negotiation/rejection`],
        ["PATCH", `/api/influencers/${savedId}/negotiation/founder-confirmation`],
        ["PATCH", `/api/influencers/${savedId}/negotiation/founder-rejection`],
        ["PATCH", `/api/influencers/${savedId}/execution`],
        ["PATCH", `/api/influencers/${savedId}/payment`],
        ["POST", `/api/influencers/${savedId}/payment-done`],
        ["PATCH", `/api/influencers/${savedId}/ad-rights`],
        ["POST", `/api/influencers/${savedId}/ad-rights-approvals`],
        ["PATCH", `/api/influencers/${savedId}/ad-rights-approvals/${savedFollowupId}`],
        ["DELETE", `/api/influencers/${savedId}/ad-rights-invoices/${savedFollowupId}`],
        ["PATCH", `/api/influencers/${savedId}/accepted-details`],
        ["PATCH", `/api/influencers/${savedId}/quotation-status`],
        ["POST", `/api/influencers/${savedId}/followups`],
        ["DELETE", `/api/influencers/${savedId}/followups/${savedFollowupId}`],
        ["PATCH", `/api/influencers/${savedId}/followups/${savedFollowupId}/team-response`]
      ];
      const responses = await Promise.all(requests.map(([method, path]) => fetch(`${base}${path}`, {
        method, headers, body: method === "DELETE" ? undefined : JSON.stringify({})
      })));
      assert.deepEqual(responses.map(response => response.status), requests.map(() => 410));
      for (const response of responses) assert.match((await response.json()).error, /normalized|read-only/i);
      assert.deepEqual(calls, []);
      assert.deepEqual(storageCalls, []);
    });
  } finally {
    creatorViewAccess = true;
    creatorEditAccess = true;
    creatorStageAccess = true;
    employeeRole = "NON_ADMIN";
  }
});



test("Creator Payment handlers can mark approved installments paid", async () => {
  await serve(async base => {
    const headers = { Cookie: cookie, Origin: base, "Content-Type": "application/json" };
    const firstPayableId = savedId;
    const finalPayableId = "00000000-0000-4000-8000-000000000004";
    const approvalRequestIds = ["00000000-0000-4000-8000-000000000005", "00000000-0000-4000-8000-000000000006"];
    let contentStatus = "content_pending";
    try {
      calls.length = 0;
      employeeRole = "NON_ADMIN";
      creatorStageAccess = true;
      payableSettlementResults = ["partially_paid"];
      const handlerPaid = await fetch(`${base}/api/creator-payables/${firstPayableId}/paid`, { method: "POST", headers, body: JSON.stringify({ note: "Handler recorded payment" }) });
      assert.equal(handlerPaid.status, 200);
      assert.equal((await handlerPaid.json()).data.settlement_status, "partially_paid");

      calls.length = 0;
      employeeRole = "ADMIN";
      payableSettlementResults = ["partially_paid", "fully_paid"];
      const approve = async requestId => {
        const response = await fetch(`${base}/api/creator-approval-requests/${requestId}/payment-decision`, {
          method: "PATCH", headers, body: JSON.stringify({ action: "approved" })
        });
        assert.equal(response.status, 200);
      };
      await approve(approvalRequestIds[0]);
      const first = await fetch(`${base}/api/creator-payables/${firstPayableId}/paid`, { method: "POST", headers, body: JSON.stringify({ note: "First installment" }) });
      assert.equal(first.status, 200);
      assert.deepEqual((await first.json()).data, {
        payable_id: firstPayableId, settlement_status: "partially_paid", outstanding_balance: "500.00"
      });
      assert.equal(contentStatus, "content_pending");

      await approve(approvalRequestIds[1]);
      const final = await fetch(`${base}/api/creator-payables/${finalPayableId}/paid`, { method: "POST", headers, body: JSON.stringify({ note: "Final installment" }) });
      assert.equal(final.status, 200);
      assert.deepEqual((await final.json()).data, {
        payable_id: finalPayableId, settlement_status: "fully_paid", outstanding_balance: "0.00"
      });
      assert.equal(contentStatus, "content_pending");
      const settlements = calls.filter(call => call.kind === "rpc" && call.name === "mark_creator_payable_paid");
      assert.deepEqual(settlements.map(call => call.params.p_payable_id), [firstPayableId, finalPayableId]);
      assert.ok(settlements.every(call => call.params.p_actor_id === employeeId));
      const decisions = calls.filter(call => call.kind === "rpc" && call.name === "decide_creator_payable");
      assert.deepEqual(decisions.map(call => call.params.p_request_id), approvalRequestIds);
      assert.ok(decisions.every(call => call.params.p_action === "approved" && call.params.p_actor_id === employeeId));
      assert.deepEqual(calls.filter(call => call.kind === "rpc").map(call => call.name), [
        "decide_creator_payable", "mark_creator_payable_paid", "decide_creator_payable", "mark_creator_payable_paid"
      ]);
      assert.equal(calls.some(call => call.kind === "from" && call.table === "creator_work_content_status"), false);
    } finally {
      employeeRole = "NON_ADMIN";
      creatorStageAccess = true;
      payableSettlementResults = null;
    }
  });
});

test("AD Rights purchases on one work keep independent Founder outcomes and preserve original rights", async () => {
  await serve(async base => {
    const headers = { Cookie: cookie, Origin: base, "Content-Type": "application/json" };
    const firstPurchaseId = "00000000-0000-4000-8000-000000000031";
    const secondPurchaseId = "00000000-0000-4000-8000-000000000032";
    const firstRequestId = "00000000-0000-4000-8000-000000000033";
    const secondRequestId = "00000000-0000-4000-8000-000000000034";
    const originalRights = { accepted_deal_id: "00000000-0000-4000-8000-000000000035", ad_rights_amount: "12000.00" };
    const purchases = [];
    const requests = [];
    const decisions = new Map();
    let purchaseIndex = 0;
    modernRightsPurchaseHarness = {
      rpc(name, params) {
        if (name === "create_creator_rights_purchase") {
          const id = [firstPurchaseId, secondPurchaseId][purchaseIndex++];
          const purchase = {
            id, creator_work_id: params.p_creator_work_id, monthly_rate: params.p_monthly_rate,
            whole_months: params.p_whole_months,
            total_amount: String(Number(params.p_monthly_rate) * params.p_whole_months), status: "draft"
          };
          purchases.push(purchase);
          return { data: purchase, error: null };
        }
        if (name === "submit_creator_rights_purchase") {
          const requestId = params.p_rights_purchase_id === firstPurchaseId ? firstRequestId : secondRequestId;
          requests.push({ id: requestId, target_id: params.p_rights_purchase_id, status: "pending" });
          return { data: { rights_purchase_id: params.p_rights_purchase_id, approval_request_id: requestId, status: "pending" }, error: null };
        }
        const status = params.p_action;
        decisions.set(params.p_request_id, status);
        return { data: { id: params.p_request_id, target_id: params.p_request_id === firstRequestId ? firstPurchaseId : secondPurchaseId, status }, error: null };
      }
    };
    calls.length = 0;
    creatorEditAccess = true;
    creatorStageAccess = false;
    employeeRole = "NON_ADMIN";
    try {
      const workRightsUrl = `${base}/api/creator-works/${savedId}/rights-purchases`;
      const createFirst = await fetch(workRightsUrl, {
        method: "POST", headers, body: JSON.stringify({ monthly_rate: "7000", whole_months: 1, execution_link: "https://example.com/rights-first" })
      });
      assert.equal(createFirst.status, 201);
      const first = (await createFirst.json()).data;
      const createSecond = await fetch(workRightsUrl, {
        method: "POST", headers, body: JSON.stringify({ monthly_rate: "3500", whole_months: 2, execution_link: "https://example.com/rights-second" })
      });
      assert.equal(createSecond.status, 201);
      const second = (await createSecond.json()).data;
      assert.deepEqual([first.id, second.id], [firstPurchaseId, secondPurchaseId]);
      assert.deepEqual(purchases.map(purchase => [purchase.monthly_rate, purchase.whole_months, purchase.total_amount]), [
        ["7000", 1, "7000"], ["3500", 2, "7000"]
      ]);
      assert.ok(purchases.every(purchase => purchase.creator_work_id === savedId));

      for (const purchaseId of [firstPurchaseId, secondPurchaseId]) {
        const submitted = await fetch(`${base}/api/creator-rights-purchases/${purchaseId}/submit`, {
          method: "POST", headers, body: JSON.stringify({})
        });
        assert.equal(submitted.status, 200);
      }
      employeeRole = "ADMIN";
      for (const [requestId, action] of [[firstRequestId, "approved"], [secondRequestId, "rejected"]]) {
        const decision = await fetch(`${base}/api/creator-approval-requests/${requestId}/decision`, {
          method: "PATCH", headers, body: JSON.stringify({ action })
        });
        assert.equal(decision.status, 200);
        assert.equal((await decision.json()).data.status, action);
      }

      assert.deepEqual(requests.map(request => [request.id, request.target_id, request.status]), [
        [firstRequestId, firstPurchaseId, "pending"], [secondRequestId, secondPurchaseId, "pending"]
      ]);
      assert.deepEqual([...decisions.entries()], [[firstRequestId, "approved"], [secondRequestId, "rejected"]]);
      assert.deepEqual(originalRights, { accepted_deal_id: "00000000-0000-4000-8000-000000000035", ad_rights_amount: "12000.00" });
      assert.deepEqual(calls.filter(call => call.kind === "rpc").map(call => call.name), [
        "create_creator_rights_purchase", "create_creator_rights_purchase",
        "submit_creator_rights_purchase", "submit_creator_rights_purchase",
        "decide_creator_approval_request", "decide_creator_approval_request"
      ]);
      const decisionsSent = calls.filter(call => call.kind === "rpc" && call.name === "decide_creator_approval_request");
      assert.deepEqual(decisionsSent.map(call => [call.params.p_request_id, call.params.p_action, call.params.p_actor_id]), [
        [firstRequestId, "approved", employeeId], [secondRequestId, "rejected", employeeId]
      ]);
    } finally {
      employeeRole = "NON_ADMIN";
      creatorEditAccess = true;
      creatorStageAccess = true;
      modernRightsPurchaseHarness = null;
    }
  });
});

test("AD Rights purchase API rejects invalid rate/duration inputs before writes and accepts whole-month boundaries", async () => {
  await serve(async base => {
    const headers = { Cookie: cookie, Origin: base, "Content-Type": "application/json" };
    const purchaseIds = [
      "00000000-0000-4000-8000-000000000071",
      "00000000-0000-4000-8000-000000000072"
    ];
    const purchases = [];
    let purchaseIndex = 0;
    modernRightsPurchaseHarness = {
      rpc(name, params) {
        assert.equal(name, "create_creator_rights_purchase");
        const purchase = {
          id: purchaseIds[purchaseIndex++], creator_work_id: params.p_creator_work_id,
          monthly_rate: params.p_monthly_rate, whole_months: params.p_whole_months,
          total_amount: String(Number(params.p_monthly_rate) * params.p_whole_months), status: "draft"
        };
        purchases.push({ ...purchase, actor_id: params.p_actor_id });
        return { data: purchase, error: null };
      }
    };
    calls.length = 0;
    storageCalls.length = 0;
    creatorEditAccess = true;
    creatorStageAccess = false;
    employeeRole = "NON_ADMIN";
    try {
      const url = `${base}/api/creator-works/${savedId}/rights-purchases`;
      const invalid = [
        { monthly_rate: "0", whole_months: 1, execution_link: "https://example.com/rights-zero" },
        { monthly_rate: "-1", whole_months: 1, execution_link: "https://example.com/rights-negative" },
        { monthly_rate: "100", whole_months: 1.5, execution_link: "https://example.com/rights-fractional" },
        { monthly_rate: "100", whole_months: 1201, execution_link: "https://example.com/rights-too-long" }
      ];
      for (const payload of invalid) {
        const response = await fetch(url, { method: "POST", headers, body: JSON.stringify(payload) });
        assert.equal(response.status, 400, `${JSON.stringify(payload)}: ${JSON.stringify(await response.clone().json())}`);
      }
      assert.equal(calls.filter(call => call.kind === "rpc").length, 0, "invalid values must not reach the database RPC");
      assert.equal(storageCalls.length, 0, "validation must not write to storage");

      const boundaries = [
        { monthly_rate: "7000", whole_months: 1, execution_link: "https://example.com/rights-one-month" },
        { monthly_rate: "1", whole_months: 1200, execution_link: "https://example.com/rights-1200-months" }
      ];
      for (const payload of boundaries) {
        const response = await fetch(url, { method: "POST", headers, body: JSON.stringify(payload) });
        assert.equal(response.status, 201, JSON.stringify(await response.clone().json()));
      }
      assert.deepEqual(purchases.map(purchase => purchase.whole_months), [1, 1200]);
      assert.deepEqual(purchases.map(purchase => purchase.monthly_rate), ["7000", "1"]);
      assert.ok(purchases.every(purchase => purchase.creator_work_id === savedId && purchase.actor_id === employeeId));
      assert.equal(calls.filter(call => call.kind === "rpc").length, 2, "only valid boundary values reach the database RPC");
      assert.equal(storageCalls.length, 0, "purchase creation does not upload invoice files");
    } finally {
      modernRightsPurchaseHarness = null;
      creatorEditAccess = true;
      creatorStageAccess = true;
      employeeRole = "NON_ADMIN";
    }
  });
});

test("AD Rights invoice batch must be attached before approval and remains frozen after approval", async () => {
  const purchaseId = "00000000-0000-4000-8000-000000000041";
  const fileId = "00000000-0000-4000-8000-000000000042";
  const storagePath = "rights-purchase/aanya/invoice.png";
  await serve(async base => {
    const viewHeaders = { Cookie: cookie };
    const writeHeaders = { Cookie: cookie, Origin: base };
    rightsInvoiceHarness = {
      purchaseId, purchaseStatus: "draft", mutations: [],
      file: { id: fileId, rights_purchase_id: purchaseId, storage_bucket: "creator-private-documents", storage_path: storagePath, file_name: "rights.png", content_type: "image/png" }
    };
    calls.length = 0;
    storageCalls.length = 0;
    creatorViewAccess = true;
    creatorEditAccess = false;
    employeeRole = "NON_ADMIN";
    try {
      const invoiceUrl = `${base}/api/creator-rights-purchases/${purchaseId}/invoices/${fileId}`;
      const viewed = await fetch(invoiceUrl, { headers: viewHeaders });
      assert.equal(viewed.status, 200);
      assert.equal((await viewed.json()).data.file_name, "rights.png");
      assert.ok(storageCalls.some(call => call.action === "sign" && call.path === storagePath));

      const deniedUploadForm = new FormData();
      deniedUploadForm.append("invoices", new Blob([Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10])], { type: "image/png" }), "denied.png");
      const deniedUpload = await fetch(`${base}/api/creator-rights-purchases/${purchaseId}/invoices`, {
        method: "POST", headers: writeHeaders, body: deniedUploadForm
      });
      assert.equal(deniedUpload.status, 403);
      assert.equal(storageCalls.some(call => call.action === "upload"), false);

      employeeRole = "ADMIN";
      const deleteUrl = `${base}/api/creator-rights-purchases/${purchaseId}/invoices/${fileId}`;
      const founderDelete = await fetch(deleteUrl, { method: "DELETE", headers: { ...writeHeaders, "Content-Type": "application/json" }, body: JSON.stringify({}) });
      assert.equal(founderDelete.status, 200);
      assert.ok(storageCalls.some(call => call.action === "remove" && call.paths.includes(storagePath)));

      creatorEditAccess = true;
      const submitted = await fetch(`${base}/api/creator-rights-purchases/${purchaseId}/submit`, {
        method: "POST", headers: writeHeaders, body: JSON.stringify({})
      });
      assert.equal(submitted.status, 200);
      assert.equal((await submitted.json()).data.status, "pending");

      employeeRole = "NON_ADMIN";
      const uploadForm = new FormData();
      uploadForm.append("invoices", new Blob([Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10])], { type: "image/png" }), "approved-invoice.png");
      uploadForm.append("invoices", new Blob([Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10])], { type: "image/png" }), "approved-invoice-second.png");
      const uploaded = await fetch(`${base}/api/creator-rights-purchases/${purchaseId}/invoices`, {
        method: "POST", headers: writeHeaders, body: uploadForm
      });
      assert.equal(uploaded.status, 201);
      const uploadedBody = await uploaded.json();
      assert.equal(uploadedBody.data.length, 1, "identical bytes in one invoice set share one active attachment row");
      assert.equal(uploadedBody.data[0].file_name, "approved-invoice.png", "the first filename is preserved for the deduplicated attachment");
      assert.equal(uploadedBody.data[0].storage_bucket, "creator-private-documents");
      assert.equal(rightsInvoiceHarness.mutations.at(-1).kind, "upload");
      const uploadedInvoiceId = uploadedBody.data[0].id;
      const uploadedStoragePath = uploadedBody.data[0].storage_path;
      assert.ok(storageCalls.some(call => call.action === "upload" && call.bucket === "creator-private-documents" && call.path === uploadedStoragePath));

      const uploadedInvoiceView = await fetch(`${base}/api/creator-rights-purchases/${purchaseId}/invoices/${uploadedInvoiceId}`, { headers: viewHeaders });
      assert.equal(uploadedInvoiceView.status, 200, JSON.stringify(await uploadedInvoiceView.clone().json()));
      assert.ok(storageCalls.some(call => call.action === "sign" && call.bucket === "creator-private-documents" && call.path === uploadedStoragePath));

      employeeRole = "ADMIN";
      const approved = await fetch(`${base}/api/creator-approval-requests/00000000-0000-4000-8000-000000000049/decision`, {
        method: "PATCH", headers: { ...writeHeaders, "Content-Type": "application/json" }, body: JSON.stringify({ action: "approved" })
      });
      const approvalBody = await approved.json();
      assert.equal(approved.status, 200, JSON.stringify(approvalBody));
      assert.equal(approvalBody.data.status, "approved");
      assert.equal(rightsInvoiceHarness.purchaseStatus, "approved");

      const storageRemovalsBefore = storageCalls.filter(call => call.action === "remove").length;
      const approvedDeleteUrl = `${base}/api/creator-rights-purchases/${purchaseId}/invoices/${uploadedInvoiceId}`;
      const approvedDelete = await fetch(approvedDeleteUrl, { method: "DELETE", headers: { ...writeHeaders, "Content-Type": "application/json" }, body: JSON.stringify({}) });
      assert.equal(approvedDelete.status, 409);
      assert.equal(storageCalls.filter(call => call.action === "remove").length, storageRemovalsBefore);

      employeeRole = "NON_ADMIN";
      const secondBatchForm = new FormData();
      secondBatchForm.append("invoices", new Blob([Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10])], { type: "image/png" }), "later-invoice.png");
      const storageRemovalsBeforeSecondBatch = storageCalls.filter(call => call.action === "remove").length;
      const secondBatch = await fetch(`${base}/api/creator-rights-purchases/${purchaseId}/invoices`, {
        method: "POST", headers: writeHeaders, body: secondBatchForm
      });
      assert.equal(secondBatch.status, 409);
      assert.equal((rightsInvoiceHarness.files || []).filter(file => !file.deleted_at).length, 1);
      assert.equal(storageCalls.filter(call => call.action === "remove").length, storageRemovalsBeforeSecondBatch,
        "rejected duplicate upload keeps the content-addressed object shared by approved invoice rows");

      rightsInvoiceHarness.purchaseStatus = "rejected";
      const rejectedUploadForm = new FormData();
      rejectedUploadForm.append("invoices", new Blob([Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10])], { type: "image/png" }), "rejected-invoice.png");
      const rejectedUpload = await fetch(`${base}/api/creator-rights-purchases/${purchaseId}/invoices`, {
        method: "POST", headers: writeHeaders, body: rejectedUploadForm
      });
      assert.equal(rejectedUpload.status, 409);
      assert.ok(storageCalls.some(call => call.action === "remove"));
    } finally {
      creatorViewAccess = true;
      creatorEditAccess = true;
      employeeRole = "NON_ADMIN";
      rightsInvoiceHarness = null;
    }
  });
});

test("Founder price decision is request-scoped and removes only that request from the pending queue", async () => {
  await serve(async base => {
    const headers = { Cookie: cookie, Origin: base, "Content-Type": "application/json" };
    const requestId = "00000000-0000-4000-8000-000000000041";
    const workId = "00000000-0000-4000-8000-000000000042";
    const unrelatedRequestId = "00000000-0000-4000-8000-000000000043";
    const unrelatedWorkId = "00000000-0000-4000-8000-000000000044";
    founderApprovalQueueHarness = {
      requests: [
        { id: requestId, creator_work_id: workId, request_kind: "PRICE", target_kind: "OFFER", target_id: "00000000-0000-4000-8000-000000000045", status: "pending", requested_by: employeeId, requested_at: "2026-12-17T10:00:00Z", terms_snapshot: {}, revision: 1 },
        { id: unrelatedRequestId, creator_work_id: unrelatedWorkId, request_kind: "PRICE", target_kind: "OFFER", target_id: "00000000-0000-4000-8000-000000000046", status: "pending", requested_by: employeeId, requested_at: "2026-12-17T11:00:00Z", terms_snapshot: {}, revision: 1 }
      ],
      decide(params) {
        const request = this.requests.find(item => item.id === params.p_request_id);
        if (!request || request.status !== "pending") return { data: null, error: { code: "23514", message: "Approval request has already been decided" } };
        request.status = params.p_action;
        request.decided_by = params.p_actor_id;
        return { data: {
          request_id: request.id, status: request.status, decided_by: request.decided_by,
          decided_at: "2026-12-17T12:00:00Z", counter_offer_id: null
        }, error: null };
      }
    };
    employeeRole = "ADMIN";
    calls.length = 0;
    try {
      const queueUrl = `${base}/api/creator-approval-requests`;
      const before = await fetch(queueUrl, { headers: { Cookie: cookie } });
      assert.equal(before.status, 200);
      const initialQueue = await before.json();
      assert.deepEqual(initialQueue.data.map(request => request.id), [requestId, unrelatedRequestId]);
      assert.equal(initialQueue.data[0].creator_work_id, workId);

      const response = await fetch(`${base}/api/creator-approval-requests/${requestId}/decision`, {
        method: "PATCH", headers, body: JSON.stringify({ action: "approved" })
      });
      assert.equal(response.status, 200);
      assert.deepEqual((await response.json()).data, {
        request_id: requestId, status: "approved", decided_by: employeeId,
        decided_at: "2026-12-17T12:00:00Z", counter_offer_id: null
      });
      const decisionCall = calls.find(call => call.kind === "rpc" && call.name === "decide_creator_approval_request");
      assert.ok(decisionCall);
      assert.deepEqual(decisionCall.params, {
        p_request_id: requestId, p_action: "approved", p_actor_id: employeeId,
        p_reason: null, p_counter_content_amount: null, p_counter_ad_rights_amount: null
      });

      const after = await fetch(queueUrl, { headers: { Cookie: cookie } });
      assert.equal(after.status, 200);
      const pendingQueue = await after.json();
      assert.deepEqual(pendingQueue.data.map(request => request.id), [unrelatedRequestId]);
      assert.equal(pendingQueue.data[0].creator_work_id, unrelatedWorkId);
      assert.equal(pendingQueue.total, 1);
      assert.equal(founderApprovalQueueHarness.requests.find(request => request.id === requestId).status, "approved");
    } finally {
      employeeRole = "NON_ADMIN";
      founderApprovalQueueHarness = null;
    }
  });
});

test("stale Founder decision returns conflict and keeps the request in the pending queue", async () => {
  await serve(async base => {
    const requestId = "00000000-0000-4000-8000-000000000061";
    founderApprovalQueueHarness = {
      requests: [{
        id: requestId, creator_work_id: savedId, request_kind: "PRICE", target_kind: "OFFER",
        target_id: "00000000-0000-4000-8000-000000000062", status: "pending", requested_by: employeeId,
        requested_at: "2026-12-17T10:00:00Z", terms_snapshot: {}, revision: 1
      }],
      decide() { return { data: null, error: { code: "23514", message: "Approval request has already been decided" } }; }
    };
    employeeRole = "ADMIN";
    try {
      const headers = { Cookie: cookie, Origin: base, "Content-Type": "application/json" };
      const decision = await fetch(`${base}/api/creator-approval-requests/${requestId}/decision`, {
        method: "PATCH", headers, body: JSON.stringify({ action: "approved" })
      });
      assert.equal(decision.status, 409);
      assert.match((await decision.json()).error, /already been decided/i);

      const queue = await fetch(`${base}/api/creator-approval-requests`, { headers: { Cookie: cookie } });
      assert.equal(queue.status, 200);
      const pending = await queue.json();
      assert.deepEqual(pending.data.map(request => request.id), [requestId]);
      assert.equal(pending.total, 1);
    } finally {
      employeeRole = "NON_ADMIN";
      founderApprovalQueueHarness = null;
    }
  });
});

test("modern team offer response uses the selected work RPC and preserves earlier offer rounds", async () => {
  await serve(async base => {
    const headers = { Cookie: cookie, Origin: base, "Content-Type": "application/json" };
    const firstOfferId = "00000000-0000-4000-8000-000000000051";
    const secondOfferId = "00000000-0000-4000-8000-000000000052";
    const counterOfferId = "00000000-0000-4000-8000-000000000053";
    const acceptedOfferId = "00000000-0000-4000-8000-000000000054";
    const callsBefore = calls.length;
    creatorOfferResponseHarness = {
      work: {
        id: savedId, legacy_influencer_id: savedFollowupId, founder_decision: "approved",
        founder_decision_type: "founder_offer", founder_offer_price: "10000",
        team_response_status: "pending", negotiation_started: true
      },
      offers: [
        { id: firstOfferId, creator_work_id: savedId, round_number: 1, offer_party: "TEAM", content_amount: "12000", ad_rights_amount: null, total_amount: "12000", created_by: null },
        { id: secondOfferId, creator_work_id: savedId, round_number: 2, offer_party: "FOUNDER", content_amount: "10000", ad_rights_amount: null, total_amount: "10000", created_by: null }
      ],
      approvalRequests: [],
      rpcParams: [],
      respond(params) {
        this.rpcParams.push(params);
        if (params.p_action === "renegotiate") {
          this.offers.push({ id: counterOfferId, creator_work_id: savedId, round_number: 3, offer_party: "CREATOR", content_amount: params.p_content_amount, ad_rights_amount: params.p_ad_rights_amount, total_amount: "10000", created_by: employeeId });
          this.approvalRequests.push({ id: "00000000-0000-4000-8000-000000000055", target_id: counterOfferId, status: "pending" });
          Object.assign(this.work, { founder_decision: "pending", team_response_status: "countered", team_counter_price: "10000" });
          return { data: { creator_work_id: savedId, action: "renegotiate", founder_decision: "pending", offer_id: counterOfferId, approval_request_id: this.approvalRequests[0].id, total_amount: "10000" }, error: null };
        }
        Object.assign(this.work, { work_status: "negotiation_complete", founder_decision: "approved", accepted_offer_id: acceptedOfferId, team_response_status: "accepted" });
        return { data: { creator_work_id: savedId, action: "accept", work_status: "negotiation_complete", accepted_offer_id: acceptedOfferId }, error: null };
      }
    };
    creatorEditAccess = true;
    employeeRole = "NON_ADMIN";
    calls.length = 0;
    try {
      const responseUrl = `${base}/api/creator-works/${savedId}/team-response`;
      const counter = await fetch(responseUrl, {
        method: "PATCH", headers,
        body: JSON.stringify({ action: "renegotiate", price: "9500", ad_rights_amount: "500", note: "Creator counter" })
      });
      assert.equal(counter.status, 200);
      assert.deepEqual((await counter.json()).data, {
        creator_work_id: savedId, action: "renegotiate", founder_decision: "pending",
        offer_id: counterOfferId, approval_request_id: "00000000-0000-4000-8000-000000000055", total_amount: "10000"
      });
      assert.deepEqual(creatorOfferResponseHarness.rpcParams[0], {
        p_creator_work_id: savedId, p_action: "renegotiate", p_content_amount: "9500",
        p_ad_rights_amount: "500", p_note: "Creator counter", p_actor_id: employeeId
      });
      assert.deepEqual(creatorOfferResponseHarness.offers.map(offer => offer.id), [firstOfferId, secondOfferId, counterOfferId]);

      Object.assign(creatorOfferResponseHarness.work, { founder_decision: "approved", founder_offer_price: "10000", team_response_status: "pending" });
      creatorOfferResponseHarness.offers.push({ id: acceptedOfferId, creator_work_id: savedId, round_number: 4, offer_party: "FOUNDER", content_amount: "10000", ad_rights_amount: null, total_amount: "10000", created_by: null });
      const accepted = await fetch(responseUrl, {
        method: "PATCH", headers, body: JSON.stringify({ action: "accept", note: "Accepted" })
      });
      assert.equal(accepted.status, 200);
      assert.deepEqual((await accepted.json()).data, {
        creator_work_id: savedId, action: "accept", work_status: "negotiation_complete", accepted_offer_id: acceptedOfferId,
        id: savedId, founder_decision: "approved", team_response_status: "accepted"
      });
      assert.deepEqual(creatorOfferResponseHarness.rpcParams[1], {
        p_creator_work_id: savedId, p_action: "accept", p_content_amount: null,
        p_ad_rights_amount: null, p_note: "Accepted", p_actor_id: employeeId
      });

      const roundsResponse = await fetch(`${base}/api/creator-works/${savedId}/offers`, { headers: { Cookie: cookie } });
      assert.equal(roundsResponse.status, 200);
      const rounds = (await roundsResponse.json()).data;
      assert.deepEqual(rounds.map(offer => offer.id), [firstOfferId, secondOfferId, counterOfferId, acceptedOfferId]);
      assert.deepEqual(rounds.map(offer => offer.round_number), [1, 2, 3, 4]);
      assert.equal(rounds.find(offer => offer.id === firstOfferId).total_amount, "12000");
      const rpcCalls = calls.filter(call => call.kind === "rpc" && call.name === "respond_to_creator_offer");
      assert.equal(rpcCalls.length, 2);
      assert.equal(calls.slice(callsBefore).some(call => call.kind === "update" && call.table === "creator_offers"), false);
    } finally {
      employeeRole = "NON_ADMIN";
      creatorEditAccess = true;
      creatorOfferResponseHarness = null;
    }
  });
});

test("native work accepts a Founder-approved offer through the modern response RPC", async () => {
  await serve(async base => {
    const headers = { Cookie: cookie, Origin: base, "Content-Type": "application/json" };
    const founderOfferId = "00000000-0000-4000-8000-000000000061";
    creatorOfferResponseHarness = {
      work: {
        id: savedId, founder_decision: "approved", founder_decision_type: "founder_offer",
        founder_offer_price: "10000", team_response_status: "pending", negotiation_started: true
      },
      offers: [{ id: founderOfferId, creator_work_id: savedId, round_number: 1, offer_party: "FOUNDER", content_amount: "10000", ad_rights_amount: null, total_amount: "10000", created_by: employeeId }],
      approvalRequests: [], rpcParams: [],
      respond(params) {
        this.rpcParams.push(params);
        return { data: {
          creator_work_id: savedId, action: "accept", work_status: "negotiation_complete", accepted_offer_id: founderOfferId
        }, error: null };
      }
    };
    assert.equal(Object.hasOwn(creatorOfferResponseHarness.work, "legacy_influencer_id"), false);
    creatorEditAccess = true;
    employeeRole = "NON_ADMIN";
    calls.length = 0;
    try {
      const response = await fetch(`${base}/api/creator-works/${savedId}/team-response`, {
        method: "PATCH", headers, body: JSON.stringify({ action: "accept", note: "Accepted the approved terms" })
      });
      assert.equal(response.status, 200);
      assert.deepEqual((await response.json()).data, {
        creator_work_id: savedId, action: "accept", work_status: "negotiation_complete", accepted_offer_id: founderOfferId
      });
      assert.deepEqual(creatorOfferResponseHarness.rpcParams, [{
        p_creator_work_id: savedId, p_action: "accept", p_content_amount: null,
        p_ad_rights_amount: null, p_note: "Accepted the approved terms", p_actor_id: employeeId
      }]);
      assert.equal(calls.some(call => call.kind === "from" && call.table === "influencers"), false);
    } finally {
      employeeRole = "NON_ADMIN";
      creatorEditAccess = true;
      creatorOfferResponseHarness = null;
    }
  });
});

test("work follow-up mutations require Edit access and send the authenticated recorder", async () => {
  await serve(async base => {
    const headers = { Cookie: cookie, Origin: base, "Content-Type": "application/json" };
    const path = `/api/creator-works/${savedId}/followups`;
    const payload = { item_kind: "scheduled", remark: "Call next week", next_due_date: "2026-12-24" };
    try {
      calls.length = 0;
      creatorEditAccess = false;
      const denied = await fetch(`${base}${path}`, { method: "POST", headers, body: JSON.stringify(payload) });
      assert.equal(denied.status, 403);
      assert.equal(calls.length, 0);

      creatorEditAccess = true;
      const created = await fetch(`${base}${path}`, { method: "POST", headers, body: JSON.stringify(payload) });
      assert.equal(created.status, 201);
      const createCall = calls.find(call => call.name === "create_creator_work_followup");
      assert.ok(createCall);
      assert.equal(createCall.params.p_creator_work_id, savedId);
      assert.equal(createCall.params.p_actor_id, employeeId);
      assert.equal(createCall.params.p_due_date, "2026-12-24");
    } finally { creatorAccess = true; creatorEditAccess = true; }
  });
});

test("work follow-up transition route gates View-only users and maps stale-work and invalid-state RPC errors", async () => {
  await serve(async base => {
    const headers = { Cookie: cookie, Origin: base, "Content-Type": "application/json" };
    const workId = savedId;
    const followupId = "00000000-0000-4000-8000-000000000051";
    const transitionUrl = `${base}/api/creator-works/${workId}/followups/${followupId}`;
    try {
      calls.length = 0;
      rpcError = null;
      creatorEditAccess = false;
      const denied = await fetch(transitionUrl, { method: "PATCH", headers, body: JSON.stringify({ action: "complete" }) });
      assert.equal(denied.status, 403);
      assert.equal(calls.some(call => call.name === "transition_creator_work_followup"), false);

      creatorEditAccess = true;
      rpcError = { code: "P0002", message: "Follow-up not found for this work" };
      const stale = await fetch(transitionUrl, { method: "PATCH", headers, body: JSON.stringify({ action: "complete" }) });
      assert.equal(stale.status, 404);
      let transitionCall = calls.filter(call => call.name === "transition_creator_work_followup").at(-1);
      assert.deepEqual(transitionCall.params, {
        p_creator_work_id: workId, p_followup_id: followupId, p_action: "complete", p_payload: {}, p_actor_id: employeeId
      });

      rpcError = { code: "23514", message: "Only open follow-ups can be completed" };
      const invalidState = await fetch(transitionUrl, { method: "PATCH", headers, body: JSON.stringify({ action: "complete" }) });
      assert.equal(invalidState.status, 409);
      transitionCall = calls.filter(call => call.name === "transition_creator_work_followup").at(-1);
      assert.equal(transitionCall.params.p_creator_work_id, workId);
      assert.equal(transitionCall.params.p_followup_id, followupId);
      assert.equal(transitionCall.params.p_actor_id, employeeId);
    } finally {
      creatorEditAccess = true;
      rpcError = null;
    }
  });
});

test("creator writes accept HTTPS on the request host even without production NODE_ENV", async () => {
  const previousEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "development";
  try {
    await serve(async base => {
      // Node fetch replaces Host with the socket address; use a raw HTTP request
      // to simulate a reverse proxy preserving the public Host header.
      const post = (path, origin, body) => new Promise((resolve, reject) => {
        const payload = JSON.stringify(body);
        const request = http.request(new URL(path, base), {
          method: "POST",
          headers: { Cookie: cookie, Host: "portal.example", Origin: origin, "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) }
        }, response => {
          response.resume();
          response.on("end", () => resolve(response.statusCode));
        });
        request.on("error", reject);
        request.end(payload);
      });
      assert.equal(await post("/api/influencers", "https://portal.example", { profile }), 410);
      assert.equal(await post(`/api/influencers/${savedId}/followups`, "https://portal.example", followup), 410);
      assert.equal(await post("/api/influencers", "http://portal.example", { profile }), 403);
    });
  } finally {
    if (previousEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousEnv;
  }
});

test("legacy Creator listing remains available through the normalized profile projection while follow-up routes are retired", async () => {
  await serve(async base => {
    const listing = await fetch(`${base}/api/influencers`, { headers: { Cookie: cookie } });
    assert.equal(listing.status, 200);
    assert.equal((await listing.json()).data[0].id, savedId);
    assert.ok(calls.some(call => call.kind === "from" && call.table === "creator_profiles"));
    assert.equal(calls.some(call => call.name === "list_influencers_page"), false);
    calls.length = 0;
    const saved = await fetch(`${base}/api/influencers/${savedId}/followups`, { method: "POST", headers: { Cookie: cookie, Origin: base, "Content-Type": "application/json" }, body: JSON.stringify(followup) });
    assert.equal(saved.status, 410);
    const history = await fetch(`${base}/api/influencers/${savedId}/followups`, { headers: { Cookie: cookie } });
    assert.equal(history.status, 410);
    assert.deepEqual(calls, []);
  });
});

test("legacy Creator follow-up delete endpoint cannot mutate source history", async () => {
  calls.length = 0;
  await serve(async base => {
    const removed = await fetch(`${base}/api/influencers/${savedId}/followups/${savedFollowupId}`, {
      method: "DELETE",
      headers: { Cookie: cookie, Origin: base }
    });
    assert.equal(removed.status, 410);
    assert.match((await removed.json()).error, /read-only/i);
    assert.deepEqual(calls, []);
  });
});

test("historical accepted-deal reconciliation endpoint is retired before storage or database writes", async () => {
  calls.length = 0;
  const storageCallsBefore = storageCalls.length;
  await serve(async base => {
    const response = await fetch(`${base}/api/creator-works/${savedId}/accepted-deal-reconciliations`, {
      method: "POST",
      headers: { Cookie: cookie, Origin: base, "Content-Type": "application/json" },
      body: JSON.stringify({ accepted_total: "10000", creator_amount: "10000", ad_rights_amount: "0" })
    });
    assert.equal(response.status, 410);
    assert.match((await response.json()).error, /historical only.*cannot be reconciled or made payable/i);
    assert.deepEqual(calls, []);
    assert.equal(storageCalls.length, storageCallsBefore);
  });
});
