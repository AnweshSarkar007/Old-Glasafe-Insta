const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const glaTaskCore = require("../services/glaTaskCore");

function makeSupabase(seed = {}) {
  const tables = Object.fromEntries(Object.entries(seed).map(([key, rows]) => [key, rows.map(row => ({ ...row }))]));
  const queries = [];
  const rpcCalls = [];
  const client = {
    from(table) {
      const state = { table, filters: [], eqFilters: [], inFilters: [], orderBy: [], limit: null, range: null, count: false, head: false };
      const builder = {
        select(_columns, options = {}) { state.count = options.count === "exact"; state.head = options.head === true; return this; },
        eq(column, value) { state.eqFilters.push([column, value]); state.filters.push(row => row[column] === value); return this; },
        neq(column, value) { state.filters.push(row => row[column] !== value); return this; },
        in(column, values) { state.inFilters.push([column, [...values]]); state.filters.push(row => values.includes(row[column])); return this; },
        or(expression) { const clauses = expression.split(",").map(part => part.split(".eq.")); state.filters.push(row => clauses.some(([column, value]) => row[column] === value)); return this; },
        is(column, value) { state.filters.push(row => value === null ? row[column] == null : row[column] === value); return this; },
        gte(column, value) { state.filters.push(row => row[column] >= value); return this; },
        lte(column, value) { state.filters.push(row => row[column] <= value); return this; },
        order(column, options = {}) { state.orderBy.push([column, options.ascending !== false]); return this; },
        limit(count) { state.limit = count; return this; },
        range(from, to) { state.range = [from, to]; return this; },
        maybeSingle() { const rows = run(); return Promise.resolve({ data: rows[0] || null, error: null }); },
        then(resolve, reject) { const rows = run(); return Promise.resolve({ data: state.head ? null : rows, ...(state.count ? { count: rows.length } : {}), error: null }).then(resolve, reject); }
      };
      function run() {
        queries.push({ table, filters: state.filters.length, eqFilters: [...state.eqFilters], inFilters: [...state.inFilters] });
        let rows = (tables[table] || []).filter(row => state.filters.every(filter => filter(row)));
        if (state.orderBy.length) rows = [...rows].sort((a, b) => {
          for (const [column, ascending] of state.orderBy) {
            const diff = String(a[column] ?? "").localeCompare(String(b[column] ?? "")) * (ascending ? 1 : -1);
            if (diff) return diff;
          }
          return 0;
        });
        if (state.range) return rows.slice(state.range[0], state.range[1] + 1);
        return state.limit ? rows.slice(0, state.limit) : rows;
      }
      return builder;
    },
    async rpc(name, args) { rpcCalls.push({ name, args }); return { data: { name, args }, error: null }; },
    queries,
    rpcCalls
  };
  return client;
}

const user = (id, role = "EMPLOYEE", categories = []) => ({ id, employee_name: id.toUpperCase(), is_active: true, gla_task_role: role, gla_task_categories: categories, gla_task_display_name: null });
const task = (id, giver, assignee, overrides = {}) => ({
  id, task_giver_id: giver, assigned_to: assignee, approver_id: "manager", category: "Performance", task_name: id,
  task_link: `https://example.com/${id}`, created_at: "2026-12-07T08:00:00Z", submission_deadline: "2026-12-08T08:00:00Z",
  time_needed_minutes: 30, status: "not_started", version: 1, ...overrides
});

test("approvalCount uses the current manager queue and adds distinct Admin review tasks", async () => {
  const managerDb = makeSupabase({
    employee_users: [user("manager", "MANAGER", ["Performance"])],
    gla_tasks: [
      task("manager-review", "giver", "worker", { approver_id: "manager", status: "waiting_approval" }),
      task("other-manager-review", "giver", "worker", { approver_id: "other-manager", status: "waiting_approval" }),
      task("self-completed", "manager", "manager", { approver_id: "manager", status: "waiting_approval" })
    ]
  });
  assert.equal(await glaTaskCore.approvalCount(managerDb, "manager"), 1);
  assert.equal(managerDb.queries.some(query => query.table === "gla_task_submissions"), false, "count avoids loading submission details");

  const adminId = "7c78167a-0f1d-493a-abdc-d103eacfbb2d";
  const adminDb = makeSupabase({
    employee_users: [user(adminId, "ADMIN")],
    gla_tasks: [
      task("admin-approver-review", "giver", "worker", { approver_id: adminId, status: "waiting_approval" }),
      task("admin-giver-review", adminId, "worker", { approver_id: "manager", status: "waiting_approval" }),
      task("admin-review-overlap", adminId, "worker", { approver_id: adminId, status: "waiting_approval" }),
      task("admin-self-completed", adminId, adminId, { approver_id: adminId, status: "waiting_approval" })
    ]
  });
  assert.equal(await glaTaskCore.approvalCount(adminDb, adminId), 3, "Admin count combines both queues without duplicates or self-completed work");
});

test("shared task overview hides the task link from authorized team members", async () => {
  const db = makeSupabase({
    employee_users: [user("viewer", "MANAGER", ["Performance"]), user("giver", "MANAGER", ["Performance"]), user("assignee")],
    gla_task_manager_memberships: [{ id: "membership", manager_id: "viewer", employee_id: "assignee", category: "Performance", is_active: true }],
    gla_tasks: [task("private-task", "giver", "assignee")]
  });
  const rows = await glaTaskCore.teamOverview(db, "viewer", { category: "Performance" });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].task_name, "private-task");
  assert.equal(rows[0].category, "Performance");
  assert.equal(rows[0].task_giver_name, "GIVER");
  assert.equal(rows[0].assigned_to_name, "ASSIGNEE");
  assert.equal(typeof rows[0].created_at, "string");
  assert.equal(typeof rows[0].submission_deadline, "string");
  assert.equal(typeof rows[0].time_needed_minutes, "number");
  assert.equal(typeof rows[0].status, "string");
  assert.ok(rows[0].submission_on_time === null || typeof rows[0].submission_on_time === "boolean");
  assert.equal(rows[0].task_link_private, true);
  assert.equal(Object.hasOwn(rows[0], "task_link"), false);
  for (const key of ["brief", "proof_text", "proof_links", "feedback", "comments", "events", "sessions", "actual_seconds"]) {
    assert.equal(Object.hasOwn(rows[0], key), false, `${key} must not appear in team summaries`);
  }
  const participantRows = await glaTaskCore.teamOverview(db, "assignee", { category: "Performance" });
  assert.equal(participantRows[0].task_link, "https://example.com/private-task");
  assert.equal(participantRows[0].task_link_private, false);
});

test("GlaTask denies accounts with no Admin-granted role", async () => {
  const db = makeSupabase({ employee_users: [user("roleless", null)] });
  await assert.rejects(() => glaTaskCore.getContext(db, "roleless"), error => error.status === 403);
});

test("missing can_assign_tasks fails closed with a schema compatibility error", async () => {
  const base = makeSupabase({ employee_users: [user("admin", "ADMIN")] });
  const baseFrom = base.from.bind(base);
  base.from = table => {
    if (table !== "gla_task_manager_memberships") return baseFrom(table);
    return {
      select() { return this; },
      eq() { return this; },
      order() { return this; },
      range() { return Promise.resolve({ data: null, error: { code: "42703", message: "column gla_task_manager_memberships.can_assign_tasks does not exist" } }); }
    };
  };
  await assert.rejects(() => glaTaskCore.getContext(base, "admin"), error => error.status === 503 && /missing can_assign_tasks/.test(error.message));
});

test("Tech-designated accounts with a non-Admin GlaTask role are denied", async () => {
  const db = makeSupabase({ employee_users: [{ ...user("tech-worker", "EMPLOYEE"), designation: "Technology" }] });
  await assert.rejects(() => glaTaskCore.getContext(db, "tech-worker"), error => error.status === 403 && /Tech-designated accounts must have the GlaTask Admin role/.test(error.message));
});

test("GlaTask context marks Tech-designated accounts and Anshul availability", async () => {
  const db = makeSupabase({ employee_users: [
    { ...user("tech-admin", "ADMIN"), designation: "Tech" },
    { ...user("7c78167a-0f1d-493a-abdc-d103eacfbb2d", "ADMIN"), employee_name: "Anshul" }
  ] });
  const context = await glaTaskCore.getContext(db, "tech-admin");
  assert.equal(context.user.techDesignated, true);
  assert.equal(context.primaryReviewerAvailable, true);
});

test("Team Task head groups use saved manager categories and include the viewing manager", async () => {
  const db = makeSupabase({
    employee_users: [
      user("manager", "MANAGER", ["E-Commerce"]), user("worker"),
      user("performance-head", "MANAGER", ["Performance"]), user("socials-head", "MANAGER", ["Socials"]), user("social-member"),
      user("admin", "ADMIN")
    ],
    gla_task_manager_memberships: [
      { id: "worker-design", manager_id: "manager", employee_id: "worker", team_key: "design", category: "E-Commerce", is_active: true },
      { id: "admin-allowlist", manager_id: "admin", employee_id: "worker", team_key: "assign_allowlist", category: null, is_active: true },
      { id: "socials-link", manager_id: "socials-head", employee_id: "social-member", team_key: "socials", category: "Socials", is_active: true }
    ]
  });
  const manager = await glaTaskCore.getContext(db, "manager");
  assert.ok(manager.teamPeople.some(person => person.id === "manager" && person.categories.includes("E-Commerce")));
  assert.deepEqual(manager.teamPeople.find(person => person.id === "worker").teamKeys, ["design"]);
  const admin = await glaTaskCore.getContext(db, "admin");
  assert.deepEqual(admin.teamPeople.find(person => person.id === "performance-head").categories, ["Performance"]);
  assert.deepEqual(admin.teamPeople.find(person => person.id === "socials-head").categories, ["Socials"]);
  assert.deepEqual(admin.teamPeople.find(person => person.id === "worker").teamKeys, ["design"], "allowlist rows do not classify a team's subgroup");
  assert.deepEqual(admin.teamPeople.find(person => person.id === "social-member").teamKeys, ["socials"], "the Socials subgroup is part of the shared team-key mapping");
  const employee = await glaTaskCore.getContext(db, "worker");
  assert.ok(employee.teamPeople.some(person => person.id === "manager" && person.categories.includes("E-Commerce")), "the employee's authorized manager appears in their head category");
});

test("Team Workload returns its authorised employee roster when no tasks exist", async () => {
  const workers = Array.from({ length: 9 }, (_, index) => user(`worker-${index + 1}`));
  const db = makeSupabase({
    employee_users: [user("manager", "MANAGER", ["Operations"]), ...workers, user("outside")],
    gla_task_manager_memberships: [
      ...workers.map((person, index) => ({ id: `team-member-${index + 1}`, manager_id: "manager", employee_id: person.id, team_key: "design", category: "Operations", is_active: true })),
      { id: "allowlist-only", manager_id: "manager", employee_id: "outside", team_key: "assign_allowlist", category: "Operations", can_assign_tasks: true, is_active: true }
    ],
    gla_tasks: [], gla_task_time_sessions: []
  });
  const rows = await glaTaskCore.workload(db, "manager");
  assert.equal(rows.length, 0);
  assert.deepEqual(rows.employees.map(person => person.id).sort(), workers.map(person => person.id).sort());
  assert.equal(rows.employees.length, 9, "the employee list excludes the manager and the allowlist-only entry");
  assert.deepEqual(rows.categories, ["Operations"]);
});

test("Team Workload category selection narrows the active employee roster", async () => {
  const db = makeSupabase({
    employee_users: [user("manager", "MANAGER", ["Performance", "Socials"]), user("performance-worker"), user("socials-worker"), user("outside")],
    gla_task_manager_memberships: [
      { id: "performance", manager_id: "manager", employee_id: "performance-worker", team_key: "content", category: "Performance", is_active: true },
      { id: "socials", manager_id: "manager", employee_id: "socials-worker", team_key: "socials", category: "Socials", is_active: true },
      { id: "other-category", manager_id: "manager", employee_id: "outside", team_key: "operations", category: "Operations", is_active: true }
    ],
    gla_tasks: [], gla_task_time_sessions: []
  });
  const performance = await glaTaskCore.workload(db, "manager", { category: "Performance" });
  const socials = await glaTaskCore.workload(db, "manager", { category: "Socials" });
  assert.deepEqual(performance.employees.map(person => person.id), ["performance-worker"]);
  assert.deepEqual(socials.employees.map(person => person.id), ["socials-worker"]);
});

