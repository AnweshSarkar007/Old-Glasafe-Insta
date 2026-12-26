const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const jwt = require("jsonwebtoken");

process.env.SUPABASE_URL = "http://127.0.0.1:1";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test-only-not-a-real-key";
process.env.JWT_SECRET = "gla-task-test-secret";

const IDS = {
  employee: "10000000-0000-4000-8000-000000000001",
  manager: "10000000-0000-4000-8000-000000000002",
  admin: "7c78167a-0f1d-493a-abdc-d103eacfbb2d",
  inactive: "10000000-0000-4000-8000-000000000004",
  roleless: "10000000-0000-4000-8000-000000000005"
};

const accounts = new Map([
  [IDS.employee, { id: IDS.employee, employee_name: "Employee", is_active: true, user_role: "ADMIN", gla_task_role: "EMPLOYEE", gla_task_categories: [] }],
  [IDS.manager, { id: IDS.manager, employee_name: "Manager", is_active: true, user_role: "EMPLOYEE", gla_task_role: "MANAGER", gla_task_categories: ["Performance"] }],
  [IDS.admin, { id: IDS.admin, employee_name: "Anshul Choukhany", is_active: true, user_role: "EMPLOYEE", email: "anshul@glasafe.com", gla_task_role: "ADMIN", gla_task_categories: [] }],
  [IDS.inactive, { id: IDS.inactive, employee_name: "Inactive", is_active: false, user_role: "EMPLOYEE", gla_task_role: "EMPLOYEE", gla_task_categories: [] }],
  [IDS.roleless, { id: IDS.roleless, employee_name: "Roleless", is_active: true, user_role: "EMPLOYEE", gla_task_role: null, gla_task_categories: [] }]
]);

const queries = [];
const rpcCalls = [];
const uploadCalls = [];
let authenticatedEmployeeReads = 0;
let glaTaskAuthReads = 0;
let glaTaskUserReads = 0;
const glaTasks = new Map();
const fakeDb = {
  rpc(name, args) {
    rpcCalls.push({ name, args });
    return Promise.resolve({ data: { accepted: true }, error: null });
  },
  from(table) {
    queries.push(table);
    const filters = [];
    const query = {
      select() { return this; },
      eq(column, value) { filters.push([column, value]); return this; },
      in(column, values) { filters.push([column, values]); return this; },
      gte(column, value) { filters.push([column, value]); return this; },
      is(column, value) { filters.push([column, value]); return this; },
      order() { return this; },
      range() { return Promise.resolve({ data: [], error: null }); },
      maybeSingle() {
        if (table === "employee_users") glaTaskUserReads += 1;
        if (table === "gla_tasks") {
          const id = filters.find(([column]) => column === "id")?.[1];
          const row = glaTasks.get(id);
          return Promise.resolve({ data: row ? { ...row } : null, error: null });
        }
        if (table !== "employee_users") return Promise.resolve({ data: null, error: null });
        const id = filters.find(([column]) => column === "id")?.[1];
        const row = accounts.get(id);
        const matches = row && filters.every(([column, expected]) => {
          const actual = row[column];
          return Array.isArray(expected) ? expected.includes(actual) : actual === expected;
        });
        return Promise.resolve({ data: matches ? { ...row } : null, error: null });
      },
      then(resolve, reject) { return Promise.resolve({ data: [], error: null }).then(resolve, reject); }
    };
    return query;
  },
  storage: { from(bucket) { return { async upload(path, buffer, options) { uploadCalls.push({ bucket, path, size: buffer.length, ...options }); return { data: { path }, error: null }; } }; } }
};

require("@supabase/supabase-js").createClient = () => fakeDb;
const authCore = require("../services/authCore");
authCore.loadEmployeeById = async id => {
  authenticatedEmployeeReads += 1;
  const account = accounts.get(id);
  return account?.is_active ? { ...account } : null;
};
authCore.loadGlaTaskEmployeeById = async id => {
  glaTaskAuthReads += 1;
  const account = accounts.get(id);
  return account?.is_active ? { ...account } : null;
};
const glaTaskCore = require("../services/glaTaskCore");
const app = require("../server");

function cookieFor(id) {
  return `glasafe_auth=${jwt.sign({ id }, process.env.JWT_SECRET)}`;
}

async function serve(callback) {
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  try { return await callback(`http://127.0.0.1:${server.address().port}`); }
  finally { await new Promise(resolve => server.close(resolve)); }
}

