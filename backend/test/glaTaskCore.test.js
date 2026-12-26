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
      const state = { table, filters: [], orderBy: null, limit: null, range: null };
      const builder = {
        select() { return this; },
        eq(column, value) { state.filters.push(row => row[column] === value); return this; },
        neq(column, value) { state.filters.push(row => row[column] !== value); return this; },
        in(column, values) { state.filters.push(row => values.includes(row[column])); return this; },
        is(column, value) { state.filters.push(row => value === null ? row[column] == null : row[column] === value); return this; },
        gte(column, value) { state.filters.push(row => row[column] >= value); return this; },
        lte(column, value) { state.filters.push(row => row[column] <= value); return this; },
        order(column, options = {}) { state.orderBy = [column, options.ascending !== false]; return this; },
        limit(count) { state.limit = count; return this; },
        range(from, to) { state.range = [from, to]; return this; },
        maybeSingle() { const rows = run(); return Promise.resolve({ data: rows[0] || null, error: null }); },
        then(resolve, reject) { return Promise.resolve({ data: run(), error: null }).then(resolve, reject); }
      };
      function run() {
        queries.push({ table, filters: state.filters.length });
        let rows = (tables[table] || []).filter(row => state.filters.every(filter => filter(row)));
        if (state.orderBy) {
          const [column, ascending] = state.orderBy;
          rows = [...rows].sort((a, b) => String(a[column] ?? "").localeCompare(String(b[column] ?? "")) * (ascending ? 1 : -1));
        }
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

test("shared task overview hides the task link from nonparticipants", async () => {
  const db = makeSupabase({
    employee_users: [user("viewer"), user("giver", "MANAGER", ["Performance"]), user("assignee"), user("manager", "MANAGER", ["Performance"])],
    gla_tasks: [task("private-task", "giver", "assignee")]
  });
  const rows = await glaTaskCore.teamOverview(db, "viewer", { category: "Performance" });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].task_name, "private-task");
  assert.equal(rows[0].task_link_private, true);
  assert.equal(Object.hasOwn(rows[0], "task_link"), false);
  const participantRows = await glaTaskCore.teamOverview(db, "assignee", { category: "Performance" });
  assert.equal(participantRows[0].task_link, "https://example.com/private-task");
  assert.equal(participantRows[0].task_link_private, false);
});

test("my tasks are scoped to the current assignee and include the persisted timer state", async () => {
  const db = makeSupabase({
    employee_users: [user("worker"), user("giver", "MANAGER", ["Performance"])],
    gla_tasks: [task("mine", "giver", "worker"), task("someone-elses", "giver", "other")],
    gla_task_time_sessions: [{ task_id: "mine", worker_id: "worker", ended_at: null }]
  });
  const rows = await glaTaskCore.myTasks(db, "worker");
  assert.deepEqual(rows.map(row => row.id), ["mine"]);
  assert.equal(rows[0].timer_running, true);
});

test("manager workload includes linked employees' tasks regardless of task giver", async () => {
  const db = makeSupabase({
    employee_users: [user("manager", "MANAGER", ["Performance"]), user("employee"), user("other-manager", "MANAGER", ["Socials"])],
    gla_task_manager_memberships: [{ id: "link", manager_id: "manager", employee_id: "employee", category: "Performance", is_active: true }],
    gla_tasks: [task("cross-manager-task", "other-manager", "employee")],
    gla_task_time_sessions: []
  });
  const rows = await glaTaskCore.workload(db, "manager");
  assert.deepEqual(rows.map(row => row.id), ["cross-manager-task"]);
  assert.equal(rows[0].assigned_to_name, "EMPLOYEE");
});

