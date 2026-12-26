const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const enginePath = process.env.GLATASK_PGLITE_PATH;
const SQL = file => fs.readFileSync(path.join(__dirname, "../sql", file), "utf8");
const IDS = {
  manager: "00000000-0000-4000-8000-000000000001",
  employee: "00000000-0000-4000-8000-000000000002",
  otherManager: "00000000-0000-4000-8000-000000000003",
  admin: "7c78167a-0f1d-493a-abdc-d103eacfbb2d"
};
const WORKBOOK_USERS = [
  ["496c29e7-5879-4da1-bc32-be3eea772ff6", "Subhadeep Chakraborty"],
  ["d3a503f3-d258-40a7-bd10-a2317fd540c1", "Trishita Nandi"],
  ["c83aaacf-2fed-42d6-93a6-d471b25db7d8", "Arunima Adhikary"],
  ["81a42bae-2f53-48f1-b56f-a86958322ee8", "Yashvi Baid"],
  ["6b459695-2df0-4271-b8d7-61de68550860", "Anjali Dash"],
  ["0c5b29ac-cce6-45cf-8252-2cf3962f32f1", "Hazel Augustine"],
  ["7477e25a-9724-4fa0-9498-891204d2e064", "Sweta Thapa"],
  ["23e2a282-8b64-4703-8c8e-89d11e9d6f6c", "Sujit Mahanta"],
  ["dca7ecf1-9195-4bb4-a0a6-832279d3b479", "Anal Kanti Roy"],
  ["9e3dec02-da52-4fd7-b9da-55de71c904c2", "Arjo Dey"],
  ["064f6102-ac64-4e0d-9c32-aacc36c2afa0", "Rimi Banerjee"],
  ["497eff0a-7a7c-49f4-a30e-d9ad4e3bc788", "Saptarishi Dutta"],
  ["448de71c-418c-4410-bbec-4de13176a2d6", "Arpan Ghosh"],
  ["3e94f2cb-eb17-43c1-8f3b-a6192c9e6646", "Jasdeep Singh"],
  ["b8a8341d-f84f-4893-9ce8-95219ee6f8ce", "Abhradeep Roy"],
  ["6fe0cf78-e265-476f-94de-e50061c66d63", "Anwesh Sarkar"]
];

async function database() {
  const { PGlite } = require(enginePath);
  const db = new PGlite();
  await db.exec("CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;");
  await db.exec(`CREATE TABLE public.employee_users (
    id uuid PRIMARY KEY, employee_name text NOT NULL, email text NOT NULL UNIQUE,
    is_active boolean NOT NULL DEFAULT true, user_role text NOT NULL DEFAULT 'EMPLOYEE'
  );`);
  await db.query(`INSERT INTO public.employee_users(id,employee_name,email,user_role) VALUES
    ($1,'Manager One','manager@example.test','MANAGER'),
    ($2,'Employee One','employee@example.test','EMPLOYEE'),
    ($3,'Manager Two','other-manager@example.test','MANAGER'),
    ($4,'Anshul Choukhany','anshul@glasafe.com','ADMIN')`, [IDS.manager, IDS.employee, IDS.otherManager, IDS.admin]);
  for (const [id, name] of WORKBOOK_USERS) {
    await db.query("insert into public.employee_users(id,employee_name,email,user_role) values($1,$2,$3,'EMPLOYEE')", [id, name, `${id}@example.test`]);
  }
  return db;
}

async function write(db, actor, action, payload) {
  const { rows } = await db.query("select public.gla_task_write($1::uuid,$2::text,$3::jsonb) as result", [actor, action, JSON.stringify(payload)]);
  return rows[0].result;
}

async function installFresh(db) {
  await db.exec(SQL("create_gla_tasks.sql"));
  await db.exec(SQL("gla_task_write_rpc.sql"));
  await db.exec(SQL("gla_task_admin_config_rpc.sql"));
  await db.exec(`update public.employee_users set gla_task_role='MANAGER',gla_task_categories=array['Performance'] where id='${IDS.manager}';
    update public.employee_users set gla_task_role='MANAGER',gla_task_categories=array['Performance'] where id='${IDS.otherManager}';
    insert into public.gla_task_manager_memberships(manager_id,employee_id,team_key,source_division,source_team,category,is_active)
    values('${IDS.manager}','${IDS.employee}','content','CONTENT','EMPLOYEE','Performance',true);`);
}