test("Team Tasks uses scoped functional memberships separately from assignment allowlists", async () => {
  const link = (employee_id, team_key, manager_id = "ops", category = "Operations") =>
    ({ manager_id, employee_id, team_key, category, is_active: true });
  const db = makeSupabase({
    employee_users: [
      user("admin", "ADMIN"), user("ops", "MANAGER", ["Operations"]), user("other", "MANAGER", ["Performance"]),
      { ...user("editor"), designation: "Video Editor" }, user("designer"), user("worker"),
      { ...user("allow-only"), designation: "Design" }, user("outside"), { ...user("inactive"), is_active: false }
    ],
    gla_task_manager_memberships: [
      { ...link("editor", "assign_allowlist"), can_assign_tasks: true }, link("editor", "design"), link("designer", "design"),
      link("worker", "operations"), { ...link("allow-only", "assign_allowlist"), can_assign_tasks: true }, link("inactive", "design"),
      { ...link("worker", "design"), is_active: false },
      link("editor", "design", "other", "Performance"), link("outside", "content", "other", "Performance"),
      link("designer", "content", "other", "Performance"), link("outside", "tech", "ops", "Technology"),
      link("editor", "assign_allowlist", "admin", null)
    ]
  });
  const groups = context => Object.fromEntries(context.people.filter(person => person.teamKeys.length)
    .map(person => [person.id, person.teamKeys.sort()]));
  const manager = await glaTaskCore.getContext(db, "ops");
  const opsGroups = { designer: ["design"], editor: ["design"], worker: ["operations"] };
  assert.deepEqual(groups(manager), opsGroups);
  assert.deepEqual(manager.recipientCategories.editor, ["Operations"]);
  assert.ok(manager.recipients.some(row => row.id === "allow-only"));
  assert.deepEqual(groups(await glaTaskCore.getContext(db, "worker")), opsGroups);
  assert.deepEqual(groups(await glaTaskCore.getContext(db, "allow-only")), {});
  assert.deepEqual(groups(await glaTaskCore.getContext(db, "admin")), {
    ...opsGroups, designer: ["content", "design"], outside: ["content", "tech"]
  });
});

test("roleless employees are excluded from assignment recipients", async () => {
  const db = makeSupabase({
    employee_users: [user("manager", "MANAGER", ["Performance"]), user("linked-worker", "EMPLOYEE"), user("roleless", null)],
    gla_task_manager_memberships: [
      { id: "linked", manager_id: "manager", employee_id: "linked-worker", category: "Performance", is_active: true },
      { id: "ungranted", manager_id: "manager", employee_id: "roleless", category: "Performance", is_active: true }
    ]
  });
  const context = await glaTaskCore.getContext(db, "manager");
  assert.deepEqual(context.recipients.map(row => row.id).sort(), ["linked-worker", "manager"]);
});

test("assignment recipient choices follow Employee, Manager and Admin scopes", async () => {
  const seed = {
    employee_users: [
      user("employee"), user("peer"), user("manager", "MANAGER", ["Performance"]),
      user("other-manager", "MANAGER", ["Socials"]), user("admin", "ADMIN")
    ],
    gla_task_manager_memberships: [
      { id: "own-performance", manager_id: "manager", employee_id: "employee", category: "Performance", can_assign_tasks: true, is_active: true },
      { id: "peer-performance", manager_id: "manager", employee_id: "peer", category: "Performance", can_assign_tasks: true, is_active: true },
      { id: "own-socials", manager_id: "other-manager", employee_id: "employee", category: "Socials", can_assign_tasks: true, is_active: true }
    ]
  };
  const employeeContext = await glaTaskCore.getContext(makeSupabase(seed), "employee");
  assert.deepEqual(employeeContext.recipients.map(row => row.id), ["employee"]);
  assert.deepEqual(employeeContext.categories.sort(), ["Performance", "Socials"]);

  const managerContext = await glaTaskCore.getContext(makeSupabase(seed), "manager");
  assert.deepEqual(managerContext.recipients.map(row => row.id).sort(), ["employee", "manager", "peer"]);
  assert.deepEqual(managerContext.recipientCategories.employee, ["Performance"]);
  assert.deepEqual(managerContext.recipientCategories.peer, ["Performance"]);

  const adminContext = await glaTaskCore.getContext(makeSupabase(seed), "admin");
  assert.deepEqual(adminContext.recipients.map(row => row.id).sort(), ["admin", "employee", "manager", "other-manager", "peer"]);
});

test("team task summaries are scoped to linked employee/category relationships by role", async () => {
  const memberships = [
    { id: "m1-viewer-performance", manager_id: "m1", employee_id: "viewer", category: "Performance", is_active: true },
    { id: "m1-peer-performance", manager_id: "m1", employee_id: "peer-performance", category: "Performance", is_active: true },
    { id: "m2-viewer-socials", manager_id: "m2", employee_id: "viewer", category: "Socials", is_active: true },
    { id: "m2-peer-socials", manager_id: "m2", employee_id: "peer-socials", category: "Socials", is_active: true },
    { id: "m3-outsider", manager_id: "m3", employee_id: "outsider", category: "Performance", is_active: true }
  ];
  const seed = {
    employee_users: [
      user("viewer"), user("peer-performance"), user("peer-socials"), user("outsider"),
      user("m1", "MANAGER", ["Performance"]), user("m2", "MANAGER", ["Socials"]),
      user("m3", "MANAGER", ["Performance"]), user("admin", "ADMIN")
    ],
    gla_task_manager_memberships: memberships,
    gla_tasks: [
      task("own-performance", "m1", "viewer", { category: "Performance" }),
      task("peer-performance-task", "m1", "peer-performance", { category: "Performance" }),
      task("peer-socials-task", "m2", "peer-socials", { category: "Socials" }),
      task("outsider-task", "m3", "outsider", { category: "Performance" })
    ]
  };
  const employeeRows = await glaTaskCore.teamOverview(makeSupabase(seed), "viewer");
  assert.deepEqual(employeeRows.map(row => row.id).sort(), ["own-performance", "peer-performance-task", "peer-socials-task"]);
  const managerRows = await glaTaskCore.teamOverview(makeSupabase(seed), "m1");
  assert.deepEqual(managerRows.map(row => row.id).sort(), ["own-performance", "peer-performance-task"]);
  const adminRows = await glaTaskCore.teamOverview(makeSupabase(seed), "admin");
  assert.deepEqual(adminRows.map(row => row.id).sort(), ["outsider-task", "own-performance", "peer-performance-task", "peer-socials-task"]);
});

test("Team Tasks combines category, status, giver and worker filters without widening access", async () => {
  const worker1 = "11111111-1111-4111-8111-111111111111";
  const worker2 = "22222222-2222-4222-8222-222222222222";
  const db = makeSupabase({
    employee_users: [user("manager", "MANAGER", ["Performance", "E-Commerce"]), user(worker1), user(worker2)],
    gla_task_manager_memberships: [
      { id: "link-1", manager_id: "manager", employee_id: worker1, category: "Performance", is_active: true },
      { id: "link-2", manager_id: "manager", employee_id: worker2, category: "Performance", is_active: true },
      { id: "link-3", manager_id: "manager", employee_id: worker1, category: "E-Commerce", is_active: true }
    ],
    gla_tasks: [
      task("match", "giver-1", worker1, { category: "Performance", status: "completed" }),
      task("wrong-category", "giver-1", worker1, { category: "E-Commerce", status: "completed" }),
      task("wrong-status", "giver-1", worker1, { category: "Performance", status: "in_progress" }),
      task("wrong-giver", "giver-2", worker1, { category: "Performance", status: "completed" }),
      task("wrong-worker", "giver-1", worker2, { category: "Performance", status: "completed" })
    ]
  });
  const rows = await glaTaskCore.teamOverview(db, "manager", {
    category: "Performance", status: "completed", giver: "giver-1", person: worker1
  });
  assert.deepEqual(rows.map(row => row.id), ["match"]);
});

test("Team Tasks exposes read timings and overlaps Manager membership and giver reads", async () => {
  const workerId = "11111111-1111-4111-8111-111111111111";
  const deadline = "2026-12-08T08:00:00.000Z";
  const db = makeSupabase({
    employee_users: [user("manager", "MANAGER", ["Performance"]), user(workerId)],
    gla_task_manager_memberships: [{ id: "link", manager_id: "manager", employee_id: workerId, category: "Performance", is_active: true }],
    gla_tasks: [task("match", "manager", workerId, { submission_deadline: deadline })],
    gla_task_submissions: [{ id: "proof", task_id: "match", version: 1, submitted_at: "2026-12-08T07:00:00.000Z", deadline_at_submission: deadline }]
  });
  const perf = { route: "team-tasks", started: process.hrtime.bigint() };
  const manager = user("manager", "MANAGER", ["Performance"]);
  const rows = await glaTaskCore.teamOverview(db, "manager", { person: workerId }, manager, perf);
  assert.deepEqual(rows.map(row => row.id), ["match"]);
  assert.equal(rows[0].submission_on_time, true);
  const spans = Object.fromEntries(perf.serviceSpans.map(span => [span.operation, span]));
  for (const name of [
    "team_tasks_user_read", "team_tasks_memberships_read", "team_tasks_giver_rows_read",
    "team_tasks_team_rows_read", "team_tasks_people_read", "team_tasks_submission_read"
  ]) assert.ok(spans[name], `${name} is measured`);
  assert.ok(Math.abs(spans.team_tasks_memberships_read.start_offset_ms - spans.team_tasks_giver_rows_read.start_offset_ms) < 10,
    "the Manager giver-task read starts alongside membership loading");
  assert.ok(spans.team_tasks_team_rows_read.start_offset_ms >= spans.team_tasks_memberships_read.start_offset_ms + spans.team_tasks_memberships_read.elapsed_ms,
    "authorized team task reads wait for membership scope");
  assert.ok(spans.team_tasks_people_read.start_offset_ms >= spans.team_tasks_team_rows_read.start_offset_ms + spans.team_tasks_team_rows_read.elapsed_ms,
    "related display-name reads start after task rows resolve");
  assert.ok(spans.team_tasks_submission_read.start_offset_ms >= spans.team_tasks_team_rows_read.start_offset_ms + spans.team_tasks_team_rows_read.elapsed_ms,
    "first-submission reads start after task rows resolve");
});

test("non-admin Team Tasks reads are constrained to authorized assignments and own-giver tasks", async () => {
  const seed = {
    employee_users: [user("viewer"), user("peer"), user("outsider"), user("manager", "MANAGER", ["Performance"])],
    gla_task_manager_memberships: [
      { id: "viewer-link", manager_id: "manager", employee_id: "viewer", category: "Performance", is_active: true },
      { id: "peer-link", manager_id: "manager", employee_id: "peer", category: "Performance", is_active: true },
      { id: "other-team", manager_id: "other-manager", employee_id: "outsider", category: "Performance", is_active: true }
    ],
    gla_tasks: [task("peer-task", "manager", "peer"), task("unrelated-giver", "outsider", "outsider")]
  };
  const db = makeSupabase(seed);
  await glaTaskCore.teamOverview(db, "viewer");
  const taskQueries = db.queries.filter(query => query.table === "gla_tasks");
  assert.ok(taskQueries.length >= 1);
  assert.ok(taskQueries.every(query => {
    const ownGiverQuery = query.eqFilters.some(([column, value]) => column === "task_giver_id" && value === "viewer");
    const authorizedTeamQuery = query.inFilters.some(([column, values]) => column === "assigned_to" && values.includes("peer")) &&
      query.inFilters.some(([column, values]) => column === "category" && values.includes("Performance"));
    return ownGiverQuery || authorizedTeamQuery;
  }));
  assert.deepEqual((await glaTaskCore.teamOverview(makeSupabase(seed), "viewer")).map(row => row.id), ["peer-task"]);
});

test("my tasks are scoped to the current assignee and include the persisted timer state", async () => {
  const db = makeSupabase({
    employee_users: [user("worker"), user("giver", "MANAGER", ["Performance"])],
    gla_tasks: [task("mine", "giver", "worker", { status: "in_progress" }), task("paused", "giver", "worker", { status: "in_progress" }), task("someone-elses", "giver", "other")],
    gla_task_time_sessions: [{ task_id: "mine", worker_id: "worker", started_at: "2026-12-20T18:29:00.000Z", ended_at: null }]
  });
  const rows = await glaTaskCore.myTasks(db, "worker");
  assert.deepEqual(rows.map(row => row.id).sort(), ["mine", "paused"]);
  assert.equal(rows.find(row => row.id === "mine").status, "in_progress");
  assert.equal(rows.find(row => row.id === "mine").timer_running, true);
  assert.equal(rows.find(row => row.id === "paused").status, "in_progress");
  assert.equal(rows.find(row => row.id === "paused").timer_running, false);
});

test("My Tasks returns only the latest request-changes feedback for tasks needing rework", async () => {
  const db = makeSupabase({
    employee_users: [user("worker"), user("giver", "MANAGER", ["Performance"])],
    gla_tasks: [
      task("needs-rework", "giver", "worker", { status: "needs_changes" }),
      task("no-feedback", "giver", "worker", { status: "needs_changes" }),
      task("active", "giver", "worker", { status: "in_progress" })
    ],
    gla_task_submissions: [
      { id: "old-review", task_id: "needs-rework", version: 1, decision: "changes_requested", feedback: "Old instructions" },
      { id: "latest-review", task_id: "needs-rework", version: 2, decision: "changes_requested", feedback: "Add the missing product labels" },
      { id: "pending-review", task_id: "no-feedback", version: 1, decision: null, feedback: null },
      { id: "not-current", task_id: "active", version: 1, decision: "changes_requested", feedback: "Do not show while task is active" }
    ]
  });
  const rows = await glaTaskCore.myTasks(db, "worker");
  assert.equal(rows.find(row => row.id === "needs-rework").rework_feedback, "Add the missing product labels");
  assert.equal(rows.find(row => row.id === "no-feedback").rework_feedback, null);
  assert.equal(rows.find(row => row.id === "active").rework_feedback, null);
});