test("completed task efficiency uses the original estimate and recorded sessions", async () => {
  const db = makeSupabase({
    employee_users: [user("manager", "MANAGER", ["Performance"]), user("employee")],
    gla_task_manager_memberships: [{ id: "link", manager_id: "manager", employee_id: "employee", category: "Performance", is_active: true }],
    gla_tasks: [task("approved", "manager", "employee", { status: "completed", original_time_needed_minutes: 30, time_needed_minutes: 60 })],
    gla_task_time_sessions: [
      { task_id: "approved", worker_id: "employee", started_at: "2026-12-07T07:00:00Z", ended_at: "2026-12-07T07:30:00Z" },
      { task_id: "approved", worker_id: "employee", started_at: "2026-12-07T08:00:00Z", ended_at: "2026-12-07T08:15:00Z" }
    ]
  });
  const rows = await glaTaskCore.workload(db, "manager");
  assert.equal(rows[0].actual_seconds, 2700);
  assert.equal(rows[0].efficiency_percent, 66.7);
});

test("efficiency is only returned for completed tasks with a positive estimate and recorded actual time", async () => {
  const db = makeSupabase({
    employee_users: [user("manager", "MANAGER", ["Performance"]), user("employee")],
    gla_task_manager_memberships: [{ id: "link", manager_id: "manager", employee_id: "employee", category: "Performance", is_active: true }],
    gla_tasks: [
      task("active", "manager", "employee", { status: "in_progress", original_time_needed_minutes: 30 }),
      task("no-time", "manager", "employee", { status: "completed", original_time_needed_minutes: 30 }),
      task("no-original-estimate", "manager", "employee", { status: "completed", original_time_needed_minutes: null })
    ],
    gla_task_time_sessions: []
  });
  const rows = await glaTaskCore.workload(db, "manager");
  assert.equal(Object.hasOwn(rows.find(row => row.id === "active"), "efficiency_percent"), false);
  assert.equal(rows.find(row => row.id === "no-time").efficiency_percent, null);
  assert.equal(rows.find(row => row.id === "no-original-estimate").efficiency_percent, null);
});

test("efficiency stays hidden from a manager who did not give a completed team task", async () => {
  const db = makeSupabase({
    employee_users: [user("manager", "MANAGER", ["Performance"]), user("employee"), user("other-manager", "MANAGER", ["Performance"])],
    gla_task_manager_memberships: [{ id: "link", manager_id: "manager", employee_id: "employee", category: "Performance", is_active: true }],
    gla_tasks: [task("cross-manager-approved", "other-manager", "employee", { status: "completed", original_time_needed_minutes: 30 })],
    gla_task_time_sessions: [{ task_id: "cross-manager-approved", worker_id: "employee", started_at: "2026-12-07T07:00:00Z", ended_at: "2026-12-07T07:30:00Z" }]
  });
  const [row] = await glaTaskCore.workload(db, "manager");
  assert.equal(row.timer_visible, false);
  assert.equal(Object.hasOwn(row, "efficiency_percent"), false);
});