test("Team Workload summary counts pending, approval, overdue and estimated work correctly", async () => {
  const originalWorkload = glaTaskCore.workload;
  glaTaskCore.workload = async () => [
    ...[
      { id: "new", status: "not_started", time_needed_minutes: 30, overdue: false, timer_visible: false },
      { id: "late-running", status: "in_progress", time_needed_minutes: 60, overdue: true, timer_visible: true, actual_seconds: 60, timer_running: true },
      { id: "waiting", status: "waiting_approval", time_needed_minutes: 15, overdue: false, timer_visible: false },
      { id: "done", status: "completed", time_needed_minutes: 20, overdue: false, timer_visible: false },
      { id: "cancelled", status: "cancelled", time_needed_minutes: 40, overdue: false, timer_visible: false }
    ].map(row => ({ ...row, assigned_to: IDS.employee, assigned_to_name: "Employee", task_giver_id: IDS.manager, task_giver_name: "Manager", category: "Performance", task_name: row.id }))
  ];
  try {
    await serve(async base => {
      const response = await fetch(`${base}/api/glatask/workload`, { headers: { Cookie: cookieFor(IDS.admin) } });
      const body = await response.json();
      assert.equal(response.status, 200, JSON.stringify(body));
      assert.equal(body.summary.pending_tasks, 3);
      assert.equal(body.summary.pending_approvals, 1);
      assert.equal(body.summary.overdue, 1);
      assert.equal(body.summary.estimated_minutes, 105);
    });
  } finally { glaTaskCore.workload = originalWorkload; }
});

test("Team Workload pagination preserves newest-first order across the page boundary", async () => {
  const originalWorkload = glaTaskCore.workload;
  const rows = Array.from({ length: 22 }, (_, index) => {
    const ordinal = 22 - index;
    return {
      id: `task-${ordinal}`, status: "not_started", time_needed_minutes: 30, overdue: false,
      timer_visible: false, task_name: `Task ${ordinal}`, assigned_to: IDS.employee,
      assigned_to_name: "Employee", task_giver_id: IDS.manager, task_giver_name: "Manager", category: "Performance"
    };
  });
  rows.employees = [];
  rows.categories = [];
  rows.givers = [];
  glaTaskCore.workload = async () => rows;
  try {
    await serve(async base => {
      const headers = { Cookie: cookieFor(IDS.admin) };
      const firstResponse = await fetch(`${base}/api/glatask/workload?page=1`, { headers });
      const first = await firstResponse.json();
      assert.equal(firstResponse.status, 200, JSON.stringify(first));
      assert.equal(first.data.length, 20);
      assert.equal(first.data[0].id, "task-22");
      assert.equal(first.data.at(-1).id, "task-3");
      assert.equal(first.totalPages, 2);

      const secondResponse = await fetch(`${base}/api/glatask/workload?page=2`, { headers });
      const second = await secondResponse.json();
      assert.equal(secondResponse.status, 200, JSON.stringify(second));
      assert.deepEqual(second.data.map(row => row.id), ["task-2", "task-1"]);
    });
  } finally { glaTaskCore.workload = originalWorkload; }
});

test("Team Workload includes overall productivity only for a selected employee", async () => {
  const originalWorkload = glaTaskCore.workload;
  const rows = [];
  rows.employees = [];
  rows.categories = [];
  rows.overall_productivity_percent = 142.5;
  glaTaskCore.workload = async () => rows;
  try {
    await serve(async base => {
      const headers = { Cookie: cookieFor(IDS.admin) };
      const selectedResponse = await fetch(`${base}/api/glatask/workload?employee=${IDS.employee}`, { headers });
      const selected = await selectedResponse.json();
      assert.equal(selectedResponse.status, 200);
      assert.equal(selected.summary.overall_productivity_percent, 142.5);
      const allResponse = await fetch(`${base}/api/glatask/workload`, { headers });
      const all = await allResponse.json();
      assert.equal(Object.hasOwn(all.summary, "overall_productivity_percent"), false);
    });
  } finally { glaTaskCore.workload = originalWorkload; }
});

test("Team Workload returns giver options separately from rows filtered by the selected giver", async () => {
  const originalWorkload = glaTaskCore.workload;
  const rows = [];
  rows.employees = [];
  rows.categories = ["Performance"];
  rows.givers = [{ id: IDS.admin, name: "Anshul Choukhany" }, { id: IDS.manager, name: "Manager" }];
  glaTaskCore.workload = async () => rows;
  try {
    await serve(async base => {
      const response = await fetch(`${base}/api/glatask/workload?giver=${IDS.admin}`, { headers: { Cookie: cookieFor(IDS.admin) } });
      const body = await response.json();
      assert.equal(response.status, 200, JSON.stringify(body));
      assert.deepEqual(body.data, [], "giver options do not widen the selected giver's data rows");
      assert.deepEqual(body.filter_options.givers, rows.givers);
    });
  } finally { glaTaskCore.workload = originalWorkload; }
});

test("Team Workload serializes the authorised roster independently of task rows", async () => {
  const originalWorkload = glaTaskCore.workload;
  const rows = [];
  rows.employees = [{ id: IDS.employee, name: "Employee" }];
  rows.categories = ["Performance"];
  glaTaskCore.workload = async () => rows;
  try {
    await serve(async base => {
      const response = await fetch(`${base}/api/glatask/workload`, { headers: { Cookie: cookieFor(IDS.manager) } });
      const body = await response.json();
      assert.equal(response.status, 200, JSON.stringify(body));
      assert.deepEqual(body.data, []);
      assert.deepEqual(body.filter_options.employees, [{ id: IDS.employee, name: "Employee" }]);
      assert.deepEqual(body.filter_options.categories, ["Performance"]);
    });
  } finally { glaTaskCore.workload = originalWorkload; }
});