test("after reassignment the old worker loses My Tasks access and the new worker sees an untimed Not Started task", async () => {
  const db = makeSupabase({
    employee_users: [user("giver", "MANAGER", ["Performance"]), user("former-worker"), user("new-worker")],
    gla_tasks: [task("reassigned", "giver", "new-worker", { status: "not_started" })],
    gla_task_time_sessions: [{ task_id: "reassigned", worker_id: "former-worker", started_at: "2026-12-20T09:00:00Z", ended_at: "2026-12-20T09:30:00Z" }]
  });
  assert.deepEqual(await glaTaskCore.myTasks(db, "former-worker"), []);
  const [newWorkerTask] = await glaTaskCore.myTasks(db, "new-worker");
  assert.equal(newWorkerTask.id, "reassigned");
  assert.equal(newWorkerTask.status, "not_started");
  assert.equal(newWorkerTask.timer_running, false);
});

test("GlaTask timers do not pause, and submission closes the running session", () => {
  const html = fs.readFileSync(path.join(__dirname, "../../frontend/glatask.html"), "utf8");
  const sql = fs.readFileSync(path.join(__dirname, "../sql/gla_task_write_rpc.sql"), "utf8");
  assert.doesNotMatch(html, /addEventListener\(["'](?:beforeunload|pagehide|visibilitychange|offline)/i);
  assert.doesNotMatch(html, /addEventListener\(["']online/i, "reconnection does not automatically fetch other users' updates");
  assert.doesNotMatch(html, /socket\.io|new WebSocket\s*\(/i, "GlaTask does not subscribe to realtime updates");
  assert.match(sql, /if p_action in \('pause','resume','stop_for_submission'\) then[\s\S]*?Pausing and resuming work are disabled/i);
  assert.doesNotMatch(sql, /elsif p_action='pause' then/i);
  assert.match(sql, /elsif p_action='submit' then[\s\S]*?update public\.gla_task_time_sessions set ended_at=v_now/i);
});

test("My Tasks shows overdue first, then orders each IST due date by estimate rather than deadline time", async () => {
  const istDeadline = (daysFromToday, hour) => {
    const shifted = new Date(Date.now() + 330 * 60 * 1000);
    shifted.setUTCDate(shifted.getUTCDate() + daysFromToday);
    const day = shifted.toISOString().slice(0, 10);
    return new Date(`${day}T${String(hour).padStart(2, "0")}:00:00+05:30`).toISOString();
  };
  const db = makeSupabase({
    employee_users: [user("worker")],
    gla_tasks: [
      task("same-day-low", "giver", "worker", { submission_deadline: istDeadline(1, 9), time_needed_minutes: 10 }),
      task("next-day", "giver", "worker", { submission_deadline: istDeadline(2, 9), time_needed_minutes: 20 }),
      task("overdue", "giver", "worker", { submission_deadline: istDeadline(-1, 18), time_needed_minutes: 5 }),
      task("same-day-high", "giver", "worker", { submission_deadline: istDeadline(1, 19), time_needed_minutes: 120 })
    ]
  });
  const rows = await glaTaskCore.myTasks(db, "worker");
  assert.deepEqual(rows.map(row => row.id), ["overdue", "same-day-high", "same-day-low", "next-day"]);
});

test("Assigned by Me includes the signed-in Manager/Admin's self and teammate assignments and sorts overdue first", async () => {
  const db = makeSupabase({
    employee_users: [user("manager", "MANAGER", ["Performance"]), user("worker"), user("worker2")],
    gla_tasks: [
      task("self", "manager", "manager", { submission_deadline: "2026-12-10T08:00:00Z" }),
      task("future", "manager", "worker2", { submission_deadline: "2026-12-20T08:00:00Z" }),
      task("late", "manager", "worker", { submission_deadline: "2026-12-01T08:00:00Z" }),
      task("other-giver", "someone", "worker", { submission_deadline: "2026-12-02T08:00:00Z" })
    ]
  });
  const rows = await glaTaskCore.assignedByMe(db, "manager");
  assert.deepEqual(rows.map(row => row.id), ["late", "self", "future"]);
  const employee = makeSupabase({ employee_users: [user("employee")] });
  assert.deepEqual(await glaTaskCore.assignedByMe(employee, "employee"), []);
});

test("Assigned by Me opt-in diagnostics expose each data-read phase without changing results", async () => {
  const db = makeSupabase({
    employee_users: [user("manager", "MANAGER", ["Performance"]), user("worker")],
    gla_tasks: [task("assigned", "manager", "worker")]
  });
  const perf = { route: "assigned-by-me", started: process.hrtime.bigint() };
  const rows = await glaTaskCore.assignedByMe(db, "manager", user("manager", "MANAGER", ["Performance"]), perf);
  assert.deepEqual(rows.map(row => row.id), ["assigned"]);
  assert.deepEqual(perf.serviceSpans.map(span => span.operation).sort(), [
    "assigned_by_me_people_read", "assigned_by_me_sessions_read", "assigned_by_me_submission_read", "assigned_by_me_tasks_read"
  ]);
  assert.ok(perf.serviceSpans.every(span => span.elapsed_ms >= 0 && span.attempts === 1 && span.outcome === "success"));
});

test("initial context and My Tasks opt-in diagnostics expose their parallel and sequential reads", async () => {
  const db = makeSupabase({
    employee_users: [user("manager", "MANAGER", ["Performance"]), user("worker")],
    gla_task_manager_memberships: [{ id: "link", manager_id: "manager", employee_id: "worker", category: "Performance", is_active: true }],
    gla_tasks: [task("mine", "manager", "manager")]
  });
  const contextPerf = { route: "context", started: process.hrtime.bigint() };
  const context = await glaTaskCore.getContext(db, "manager", user("manager", "MANAGER", ["Performance"]), contextPerf);
  assert.equal(context.user.id, "manager");
  assert.deepEqual(contextPerf.serviceSpans.map(span => span.operation).sort(), [
    "context_active_memberships_read", "context_people_read"
  ]);
  const tasksPerf = { route: "my-tasks", started: process.hrtime.bigint() };
  const tasks = await glaTaskCore.myTasks(db, "manager", {}, tasksPerf);
  assert.deepEqual(tasks.map(row => row.id), ["mine"]);
  assert.deepEqual(tasksPerf.serviceSpans.map(span => span.operation).sort(), [
    "my_tasks_people_read", "my_tasks_review_feedback_read", "my_tasks_rows_read", "my_tasks_running_session_read", "my_tasks_submission_read"
  ]);
  assert.ok([...contextPerf.serviceSpans, ...tasksPerf.serviceSpans].every(span => span.elapsed_ms >= 0 && span.outcome === "success"));
});

test("giver retains reassigned task and prior effort in Assigned by Me", async () => {
  const db = makeSupabase({
    employee_users: [user("manager", "MANAGER", ["Performance"]), user("former-worker"), user("new-worker")],
    gla_tasks: [task("reassigned", "manager", "new-worker", { status: "not_started" })],
    gla_task_time_sessions: [{ task_id: "reassigned", worker_id: "former-worker", started_at: "2026-12-20T09:00:00Z", ended_at: "2026-12-20T09:30:00Z" }],
    gla_task_submissions: [{ id: "prior-proof", task_id: "reassigned", version: 1, decision: "superseded" }],
    gla_task_events: [{ id: "prior-comment", task_id: "reassigned", actor_id: "former-worker", event_type: "comment", details: { comment: "First worker update" }, created_at: "2026-12-20T08:45:00Z" }]
  });
  const [row] = await glaTaskCore.assignedByMe(db, "manager");
  assert.equal(row.id, "reassigned");
  assert.equal(row.assigned_to_name, "NEW-WORKER");
  assert.equal(row.actual_seconds, 1800);
  const detail = await glaTaskCore.taskDetail(db, "manager", "reassigned");
  assert.equal(detail.submissions[0].id, "prior-proof");
  assert.equal(detail.events[0].details.comment, "First worker update");
});

test("To Approve includes the task giver's reviews and Anshul reviews for every Admin", async () => {
  const db = makeSupabase({
    employee_users: [user("reviewer", "MANAGER", ["Performance"]), user("other-reviewer", "MANAGER", ["Performance"]), user("admin", "ADMIN"), user("admin-two", "ADMIN"), user("7c78167a-0f1d-493a-abdc-d103eacfbb2d", "ADMIN"), user("worker"), user("other-worker")],
    gla_tasks: [
      task("my-review", "giver", "worker", { status: "waiting_approval", approver_id: "reviewer" }),
      task("already-reviewed", "giver", "worker", { status: "completed", approver_id: "reviewer" }),
      task("other-review", "giver", "other-worker", { status: "waiting_approval", approver_id: "other-reviewer" }),
      task("delegated-review", "admin", "other-worker", { status: "waiting_approval", approver_id: "other-reviewer" }),
      task("anshul-review", "7c78167a-0f1d-493a-abdc-d103eacfbb2d", "other-worker", { status: "waiting_approval", approver_id: "7c78167a-0f1d-493a-abdc-d103eacfbb2d" })
    ],
    gla_task_submissions: [
      { id: "my-submission", task_id: "my-review", version: 1, decision: null },
      { id: "other-submission", task_id: "other-review", version: 1, decision: null },
      { id: "delegated-submission", task_id: "delegated-review", version: 1, decision: null }
      ,{ id: "anshul-submission", task_id: "anshul-review", version: 1, decision: null }
    ]
  });
  const reviewerRows = await glaTaskCore.approvals(db, "reviewer");
  assert.deepEqual(reviewerRows.map(row => row.id), ["my-review"]);
  assert.equal(reviewerRows[0].latest_submission.id, "my-submission");
  assert.equal(reviewerRows.some(row => row.id === "already-reviewed"), false, "decided submissions leave To Approve");
  assert.deepEqual((await glaTaskCore.approvals(db, "admin")).map(row => row.id), ["anshul-review"]);
  assert.deepEqual((await glaTaskCore.approvals(db, "admin-two")).map(row => row.id), ["anshul-review"]);
  const newReviewerRows = await glaTaskCore.approvals(db, "other-reviewer");
  assert.deepEqual(newReviewerRows.map(row => row.id).sort(), ["delegated-review", "other-review"]);
  assert.equal(newReviewerRows.find(row => row.id === "delegated-review").latest_submission.id, "delegated-submission");
});

test("opening the submission dialog stops the running timer", () => {
  const html = fs.readFileSync(path.join(__dirname, "../../frontend/glatask.html"), "utf8");
  const start = html.indexOf("async function openSubmissionDialog(taskId,");
  const end = html.indexOf("document.querySelectorAll(\"[data-my-filter]\")", start);
  const source = html.slice(start, end);
  assert.ok(start >= 0 && end > start);
  assert.doesNotMatch(source, /performAction\(["'](?:pause|resume)["']/);
  assert.match(source, /performAction\(["']stop_for_submission["']/);
  assert.doesNotMatch(html, /id="executionDialogDescription"|Your timer keeps running while you prepare your submission/);
  assert.match(html, /class="proof-section-heading"/);
  assert.match(html, /class="proof-field__meta"/);
  assert.doesNotMatch(html, /data-action="pause"|data-action="resume"|data-detail-action="pause"|data-detail-action="resume"/);
  assert.match(html, /data-my-filter="overdue"/);
  assert.match(html, /data-my-filter="needs_changes"/);
  assert.match(html, /data-section="assigned-by-me"/);
  assert.match(html, /id="workloadPageLabel"/);
  assert.match(html, /workloadEmployeeFilter/);
  assert.match(html, /<option value="this_week" selected>This week<\/option>/);
  assert.match(html, /response\.summary/);
  assert.match(html, /filters\.dateFrom = bounds\.from/);
});

test("task list views hide all work on Sunday using the IST calendar", () => {
  const html = fs.readFileSync(path.join(__dirname, "../../frontend/glatask.html"), "utf8");
  assert.match(html, /timeZone: "Asia\/Kolkata", weekday: "short"/);
  assert.match(html, /No work is shown on Sundays\./);
  for (const view of ["renderMyTasks", "renderAssignedByMe", "renderTeamTasks", "renderWorkload", "renderApprovals"]) {
    const start = html.indexOf(`function ${view}()`);
    const next = html.indexOf("\n      function ", start + 1);
    assert.ok(start >= 0, `${view} exists`);
    assert.match(html.slice(start, next < 0 ? undefined : next), /isSundayInIST\(\)/, `${view} hides Sunday work`);
  }
  assert.match(html, /if \(isSundayInIST\(\) && key !== "completed-tasks"\) \{\s*renderMyTasks\(\); renderAssignedByMe\(\); renderTeamTasks\(\); renderWorkload\(\); renderApprovals\(\);/);
  assert.match(html, /key === "to-approve" && !isSundayInIST\(\)/);
});

test("manager workload includes linked employees' tasks regardless of task giver", async () => {
  const db = makeSupabase({
    employee_users: [user("manager", "MANAGER", ["Performance"]), user("employee"), user("other-manager", "MANAGER", ["Socials"])],
    gla_task_manager_memberships: [{ id: "link", manager_id: "manager", employee_id: "employee", category: "Performance", is_active: true }],
    gla_tasks: [task("cross-manager-task", "other-manager", "employee"), task("manager-self-task", "manager", "manager")],
    gla_task_time_sessions: []
  });
  const perf = { route: "workload", started: process.hrtime.bigint() };
  const rows = await glaTaskCore.workload(db, "manager", {}, null, perf);
  assert.deepEqual(rows.map(row => row.id).sort(), ["cross-manager-task", "manager-self-task"]);
  assert.equal(rows.find(row => row.id === "cross-manager-task").assigned_to_name, "EMPLOYEE");
  const spans = Object.fromEntries(perf.serviceSpans.map(span => [span.operation, span]));
  assert.ok(Math.abs(spans.workload_memberships_read.start_offset_ms - spans.workload_giver_tasks_read.start_offset_ms) < 10);
  assert.ok(spans.workload_assignee_tasks_read.start_offset_ms >= Math.max(
    spans.workload_memberships_read.start_offset_ms + spans.workload_memberships_read.elapsed_ms,
    spans.workload_giver_tasks_read.start_offset_ms + spans.workload_giver_tasks_read.elapsed_ms
  ));
});

test("workload reads every authorised task beyond Supabase's default row limit", async () => {
  const tasks = Array.from({ length: 1101 }, (_, index) => task(`task-${String(index).padStart(4, "0")}`, "admin", "worker"));
  const sessions = tasks.map((row, index) => ({
    id: `session-${String(index).padStart(4, "0")}`, task_id: row.id, worker_id: "worker",
    started_at: "2026-12-07T08:00:00.000Z", ended_at: "2026-12-07T08:00:10.000Z"
  }));
  const db = makeSupabase({
    employee_users: [user("admin", "ADMIN"), user("worker")],
    gla_tasks: tasks,
    gla_task_manager_memberships: [],
    gla_task_time_sessions: sessions
  });
  const rows = await glaTaskCore.workload(db, "admin");
  assert.equal(rows.length, 1101);
  assert.equal(new Set(rows.map(row => row.id)).size, 1101);
  assert.equal(rows.reduce((sum, row) => sum + row.actual_seconds, 0), 11010);
  assert.equal(rows[0].timer_visible, true);
  assert.deepEqual(rows[0].effort_by_worker.map(worker => [worker.worker_id, worker.actual_seconds]), [["worker", 10]]);
});

test("employee workload includes only linked-team summaries and hides their timer details", async () => {
  const db = makeSupabase({
    employee_users: [user("employee"), user("peer"), user("outsider")],
    gla_task_manager_memberships: [
      { id: "own-link", manager_id: "manager", employee_id: "employee", category: "Performance", is_active: true },
      { id: "peer-link", manager_id: "manager", employee_id: "peer", category: "Performance", is_active: true },
      { id: "outsider-link", manager_id: "manager", employee_id: "outsider", category: "Socials", is_active: true }
    ],
    gla_tasks: [
      task("own", "manager", "employee", { status: "completed", original_time_needed_minutes: 30 }),
      task("peer-task", "manager", "peer", { status: "completed", original_time_needed_minutes: 30 }),
      task("outsider-task", "manager", "outsider", { category: "Socials", status: "completed", original_time_needed_minutes: 30 })
    ],
    gla_task_time_sessions: [
      { task_id: "own", worker_id: "employee", started_at: "2026-12-07T07:00:00Z", ended_at: "2026-12-07T07:30:00Z" },
      { task_id: "peer-task", worker_id: "peer", started_at: "2026-12-07T07:00:00Z", ended_at: "2026-12-07T07:30:00Z" }
    ]
  });
  const rows = await glaTaskCore.workload(db, "employee");
  assert.deepEqual(rows.map(row => row.id).sort(), ["own", "peer-task"]);
  const peer = rows.find(row => row.id === "peer-task");
  assert.equal(peer.efficiency_percent, 100);
  assert.equal(peer.actual_seconds, null);
  assert.deepEqual(peer.effort_by_worker, []);
  assert.equal(Object.hasOwn(peer, "task_link"), false);
  assert.equal(Object.hasOwn(peer, "proof_text"), false);
  assert.equal(Object.hasOwn(peer, "feedback"), false);
});

test("manager workload excludes active links outside their GlaTask categories", async () => {
  const db = makeSupabase({
    employee_users: [user("manager", "MANAGER", ["Performance"]), user("performance-worker"), user("social-worker")],
    gla_task_manager_memberships: [
      { id: "performance-link", manager_id: "manager", employee_id: "performance-worker", category: "Performance", is_active: true },
      { id: "social-link", manager_id: "manager", employee_id: "social-worker", category: "Socials", is_active: true }
    ],
    gla_tasks: [
      task("performance-task", "other", "performance-worker"),
      task("social-task", "other", "social-worker", { category: "Socials" })
    ],
    gla_task_time_sessions: []
  });
  const rows = await glaTaskCore.workload(db, "manager");
  assert.deepEqual(rows.map(row => row.id), ["performance-task"]);
});

test("Admin workload excludes inactive, roleless, and zero-task people from active worker rows", async () => {
  const inactive = { ...user("inactive-worker"), is_active: false };
  const roleless = { ...user("roleless-worker"), gla_task_role: null };
  const db = makeSupabase({
    employee_users: [user("admin", "ADMIN"), user("active-worker"), inactive, roleless, user("no-task-worker")],
    gla_tasks: [
      task("active-task", "admin", "active-worker"),
      task("inactive-task", "admin", "inactive-worker"),
      task("roleless-task", "admin", "roleless-worker")
    ],
    gla_task_manager_memberships: [],
    gla_task_time_sessions: []
  });
  const rows = await glaTaskCore.workload(db, "admin");
  assert.deepEqual(rows.map(row => row.id), ["active-task"]);
  assert.equal(rows.some(row => row.assigned_to_name === "NO-TASK-WORKER"), false);
});

test("waiting approval tasks past deadline are not marked overdue", async () => {
  const db = makeSupabase({
    employee_users: [user("admin", "ADMIN"), user("employee")],
    gla_tasks: [task("waiting-late", "admin", "employee", { status: "waiting_approval", submission_deadline: new Date(Date.now() - 60_000).toISOString() })],
    gla_task_manager_memberships: [],
    gla_task_time_sessions: []
  });
  const [row] = await glaTaskCore.workload(db, "admin");
  assert.equal(row.status, "waiting_approval");
  assert.equal(row.overdue, false);
});

test("Team Workload keeps open tasks first and sorts by creation time newest first within each group", async () => {
  const db = makeSupabase({
    employee_users: [user("admin", "ADMIN"), user("employee")],
    gla_task_manager_memberships: [],
    gla_tasks: [
      task("open-old", "admin", "employee", { created_at: "2026-12-20T08:00:00Z", status: "not_started" }),
      task("closed-old", "admin", "employee", { created_at: "2026-12-20T08:00:00Z", status: "completed" }),
      task("open-new", "admin", "employee", { created_at: "2026-12-26T08:00:00Z", status: "in_progress" }),
      task("closed-new", "admin", "employee", { created_at: "2026-12-26T08:00:00Z", status: "cancelled" }),
      task("open-middle", "admin", "employee", { created_at: "2026-12-23T08:00:00Z", status: "waiting_approval" }),
      task("open-tie-a", "admin", "employee", { created_at: "2026-12-24T08:00:00Z", status: "needs_changes" }),
      task("open-tie-z", "admin", "employee", { created_at: "2026-12-24T08:00:00Z", status: "not_started" })
    ],
    gla_task_time_sessions: []
  });
  const rows = await glaTaskCore.workload(db, "admin");
  assert.deepEqual(rows.map(row => row.id), [
    "open-new", "open-tie-z", "open-tie-a", "open-middle", "open-old", "closed-new", "closed-old"
  ]);
});

test("workload date ranges clip session effort to inclusive IST calendar dates", async () => {
  const db = makeSupabase({
    employee_users: [user("manager", "MANAGER", ["Performance"]), user("employee"), user("admin", "ADMIN")],
    gla_task_manager_memberships: [{ id: "link", manager_id: "manager", employee_id: "employee", category: "Performance", is_active: true }],
    gla_tasks: [task("cross-midnight", "manager", "employee", {
      status: "completed", created_at: "2026-11-01T00:00:00.000Z", submission_deadline: "2026-12-02T08:00:00.000Z", completed_at: "2026-12-10T00:00:00.000Z"
    })],
    gla_task_time_sessions: [
      { task_id: "cross-midnight", worker_id: "employee", started_at: "2026-12-07T18:00:00.000Z", ended_at: "2026-12-07T19:00:00.000Z" },
      { task_id: "cross-midnight", worker_id: "employee", started_at: "2026-12-08T18:00:00.000Z", ended_at: "2026-12-08T19:00:00.000Z" }
    ]
  });
  const rows = await glaTaskCore.workload(db, "manager", { dateFrom: "2026-12-08", dateTo: "2026-12-08" });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].actual_seconds, 3600);
  await assert.rejects(() => glaTaskCore.workload(db, "manager", { dateFrom: "2026-13-40", dateTo: "2026-13-40" }), error => error.status === 400);
});

test("workload date ranges carry unfinished tasks forward without adding old completed tasks", async () => {
  const db = makeSupabase({
    employee_users: [user("manager", "MANAGER", ["Performance"]), user("employee")],
    gla_task_manager_memberships: [{ id: "link", manager_id: "manager", employee_id: "employee", category: "Performance", is_active: true }],
    gla_tasks: [
      task("overdue-open", "manager", "employee", { created_at: "2026-10-01T00:00:00Z", submission_deadline: "2026-10-02T00:00:00Z" }),
      task("old-completed", "manager", "employee", { status: "completed", created_at: "2026-10-01T00:00:00Z", submission_deadline: "2026-10-02T00:00:00Z" })
    ],
    gla_task_time_sessions: []
  });
  const rows = await glaTaskCore.workload(db, "manager", { dateFrom: "2026-12-01", dateTo: "2026-12-07" });
  assert.deepEqual(rows.map(row => row.id), ["overdue-open"]);
  assert.equal(rows[0].actual_seconds, 0);
  assert.equal(rows[0].overdue, true);
});

test("recorded effort includes completed, cancelled and running sessions by IST overlap", async () => {
  const employee1 = "10000000-0000-4000-8000-000000000021", employee2 = "10000000-0000-4000-8000-000000000022";
  const db = makeSupabase({
    employee_users: [user("admin", "ADMIN"), user(employee1), user(employee2), user("manager", "MANAGER", ["Performance"])],
    gla_task_manager_memberships: [],
    gla_tasks: [
      task("completed-work", "manager", employee1, { status: "completed", created_at: "2026-11-01T00:00:00Z", submission_deadline: "2026-11-15T00:00:00Z", completed_at: "2026-12-15T00:00:00Z" }),
      task("cancelled-work", "manager", employee1, { status: "cancelled", created_at: "2026-11-01T00:00:00Z", submission_deadline: "2026-11-15T00:00:00Z" }),
      task("active-work", "manager", employee1, { status: "in_progress", created_at: "2026-11-01T00:00:00Z", submission_deadline: "2026-11-15T00:00:00Z" }),
      task("reassigned-work", "manager", employee2, { status: "in_progress", created_at: "2026-11-01T00:00:00Z", submission_deadline: "2026-11-15T00:00:00Z" })
    ],
    gla_task_time_sessions: [
      { task_id: "completed-work", worker_id: employee1, started_at: "2026-12-02T08:00:00Z", ended_at: "2026-12-02T09:00:00Z" },
      { task_id: "cancelled-work", worker_id: employee1, started_at: "2026-12-03T08:00:00Z", ended_at: "2026-12-03T08:30:00Z" },
      { task_id: "active-work", worker_id: employee1, started_at: "2026-12-04T08:00:00Z", ended_at: "2026-12-04T08:45:00Z" },
      { task_id: "active-work", worker_id: employee1, started_at: "2026-12-07T18:15:00Z", ended_at: null },
      { task_id: "reassigned-work", worker_id: employee1, started_at: "2026-12-05T08:00:00Z", ended_at: "2026-12-05T08:20:00Z" },
      { task_id: "reassigned-work", worker_id: employee2, started_at: "2026-12-06T08:00:00Z", ended_at: "2026-12-06T08:30:00Z" }
    ]
  });
  const rows = await glaTaskCore.workload(db, "admin", { dateFrom: "2026-12-01", dateTo: "2026-12-07" });
  const workerSeconds = {};
  for (const row of rows) for (const worker of row.effort_by_worker) workerSeconds[worker.worker_id] = (workerSeconds[worker.worker_id] || 0) + worker.actual_seconds;
  assert.equal(workerSeconds[employee1], 170 * 60);
  assert.equal(workerSeconds[employee2], 30 * 60);
  assert.equal(Object.values(workerSeconds).reduce((sum, seconds) => sum + seconds, 0), 200 * 60);
  assert.equal(rows.find(row => row.id === "cancelled-work").efficiency_percent, undefined);
  assert.equal(rows.find(row => row.id === "cancelled-work").overdue, false);
});

test("completed task efficiency uses the original estimate and recorded sessions", async () => {
  const employee1 = "10000000-0000-4000-8000-000000000011", employee2 = "10000000-0000-4000-8000-000000000012";
  const db = makeSupabase({
    employee_users: [user("manager", "MANAGER", ["Performance"]), user(employee1), user(employee2)],
    gla_task_manager_memberships: [
      { id: "link", manager_id: "manager", employee_id: employee1, category: "Performance", is_active: true },
      { id: "link2", manager_id: "manager", employee_id: employee2, category: "Performance", is_active: true }
    ],
    gla_tasks: [task("approved", "manager", employee2, { status: "completed", original_time_needed_minutes: 60, time_needed_minutes: 90 })],
    gla_task_time_sessions: [
      { task_id: "approved", worker_id: employee1, started_at: "2026-12-07T07:00:00Z", ended_at: "2026-12-07T07:30:00Z" },
      { task_id: "approved", worker_id: employee1, started_at: "2026-12-07T08:00:00Z", ended_at: "2026-12-07T08:15:00Z" },
      { task_id: "approved", worker_id: employee2, started_at: "2026-12-07T09:00:00Z", ended_at: "2026-12-07T09:30:00Z" }
    ]
  });
  const [row] = await glaTaskCore.workload(db, "manager");
  assert.equal(row.time_needed_minutes, 90);
  assert.equal(row.actual_seconds, 4500);
  assert.equal(row.efficiency_percent, 80);
  const effort = Object.fromEntries(row.effort_by_worker.map(worker => [worker.worker_id, worker.actual_seconds]));
  assert.deepEqual(effort, { [employee1]: 2700, [employee2]: 1800 });
  assert.equal(effort[employee1] / row.actual_seconds, 0.6);
  assert.equal(effort[employee2] / row.actual_seconds, 0.4);
  assert.equal(row.effort_by_worker.every(worker => !Object.hasOwn(worker, "efficiency_percent")), true);
  const [employee1Only] = await glaTaskCore.workload(db, "manager", { employee: employee1 });
  assert.equal(employee1Only.id, "approved");
  assert.equal(employee1Only.actual_seconds, 2700);
  assert.deepEqual(employee1Only.effort_by_worker.map(worker => worker.worker_id), [employee1]);
  assert.equal(employee1Only.efficiency_percent, 80);
  const [employee2Only] = await glaTaskCore.workload(db, "manager", { employee: employee2 });
  assert.equal(employee2Only.actual_seconds, 1800);
  assert.deepEqual(employee2Only.effort_by_worker.map(worker => worker.worker_id), [employee2]);
});

test("selected employee productivity is weighted across completed delegated tasks and excludes self-assignment", async () => {
  const employee = "10000000-0000-4000-8000-000000000021";
  const db = makeSupabase({
    employee_users: [user("manager", "MANAGER", ["Performance"]), user(employee)],
    gla_task_manager_memberships: [{ id: "link", manager_id: "manager", employee_id: employee, category: "Performance", is_active: true }],
    gla_tasks: [
      task("delegated-60-estimate", "manager", employee, { status: "completed", original_time_needed_minutes: 60 }),
      task("delegated-30-estimate", "manager", employee, { status: "completed", original_time_needed_minutes: 30 }),
      task("self-assigned", employee, employee, { status: "completed", original_time_needed_minutes: 120 }),
      task("still-active", "manager", employee, { status: "in_progress", original_time_needed_minutes: 90 })
    ],
    gla_task_time_sessions: [
      { task_id: "delegated-60-estimate", worker_id: employee, started_at: "2026-12-07T07:00:00Z", ended_at: "2026-12-07T07:30:00Z" },
      { task_id: "delegated-30-estimate", worker_id: employee, started_at: "2026-12-07T08:00:00Z", ended_at: "2026-12-07T08:30:00Z" },
      { task_id: "self-assigned", worker_id: employee, started_at: "2026-12-07T09:00:00Z", ended_at: "2026-12-07T09:01:00Z" }
    ]
  });
  const rows = await glaTaskCore.workload(db, "manager", { employee });
  assert.equal(rows.overall_productivity_percent, 150, "90 estimated minutes / 60 recorded minutes");
  assert.equal(rows.find(row => row.id === "self-assigned").efficiency_percent, 12000, "self-assignment remains visible at the per-task level");
  const allEmployees = await glaTaskCore.workload(db, "manager");
  assert.equal(Object.hasOwn(allEmployees, "overall_productivity_percent"), false, "no aggregate is returned without a selected employee");
});

test("Team Workload giver options ignore the selected giver but respect employee, category, status and date filters", async () => {
  const employee = "10000000-0000-4000-8000-000000000031";
  const otherEmployee = "10000000-0000-4000-8000-000000000032";
  const giverA = "10000000-0000-4000-8000-000000000021";
  const giverB = "10000000-0000-4000-8000-000000000022";
  const giverC = "10000000-0000-4000-8000-000000000023";
  const db = makeSupabase({
    employee_users: [user("admin", "ADMIN"), user(employee), user(otherEmployee), user(giverA), user(giverB), user(giverC)],
    gla_tasks: [
      task("giver-a-performance", giverA, employee, { status: "in_progress" }),
      task("giver-b-performance", giverB, otherEmployee, { status: "in_progress" }),
      task("giver-c-socials", giverC, employee, { category: "Socials", status: "in_progress" }),
      task("giver-b-completed", giverB, employee, { status: "completed" })
    ],
    gla_task_time_sessions: [
      { task_id: "giver-b-performance", worker_id: employee, started_at: "2026-12-07T07:00:00Z", ended_at: "2026-12-07T07:10:00Z" }
    ]
  });
  const rows = await glaTaskCore.workload(db, "admin", {
    employee, category: "Performance", status: "in_progress", giver: giverA,
    dateFrom: "2026-12-07", dateTo: "2026-12-07"
  });
  assert.deepEqual(rows.map(row => row.id), ["giver-a-performance"], "the chosen giver still controls returned task rows");
  assert.deepEqual(rows.givers.map(row => row.id), [giverA, giverB], "other-filter-matching giver options remain available");
});

test("submission punctuality is inclusive at the IST deadline and independent of approval time", async () => {
  const deadline = "2026-12-21T11:30:00.000Z"; // 5:00 PM IST
  const db = makeSupabase({
    employee_users: [user("admin", "ADMIN"), user("worker")],
    gla_tasks: [
      task("exactly-on-time", "giver", "worker", { status: "completed", submission_deadline: deadline, original_deadline_at: deadline }),
      task("one-minute-late", "giver", "worker", { status: "completed", submission_deadline: deadline, original_deadline_at: deadline }),
      task("approved-next-day", "giver", "worker", { status: "completed", submission_deadline: deadline, original_deadline_at: deadline, completed_at: "2026-12-22T08:00:00.000Z" })
    ],
    gla_task_submissions: [
      { id: "sub-exact", task_id: "exactly-on-time", version: 1, submitted_at: deadline, deadline_at_submission: deadline },
      { id: "sub-late", task_id: "one-minute-late", version: 1, submitted_at: "2026-12-21T11:31:00.000Z", deadline_at_submission: deadline },
      { id: "sub-approved", task_id: "approved-next-day", version: 1, submitted_at: "2026-12-21T11:29:00.000Z", deadline_at_submission: deadline, reviewed_at: "2026-12-22T08:00:00.000Z" }
    ]
  });
  const rows = await glaTaskCore.teamOverview(db, "admin");
  const byId = Object.fromEntries(rows.map(row => [row.id, row]));
  assert.equal(byId["exactly-on-time"].submission_on_time, true);
  assert.equal(byId["one-minute-late"].submission_on_time, false);
  assert.equal(byId["approved-next-day"].submission_on_time, true);
});

test("efficiency is only returned for completed tasks with a positive estimate and recorded actual time", async () => {
  const db = makeSupabase({
    employee_users: [user("manager", "MANAGER", ["Performance"]), user("employee"), user("admin", "ADMIN")],
    gla_task_manager_memberships: [{ id: "link", manager_id: "manager", employee_id: "employee", category: "Performance", is_active: true }],
    gla_tasks: [
      task("active", "manager", "employee", { status: "in_progress", original_time_needed_minutes: 30 }),
      task("no-time", "manager", "employee", { status: "completed", original_time_needed_minutes: 30 }),
      task("no-original-estimate", "manager", "employee", { status: "completed", original_time_needed_minutes: null }),
      task("cancelled", "manager", "employee", { status: "cancelled", original_time_needed_minutes: 30 })
    ],
    gla_task_time_sessions: []
  });
  const rows = await glaTaskCore.workload(db, "manager");
  assert.equal(Object.hasOwn(rows.find(row => row.id === "active"), "efficiency_percent"), false);
  assert.equal(rows.find(row => row.id === "no-time").efficiency_percent, null);
  assert.equal(rows.find(row => row.id === "no-original-estimate").efficiency_percent, null);
  assert.equal(Object.hasOwn(rows.find(row => row.id === "cancelled"), "efficiency_percent"), false);
  const adminRows = await glaTaskCore.workload(db, "admin");
  assert.equal(adminRows.find(row => row.id === "no-time").efficiency_review_required, true);
  assert.equal(Object.hasOwn(rows.find(row => row.id === "no-time"), "efficiency_review_required"), false);
});

test("completed efficiency is uncapped when recorded work is below the original estimate", async () => {
  const db = makeSupabase({
    employee_users: [user("manager", "MANAGER", ["Performance"]), user("employee")],
    gla_task_manager_memberships: [{ id: "link", manager_id: "manager", employee_id: "employee", category: "Performance", is_active: true }],
    gla_tasks: [task("fast", "manager", "employee", { status: "completed", original_time_needed_minutes: 60, time_needed_minutes: 90 })],
    gla_task_time_sessions: [{ task_id: "fast", worker_id: "employee", started_at: "2026-12-07T07:00:00Z", ended_at: "2026-12-07T07:40:00Z" }]
  });
  const [row] = await glaTaskCore.workload(db, "manager");
  assert.equal(row.time_needed_minutes, 90);
  assert.equal(row.actual_seconds, 2400);
  assert.equal(row.efficiency_percent, 150);
});

test("worker-team manager sees completed efficiency without seeing timer details", async () => {
  const db = makeSupabase({
    employee_users: [user("manager", "MANAGER", ["Performance"]), user("employee"), user("other-manager", "MANAGER", ["Performance"])],
    gla_task_manager_memberships: [{ id: "link", manager_id: "manager", employee_id: "employee", category: "Performance", is_active: true }],
    gla_tasks: [task("cross-manager-approved", "other-manager", "employee", { status: "completed", original_time_needed_minutes: 30 })],
    gla_task_time_sessions: [{ task_id: "cross-manager-approved", worker_id: "employee", started_at: "2026-12-07T07:00:00Z", ended_at: "2026-12-07T07:30:00Z" }]
  });
  const [row] = await glaTaskCore.workload(db, "manager");
  assert.equal(row.timer_visible, false);
  assert.equal(row.efficiency_percent, 100);
  assert.equal(row.actual_seconds, null);
});

test("employee can see efficiency for their own completed task", async () => {
  const db = makeSupabase({
    employee_users: [user("employee")],
    gla_tasks: [task("approved", "manager", "employee", { status: "completed", original_time_needed_minutes: 30 })],
    gla_task_time_sessions: [{ task_id: "approved", worker_id: "employee", started_at: "2026-12-07T07:00:00Z", ended_at: "2026-12-07T07:30:00Z" }]
  });
  const [row] = await glaTaskCore.workload(db, "employee");
  assert.equal(row.efficiency_percent, 100);
});

test("GlaTask admin can see completed task efficiency for all employees", async () => {
  const db = makeSupabase({
    employee_users: [user("admin", "ADMIN"), user("employee")],
    gla_tasks: [task("approved", "manager", "employee", { status: "completed", original_time_needed_minutes: 20 })],
    gla_task_time_sessions: [{ task_id: "approved", worker_id: "employee", started_at: "2026-12-07T07:00:00Z", ended_at: "2026-12-07T07:20:00Z" }]
  });
  const [row] = await glaTaskCore.workload(db, "admin");
  assert.equal(row.efficiency_percent, 100);
});

test("workload hides reassigned task effort from a manager who did not give the task", async () => {
  const db = makeSupabase({
    employee_users: [user("manager", "MANAGER", ["Performance"]), user("current-assignee"), user("previous-assignee"), user("other-manager", "MANAGER", ["Performance"])],
    gla_task_manager_memberships: [{ id: "link", manager_id: "manager", employee_id: "current-assignee", category: "Performance", is_active: true }],
    gla_tasks: [task("reassigned", "other-manager", "current-assignee")],
    gla_task_time_sessions: [
      { task_id: "reassigned", worker_id: "previous-assignee", started_at: "2026-12-07T07:00:00Z", ended_at: "2026-12-07T08:00:00Z" },
      { task_id: "reassigned", worker_id: "current-assignee", started_at: "2026-12-07T09:00:00Z", ended_at: "2026-12-07T09:30:00Z" }
    ]
  });
  const rows = await glaTaskCore.workload(db, "manager");
  assert.equal(rows[0].timer_visible, false);
  assert.equal(rows[0].actual_seconds, null);
  assert.deepEqual(rows[0].effort_by_worker, []);
  assert.equal(rows[0].timer_running, false);
});

test("task-giving manager receives a live timer anchor and worker effort", async () => {
  const db = makeSupabase({
    employee_users: [user("manager", "MANAGER", ["Performance"]), user("employee")],
    gla_task_manager_memberships: [{ id: "link", manager_id: "manager", employee_id: "employee", category: "Performance", is_active: true }],
    gla_tasks: [task("owned", "manager", "employee", { status: "in_progress" })],
    gla_task_time_sessions: [{ task_id: "owned", worker_id: "employee", started_at: "2026-12-07T09:00:00Z", ended_at: null }]
  });
  const rows = await glaTaskCore.workload(db, "manager");
  assert.equal(rows[0].timer_visible, true);
  assert.equal(rows[0].timer_running, true);
  assert.equal(rows[0].timer_started_at, "2026-12-07T09:00:00.000Z");
  assert.equal(rows[0].timer_base_seconds, 0);
  assert.equal(rows[0].effort_by_worker[0].worker_id, "employee");
});

test("task detail redacts session timing from the assignee but keeps it for the task-giving manager", async () => {
  const seed = {
    employee_users: [user("manager", "MANAGER", ["Performance"]), user("employee")],
    gla_tasks: [task("owned", "manager", "employee", { status: "in_progress" })],
    gla_task_time_sessions: [{ id: "session", task_id: "owned", worker_id: "employee", started_at: "2026-12-07T09:00:00Z", ended_at: null }],
    gla_task_submissions: [],
    gla_task_events: []
  };
  const assigneeDetail = await glaTaskCore.taskDetail(makeSupabase(seed), "employee", "owned");
  const managerDetail = await glaTaskCore.taskDetail(makeSupabase(seed), "manager", "owned");
  assert.equal(assigneeDetail.timer_visible, false);
  assert.equal(assigneeDetail.actual_seconds, null);
  assert.deepEqual(assigneeDetail.sessions, []);
  assert.equal(assigneeDetail.timer_running, true);
  assert.equal(managerDetail.timer_visible, true);
  assert.equal(managerDetail.sessions.length, 1);
  assert.equal(managerDetail.sessions[0].worker_name, "EMPLOYEE");
});

test("task detail allows participants and admin, denies copied IDs, and preserves giver access after reviewer delegation", async () => {
  const delegatedTask = task("delegated", "giver", "employee", {
    status: "waiting_approval", approver_id: "new-reviewer", task_link: "https://example.com/brief"
  });
  const seed = {
    employee_users: [
      user("giver", "MANAGER", ["Performance"]), user("employee"), user("new-reviewer", "MANAGER", ["Performance"]),
      user("former-reviewer", "MANAGER", ["Performance"]), user("unrelated"), user("admin", "ADMIN")
    ],
    gla_tasks: [delegatedTask],
    gla_task_submissions: [{ id: "submission", task_id: "delegated", version: 1, proof_text: "proof", feedback: "review feedback" }],
    gla_task_events: [
      { id: "event", task_id: "delegated", actor_id: "giver", event_type: "created", details: {}, created_at: "2026-12-07T09:00:00Z" },
      { id: "comment-event", task_id: "delegated", actor_id: "employee", event_type: "comment", details: { comment: "Work is underway" }, created_at: "2026-12-07T09:15:00Z" }
    ],
    gla_task_time_sessions: [
      { id: "ended", task_id: "delegated", worker_id: "employee", started_at: "2026-12-07T08:00:00Z", ended_at: "2026-12-07T08:30:00Z" },
      { id: "running", task_id: "delegated", worker_id: "employee", started_at: new Date(Date.now() - 60_000).toISOString(), ended_at: null }
    ]
  };
  for (const participant of ["giver", "employee", "new-reviewer", "admin"]) {
    const detail = await glaTaskCore.taskDetail(makeSupabase(seed), participant, "delegated");
    assert.equal(detail.task_link, "https://example.com/brief");
    assert.equal(detail.submissions[0].proof_text, "proof");
    assert.equal(detail.submissions[0].feedback, "review feedback");
    assert.equal(detail.events.length, 2);
    const comment = detail.events.find(event => event.event_type === "comment");
    assert.equal(comment.actor_id, "employee");
    assert.equal(comment.actor_name, "EMPLOYEE");
    assert.equal(comment.created_at, "2026-12-07T09:15:00Z");
    assert.equal(comment.details.comment, "Work is underway");
    const canSeeTime = ["giver", "admin"].includes(participant);
    assert.equal(detail.timer_visible, canSeeTime);
    assert.equal(detail.timer_running, true);
    assert.equal(detail.actual_seconds === null, !canSeeTime);
    assert.equal(detail.sessions.length, canSeeTime ? 2 : 0);
    if (canSeeTime) assert.ok(detail.actual_seconds >= 1800);
  }
  await assert.rejects(() => glaTaskCore.taskDetail(makeSupabase(seed), "unrelated", "delegated"), error => error.status === 403);
  const formerReviewerWhoIsGiver = { ...delegatedTask, task_giver_id: "former-reviewer" };
  const giverDetail = await glaTaskCore.taskDetail(makeSupabase({ ...seed, gla_tasks: [formerReviewerWhoIsGiver] }), "former-reviewer", "delegated");
  assert.equal(giverDetail.task_link, "https://example.com/brief");
  assert.equal(giverDetail.approver_id, "new-reviewer");
});

test("closed tasks retain read-only detail and history for authorized participants and Admin", async () => {
  const employeeUsers = [user("giver", "MANAGER", ["Performance"]), user("employee"), user("reviewer", "MANAGER", ["Performance"]), user("admin", "ADMIN"), user("outsider")];
  for (const status of ["completed", "cancelled"]) {
    const closedTask = task(`closed-${status}`, "giver", "employee", { status, approver_id: "reviewer" });
    const seed = {
      employee_users: employeeUsers,
      gla_tasks: [closedTask],
      gla_task_submissions: [{ id: `proof-${status}`, task_id: closedTask.id, version: 1, proof_text: "Saved proof" }],
      gla_task_events: [{ id: `comment-${status}`, task_id: closedTask.id, actor_id: "employee", event_type: "comment", details: { comment: "Saved comment" }, created_at: "2026-12-07T09:15:00Z" }],
      gla_task_time_sessions: []
    };
    for (const participant of ["giver", "employee", "reviewer", "admin"]) {
      const detail = await glaTaskCore.taskDetail(makeSupabase(seed), participant, closedTask.id);
      assert.equal(detail.status, status);
      assert.equal(detail.submissions[0].proof_text, "Saved proof");
      assert.equal(detail.events[0].details.comment, "Saved comment");
    }
    await assert.rejects(() => glaTaskCore.taskDetail(makeSupabase(seed), "outsider", closedTask.id), error => error.status === 403);
  }
});

test("GlaTask Admin can inspect existing work outside their participant roles", async () => {
  const db = makeSupabase({
    employee_users: [user("unrelated-admin", "ADMIN"), user("manager", "MANAGER", ["Performance"]), user("employee")],
    gla_task_manager_memberships: [{ id: "ended-link", manager_id: "manager", employee_id: "employee", category: "Performance", is_active: false }],
    gla_tasks: [task("existing", "manager", "employee", { status: "completed" })],
    gla_task_time_sessions: [{ id: "session", task_id: "existing", worker_id: "employee", started_at: "2026-12-07T09:00:00Z", ended_at: "2026-12-07T09:30:00Z" }],
    gla_task_submissions: [],
    gla_task_events: []
  });
  const detail = await glaTaskCore.taskDetail(db, "unrelated-admin", "existing");
  assert.equal(detail.id, "existing");
  assert.equal(detail.timer_visible, true);
  assert.equal(detail.sessions.length, 1);
});

test("employee self-assignment approvers are limited to their active manager links", async () => {
  const db = makeSupabase({
    employee_users: [user("employee"), user("manager-without-link", "MANAGER", ["Performance"]), user("linked-manager", "MANAGER", ["Performance"])],
    gla_task_manager_memberships: [{ id: "membership", manager_id: "linked-manager", employee_id: "employee", category: "Performance", is_active: true }]
  });
  const context = await glaTaskCore.getContext(db, "employee");
  assert.deepEqual(context.approvers.map(row => row.id), ["linked-manager"]);
});

test("manager self-assignment completes without an approver in the write RPC", () => {
  const sql = fs.readFileSync(path.join(__dirname, "../sql/gla_task_write_rpc.sql"), "utf8");
  assert.match(sql, /elsif v_actor\.gla_task_role='MANAGER' then\s+v_approver_id := null;/);
  assert.match(sql, /if v_task\.task_giver_id=p_actor_id and v_task\.assigned_to=p_actor_id and v_task\.approver_id is null then[\s\S]{0,180}status='completed'/);
});

test("write helper always passes the authenticated actor supplied by the route", async () => {
  const db = makeSupabase();
  const result = await glaTaskCore.write(db, "authenticated-user-id", "create", { assigned_to: "someone-else" });
  assert.equal(result.args.p_actor_id, "authenticated-user-id");
  assert.equal(result.args.p_action, "create");
});

test("task links accept safe web URLs and reject non-web or credential-bearing URLs", () => {
  assert.equal(glaTaskCore.isHttpUrl("https://drive.google.com/file/d/abc"), true);
  assert.equal(glaTaskCore.isHttpUrl("http://docs.google.com/document/d/abc"), true);
  assert.equal(glaTaskCore.isHttpUrl("javascript:alert(1)"), false);
  assert.equal(glaTaskCore.isHttpUrl("https://user:password@example.com"), false);
  assert.equal(glaTaskCore.isHttpUrl("", true), false);
  const maxLengthUrl = `https://example.com/${"x".repeat(2028)}`;
  assert.equal(maxLengthUrl.length, 2048);
  assert.equal(glaTaskCore.isHttpUrl(maxLengthUrl), true);
  assert.equal(glaTaskCore.isHttpUrl(`${maxLengthUrl}x`), false);
  assert.equal(glaTaskCore.isHttpUrl(`https://example.com/${"x".repeat(2040)}`), false);
});

test("notification reads are scoped to the authenticated recipient", async () => {
  const db = makeSupabase({ gla_task_notifications: [
    { id: "for-me", recipient_id: "worker", task_id: "a", notification_type: "assignment", details: { recipient_roles: ["assignee"] }, created_at: "2026-12-07T10:00:00Z", read_at: null },
    { id: "for-other", recipient_id: "someone-else", task_id: "b", notification_type: "assignment", details: {}, created_at: "2026-12-07T11:00:00Z", read_at: null }
  ] });
  const rows = await glaTaskCore.notifications(db, "worker", 40, new Date("2026-12-09T02:30:00.000Z"));
  assert.deepEqual(rows.map(row => row.id), ["for-me"]);
  assert.equal(db.queries[0].table, "gla_task_notifications");
  assert.equal(db.queries[0].filters, 3);
});

test("delegation notifications are visible to each named recipient role", async () => {
  const now = new Date("2026-12-09T02:30:00.000Z");
  const details = roles => ({ recipient_roles: [roles], message: "Reviewer changed", can_open: roles !== "former_reviewer" });
  const db = makeSupabase({
    gla_task_notifications: [
      ...["new_reviewer", "former_reviewer", "assignee", "task_giver"].map(role => ({ id: role, recipient_id: "recipient", task_id: "delegated", notification_type: "approval_delegation", details: details(role), created_at: "2026-12-09T02:00:00.000Z", read_at: null }))
    ],
    gla_tasks: [task("delegated", "giver", "worker", { status: "waiting_approval", approver_id: "new" })]
  });
  const rows = await glaTaskCore.notifications(db, "recipient", 40, now);
  assert.equal(rows.length, 4);
  assert.ok(rows.every(row => row.notification_type === "approval_delegation"));
});

test("Anshul-given submission notices are visible to Admin reviewers", async () => {
  const now = new Date("2026-12-09T02:30:00.000Z");
  const taskId = "anshul-admin-review";
  const db = makeSupabase({
    gla_tasks: [task(taskId, "7c78167a-0f1d-493a-abdc-d103eacfbb2d", "worker", { status: "waiting_approval", approver_id: "7c78167a-0f1d-493a-abdc-d103eacfbb2d" })],
    gla_task_notifications: [{ id: "admin-review-notice", recipient_id: "admin-reviewer", task_id: taskId, notification_type: "submission", details: { recipient_roles: ["admin_reviewer"] }, created_at: now.toISOString() }]
  });
  assert.deepEqual((await glaTaskCore.notifications(db, "admin-reviewer", 40, now)).map(row => row.id), ["admin-review-notice"]);
  assert.deepEqual(await glaTaskCore.tabCues(db, "admin-reviewer"), { my_tasks: false, to_approve: true });
});

test("notification panel hides excluded and role-irrelevant notices while keeping task-related events", async () => {
  const now = new Date("2026-12-09T02:30:00.000Z");
  const deadline = "2026-12-09T12:00:00.000Z";
  const db = makeSupabase({ gla_tasks: [
    task("a", "giver", "worker", { submission_deadline: deadline }),
    task("b", "worker", "someone", { submission_deadline: deadline }),
    task("completed", "worker", "someone", { status: "completed", submission_deadline: deadline }),
    task("rescheduled", "worker", "someone", { submission_deadline: "2026-12-12T12:00:00.000Z" })
  ], gla_task_notifications: [
    { id: "assigned-to-me", recipient_id: "worker", task_id: "a", notification_type: "assignment", details: { recipient_roles: ["assignee"] }, created_at: now.toISOString() },
    { id: "given-by-me", recipient_id: "worker", task_id: "b", notification_type: "assignment", details: { recipient_roles: ["task_giver"] }, created_at: now.toISOString() },
    { id: "approval-queue", recipient_id: "worker", task_id: "b", notification_type: "submission", details: { recipient_roles: ["approver"] }, created_at: now.toISOString() },
    { id: "given-submitted", recipient_id: "worker", task_id: "b", notification_type: "submission", details: { recipient_roles: ["task_giver"] }, created_at: now.toISOString() },
    { id: "given-approved", recipient_id: "worker", task_id: "b", notification_type: "approval", details: { recipient_roles: ["task_giver"] }, created_at: now.toISOString() },
    { id: "pre-deadline-24h", recipient_id: "worker", task_id: "b", notification_type: "deadline_soon", details: { recipient_roles: ["task_giver"] }, created_at: now.toISOString() },
    { id: "due-today", recipient_id: "worker", task_id: "b", notification_type: "deadline_soon", details: { recipient_roles: ["task_giver"], reminder_kind: "due_today", deadline }, created_at: now.toISOString() },
    { id: "completed-due", recipient_id: "worker", task_id: "completed", notification_type: "deadline_soon", details: { recipient_roles: ["task_giver"], reminder_kind: "due_today", deadline }, created_at: now.toISOString() },
    { id: "stale-overdue", recipient_id: "worker", task_id: "rescheduled", notification_type: "overdue", details: { recipient_roles: ["task_giver"], deadline: "2026-12-08T12:00:00.000Z" }, created_at: now.toISOString() },
    { id: "planning", recipient_id: "worker", task_id: "b", notification_type: "planning_change", details: {}, created_at: now.toISOString() }
  ] });
  const rows = await glaTaskCore.notifications(db, "worker", 40, now);
  assert.deepEqual(rows.map(row => row.id), ["approval-queue", "assigned-to-me", "due-today", "given-approved", "given-submitted", "planning"]);
});

test("notification panel continues paging past filtered early reminders to find relevant events", async () => {
  const now = new Date("2026-12-09T02:30:00.000Z");
  const earlyReminders = Array.from({ length: 200 }, (_, index) => ({
    id: `early-${index}`, recipient_id: "worker", task_id: "task", notification_type: "deadline_soon",
    details: { reminder_kind: "deadline_soon", recipient_roles: ["assignee"] }, created_at: "2026-12-09T02:00:00.000Z"
  }));
  const db = makeSupabase({
    gla_tasks: [task("task", "giver", "worker")],
    gla_task_notifications: [...earlyReminders, {
      id: "relevant-assignment", recipient_id: "worker", task_id: "task", notification_type: "assignment",
      details: { recipient_roles: ["assignee"] }, created_at: "2026-12-08T02:00:00.000Z"
    }]
  });
  const rows = await glaTaskCore.notifications(db, "worker", 1, now);
  assert.deepEqual(rows.map(row => row.id), ["relevant-assignment"]);
});

test("tab cues clear handled tasks and exclude assignments and reviews no longer current", async () => {
  const db = makeSupabase({ gla_tasks: [
    task("active", "giver", "worker", { status: "in_progress" }),
    task("giver", "worker", "someone", { status: "not_started" }),
    task("waiting", "giver", "someone", { approver_id: "worker", status: "waiting_approval" }),
    task("completed", "giver", "worker", { status: "completed" }),
    task("handled", "giver", "someone", { approver_id: "worker", status: "needs_changes" }),
    task("reassigned", "giver", "new-worker", { status: "not_started" })
  ], gla_task_notifications: [
    { id: "assignment", recipient_id: "worker", task_id: "active", notification_type: "assignment", details: { recipient_roles: ["assignee"] }, tab_seen_at: null },
    { id: "giver-assignment", recipient_id: "worker", task_id: "giver", notification_type: "assignment", details: { recipient_roles: ["task_giver"] }, tab_seen_at: null },
    { id: "reassigned-to-me", recipient_id: "worker", task_id: "active", notification_type: "reassignment", details: { change: "assigned" }, tab_seen_at: null },
    { id: "old-assignment", recipient_id: "worker", task_id: "reassigned", notification_type: "assignment", details: { recipient_roles: ["assignee"] }, tab_seen_at: null },
    { id: "completed-assignment", recipient_id: "worker", task_id: "completed", notification_type: "assignment", details: { recipient_roles: ["assignee"] }, tab_seen_at: null },
    { id: "allocation-update", recipient_id: "worker", notification_type: "reassignment", details: { change: "allocation_updated" }, tab_seen_at: null },
    { id: "submission", recipient_id: "worker", task_id: "waiting", notification_type: "submission", details: { recipient_roles: ["approver"] }, tab_seen_at: null },
    { id: "giver-submission", recipient_id: "worker", task_id: "waiting", notification_type: "submission", details: { recipient_roles: ["task_giver"] }, tab_seen_at: null },
    { id: "handled-submission", recipient_id: "worker", task_id: "handled", notification_type: "submission", details: { recipient_roles: ["approver"] }, tab_seen_at: null },
    { id: "already-seen", recipient_id: "worker", task_id: "active", notification_type: "assignment", details: {}, tab_seen_at: "2026-12-09T10:00:00Z" },
    { id: "someone-elses", recipient_id: "other", notification_type: "submission", details: {}, tab_seen_at: null }
  ] });
  assert.deepEqual(await glaTaskCore.tabCues(db, "worker"), { my_tasks: true, to_approve: true });
});

test("task badges count distinct unseen assigned tasks in their current IST filters", async () => {
  const now = new Date("2026-12-24T06:30:00.000Z");
  const notifications = [
    { id: "00000000-0000-4000-8000-000000000001", recipient_id: "worker", task_id: "today", notification_type: "assignment", tab_seen_at: null },
    { id: "00000000-0000-4000-8000-000000000002", recipient_id: "worker", task_id: "today", notification_type: "planning_change", tab_seen_at: null },
    { id: "00000000-0000-4000-8000-000000000003", recipient_id: "worker", task_id: "future", notification_type: "assignment", tab_seen_at: null },
    { id: "00000000-0000-4000-8000-000000000004", recipient_id: "worker", task_id: "late", notification_type: "assignment", tab_seen_at: null },
    { id: "00000000-0000-4000-8000-000000000005", recipient_id: "worker", task_id: "review", notification_type: "assignment", tab_seen_at: null },
    { id: "00000000-0000-4000-8000-000000000006", recipient_id: "worker", task_id: "changes", notification_type: "rework", tab_seen_at: null },
    { id: "00000000-0000-4000-8000-000000000007", recipient_id: "worker", task_id: "closed", notification_type: "assignment", tab_seen_at: null }
  ];
  const db = makeSupabase({ gla_task_notifications: notifications, gla_tasks: [
    task("today", "giver", "worker", { submission_deadline: "2026-12-24T09:30:00.000Z" }),
    task("future", "giver", "worker", { submission_deadline: "2026-12-25T09:30:00.000Z" }),
    task("late", "giver", "worker", { submission_deadline: "2026-12-23T09:30:00.000Z" }),
    task("review", "giver", "worker", { status: "waiting_approval", submission_deadline: "2026-12-23T09:30:00.000Z" }),
    task("changes", "giver", "worker", { status: "needs_changes", submission_deadline: "2026-12-25T09:30:00.000Z" }),
    task("closed", "giver", "worker", { status: "completed" })
  ] });
  const badges = await glaTaskCore.taskBadges(db, "worker", now);
  assert.equal(badges.my_tasks, 5);
  assert.deepEqual(badges.filters, { today: 1, upcoming: 2, overdue: 1, waiting_approval: 1, needs_changes: 1 });
  assert.equal(badges.notification_ids.today.length, 2, "both updates can be acknowledged while the task badge counts once");
});

test("new designated reviewer gets an approval cue after delegated review", async () => {
  const db = makeSupabase({
    employee_users: [user("new-reviewer", "MANAGER", ["Performance"])],
    gla_task_notifications: [{ id: "delegation", recipient_id: "new-reviewer", task_id: "pending", notification_type: "approval_delegation", details: { recipient_roles: ["new_reviewer"] }, tab_seen_at: null }],
    gla_tasks: [task("pending", "giver", "worker", { approver_id: "new-reviewer", status: "waiting_approval" })]
  });
  assert.deepEqual(await glaTaskCore.tabCues(db, "new-reviewer"), { my_tasks: false, to_approve: true });
});

test("tab event seen marker validates section and scopes marking to the signed-in account", async () => {
  const db = makeSupabase();
  await glaTaskCore.markTabEventsSeen(db, "signed-in-user", "to_approve");
  assert.deepEqual(db.rpcCalls[0], { name: "gla_task_mark_tab_events_seen", args: { p_actor_id: "signed-in-user", p_section: "to_approve" } });
  await assert.rejects(() => glaTaskCore.markTabEventsSeen(db, "signed-in-user", "team-tasks"), /Invalid GlaTask tab/);
  assert.equal(db.rpcCalls.length, 1);
});

test("notification list keeps five IST calendar dates and excludes older read or unread rows", async () => {
  const db = makeSupabase({ gla_task_notifications: [
    { id: "before-cutoff-unread", recipient_id: "employee", notification_type: "assignment", task_id: "old", details: { recipient_roles: ["assignee"] }, created_at: "2026-12-04T18:29:59.999Z", read_at: null },
    { id: "at-cutoff-unread", recipient_id: "employee", notification_type: "assignment", task_id: "at-cutoff", details: { recipient_roles: ["assignee"] }, created_at: "2026-12-04T18:30:00.000Z", read_at: null },
    { id: "after-cutoff-read", recipient_id: "employee", notification_type: "assignment", task_id: "recent", details: { recipient_roles: ["assignee"] }, created_at: "2026-12-08T10:00:00.000Z", read_at: "2026-12-08T10:05:00.000Z" },
    { id: "other-recipient", recipient_id: "another-employee", notification_type: "assignment", task_id: "other", details: { recipient_roles: ["assignee"] }, created_at: "2026-12-09T02:00:00.000Z", read_at: null }
  ] });
  const rows = await glaTaskCore.notifications(db, "employee", 40, new Date("2026-12-09T02:30:00.000Z"));
  assert.deepEqual(rows.map(row => row.id), ["after-cutoff-read", "at-cutoff-unread"]);
  assert.equal(db.queries[0].table, "gla_task_notifications");
});

test("notification history is recipient-scoped, IST-date-filtered and paginated", async () => {
  const db = makeSupabase({ gla_task_notifications: [
    { id: "first", recipient_id: "worker", task_id: "task", notification_type: "assignment", details: {}, created_at: "2026-12-07T18:29:59.999Z", read_at: null },
    { id: "second", recipient_id: "worker", task_id: "task", notification_type: "approval", details: {}, created_at: "2026-12-07T18:30:00.000Z", read_at: null },
    { id: "last", recipient_id: "worker", task_id: "task", notification_type: "comment", details: {}, created_at: "2026-12-08T18:29:59.999Z", read_at: null },
    { id: "other-user", recipient_id: "other", task_id: "task", notification_type: "assignment", details: {}, created_at: "2026-12-08T10:00:00.000Z", read_at: null }
  ] });
  const page = await glaTaskCore.notificationHistory(db, "worker", { dateFrom: "2026-12-08", dateTo: "2026-12-08", page: 1, pageSize: 25 });
  assert.deepEqual(page.data.map(row => row.id), ["last", "second"]);
  assert.equal(page.total, 2);
  await assert.rejects(() => glaTaskCore.notificationHistory(db, "worker", { dateFrom: "2026-12-09", dateTo: "2026-12-08" }), error => error.status === 400);
});

test("notification read RPC derives the actor and accepts only bounded UUID lists", async () => {
  const db = makeSupabase();
  await glaTaskCore.markNotificationsRead(db, "signed-in-user", ["aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", "bad", "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"]);
  assert.equal(db.rpcCalls[0].name, "gla_task_mark_notifications_read");
  assert.equal(db.rpcCalls[0].args.p_actor_id, "signed-in-user");
  assert.deepEqual(db.rpcCalls[0].args.p_notification_ids, ["aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"]);
});

test("due reminder sweep delegates to its idempotent database function", async () => {
  const db = makeSupabase();
  await glaTaskCore.emitDueReminders(db);
  assert.equal(db.rpcCalls[0].name, "gla_task_emit_due_reminders");
  assert.equal(db.rpcCalls[0].args, undefined);
});

test("submission RPC stores proof text, links, private attachment metadata and a unique retry key", () => {
  const sql = fs.readFileSync(path.join(__dirname, "../sql/gla_task_write_rpc.sql"), "utf8");
  const schema = fs.readFileSync(path.join(__dirname, "../sql/create_gla_tasks.sql"), "utf8");
  const migration = fs.readFileSync(path.join(__dirname, "../sql/migrations/20261207_gla_task_workflow.sql"), "utf8");
  assert.match(sql, /insert into public\.gla_task_submissions\(task_id,version,execution_link,proof_text,proof_links,attachment_path,attachment_name,attachment_content_type,attachment_size,deadline_at_submission,request_id,submitted_by,submitted_at\)/i);
  assert.match(sql, /Provide no more than five proof links/i);
  assert.match(sql, /Proof text must be 80 characters or fewer/i);
  assert.match(sql, /Attachment must be your uploaded PDF, DOCX, XLSX, CSV or TXT file up to 2 MB/i);
  assert.match(sql, /if v_submission\.submitted_by<>p_actor_id then raise exception using errcode='42501'/i);
  assert.match(schema, /unique \(task_id, request_id\)/i);
  assert.match(schema, /proof_links jsonb not null default '\[\]'::jsonb/i);
  assert.match(schema, /create table if not exists public\.gla_task_notifications/i);
  assert.match(migration, /create table if not exists public\.gla_task_notifications/i);
  assert.match(schema, /dedupe_key text not null unique/i);
  assert.match(sql, /\(submission_deadline at time zone 'Asia\/Kolkata'\)::date <= v_today/i);
  assert.match(sql, /time >= time '09:00'/i);
  assert.match(sql, /extract\(isodow from v_now at time zone 'Asia\/Kolkata'\)<>7/i);
  assert.match(sql, /reviewer_reminder:[^\n]+v_period/i);
  assert.match(sql, /approval_delegated/);
  assert.match(sql, /extract\(epoch from \(v_now-v_review\.review_started_at\)\)\/86400/i);
  assert.doesNotMatch(sql, /submission_deadline <= v_now \+ interval '24 hours'/i);
  assert.match(sql, /recipient_roles',jsonb_build_array\('task_giver'\)/i);
  assert.match(sql, /if v_task\.task_giver_id<>v_task\.approver_id then perform public\.gla_task_notify\(v_task\.task_giver_id,v_task\.id,'submission'/i);
  assert.ok(sql.includes("'planning_change'") && sql.includes("'Task planning was updated."));
  assert.ok(sql.includes("'cancellation'") && sql.includes("'A task you are involved with was cancelled."));
  assert.ok(sql.includes("'comment'") && sql.includes("'A new comment was added to this task."));
  assert.match(sql, /'approval_delegation'.*'A task has been delegated to you for approval\.'/i);
  assert.match(sql, /'approval_delegation'.*'This task has been reassigned to another reviewer\.'/i);
  assert.match(sql, /status not in \('waiting_approval','completed','cancelled'\)/i);
});

test("critical write guards remain server-enforced in the RPC and route", () => {
  const sql = fs.readFileSync(path.join(__dirname, "../sql/gla_task_write_rpc.sql"), "utf8");
  const server = fs.readFileSync(path.join(__dirname, "../server.js"), "utf8");
  assert.match(sql, /p_actor_id<>v_task\.task_giver_id and v_actor\.gla_task_role<>'ADMIN'/i);
  assert.match(sql, /v_task\.status<>'waiting_approval' or p_actor_id<>v_task\.approver_id/i);
  assert.match(sql, /Completed and cancelled tasks are read-only\. Create a new task for further work\./i);
  assert.match(sql, /v_session\.ended_at is null then raise exception using errcode='P0002', message='Ended session on an open task not found'/i);
  assert.match(sql, /Corrected session would overlap another session for this worker/i);
  assert.match(sql, /v_task\.legacy_review_required and v_actor\.gla_task_role<>'ADMIN'/i);
  assert.match(sql, /lower\(trim\(coalesce\(v_actor\.designation,''\)\)\) in \('tech','technology'\) and v_actor\.gla_task_role<>'ADMIN'/i);
  assert.match(sql, /if nullif\(p_payload->>'version',''\) is null then raise exception using errcode='22023', message='Task version is required'/i);
  assert.match(sql, /p_payload->>'version'\)::integer<>v_task\.version/i);
  assert.match(server, /glaTaskCore\.write\(supabase, req\.user\.id, "create"/);
  assert.match(server, /glaTaskCore\.write\(supabase, req\.user\.id, action/);
  const glaTaskApi = server.slice(server.indexOf('app.use("/api/glatask"'), server.indexOf('app.get("/", sendFrontendFile("login.html")'));
  assert.match(glaTaskApi, /app\.use\("\/api\/glatask",[\s\S]*?requireGlaTaskAuth/);
  assert.match(server, /async function requireGlaTaskAuth[\s\S]*?loadGlaTaskEmployeeById\(decoded\.id\)[\s\S]*?glaTaskCore\.getUser\(supabase, decoded\.id, employee\)/);
  assert.match(server, /function requireGlaTaskRequest\(req, res, next\)[\s\S]*?req\.glaTaskUser\?\.id === req\.user\.id/);
  assert.doesNotMatch(glaTaskApi, /app\.(?:get|post|patch|put|delete)\("\/api\/glatask[^\n]*\brequireAuth\b/);
  assert.doesNotMatch(server, /override_review|"reopen"/);
  assert.match(server, /app\.get\("\/glatask\.html", requireGlaTaskPageAuth, sendFrontendFile\("glatask\.html"\)\)/);
  assert.match(sql, /v_actor\.gla_task_role is null or v_actor\.gla_task_role not in \('EMPLOYEE','MANAGER','ADMIN'\)/i);
});

test("database-only configuration is audited, reason-gated, and enforces Tech Admin", () => {
  const config = fs.readFileSync(path.join(__dirname, "../sql/gla_task_admin_config_rpc.sql"), "utf8");
  assert.match(config, /v_actor\.gla_task_role is distinct from 'ADMIN'/i);
  assert.match(config, /Configuration change reason is required/i);
  assert.match(config, /admin_config_role/i);
  assert.match(config, /admin_config_membership/i);
  assert.match(config, /lower\(trim\(coalesce\(v_target\.designation,''\)\)\) in \('tech','technology'\)/i);
  assert.match(config, /p_payload->>'gla_task_role'<>'ADMIN'/i);
  assert.match(config, /Employee access requires at least one active Admin-maintained manager link/i);
  assert.match(config, /p_action='revoke_user_role'/i);
  assert.match(config, /admin_config_role_revoked/i);
  const bootstrap = fs.readFileSync(path.join(__dirname, "../sql/gla_task_role_bootstrap.sql"), "utf8");
  assert.match(bootstrap, /'set_user_role'/i);
  assert.match(bootstrap, /'revoke_user_role'/i);
});

test("Completed Tasks uses existing tables, scopes participants, filters by saved subgroup and calculates summaries", async () => {
  const managerId = "00000000-0000-4000-8000-000000000001";
  const workerId = "00000000-0000-4000-8000-000000000002";
  const otherId = "00000000-0000-4000-8000-000000000003";
  const taskId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const allowlistTaskId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const unrelatedTaskId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  const db = makeSupabase({
    employee_users: [user(managerId, "MANAGER", ["Performance"]), user(workerId), user(otherId)],
    gla_tasks: [
      task(taskId, managerId, workerId, { status: "completed", assignment_membership_id: "design-link", task_name: "Design final", original_time_needed_minutes: 60, submitted_at: "2026-12-19T02:00:00Z" }),
      task(allowlistTaskId, managerId, workerId, { status: "completed", assignment_membership_id: "allowlist", task_name: "Allowlist final", submitted_at: "2026-12-20T02:00:00Z" }),
      task(unrelatedTaskId, otherId, otherId, { status: "completed", assignment_membership_id: "design-link", task_name: "Unrelated final", submitted_at: "2026-12-19T03:00:00Z" })
    ],
    gla_task_manager_memberships: [
      { id: "design-link", team_key: "design" },
      { id: "allowlist", team_key: "assign_allowlist" }
    ],
    gla_task_submissions: [
      { task_id: taskId, version: 1, submitted_at: "2026-12-19T01:00:00Z", decision: "rework" },
      { task_id: taskId, version: 2, submitted_at: "2026-12-19T02:00:00Z", decision: "approved" },
      { task_id: allowlistTaskId, version: 1, submitted_at: "2026-12-20T02:00:00Z", decision: "approved" },
      { task_id: unrelatedTaskId, version: 1, submitted_at: "2026-12-19T03:00:00Z", decision: "approved" }
    ],
    gla_task_time_sessions: [
      { task_id: taskId, started_at: "2026-12-19T00:30:00Z", ended_at: "2026-12-19T01:00:00Z" },
      { task_id: allowlistTaskId, started_at: "2026-12-20T01:30:00Z", ended_at: "2026-12-20T02:00:00Z" }
    ]
  });
  const result = await glaTaskCore.completedTasks(db, managerId, {
    page: "1", q: "#design", category: "Performance", team: "design", person: workerId,
    from: "2026-12-19", to: "2026-12-19"
  });
  assert.equal(db.rpcCalls.length, 0, "the live schema does not need a Completed Tasks RPC");
  assert.deepEqual(result.rows.map(row => row.id), [taskId]);
  assert.equal(result.rows[0].task_giver_name, managerId.toUpperCase());
  assert.equal(result.rows[0].assigned_to_name, workerId.toUpperCase());
  assert.equal(result.rows[0].team_key, "design");
  assert.equal(result.rows[0].submitted_at, "2026-12-19T02:00:00Z", "latest approved submission is used after rework");
  assert.equal(Object.hasOwn(result.rows[0], "task_number"), false);
  assert.deepEqual(result.people, [{ id: workerId, name: workerId.toUpperCase() }]);
  assert.deepEqual(result.teams, [{ value: "design", name: "Design" }]);
  assert.deepEqual(result.summary, { completed_count: 1, estimated_seconds: 3600, actual_seconds: 1800, productivity_percent: 200 });
  assert.equal(result.total, 1);
  assert.equal(result.hasMore, false);
  const employeeResult = await glaTaskCore.completedTasks(db, workerId);
  assert.deepEqual(new Set(employeeResult.rows.map(row => row.id)), new Set([taskId, allowlistTaskId]));
  assert.equal(employeeResult.total, 2, "Employees see only tasks assigned to their own account");
});

test("Completed Tasks keeps Employees to their own work and validates filters without new schema", async () => {
  const employeeId = "00000000-0000-4000-8000-000000000011";
  const managerId = "00000000-0000-4000-8000-000000000012";
  const db = makeSupabase({ employee_users: [user(employeeId), user(managerId, "MANAGER", ["Performance"])] });
  const empty = await glaTaskCore.completedTasks(db, employeeId);
  assert.deepEqual(empty.rows, []);
  assert.equal(empty.total, 0);
  assert.equal(empty.pageSize, 20);
  assert.equal(db.rpcCalls.length, 0);
  await assert.rejects(() => glaTaskCore.completedTasks(db, managerId, { team: "online_marketing" }), /Invalid team filter/);
  await assert.rejects(() => glaTaskCore.completedTasks(db, managerId, { from: "2026-02-30" }), /YYYY-MM-DD/);
  await assert.rejects(() => glaTaskCore.completedTasks(db, managerId, { from: "2026-12-31", to: "2026-12-01" }), /on or before/);
});

test("notification tables are RLS-protected in both schema paths", () => {
  const fresh = fs.readFileSync(path.join(__dirname, "../sql/create_gla_tasks.sql"), "utf8");
  const legacy = fs.readFileSync(path.join(__dirname, "../sql/migrations/20261207_gla_task_workflow.sql"), "utf8");
  for (const sql of [fresh, legacy]) {
    assert.match(sql, /create table if not exists public\.gla_task_notifications/i);
    assert.match(sql, /alter table public\.gla_task_notifications enable row level security/i);
    assert.match(sql, /revoke all on public\.[^;]+gla_task_notifications[^;]+from public,\s*anon,\s*authenticated/i);
    assert.match(sql, /grant select on public\.[^;]+gla_task_notifications[^;]+to service_role/i);
    assert.match(sql, /tab_seen_at timestamptz/i);
  }
  const rpc = fs.readFileSync(path.join(__dirname, "../sql/gla_task_write_rpc.sql"), "utf8");
  assert.match(rpc, /create or replace function public\.gla_task_mark_tab_events_seen\(p_actor_id uuid,p_section text\)/i);
  assert.match(rpc, /revoke all on function public\.gla_task_mark_tab_events_seen\(uuid,text\) from public,anon,authenticated/i);
  assert.match(rpc, /grant execute on function public\.gla_task_mark_tab_events_seen\(uuid,text\) to service_role/i);
});