test("employees do not receive task efficiency in their workload response", async () => {
  const db = makeSupabase({
    employee_users: [user("employee")],
    gla_tasks: [task("approved", "manager", "employee", { status: "completed", original_time_needed_minutes: 30 })],
    gla_task_time_sessions: [{ task_id: "approved", worker_id: "employee", started_at: "2026-12-07T07:00:00Z", ended_at: "2026-12-07T07:30:00Z" }]
  });
  const [row] = await glaTaskCore.workload(db, "employee");
  assert.equal(Object.hasOwn(row, "efficiency_percent"), false);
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
  assert.equal(rows[0].timer_started_at, "2026-12-07T09:00:00Z");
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

test("employee self-assignment approvers are limited to their active manager links", async () => {
  const db = makeSupabase({
    employee_users: [user("employee"), user("manager-without-link", "MANAGER", ["Performance"]), user("linked-manager", "MANAGER", ["Performance"])],
    gla_task_manager_memberships: [{ id: "membership", manager_id: "linked-manager", employee_id: "employee", category: "Performance", is_active: true }]
  });
  const context = await glaTaskCore.getContext(db, "employee");
  assert.deepEqual(context.approvers.map(row => row.id), ["linked-manager"]);
});

test("manager self-assignment context includes the designated Anshul approver", async () => {
  const db = makeSupabase({ employee_users: [
    user("manager", "MANAGER", ["Performance"]),
    user("7c78167a-0f1d-493a-abdc-d103eacfbb2d", "ADMIN")
  ] });
  const context = await glaTaskCore.getContext(db, "manager");
  assert.ok(context.approvers.some(row => row.id === "7c78167a-0f1d-493a-abdc-d103eacfbb2d"));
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
});

test("notification reads are scoped to the authenticated recipient", async () => {
  const db = makeSupabase({ gla_task_notifications: [
    { id: "for-me", recipient_id: "worker", task_id: "a", notification_type: "assignment", details: { recipient_roles: ["assignee"] }, created_at: "2026-12-07T10:00:00Z", read_at: null },
    { id: "for-other", recipient_id: "someone-else", task_id: "b", notification_type: "assignment", details: {}, created_at: "2026-12-07T11:00:00Z", read_at: null }
  ] });
  const rows = await glaTaskCore.notifications(db, "worker");
  assert.deepEqual(rows.map(row => row.id), ["for-me"]);
  assert.equal(db.queries[0].table, "gla_task_notifications");
  assert.equal(db.queries[0].filters, 3);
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
  assert.deepEqual(rows.map(row => row.id), ["assigned-to-me", "given-by-me", "approval-queue", "given-submitted", "given-approved", "due-today"]);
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

test("submission RPC stores the execution link and unique retry key in the matching columns", () => {
  const sql = fs.readFileSync(path.join(__dirname, "../sql/gla_task_write_rpc.sql"), "utf8");
  const schema = fs.readFileSync(path.join(__dirname, "../sql/create_gla_tasks.sql"), "utf8");
  const migration = fs.readFileSync(path.join(__dirname, "../sql/migrations/20261207_gla_task_workflow.sql"), "utf8");
  assert.match(sql, /insert into public\.gla_task_submissions\(task_id,version,execution_link,request_id,submitted_by,submitted_at\)\s*values\(v_task_id,v_submission_version,v_link,v_request_id,p_actor_id,v_now\)/i);
  assert.match(sql, /if v_submission\.submitted_by<>p_actor_id then raise exception using errcode='42501'/i);
  assert.match(schema, /unique \(task_id, request_id\)/i);
  assert.match(schema, /create table if not exists public\.gla_task_notifications/i);
  assert.match(migration, /create table if not exists public\.gla_task_notifications/i);
  assert.match(schema, /dedupe_key text not null unique/i);
  assert.match(sql, /\(submission_deadline at time zone 'Asia\/Kolkata'\)::date <= v_today/i);
  assert.doesNotMatch(sql, /submission_deadline <= v_now \+ interval '24 hours'/i);
  assert.match(sql, /recipient_roles',jsonb_build_array\('task_giver'\)/i);
  assert.match(sql, /if p_action='approve' and v_task\.task_giver_id<>v_task\.assigned_to then perform public\.gla_task_notify/i);
  assert.doesNotMatch(sql, /gla_task_notify\([^;]+,'(planning_change|cancellation|comment|reassignment|approval_delegation)'/i);
  assert.match(sql, /status not in \('waiting_approval','completed','cancelled'\)/i);
});

test("critical write guards remain server-enforced in the RPC and route", () => {
  const sql = fs.readFileSync(path.join(__dirname, "../sql/gla_task_write_rpc.sql"), "utf8");
  const server = fs.readFileSync(path.join(__dirname, "../server.js"), "utf8");
  assert.match(sql, /p_actor_id<>v_task\.task_giver_id and v_actor\.gla_task_role<>'ADMIN'/i);
  assert.match(sql, /v_task\.status<>'waiting_approval' or \(p_actor_id<>v_task\.approver_id and v_actor\.gla_task_role<>'ADMIN'\)/i);
  assert.match(sql, /v_task\.legacy_review_required and v_actor\.gla_task_role<>'ADMIN'/i);
  assert.match(sql, /if nullif\(p_payload->>'version',''\) is null then raise exception using errcode='22023', message='Task version is required'/i);
  assert.match(sql, /p_payload->>'version'\)::integer<>v_task\.version/i);
  assert.match(server, /glaTaskCore\.write\(supabase, req\.user\.id, "create"/);
  assert.match(server, /glaTaskCore\.write\(supabase, req\.user\.id, action/);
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