test("Team Workload filters update rows and summary together, and clearing restores authorized results", async () => {
  const originalWorkload = glaTaskCore.workload;
  const allRows = [
    { id: "performance", assigned_to: IDS.employee, assigned_to_name: "Employee", task_giver_id: IDS.manager, task_giver_name: "Manager", category: "Performance", task_name: "Performance work", status: "in_progress", time_needed_minutes: 30, overdue: true, timer_visible: true, actual_seconds: 3000, timer_running: false, effort_by_worker: [{ worker_id: "10000000-0000-4000-8000-000000000099", worker_name: "Former worker", worker_active: true, actual_seconds: 1200 }] },
    { id: "socials", assigned_to: IDS.inactive, assigned_to_name: "Inactive", task_giver_id: IDS.admin, task_giver_name: "Admin", category: "Socials", task_name: "Social work", status: "not_started", time_needed_minutes: 20, overdue: false, timer_visible: false }
  ];
  const seenFilters = [];
  glaTaskCore.workload = async (_db, _userId, filters) => {
    seenFilters.push(filters);
    return allRows.filter(row => (!filters.employee || row.assigned_to === filters.employee)
      && (!filters.category || row.category === filters.category)
      && (!filters.giver || row.task_giver_id === filters.giver)
      && (!filters.status || row.status === filters.status));
  };
  try {
    await serve(async base => {
      const headers = { Cookie: cookieFor(IDS.admin) };
      const filteredResponse = await fetch(`${base}/api/glatask/workload?employee=${IDS.employee}&category=Performance&giver=${IDS.manager}&status=in_progress&dateFrom=2026-12-01&dateTo=2026-12-07`, { headers });
      const filtered = await filteredResponse.json();
      assert.equal(filteredResponse.status, 200);
      assert.deepEqual(filtered.data.map(row => row.id), ["performance"]);
      assert.equal(filtered.summary.pending_tasks, 1);
      assert.equal(filtered.summary.overdue, 1);
      assert.equal(filtered.summary.estimated_minutes, 30);
      assert.equal(seenFilters[0].dateFrom, "2026-12-01");
      assert.equal(seenFilters[0].dateTo, "2026-12-07");

      const clearedResponse = await fetch(`${base}/api/glatask/workload`, { headers });
      const cleared = await clearedResponse.json();
      assert.equal(clearedResponse.status, 200);
      assert.deepEqual(cleared.data.map(row => row.id), ["performance", "socials"]);
      assert.equal(cleared.summary.pending_tasks, 2);
      assert.equal(cleared.summary.estimated_minutes, 50);
      assert.equal(cleared.filter_options.employees.some(row => row.name === "Former worker"), false, "task history does not add unrelated timer workers to the authorised roster");
    });
  } finally { glaTaskCore.workload = originalWorkload; }
});

test("GlaTask pages and direct API routes enforce task roles independently of global role", async () => {
  await serve(async base => {
    for (const [id, expectedRole, expectedCategories] of [
      [IDS.employee, "EMPLOYEE", []],
      [IDS.manager, "MANAGER", ["Performance"]],
      [IDS.admin, "ADMIN", ["E-Commerce", "Performance", "Socials", "Operations", "Technology"]]
    ]) {
      const headers = { Cookie: cookieFor(id) };
      const pageAuthReadsBefore = glaTaskAuthReads, pageRoleQueriesBefore = glaTaskUserReads;
      const page = await fetch(`${base}/glatask.html`, { headers });
      assert.equal(page.status, 200);
      assert.match(await page.text(), /GlaTask/);
      assert.equal(glaTaskAuthReads, pageAuthReadsBefore + 1, "GlaTask page authentication loads the combined account/role row once");
      assert.equal(glaTaskUserReads, pageRoleQueriesBefore, "the page permission check validates its authenticated row without a second query");

      const contextResponse = await fetch(`${base}/api/glatask/context`, { headers });
      assert.equal(contextResponse.status, 200);
      const context = (await contextResponse.json()).data;
      assert.equal(context.user.role, expectedRole);
      assert.deepEqual(context.categories, expectedCategories);

      const tasksResponse = await fetch(`${base}/api/glatask/my-tasks`, { headers });
      assert.equal(tasksResponse.status, 200);
      assert.deepEqual((await tasksResponse.json()).data, []);

      const teamResponse = await fetch(`${base}/api/glatask/team-tasks`, { headers });
      assert.equal(teamResponse.status, 200);
      assert.deepEqual((await teamResponse.json()).data, []);
    }
  });
});

test("Context surfaces a missing assignment permission column instead of returning an empty roster", async () => {
  const originalContext = glaTaskCore.getContext;
  glaTaskCore.getContext = async () => {
    throw Object.assign(new Error("GlaTask membership schema is missing can_assign_tasks. Assignment access is unavailable until the reviewed Supabase schema is installed."), { status: 503 });
  };
  try {
    await serve(async base => {
      const response = await fetch(`${base}/api/glatask/context`, { headers: { Cookie: cookieFor(IDS.admin) } });
      const body = await response.json();
      assert.equal(response.status, 503);
      assert.match(body.error, /missing can_assign_tasks/);
      assert.equal(body.data, undefined);
    });
  } finally { glaTaskCore.getContext = originalContext; }
});