function taskPayload(assignedTo, name, requestId, deadline = new Date(Date.now() + 60 * 60 * 1000).toISOString()) {
  return {
    assigned_to: assignedTo, category: "Performance", task_name: name, task_link: "https://example.test/reference",
    submission_deadline: deadline, time_needed_minutes: 30, creation_request_id: requestId
  };
}

test("fresh PostgreSQL schema runs core workflow, retries, permissions, reminders and notifications", {
  skip: !enginePath && "Set GLATASK_PGLITE_PATH to run isolated PostgreSQL coverage"
}, async () => {
  const db = await database();
  try {
    await installFresh(db);
    await db.exec(SQL("gla_task_workbook_membership_seed.sql"));
    const seeded = await db.query("select count(*)::int as count from public.gla_task_manager_memberships where is_active");
    assert.equal(seeded.rows[0].count, 17); // 16 workbook links plus this test's isolated fixture link
    assert.deepEqual((await db.query("select gla_task_role,gla_task_categories from public.employee_users where id='7477e25a-9724-4fa0-9498-891204d2e064'")).rows[0], { gla_task_role: "MANAGER", gla_task_categories: ["Operations"] });
    await db.query("update public.employee_users set gla_task_categories=array['Technology'] where id=$1", [IDS.employee]);
    await assert.rejects(() => write(db, IDS.employee, "create", {
      ...taskPayload(IDS.employee, "Forged employee category", "10000000-0000-4000-8000-000000000007"), category: "Technology", approver_id: IDS.manager
    }), /cannot assign a task in this category/);
    await db.query("update public.employee_users set gla_task_categories='{}' where id=$1", [IDS.employee]);
    await assert.rejects(() => db.query("select public.gla_task_admin_config($1,'set_user_role',$2::jsonb)", [IDS.admin, JSON.stringify({ user_id: IDS.employee, gla_task_role: "EMPLOYEE", gla_task_categories: ["Technology"], reason: "Invalid employee category" })]), /Only manager accounts can have GlaTask categories/);
    const task = await write(db, IDS.manager, "create", taskPayload(IDS.employee, "First task", "10000000-0000-4000-8000-000000000001"));
    const retriedCreate = await write(db, IDS.manager, "create", taskPayload(IDS.employee, "First task", "10000000-0000-4000-8000-000000000001"));
    assert.equal(retriedCreate.id, task.id);
    assert.equal((await db.query("select count(*)::int as count from public.gla_tasks")).rows[0].count, 1);
    await db.query("update public.gla_task_manager_memberships set is_active=false where manager_id=$1 and employee_id=$2", [IDS.manager, IDS.employee]);
    assert.equal((await write(db, IDS.manager, "create", taskPayload(IDS.employee, "First task", "10000000-0000-4000-8000-000000000001"))).id, task.id);
    await db.query("update public.gla_task_manager_memberships set is_active=true where manager_id=$1 and employee_id=$2", [IDS.manager, IDS.employee]);
    await assert.rejects(() => write(db, IDS.otherManager, "update_planning", {
      task_id: task.id, version: 1, submission_deadline: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(), time_needed_minutes: 60
    }), /Only the original giver can edit task planning/);
    await assert.rejects(() => write(db, IDS.manager, "update_planning", { task_id: task.id, time_needed_minutes: 60 }), /Task version is required/);

    await assert.rejects(() => write(db, IDS.employee, "create", {
      ...taskPayload(IDS.employee, "Wrong approver self task", "10000000-0000-4000-8000-000000000003", new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString()),
      approver_id: IDS.otherManager
    }), /eligible linked manager approver/);
    const selfTask = await write(db, IDS.employee, "create", {
      ...taskPayload(IDS.employee, "Employee self task", "10000000-0000-4000-8000-000000000004", new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString()),
      approver_id: IDS.manager
    });
    assert.equal(selfTask.task_giver_id, IDS.employee);
    assert.equal(selfTask.approver_id, IDS.manager);
    const managerSelfTask = await write(db, IDS.otherManager, "create", {
      ...taskPayload(IDS.otherManager, "Manager without reports self task", "10000000-0000-4000-8000-000000000005", new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString())
    });
    assert.equal(managerSelfTask.assigned_to, IDS.otherManager);
    assert.equal(managerSelfTask.approver_id, IDS.admin);

    const second = await write(db, IDS.manager, "create", taskPayload(IDS.employee, "Second task", "10000000-0000-4000-8000-000000000002"));
    const started = await write(db, IDS.employee, "start", { task_id: task.id, version: 1 });
    assert.equal(started.status, "in_progress");
    await write(db, IDS.employee, "start", { task_id: task.id, version: 1 });
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_time_sessions where ended_at is null")).rows[0].count, 1);
    await assert.rejects(() => write(db, IDS.employee, "start", { task_id: second.id, version: 1 }), /currently running task/);
    const prepared = await write(db, IDS.employee, "stop_for_submission", { task_id: task.id, version: 2 });
    assert.equal(prepared.status, "in_progress");
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_time_sessions where task_id=$1 and ended_at is null", [task.id])).rows[0].count, 0);
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_events where task_id=$1 and event_type='submission_prepared'", [task.id])).rows[0].count, 1);

    const submitted = await write(db, IDS.employee, "submit", {
      task_id: task.id, version: 3, request_id: "20000000-0000-4000-8000-000000000001", execution_link: "https://example.test/deliverable"
    });
    assert.equal(submitted.status, "waiting_approval");
    assert.equal(submitted.submitted_at != null, true);
    const retry = await write(db, IDS.employee, "submit", {
      task_id: task.id, version: 4, request_id: "20000000-0000-4000-8000-000000000001", execution_link: "https://example.test/deliverable"
    });
    assert.equal(retry.submission.execution_link, "https://example.test/deliverable");
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_submissions where task_id=$1", [task.id])).rows[0].count, 1);
    await assert.rejects(() => write(db, IDS.otherManager, "approve", { task_id: task.id, version: 4 }), /not the approver/);

    const completed = await write(db, IDS.manager, "approve", { task_id: task.id, version: 4 });
    assert.equal(completed.status, "completed");
    const effort = await db.query("select count(*)::int as total, count(*) filter (where ended_at is null)::int as open from public.gla_task_time_sessions where task_id=$1", [task.id]);
    assert.deepEqual(effort.rows[0], { total: 1, open: 0 });
    const notificationTypes = await db.query("select notification_type from public.gla_task_notifications where task_id=$1 order by notification_type", [task.id]);
    assert.deepEqual(notificationTypes.rows.map(row => row.notification_type), ["approval", "approval", "assignment", "assignment", "submission"]);
    const employeeNotice = (await db.query("select id from public.gla_task_notifications where task_id=$1 and recipient_id=$2 order by created_at limit 1", [task.id, IDS.employee])).rows[0].id;
    assert.equal((await db.query("select public.gla_task_mark_notifications_read($1,array[$2]::uuid[]) as updated", [IDS.otherManager, employeeNotice])).rows[0].updated, 0);
    assert.equal((await db.query("select public.gla_task_mark_notifications_read($1,array[$2]::uuid[]) as updated", [IDS.employee, employeeNotice])).rows[0].updated, 1);
    await db.query("update public.gla_task_notifications set read_at=null where id=$1", [employeeNotice]);
    assert.equal((await db.query("select public.gla_task_mark_tab_events_seen($1,'my_tasks') as updated", [IDS.employee])).rows[0].updated >= 1, true);
    assert.equal((await db.query("select tab_seen_at is not null as seen,read_at is null as still_unread from public.gla_task_notifications where id=$1", [employeeNotice])).rows[0], { seen: true, still_unread: true });
    const managerSubmission = (await db.query("insert into public.gla_task_notifications(recipient_id,task_id,notification_type,details,dedupe_key) values($1,$2,'submission','{}','test-submission-tab-seen') returning id", [IDS.manager, task.id])).rows[0].id;
    assert.equal((await db.query("select public.gla_task_mark_tab_events_seen($1,'to_approve') as updated", [IDS.manager])).rows[0].updated >= 1, true);
    assert.equal((await db.query("select tab_seen_at is not null as seen from public.gla_task_notifications where id=$1", [managerSubmission])).rows[0].seen, true);
    await assert.rejects(() => db.query("select public.gla_task_mark_tab_events_seen($1,'to-approve')", [IDS.employee]), /Invalid GlaTask tab/);

    const reassignmentTask = await write(db, IDS.manager, "create", taskPayload(IDS.employee, "Reassignment test", "10000000-0000-4000-8000-000000000006"));
    await write(db, IDS.employee, "start", { task_id: reassignmentTask.id, version: 1 });
    await write(db, IDS.employee, "submit", { task_id: reassignmentTask.id, version: 2, request_id: "20000000-0000-4000-8000-000000000002", execution_link: "https://example.test/second" });
    const reassigned = await write(db, IDS.admin, "reassign", { task_id: reassignmentTask.id, version: 3, assigned_to: IDS.otherManager, reason: "Balance the allocation" });
    assert.equal(reassigned.status, "not_started");
    assert.equal(reassigned.task_giver_id, IDS.manager);
    assert.equal(reassigned.assigned_to, IDS.otherManager);
    assert.equal((await db.query("select decision from public.gla_task_submissions where task_id=$1", [reassignmentTask.id])).rows[0].decision, "superseded");
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_events where task_id=$1 and event_type='reassigned' and reason='Balance the allocation'", [reassignmentTask.id])).rows[0].count, 1);

    const reminderExpected = (await db.query(`with recipients as (
      select distinct t.id,r.recipient_id,t.submission_deadline from public.gla_tasks t
      cross join lateral unnest(array[t.assigned_to,t.task_giver_id]) as r(recipient_id)
      where t.submission_deadline is not null and t.status not in ('waiting_approval','completed','cancelled')
        and (t.submission_deadline at time zone 'Asia/Kolkata')::date <= (clock_timestamp() at time zone 'Asia/Kolkata')::date
    ) select count(*) filter (where (submission_deadline at time zone 'Asia/Kolkata')::date=(clock_timestamp() at time zone 'Asia/Kolkata')::date)::int as due_today,
      count(*) filter (where submission_deadline<=clock_timestamp())::int as overdue from recipients`)).rows[0];
    const reminders1 = await db.query("select public.gla_task_emit_due_reminders() as count");
    const reminders2 = await db.query("select public.gla_task_emit_due_reminders() as count");
    assert.equal(reminders1.rows[0].count, reminderExpected.due_today + reminderExpected.overdue);
    const dueTodayRows = await db.query(`select n.recipient_id,t.assigned_to,t.task_giver_id,n.details from public.gla_task_notifications n
      join public.gla_tasks t on t.id=n.task_id where n.details->>'reminder_kind'='due_today'`);
    assert.equal(dueTodayRows.rows.length, reminderExpected.due_today);
    for (const row of dueTodayRows.rows) {
      assert.ok([row.assigned_to, row.task_giver_id].includes(row.recipient_id));
      assert.ok(row.details.actor_id);
      assert.ok(row.details.recipient_roles.includes("assignee") || row.details.recipient_roles.includes("task_giver"));
    }
    assert.equal(reminders2.rows[0].count, 0);
    assert.equal((await db.query("select has_table_privilege('authenticated','public.gla_tasks','INSERT') as can_insert")).rows[0].can_insert, false);
  } finally {
    await db.close();
  }
});