test("GlaTask API authenticates and validates roles from one fresh account read per request", async () => {
  authenticatedEmployeeReads = 0;
  glaTaskAuthReads = 0;
  glaTaskUserReads = 0;
  await serve(async base => {
    const contextResponse = await fetch(`${base}/api/glatask/context`, { headers: { Cookie: cookieFor(IDS.manager) } });
    assert.equal(contextResponse.status, 200);
    const context = (await contextResponse.json()).data;
    assert.equal(context.user.role, "MANAGER");
    assert.equal(context.portalUser.id, IDS.manager, "Context exposes only the current authenticated portal user for header visibility");
    assert.equal(context.portalUser.userRole, "NON_ADMIN", "global portal role remains distinct from the GlaTask role");
    assert.equal(context.portalUser.uploadPortalAccess, false, "global link permissions use the same safe user projection as /api/auth/me");
    assert.equal(authenticatedEmployeeReads, 0, "the generic all-portal auth lookup is not used for this API request");
    assert.equal(glaTaskAuthReads, 1, "the GlaTask-specific fresh account read supplies identity and role fields");
    assert.equal(glaTaskUserReads, 0, "role validation reuses the exact account row from authentication");

    const assignedResponse = await fetch(`${base}/api/glatask/assigned-by-me`, { headers: { Cookie: cookieFor(IDS.manager) } });
    assert.equal(assignedResponse.status, 200);
    assert.deepEqual((await assignedResponse.json()).data, []);
    assert.equal(glaTaskAuthReads, 2, "the next request performs its own fresh account read");
    assert.equal(glaTaskUserReads, 0, "assigned-by-me does not issue a second account query");
  });
});

test("Completed Tasks endpoint derives identity from the authenticated account", async () => {
  const original = glaTaskCore.completedTasks;
  const seen = [];
  glaTaskCore.completedTasks = async (_db, userId, filters) => { seen.push({ userId, filters }); return { rows: [], page: 1, pageSize: 20, total: 0, summary: {} }; };
  try {
    await serve(async base => {
      const response = await fetch(`${base}/api/glatask/completed-tasks?page=3&person=${IDS.employee}`, { headers: { Cookie: cookieFor(IDS.manager) } });
      assert.equal(response.status, 200);
      const result = await response.json();
      assert.deepEqual(result.data.rows, []);
      assert.equal(seen[0].userId, IDS.manager);
      assert.equal(seen[0].filters.person, IDS.employee);
    });
  } finally { glaTaskCore.completedTasks = original; }
});

test("pending approvals count endpoint derives its scope from the authenticated account", async () => {
  const original = glaTaskCore.approvalCount;
  const seen = [];
  glaTaskCore.approvalCount = async (_db, userId, authenticatedUser) => { seen.push({ userId, authenticatedUser }); return 4; };
  try {
    await serve(async base => {
      const response = await fetch(`${base}/api/glatask/approvals/count`, { headers: { Cookie: cookieFor(IDS.manager) } });
      assert.equal(response.status, 200);
      assert.deepEqual((await response.json()).data, { count: 4 });
      assert.equal(seen[0].userId, IDS.manager);
      assert.equal(seen[0].authenticatedUser.id, IDS.manager);
      const signedOut = await fetch(`${base}/api/glatask/approvals/count`);
      assert.equal(signedOut.status, 401);
    });
  } finally { glaTaskCore.approvalCount = original; }
});

test("signed-out, deactivated, and roleless accounts cannot access GlaTask pages or data", async () => {
  queries.length = 0;
  await serve(async base => {
    const signedOutPage = await fetch(`${base}/glatask.html`, { redirect: "manual" });
    assert.equal(signedOutPage.status, 302);
    assert.equal(signedOutPage.headers.get("location"), "/login.html");
    const signedOutData = await fetch(`${base}/api/glatask/my-tasks`);
    assert.equal(signedOutData.status, 401);
    const signedOutCompleted = await fetch(`${base}/api/glatask/completed-tasks`);
    assert.equal(signedOutCompleted.status, 401);

    for (const id of [IDS.inactive, IDS.roleless]) {
      const headers = { Cookie: cookieFor(id) };
      const page = await fetch(`${base}/glatask.html`, { headers, redirect: "manual" });
      assert.equal(page.status, id === IDS.inactive ? 302 : 403);
      const beforeDataRequest = queries.filter(table => table === "gla_tasks").length;
      const data = await fetch(`${base}/api/glatask/my-tasks`, { headers });
      assert.equal(data.status, id === IDS.inactive ? 401 : 403);
      const completedData = await fetch(`${base}/api/glatask/completed-tasks`, { headers });
      assert.equal(completedData.status, id === IDS.inactive ? 401 : 403);
      assert.equal(queries.filter(table => table === "gla_tasks").length, beforeDataRequest);
    }
  });
});

test("task-link HTTP routes enforce URL boundaries before calling the write RPC", async () => {
  const maxUrl = `https://outside.example/${"a".repeat(2048 - "https://outside.example/".length)}`;
  assert.equal(maxUrl.length, 2048);
  rpcCalls.length = 0;
  await serve(async base => {
    const headers = { Cookie: cookieFor(IDS.admin), "Content-Type": "application/json" };
    const create = task_link => fetch(`${base}/api/glatask/tasks`, {
      method: "POST", headers, body: JSON.stringify({
        assigned_to: IDS.employee, category: "Performance", task_name: "Link boundary",
        task_link, submission_deadline: "2026-12-20T12:00:00+05:30", time_needed_minutes: 30
      })
    });
    const valid = await create(maxUrl);
    assert.equal(valid.status, 201);
    assert.equal(rpcCalls.at(-1).args.p_payload.task_link, maxUrl);

    const withoutBrief = await create(null);
    assert.equal(withoutBrief.status, 201);
    assert.equal(rpcCalls.at(-1).args.p_payload.task_link, null);

    for (const task_link of [`${maxUrl}a`, "https://user:secret@outside.example/path", "ftp://outside.example/file"]) {
      const before = rpcCalls.length;
      const rejected = await create(task_link);
      assert.equal(rejected.status, 400);
      assert.equal(rpcCalls.length, before);
    }

    const edit = task_link => fetch(`${base}/api/glatask/tasks/20000000-0000-4000-8000-000000000001/actions`, {
      method: "POST", headers, body: JSON.stringify({ action: "update_planning", task_link })
    });
    const validEdit = await edit(maxUrl);
    assert.equal(validEdit.status, 200);
    assert.equal(rpcCalls.at(-1).args.p_payload.task_link, maxUrl);
    const editCount = rpcCalls.length;
    assert.equal((await edit(`${maxUrl}a`)).status, 400);
    assert.equal((await edit("https://user:secret@outside.example/path")).status, 400);
    assert.equal(rpcCalls.length, editCount);

    for (const action of ["edit_comment", "delete_comment"]) {
      const rejected = await fetch(`${base}/api/glatask/tasks/20000000-0000-4000-8000-000000000001/actions`, {
        method: "POST", headers, body: JSON.stringify({ action, event_id: "saved-comment", comment: "Changed text" })
      });
      assert.equal(rejected.status, 400);
      assert.equal(rpcCalls.length, editCount);
    }
  });
});

test("opt-in task creation timing records total route and controlled RPC delay without request details", async () => {
  const originalRpc = fakeDb.rpc;
  const originalPerf = process.env.GLATASK_PERF;
  const originalInfo = console.info;
  const records = [];
  process.env.GLATASK_PERF = "1";
  console.info = value => records.push(JSON.parse(value));
  fakeDb.rpc = async (name, args) => {
    rpcCalls.push({ name, args });
    await new Promise(resolve => setTimeout(resolve, 90));
    return { data: { accepted: true }, error: null };
  };
  try {
    await serve(async base => {
      const response = await fetch(`${base}/api/glatask/tasks`, {
        method: "POST",
        headers: { Cookie: cookieFor(IDS.manager), "Content-Type": "application/json" },
        body: JSON.stringify({ creation_request_id: "30000000-0000-4000-8000-000000000001", assigned_to: IDS.employee, category: "Performance", task_name: "Synthetic timing", submission_deadline: "2026-12-25T12:00:00+05:30", time_needed_minutes: 30 })
      });
      assert.equal(response.status, 201);
      await response.json();
    });
    assert.equal(records.length, 1);
    assert.equal(records[0].type, "glatask-create-perf");
    assert.equal(records[0].outcome, "success");
    assert.ok(records[0].auth_ms >= 0);
    assert.ok(records[0].gla_task_validation_ms >= 0);
    assert.ok(records[0].rpc_ms >= 80, `RPC timing should include the controlled 90 ms delay; got ${records[0].rpc_ms}`);
    assert.equal(records[0].operation_attempts, 1);
    assert.equal(records[0].spans.at(-1).operation, "task_create_rpc");
    assert.equal(records[0].spans.at(-1).parent, "tasks");
    assert.ok(records[0].total_ms >= records[0].auth_ms + records[0].gla_task_validation_ms + records[0].rpc_ms);
    assert.equal(Object.hasOwn(records[0], "task_name"), false);
  } finally {
    fakeDb.rpc = originalRpc;
    console.info = originalInfo;
    if (originalPerf === undefined) delete process.env.GLATASK_PERF;
    else process.env.GLATASK_PERF = originalPerf;
  }
});