test("legacy PostgreSQL migration preserves rows and flags incomplete values for admin review", {
  skip: !enginePath && "Set GLATASK_PGLITE_PATH to run isolated PostgreSQL coverage"
}, async () => {
  const db = await database();
  try {
    await db.exec(`create table public.gla_tasks (
      id uuid primary key default gen_random_uuid(), task_giver_id uuid not null references public.employee_users(id),
      assigned_to uuid not null references public.employee_users(id), task_name text not null, task_link text,
      submission_deadline timestamptz, time_needed_minutes integer check (time_needed_minutes is null or time_needed_minutes >= 0),
      status text not null default 'open' check (status in ('open','completed')), created_at timestamptz not null default now(),
      completed_at timestamptz, constraint gla_tasks_completion_time_check check ((status='open' and completed_at is null) or (status='completed' and completed_at is not null))
    );`);
    const legacyId = "30000000-0000-4000-8000-000000000001";
    await db.query(`insert into public.gla_tasks(id,task_giver_id,assigned_to,task_name,task_link,submission_deadline,time_needed_minutes,status)
      values($1,$2,$3,'Legacy task','https://example.test/legacy',now()+interval '1 day',0,'open')`, [legacyId, IDS.manager, IDS.employee]);
    await db.exec(SQL("migrations/20261207_gla_task_workflow.sql"));
    await db.exec(SQL("migrations/20261207_gla_task_workflow.sql"));
    await db.exec(SQL("gla_task_write_rpc.sql"));
    await db.exec(SQL("gla_task_admin_config_rpc.sql"));
    const before = (await db.query("select * from public.gla_tasks where id=$1", [legacyId])).rows[0];
    assert.equal(before.status, "not_started");
    assert.equal(before.legacy_review_required, true);
    assert.equal(before.task_giver_id, IDS.manager);
    assert.equal(before.assigned_to, IDS.employee);
    assert.equal(before.task_link, "https://example.test/legacy");
    assert.equal(before.original_time_needed_minutes, null);
    assert.equal(before.original_deadline_at.toISOString(), before.submission_deadline.toISOString());

    const fixed = await write(db, IDS.admin, "update_planning", {
      task_id: legacyId, version: 1, category: "Performance", time_needed_minutes: 45,
      approver_id: IDS.admin, reason: "Resolve incomplete legacy task values"
    });
    assert.equal(fixed.legacy_review_required, false);
    assert.equal(fixed.task_giver_id, IDS.manager);
    assert.equal(fixed.assigned_to, IDS.employee);
    assert.equal(fixed.time_needed_minutes, 45);
    assert.equal(fixed.original_time_needed_minutes, null);
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_events where task_id=$1 and event_type='planning_changed'", [legacyId])).rows[0].count, 1);
  } finally {
    await db.close();
  }
});

test("workflow acceptance covers Operations membership, rework, admin overrides and closure history", {
  skip: !enginePath && "Set GLATASK_PGLITE_PATH to run isolated PostgreSQL coverage"
}, async () => {
  const db = await database();
  try {
    await installFresh(db);
    await db.exec(SQL("gla_task_workbook_membership_seed.sql"));
    const sweta = "7477e25a-9724-4fa0-9498-891204d2e064";
    const sujit = "23e2a282-8b64-4703-8c8e-89d11e9d6f6c";
    const originalDeadline = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    const task = await write(db, sweta, "create", {
      ...taskPayload(sujit, "Operations task", "40000000-0000-4000-8000-000000000001", originalDeadline),
      category: "Operations"
    });
    assert.equal(task.task_giver_id, sweta);
    assert.equal(task.approver_id, sweta);
    assert.ok(task.assignment_membership_id);
    await assert.rejects(() => write(db, sweta, "create", {
      ...taskPayload(sujit, "Wrong category", "40000000-0000-4000-8000-000000000002"), category: "Performance"
    }), /No active manager membership/);
    await db.query("update public.gla_task_manager_memberships set is_active=false where id=$1", [task.assignment_membership_id]);
    await assert.rejects(() => write(db, sweta, "create", {
      ...taskPayload(sujit, "Inactive link", "40000000-0000-4000-8000-000000000003"), category: "Operations"
    }), /No active manager membership/);
    await db.query("update public.gla_task_manager_memberships set is_active=true where id=$1", [task.assignment_membership_id]);

    const revisedDeadline = new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString();
    const revised = await write(db, sweta, "update_planning", {
      task_id: task.id, version: 1, submission_deadline: revisedDeadline, time_needed_minutes: 50, reason: "Adjust commitment"
    });
    assert.equal(revised.task_giver_id, sweta);
    assert.equal(new Date(revised.original_deadline_at).toISOString(), new Date(originalDeadline).toISOString());
    assert.equal(revised.original_time_needed_minutes, 30);
    await write(db, sujit, "start", { task_id: task.id, version: 2 });
    await assert.rejects(() => write(db, sweta, "update_planning", {
      task_id: task.id, version: 2, time_needed_minutes: 65, reason: "Stale update"
    }), /changed elsewhere/);
    await write(db, sujit, "stop_for_submission", { task_id: task.id, version: 3 });
    await write(db, sujit, "submit", { task_id: task.id, version: 4, request_id: "50000000-0000-4000-8000-000000000001", execution_link: "https://example.test/version-1" });
    await write(db, sweta, "request_changes", { task_id: task.id, version: 5, feedback: "Please correct the labels" });
    await write(db, sujit, "start", { task_id: task.id, version: 6 });
    await write(db, sujit, "stop_for_submission", { task_id: task.id, version: 7 });
    await write(db, sujit, "submit", { task_id: task.id, version: 8, request_id: "50000000-0000-4000-8000-000000000002", execution_link: "https://example.test/version-2" });
    await db.query("update public.gla_task_submissions set submitted_at=clock_timestamp()-interval '2 hours' where request_id='50000000-0000-4000-8000-000000000002'");
    await db.query("update public.gla_tasks set submission_deadline=clock_timestamp()-interval '1 hour' where id=$1", [task.id]);
    await write(db, sweta, "approve", { task_id: task.id, version: 9 });
    const completed = (await db.query("select status,task_giver_id,original_deadline_at,original_time_needed_minutes,completed_at from public.gla_tasks where id=$1", [task.id])).rows[0];
    assert.equal(completed.status, "completed");
    assert.equal(completed.task_giver_id, sweta);
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_submissions where task_id=$1", [task.id])).rows[0].count, 2);
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_time_sessions where task_id=$1 and ended_at is not null", [task.id])).rows[0].count, 2);
    const delivery = (await db.query("select s.submitted_at,t.submission_deadline,t.completed_at from public.gla_task_submissions s join public.gla_tasks t on t.id=s.task_id where s.request_id='50000000-0000-4000-8000-000000000002'" )).rows[0];
    assert.ok(delivery.submitted_at < delivery.submission_deadline);
    assert.ok(delivery.completed_at > delivery.submission_deadline);

    const adminEdit = await write(db, IDS.admin, "update_planning", {
      task_id: task.id, version: 10, category: "Technology", submission_deadline: new Date(Date.now() + 5 * 60 * 60 * 1000).toISOString(), time_needed_minutes: 75, reason: "Correct category and commitments"
    });
    assert.equal(adminEdit.task_giver_id, sweta);
    assert.equal(adminEdit.assigned_to, sujit);
    assert.equal(adminEdit.category, "Technology");
    assert.equal(adminEdit.assignment_membership_id, null);
    const reopened = await write(db, IDS.admin, "reopen", { task_id: task.id, version: 11, new_status: "needs_changes", reason: "Reopen for a follow-up" });
    assert.equal(reopened.status, "needs_changes");
    assert.ok(reopened.completed_at);

    const reassignment = await write(db, sweta, "create", {
      ...taskPayload(sujit, "Approver reassignment", "40000000-0000-4000-8000-000000000004"), category: "Operations"
    });
    const reassigned = await write(db, IDS.admin, "reassign", {
      task_id: reassignment.id, version: 1, assigned_to: sweta, reason: "Move work to its current approver"
    });
    assert.equal(reassigned.task_giver_id, sweta);
    assert.equal(reassigned.assigned_to, sweta);
    assert.equal(reassigned.approver_id, IDS.admin);
    assert.equal(reassigned.status, "not_started");

    const cancelRequestTask = await write(db, sweta, "create", {
      ...taskPayload(sujit, "Cancellation request", "40000000-0000-4000-8000-000000000005"), category: "Operations"
    });
    await write(db, sujit, "request_cancel", { task_id: cancelRequestTask.id, version: 1, comment: "Blocked by a dependency", reason: "Blocked by a dependency" });
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_events where task_id=$1 and event_type='request_cancel'", [cancelRequestTask.id])).rows[0].count, 1);
    const cancelled = await write(db, IDS.admin, "cancel", { task_id: cancelRequestTask.id, version: 1, reason: "Admin closes after review" });
    assert.equal(cancelled.status, "cancelled");
    const cancellationTime = cancelled.cancelled_at;
    const reopenedCancelled = await write(db, IDS.admin, "reopen", { task_id: cancelRequestTask.id, version: 2, new_status: "not_started", reason: "Work is active again" });
    assert.equal(reopenedCancelled.status, "not_started");
    assert.equal(new Date(reopenedCancelled.cancelled_at).toISOString(), new Date(cancellationTime).toISOString());

    const adminSelf = await write(db, IDS.admin, "create", {
      ...taskPayload(IDS.admin, "Admin self task", "40000000-0000-4000-8000-000000000006"), category: "Technology", task_giver_id: IDS.manager
    });
    assert.equal(adminSelf.task_giver_id, IDS.admin);
    assert.equal(adminSelf.approver_id, IDS.admin);
    await write(db, IDS.admin, "start", { task_id: adminSelf.id, version: 1 });
    await write(db, IDS.admin, "stop_for_submission", { task_id: adminSelf.id, version: 2 });
    await write(db, IDS.admin, "submit", { task_id: adminSelf.id, version: 3, request_id: "50000000-0000-4000-8000-000000000003", execution_link: "https://example.test/admin-self" });
    await write(db, IDS.admin, "approve", { task_id: adminSelf.id, version: 4 });
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_events where task_id=$1 and event_type='admin_self_completed'", [adminSelf.id])).rows[0].count, 1);
  } finally {
    await db.close();
  }
});