test("opt-in notification-read timing includes auth, records the RPC delay, and exposes no notification IDs", async () => {
  const originalRpc = fakeDb.rpc, originalPerf = process.env.GLATASK_PERF, originalInfo = console.info, records = [];
  process.env.GLATASK_PERF = "1";
  console.info = value => records.push(JSON.parse(value));
  fakeDb.rpc = async (name, args) => {
    rpcCalls.push({ name, args });
    await new Promise(resolve => setTimeout(resolve, 90));
    return { data: 1, error: null };
  };
  try {
    await serve(async base => {
      const response = await fetch(`${base}/api/glatask/notifications/read`, {
        method: "POST",
        headers: { Cookie: cookieFor(IDS.manager), "Content-Type": "application/json" },
        body: JSON.stringify({ notification_ids: ["30000000-0000-4000-8000-000000000002"] })
      });
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("x-glatask-trace") !== null, true);
      assert.match(response.headers.get("server-timing") || "", /gla-total;dur=/);
      assert.match(response.headers.get("server-timing") || "", /gla-operation;dur=/);
      assert.deepEqual(await response.json(), { success: true, data: { updated: 1 } });
    });
    assert.equal(records.length, 1);
    assert.equal(records[0].type, "glatask-notifications-read-perf");
    assert.equal(records[0].outcome, "success");
    assert.ok(records[0].auth_ms >= 0);
    assert.ok(records[0].gla_task_validation_ms >= 0);
    assert.ok(records[0].operation_ms >= 80);
    assert.equal(records[0].operation_attempts, 1);
    assert.equal(records[0].spans.at(-1).operation, "notifications_read_rpc");
    assert.ok(records[0].total_ms >= records[0].auth_ms + records[0].gla_task_validation_ms + records[0].operation_ms);
    assert.equal(Object.hasOwn(records[0], "notification_ids"), false);
  } finally {
    fakeDb.rpc = originalRpc;
    console.info = originalInfo;
    if (originalPerf === undefined) delete process.env.GLATASK_PERF;
    else process.env.GLATASK_PERF = originalPerf;
  }
});

test("opt-in task action timing identifies the action RPC without recording task or person data", async () => {
  const originalRpc = fakeDb.rpc, originalPerf = process.env.GLATASK_PERF, originalInfo = console.info, records = [];
  process.env.GLATASK_PERF = "1";
  console.info = value => records.push(JSON.parse(value));
  const authReadCountBefore = glaTaskAuthReads, rpcCountBefore = rpcCalls.length;
  fakeDb.rpc = async (name, args) => {
    rpcCalls.push({ name, args });
    await new Promise(resolve => setTimeout(resolve, 45));
    return { data: { id: "40000000-0000-4000-8000-000000000099", status: "in_progress", version: 2, updated_at: "2026-12-23T10:00:00.000Z" }, error: null };
  };
  try {
    await serve(async base => {
      const response = await fetch(`${base}/api/glatask/tasks/40000000-0000-4000-8000-000000000099/actions`, {
        method: "POST",
        headers: { Cookie: cookieFor(IDS.employee), "Content-Type": "application/json" },
        body: JSON.stringify({ action: "start", version: 1 })
      });
      assert.equal(response.status, 200);
      assert.match(response.headers.get("server-timing") || "", /gla-operation;dur=/);
      assert.equal((await response.json()).data.status, "in_progress");
    });
    assert.equal(records.length, 1);
    const record = records[0];
    assert.equal(record.route, "tasks-:id-actions");
    assert.equal(record.action, "start");
    assert.ok(record.operation_ms >= 40);
    assert.equal(record.operation_attempts, 1);
    assert.equal(record.spans.at(-1).operation, "task_action_rpc");
    assert.equal(record.spans.at(-1).parent, "tasks-:id-actions");
    assert.equal(glaTaskAuthReads - authReadCountBefore, 1, "only the required authenticated account read precedes the action RPC");
    assert.equal(rpcCalls.length - rpcCountBefore, 1, "one task action RPC is issued");
    const serialized = JSON.stringify(record);
    assert.equal(serialized.includes("40000000-0000-4000-8000-000000000099"), false);
    assert.equal(serialized.includes("Employee"), false);
  } finally {
    fakeDb.rpc = originalRpc;
    console.info = originalInfo;
    if (originalPerf === undefined) delete process.env.GLATASK_PERF;
    else process.env.GLATASK_PERF = originalPerf;
  }
});

test("opt-in GlaTask request timing covers read routes with safe route labels", async () => {
  const originalContext = glaTaskCore.getContext;
  const originalPerf = process.env.GLATASK_PERF;
  const originalInfo = console.info;
  const records = [];
  process.env.GLATASK_PERF = "1";
  console.info = value => records.push(JSON.parse(value));
  glaTaskCore.getContext = async () => {
    await new Promise(resolve => setTimeout(resolve, 35));
    return { user: { name: "Synthetic User" } };
  };
  try {
    await serve(async base => {
      const response = await fetch(`${base}/api/glatask/context?privateFilter=not-logged`, { headers: { Cookie: cookieFor(IDS.manager) } });
      assert.equal(response.status, 200);
      assert.ok(response.headers.get("x-glatask-trace"));
      assert.match(response.headers.get("server-timing") || "", /gla-trace;desc=/);
      await response.json();
    });
    assert.equal(records.length, 1);
    assert.equal(records[0].type, "glatask-request-perf");
    assert.equal(records[0].method, "GET");
    assert.equal(records[0].route, "context");
    assert.ok(records[0].auth_ms >= 0);
    assert.ok(records[0].jwt_verify_ms >= 0);
    assert.ok(records[0].account_read_ms >= 0);
    assert.ok(records[0].gla_task_validation_ms >= 0);
    assert.ok(records[0].route_ms >= 30);
    assert.equal(records[0].outcome, "success");
    assert.equal(records[0].spans.find(span => span.operation === "context").outcome, "success");
    assert.equal(JSON.stringify(records[0]).includes("not-logged"), false);
    assert.equal(JSON.stringify(records[0]).includes(IDS.manager), false);
  } finally {
    glaTaskCore.getContext = originalContext;
    console.info = originalInfo;
    if (originalPerf === undefined) delete process.env.GLATASK_PERF;
    else process.env.GLATASK_PERF = originalPerf;
  }
});

test("opt-in Team Tasks timing includes the service reads passed by the route", async () => {
  const originalPerf = process.env.GLATASK_PERF;
  const originalInfo = console.info;
  const records = [];
  process.env.GLATASK_PERF = "1";
  console.info = value => records.push(JSON.parse(value));
  try {
    await serve(async base => {
      const response = await fetch(`${base}/api/glatask/team-tasks?person=${IDS.manager}`, { headers: { Cookie: cookieFor(IDS.admin) } });
      const body = await response.json();
      assert.equal(response.status, 200, JSON.stringify(body));
      assert.deepEqual(body.data, []);
    });
    assert.equal(records.length, 1);
    assert.equal(records[0].route, "team-tasks");
    assert.equal(records[0].outcome, "success");
    for (const operation of ["team_tasks_user_read", "team_tasks_rows_read", "team_tasks_people_read", "team_tasks_submission_read"]) {
      assert.ok(records[0].spans.some(span => span.operation === operation), `${operation} is present in the request trace`);
    }
  } finally {
    console.info = originalInfo;
    if (originalPerf === undefined) delete process.env.GLATASK_PERF;
    else process.env.GLATASK_PERF = originalPerf;
  }
});

test("opt-in startup read timing separates notifications and tab-cue operations", async () => {
  const originalPerf = process.env.GLATASK_PERF;
  const originalInfo = console.info;
  const records = [];
  process.env.GLATASK_PERF = "1";
  console.info = value => records.push(JSON.parse(value));
  try {
    await serve(async base => {
      const headers = { Cookie: cookieFor(IDS.manager), "Content-Type": "application/json" };
      const notificationResponse = await fetch(`${base}/api/glatask/notifications`, { headers });
      assert.equal(notificationResponse.status, 200, await notificationResponse.text());
      assert.equal((await fetch(`${base}/api/glatask/tab-cues`, { headers })).status, 200);
      assert.equal((await fetch(`${base}/api/glatask/tab-cues/read`, { method: "POST", headers, body: JSON.stringify({ section: "my_tasks" }) })).status, 200);
    });
    assert.deepEqual(records.map(record => record.route), ["notifications", "tab-cues", "tab-cues-read"]);
    assert.equal(records[0].spans.some(span => span.operation === "notifications_read"), true);
    assert.equal(records[1].spans.some(span => span.operation === "tab_cues_read"), true);
    assert.equal(records[2].spans.some(span => span.operation === "tab_cues_mark_seen"), true);
    for (const record of records) {
      assert.equal(record.response_lifecycle, "finished");
      assert.deepEqual(record.pending_service_operations_at_response_end, []);
      assert.ok(record.active_glatask_requests_at_start >= 1);
      assert.equal(record.active_glatask_requests_at_end, 0);
      assert.equal(record.outcome, "success");
      for (const span of record.spans.filter(item => item.parent !== "request" && item.parent !== "authenticate_and_load_account")) {
        assert.ok(Number.isInteger(span.row_count) || span.row_count === null, `${span.operation} reports a safe row count`);
        assert.ok(Number.isInteger(span.overlap_count), `${span.operation} reports overlap with sibling reads`);
      }
    }
  } finally {
    console.info = originalInfo;
    if (originalPerf === undefined) delete process.env.GLATASK_PERF;
    else process.env.GLATASK_PERF = originalPerf;
  }
});

test("opt-in tracing reports a GlaTask read that settles after client disconnect", async () => {
  const originalPerf = process.env.GLATASK_PERF;
  const originalInfo = console.info;
  const originalFrom = fakeDb.from;
  const records = [];
  process.env.GLATASK_PERF = "1";
  console.info = value => records.push(JSON.parse(value));
  fakeDb.from = function (table) {
    const query = originalFrom.call(fakeDb, table);
    if (table === "gla_task_notifications") {
      query.range = async () => {
        await new Promise(resolve => setTimeout(resolve, 160));
        return { data: [], error: null };
      };
    }
    return query;
  };
  try {
    await serve(async base => {
      const controller = new AbortController();
      const request = fetch(`${base}/api/glatask/notifications`, { headers: { Cookie: cookieFor(IDS.manager) }, signal: controller.signal }).catch(() => null);
      setTimeout(() => controller.abort(), 70);
      await request;
      await new Promise(resolve => setTimeout(resolve, 180));
    });
    const close = records.find(record => record.type === "glatask-request-perf");
    const downstream = records.find(record => record.type === "glatask-pending-reads-drained-after-client-close");
    assert.ok(close);
    assert.equal(close.response_lifecycle, "client_closed");
    assert.deepEqual(close.pending_service_operations_at_response_end, ["notifications_read"]);
    assert.equal(close.active_glatask_requests_at_end, 0);
    assert.ok(downstream);
    assert.equal(downstream.trace, close.trace);
    assert.equal(downstream.operation, "notifications_read");
    assert.equal(downstream.outcome, "success");
  } finally {
    fakeDb.from = originalFrom;
    console.info = originalInfo;
    if (originalPerf === undefined) delete process.env.GLATASK_PERF;
    else process.env.GLATASK_PERF = originalPerf;
  }
});

test("proof submission HTTP route accepts five valid links and rejects invalid or excess links before writing", async () => {
  const maxUrl = `https://outside.example/${"a".repeat(2048 - "https://outside.example/".length)}`;
  assert.equal(maxUrl.length, 2048);
  rpcCalls.length = 0;
  await serve(async base => {
    const headers = { Cookie: cookieFor(IDS.admin), "Content-Type": "application/json" };
    const submit = proof_links => fetch(`${base}/api/glatask/tasks/20000000-0000-4000-8000-000000000001/actions`, {
      method: "POST", headers, body: JSON.stringify({ action: "submit", proof_links })
    });
    const validLinks = [maxUrl, "https://outside.example/2", "http://outside.example/3", "https://outside.example/4", "https://outside.example/5"];
    const valid = await submit(validLinks);
    assert.equal(valid.status, 200);
    assert.deepEqual(rpcCalls.at(-1).args.p_payload.proof_links, validLinks);

    for (const proof_links of [
      [`${maxUrl}a`],
      ["https://user:secret@outside.example/proof"],
      ["ftp://outside.example/proof"],
      [...validLinks, "https://outside.example/6"]
    ]) {
      const before = rpcCalls.length;
      const rejected = await submit(proof_links);
      assert.equal(rejected.status, 400);
      assert.equal(rpcCalls.length, before);
    }
  });
});

test("task action API rejects pause and resume but forwards form-open timer stop", async () => {
  const before = rpcCalls.length;
  await serve(async base => {
    for (const action of ["pause", "resume"]) {
      const response = await fetch(`${base}/api/glatask/tasks/20000000-0000-4000-8000-000000000001/actions`, {
        method: "POST",
        headers: { Cookie: cookieFor(IDS.employee), "Content-Type": "application/json" },
        body: JSON.stringify({ action, version: 1 })
      });
      assert.equal(response.status, 400);
      assert.equal((await response.json()).error, "Unsupported task action");
    }
    const stopped = await fetch(`${base}/api/glatask/tasks/20000000-0000-4000-8000-000000000001/actions`, {
      method: "POST",
      headers: { Cookie: cookieFor(IDS.employee), "Content-Type": "application/json" },
      body: JSON.stringify({ action: "stop_for_submission", version: 1 })
    });
    assert.equal(stopped.status, 200);
  });
  assert.equal(rpcCalls.length, before + 1);
  assert.equal(rpcCalls.at(-1).args.p_action, "stop_for_submission");
});

test("proof attachment HTTP route enforces participant, extension, nonempty and 2 MB limits", async () => {
  const taskId = "20000000-0000-4000-8000-000000000002";
  glaTasks.set(taskId, {
    id: taskId, task_giver_id: IDS.manager, assigned_to: IDS.employee, approver_id: IDS.manager,
    assignment_membership_id: null, category: "Performance", task_name: "Attachment task", task_link: null,
    submission_deadline: "2026-12-22T11:30:00.000Z", original_deadline_at: "2026-12-22T11:30:00.000Z",
    time_needed_minutes: 30, original_time_needed_minutes: 30, status: "in_progress", version: 1,
    created_at: "2026-12-21T08:00:00.000Z", updated_at: "2026-12-21T08:00:00.000Z"
  });
  uploadCalls.length = 0;
  await serve(async base => {
    const upload = async (actor, filename, contents) => {
      const form = new FormData();
      form.append("file", new Blob([contents]), filename);
      return fetch(`${base}/api/glatask/tasks/${taskId}/submission-attachment`, {
        method: "POST", headers: { Cookie: cookieFor(actor) }, body: form
      });
    };
    const valid = await upload(IDS.employee, "proof.pdf", "file proof");
    assert.equal(valid.status, 201);
    const metadata = (await valid.json()).data;
    assert.equal(metadata.attachment_size, 10);
    assert.equal(metadata.attachment_name, "proof.pdf");
    assert.equal(uploadCalls.length, 1);
    assert.equal(uploadCalls[0].bucket, "gla-task-attachments");
    assert.match(uploadCalls[0].path, new RegExp(`^${taskId}/${IDS.employee}/`));

    const uploadCount = uploadCalls.length;
    assert.equal((await upload(IDS.employee, "empty.txt", "")).status, 400);
    assert.equal((await upload(IDS.employee, "proof.png", "image")).status, 400);
    assert.equal((await upload(IDS.employee, "large.txt", "x".repeat(2 * 1024 * 1024 + 1))).status, 400);
    assert.equal(uploadCalls.length, uploadCount, "rejected uploads never reach Storage");
    assert.equal((await upload(IDS.admin, "other-user.pdf", "file proof")).status, 403);
    assert.equal(uploadCalls.length, uploadCount, "non-assignee uploads never reach Storage");
  });
  glaTasks.delete(taskId);
});
