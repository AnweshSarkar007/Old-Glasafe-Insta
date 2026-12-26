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
  tech: "00000000-0000-4000-8000-000000000004",
  admin: "7c78167a-0f1d-493a-abdc-d103eacfbb2d"
};
const WORKBOOK_USERS = [
  ["496c29e7-5879-4da1-bc32-be3eea772ff6", "Subhadeep Chakraborty"],
  ["d3a503f3-d258-40a7-bd10-a2317fd540c1", "Trishita Nandi"],
  ["38149885-07f6-445e-a2bc-9f8dac5749f8", "Abhishek Bania"],
  ["b1ac8bdd-c081-4102-937d-702dd5c360c0", "Ishita Chakraborty"],
  ["ac15b3cb-3872-4fd5-8008-662541d0ca73", "Megha Paul"],
  ["6c7bc3d0-fbc7-4be6-82f0-62f9bb346a9d", "Soumyadip Kar"],
  ["df1ec7d7-0867-4afb-86b8-f2d5bd3bccf2", "Hemangi Thakkar"],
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
  ["6fe0cf78-e265-476f-94de-e50061c66d63", "Anwesh Sarkar"],
  ["acc4f9de-a3a6-47f9-a970-39c77dcdf428", "Pragna"],
  ["24fc0ec2-1d6b-4f93-a4e7-273588c9b393", "Utsav"]
];

async function database() {
  const { PGlite } = require(enginePath);
  const db = new PGlite();
  await db.exec("CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;");
  await db.exec(`CREATE TABLE public.employee_users (
    id uuid PRIMARY KEY, employee_name text NOT NULL, email text NOT NULL UNIQUE,
    is_active boolean NOT NULL DEFAULT true, user_role text NOT NULL DEFAULT 'EMPLOYEE', designation text
  );`);
  await db.query(`INSERT INTO public.employee_users(id,employee_name,email,user_role) VALUES
    ($1,'Manager One','manager@example.test','MANAGER'),
    ($2,'Employee One','employee@example.test','EMPLOYEE'),
    ($3,'Manager Two','other-manager@example.test','MANAGER'),
    ($4,'Anshul Choukhany','anshul@glasafe.com','ADMIN')`, [IDS.manager, IDS.employee, IDS.otherManager, IDS.admin]);
  await db.query("insert into public.employee_users(id,employee_name,email,user_role,designation) values($1,'Tech User','tech@example.test','EMPLOYEE','Technology')", [IDS.tech]);
  for (const [id, name] of WORKBOOK_USERS) {
    await db.query("insert into public.employee_users(id,employee_name,email,user_role) values($1,$2,$3,'EMPLOYEE')", [id, name, `${id}@example.test`]);
  }
  return db;
}

async function write(db, actor, action, payload) {
  const { rows } = await db.query("select public.gla_task_write($1::uuid,$2::text,$3::jsonb) as result", [actor, action, JSON.stringify(payload)]);
  return rows[0].result;
}


async function endSessionForFixture(db, taskId, workerId) {
  await db.query("update public.gla_task_time_sessions set ended_at=clock_timestamp() where task_id=$1 and worker_id=$2 and ended_at is null", [taskId, workerId]);
  await db.query("update public.gla_tasks set updated_at=clock_timestamp(),version=version+1 where id=$1", [taskId]);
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
    assert.equal(seeded.rows[0].count, 37); // 36 prepared workbook links plus this test's isolated fixture link
    const pragnaLinks = (await db.query("select manager_id,category,team_key from public.gla_task_manager_memberships where employee_id=$1 and is_active order by manager_id", ["acc4f9de-a3a6-47f9-a970-39c77dcdf428"])).rows;
    assert.deepEqual(pragnaLinks, [
      { manager_id: "38149885-07f6-445e-a2bc-9f8dac5749f8", category: "E-Commerce", team_key: "content" },
      { manager_id: "496c29e7-5879-4da1-bc32-be3eea772ff6", category: "Performance", team_key: "content" },
      { manager_id: "d3a503f3-d258-40a7-bd10-a2317fd540c1", category: "Socials", team_key: "content" }
    ]);
    const utsavLinks = (await db.query("select manager_id,category from public.gla_task_manager_memberships where employee_id=$1 and is_active order by manager_id", ["24fc0ec2-1d6b-4f93-a4e7-273588c9b393"])).rows;
    assert.deepEqual(utsavLinks, [
      { manager_id: "496c29e7-5879-4da1-bc32-be3eea772ff6", category: "Performance" },
      { manager_id: "d3a503f3-d258-40a7-bd10-a2317fd540c1", category: "Socials" }
    ]);
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_manager_memberships where lower(source_team)='video editor' and is_active")).rows[0].count, 0);
    assert.equal((await db.query("select count(*)::int as count from public.employee_users where lower(employee_name)='video editor'")).rows[0].count, 0);
    for (const [managerId, expectedCount] of [
      ["496c29e7-5879-4da1-bc32-be3eea772ff6", 9],
      ["38149885-07f6-445e-a2bc-9f8dac5749f8", 6],
      ["d3a503f3-d258-40a7-bd10-a2317fd540c1", 9],
      ["7477e25a-9724-4fa0-9498-891204d2e064", 10],
      [IDS.admin, 2]
    ]) {
      assert.equal((await db.query("select count(*)::int as count from public.gla_task_manager_memberships where manager_id=$1 and is_active", [managerId])).rows[0].count, expectedCount);
    }
    assert.deepEqual((await db.query("select gla_task_role,gla_task_categories from public.employee_users where id='7477e25a-9724-4fa0-9498-891204d2e064'")).rows[0], { gla_task_role: "MANAGER", gla_task_categories: ["Operations"] });
    for (const [managerId, category] of [
      ["496c29e7-5879-4da1-bc32-be3eea772ff6", "Performance"],
      ["38149885-07f6-445e-a2bc-9f8dac5749f8", "E-Commerce"],
      ["d3a503f3-d258-40a7-bd10-a2317fd540c1", "Socials"],
      ["7477e25a-9724-4fa0-9498-891204d2e064", "Operations"]
    ]) {
      const manager = (await db.query("select gla_task_role,gla_task_categories from public.employee_users where id=$1", [managerId])).rows[0];
      assert.deepEqual(manager, { gla_task_role: "MANAGER", gla_task_categories: [category] });
    }
    assert.ok((await db.query("select count(*)::int as count from public.gla_task_manager_memberships where manager_id='7477e25a-9724-4fa0-9498-891204d2e064' and team_key='design' and category='Operations' and is_active")).rows[0].count > 0);
    const employeeRoleReason = "Grant test employee access through Admin configuration";
    await db.query("select public.gla_task_admin_config($1,'set_user_role',$2::jsonb)", [IDS.admin, JSON.stringify({ user_id: IDS.employee, gla_task_role: "EMPLOYEE", gla_task_categories: [], reason: employeeRoleReason })]);
    const roleAudit = (await db.query("select reason,details from public.gla_task_events where subject_type='employee' and subject_id=$1 and event_type='admin_config_role'", [IDS.employee])).rows[0];
    assert.equal(roleAudit.reason, employeeRoleReason);
    assert.equal(roleAudit.details.before.role, null);
    assert.equal(roleAudit.details.after.role, "EMPLOYEE");
    assert.deepEqual(roleAudit.details.after.categories, []);
    await assert.rejects(() => db.query("select public.gla_task_admin_config($1,'set_user_role',$2::jsonb)", [IDS.admin, JSON.stringify({ user_id: IDS.tech, gla_task_role: "MANAGER", gla_task_categories: ["Technology"], reason: "Attempt Tech downgrade" })]), /Tech-designated accounts must have the GlaTask Admin role/);
    assert.equal((await db.query("select gla_task_role from public.employee_users where id=$1", [IDS.tech])).rows[0].gla_task_role, null);
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_events where subject_id=$1 and event_type='admin_config_role'", [IDS.tech])).rows[0].count, 0);
    await db.query("select public.gla_task_admin_config($1,'set_user_role',$2::jsonb)", [IDS.admin, JSON.stringify({ user_id: IDS.tech, gla_task_role: "ADMIN", gla_task_categories: [], reason: "Grant Tech GlaTask Admin access" })]);
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_manager_memberships where manager_id=$1 and category='Technology' and is_active", [IDS.tech])).rows[0].count, 0);
    await assert.rejects(() => db.query("select public.gla_task_admin_config($1,'revoke_user_role',$2::jsonb)", [IDS.admin, JSON.stringify({ user_id: IDS.tech, reason: "Attempt Tech role revoke" })]), /Tech-designated Admin roles cannot be revoked/);
    assert.equal((await db.query("select gla_task_role from public.employee_users where id=$1", [IDS.tech])).rows[0].gla_task_role, "ADMIN");
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_events where subject_id=$1 and event_type='admin_config_role_revoked'", [IDS.tech])).rows[0].count, 0);
    await assert.rejects(() => db.query("select public.gla_task_admin_config($1,'set_user_role',$2::jsonb)", [IDS.employee, JSON.stringify({ user_id: IDS.otherManager, gla_task_role: "EMPLOYEE", gla_task_categories: [], reason: "Attempt unauthorized role change" })]), /GlaTask admin access required/);
    await assert.rejects(() => db.query("select public.gla_task_admin_config($1,'upsert_membership',$2::jsonb)", [IDS.employee, JSON.stringify({ manager_id: IDS.manager, employee_id: IDS.otherManager, team_key: "unauthorized_test", source_division: "TEST", source_team: "Unauthorized", category: "Performance", is_active: true, reason: "Attempt unauthorized membership change" })]), /GlaTask admin access required/);
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_events where actor_id=$1 and event_type like 'admin_config_%'", [IDS.employee])).rows[0].count, 0);
    assert.equal((await db.query("select gla_task_role from public.employee_users where id=$1", [IDS.otherManager])).rows[0].gla_task_role, "MANAGER");
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_manager_memberships where team_key='unauthorized_test'")).rows[0].count, 0);
    const membershipAudit = (await db.query(`select e.reason,e.details from public.gla_task_events e
      join public.gla_task_manager_memberships m on e.subject_type='membership' and e.subject_id=m.id
      where m.manager_id='496c29e7-5879-4da1-bc32-be3eea772ff6' and m.employee_id='c83aaacf-2fed-42d6-93a6-d471b25db7d8' and e.event_type='admin_config_membership'`)).rows[0];
    assert.equal(membershipAudit.reason, "Seed mapped workbook relationship: Subhadeep / Arunima");
    assert.equal(membershipAudit.details.before, null);
    assert.equal(membershipAudit.details.after.category, "Performance");
    assert.ok((await db.query("select count(*)::int as count from public.gla_task_manager_memberships where manager_id='496c29e7-5879-4da1-bc32-be3eea772ff6' and is_active")).rows[0].count > 1);
    await db.query("update public.employee_users set gla_task_categories=array['Technology'] where id=$1", [IDS.employee]);
    await assert.rejects(() => write(db, IDS.employee, "create", {
      ...taskPayload(IDS.employee, "Forged employee category", "10000000-0000-4000-8000-000000000007"), category: "Technology", approver_id: IDS.manager
    }), /cannot assign a task in this category/);
    await db.query("update public.employee_users set gla_task_categories='{}' where id=$1", [IDS.employee]);
    await assert.rejects(() => db.query("select public.gla_task_admin_config($1,'set_user_role',$2::jsonb)", [IDS.admin, JSON.stringify({ user_id: IDS.employee, gla_task_role: "EMPLOYEE", gla_task_categories: ["Technology"], reason: "Invalid employee category" })]), /Only manager accounts can have GlaTask categories/);
    await assert.rejects(() => write(db, IDS.employee, "create", {
      ...taskPayload(IDS.otherManager, "Employee coworker assignment", "10000000-0000-4000-8000-000000000030")
    }), /You are not authorised to assign tasks to this employee under the selected category\./);
    const orphanId = "10000000-0000-4000-8000-000000000031";
    await db.query("insert into public.employee_users(id,employee_name,email,user_role) values($1,'Unlinked employee','unlinked@example.test','EMPLOYEE')", [orphanId]);
    await assert.rejects(() => db.query("select public.gla_task_admin_config($1,'set_user_role',$2::jsonb)", [IDS.admin, JSON.stringify({ user_id: orphanId, gla_task_role: "EMPLOYEE", gla_task_categories: [], reason: "Grant unlinked employee test role" })]), /Employee access requires at least one active Admin-maintained manager link/);
    await db.query("update public.employee_users set gla_task_role='EMPLOYEE' where id=$1", [orphanId]); // simulate a legacy-invalid role row
    await assert.rejects(() => write(db, orphanId, "create", {
      ...taskPayload(orphanId, "Unlinked employee self assignment", "10000000-0000-4000-8000-000000000032")
    }), /You cannot assign a task in this category/);
    await db.query("select public.gla_task_admin_config($1,'set_user_role',$2::jsonb)", [IDS.admin, JSON.stringify({ user_id: IDS.otherManager, gla_task_role: "MANAGER", gla_task_categories: ["Performance", "Socials"], reason: "Add second self-work category to test manager" })]);
    const secondManagerLink = (await db.query(`insert into public.gla_task_manager_memberships(manager_id,employee_id,team_key,source_division,source_team,category,is_active)
      values($1,$2,'socials_test','TEST','Socials test','Socials',true) returning id`, [IDS.otherManager, IDS.employee])).rows[0].id;
    const techTask = await write(db, IDS.tech, "create", {
      ...taskPayload(IDS.otherManager, "Tech cross-category task", "10000000-0000-4000-8000-000000000036"), category: "Socials", approver_id: IDS.otherManager
    });
    assert.equal(techTask.assigned_to, IDS.otherManager);
    assert.equal(techTask.approver_id, IDS.admin);
    await db.query("update public.employee_users set is_active=false where id=$1", [IDS.admin]);
    await assert.rejects(() => write(db, IDS.tech, "create", {
      ...taskPayload(IDS.employee, "Tech delegation requires reason", "10000000-0000-4000-8000-000000000037"), category: "Socials", approver_id: IDS.otherManager
    }), /Provide a reason for delegating because Anshul is unavailable/);
    const delegatedTechTask = await write(db, IDS.tech, "create", {
      ...taskPayload(IDS.employee, "Tech delegated reviewer", "10000000-0000-4000-8000-000000000038"), category: "Socials", approver_id: IDS.otherManager, reason: "Anshul unavailable; delegate to linked category manager"
    });
    assert.equal(delegatedTechTask.approver_id, IDS.otherManager);
    await db.query("update public.employee_users set is_active=true where id=$1", [IDS.admin]);
    const createdEventsBeforeFailure = (await db.query("select count(*)::int as count from public.gla_task_events where event_type='created'")).rows[0].count;
    await db.exec(`create or replace function public.gla_test_reject_notification() returns trigger language plpgsql as $$
      begin raise exception 'injected notification write failure'; end; $$;
      create trigger gla_test_reject_notification before insert on public.gla_task_notifications
      for each row execute function public.gla_test_reject_notification();`);
    await assert.rejects(() => write(db, IDS.manager, "create", taskPayload(IDS.employee, "Rolled back assignment", "70000000-0000-4000-8000-000000000001")), /injected notification write failure/);
    assert.equal((await db.query("select count(*)::int as count from public.gla_tasks where creation_request_id='70000000-0000-4000-8000-000000000001'")).rows[0].count, 0);
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_events where event_type='created'")).rows[0].count, createdEventsBeforeFailure);
    await db.exec("drop trigger gla_test_reject_notification on public.gla_task_notifications; drop function public.gla_test_reject_notification();");
    const afterFailedCreate = await write(db, IDS.manager, "create", taskPayload(IDS.employee, "Rolled back assignment", "70000000-0000-4000-8000-000000000001"));
    assert.equal(afterFailedCreate.task_name, "Rolled back assignment");
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_events where task_id=$1 and event_type='created'", [afterFailedCreate.id])).rows[0].count, 1);
    const task = await write(db, IDS.manager, "create", taskPayload(IDS.employee, "First task", "10000000-0000-4000-8000-000000000001"));
    assert.equal(task.category, "Performance");
    assert.equal(task.approver_id, IDS.manager);
    await assert.rejects(() => write(db, IDS.otherManager, "reassign", {
      task_id: task.id, version: 1, assigned_to: IDS.employee, reason: "Non-giver reassign attempt"
    }), /Only the original giver or admin can reassign/);
    await assert.rejects(() => write(db, IDS.manager, "reassign", {
      task_id: task.id, version: 1, assigned_to: IDS.otherManager
    }), /Reassignment reason is required/);
    assert.deepEqual((await db.query("select assigned_to,status,version from public.gla_tasks where id=$1", [task.id])).rows[0], {
      assigned_to: IDS.employee, status: "not_started", version: 1
    });
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_events where task_id=$1 and event_type='reassigned'", [task.id])).rows[0].count, 0);
    await assert.rejects(() => write(db, IDS.manager, "create", {
      ...taskPayload(IDS.employee, "Wrong manager category", "10000000-0000-4000-8000-000000000035"), category: "Socials"
    }), /You are not authorised to assign tasks to this employee under the selected category\./);
    const retriedCreate = await write(db, IDS.manager, "create", taskPayload(IDS.employee, "First task", "10000000-0000-4000-8000-000000000001"));
    assert.equal(retriedCreate.id, task.id);
    const separateAssignment = await write(db, IDS.manager, "create", taskPayload(IDS.employee, "Independent repeat assignment", "10000000-0000-4000-8000-000000000039"));
    assert.notEqual(separateAssignment.id, task.id);
    assert.equal((await db.query("select count(*)::int as count from public.gla_tasks where id in ($1,$2)", [task.id, separateAssignment.id])).rows[0].count, 2);
    assert.equal((await db.query("select count(*)::int as count from public.gla_tasks")).rows[0].count, 5);
    const maxFieldsTask = await write(db, IDS.admin, "create", {
      ...taskPayload(IDS.employee, "T".repeat(50), "60000000-0000-4000-8000-000000000001"), time_needed_minutes: 7200
    });
    assert.equal(maxFieldsTask.task_name.length, 50);
    assert.equal(maxFieldsTask.time_needed_minutes, 7200);
    const invalidPayloads = [
      ["missing category", { ...taskPayload(IDS.employee, "Missing category", "60000000-0000-4000-8000-000000000002"), category: null }, /Choose a valid task category/],
      ["missing recipient", { ...taskPayload(null, "Missing recipient", "60000000-0000-4000-8000-000000000003") }, /Choose an active employee with GlaTask access/],
      ["multiple recipients", { ...taskPayload([IDS.employee, IDS.otherManager], "Multiple recipients", "60000000-0000-4000-8000-000000000004") }],
      ["blank name", { ...taskPayload(IDS.employee, " ", "60000000-0000-4000-8000-000000000005") }, /Task name must contain 1 to 50 characters/],
      ["long name", { ...taskPayload(IDS.employee, "T".repeat(51), "60000000-0000-4000-8000-000000000006") }, /Task name must contain 1 to 50 characters/],
      ["missing deadline", { ...taskPayload(IDS.employee, "Missing deadline", "60000000-0000-4000-8000-000000000007"), submission_deadline: null }, /Submission deadline is required/],
      ["past deadline", { ...taskPayload(IDS.employee, "Past deadline", "60000000-0000-4000-8000-000000000008", new Date(Date.now() - 60_000).toISOString()) }, /Submission deadline must be in the future/],
      ["missing estimate", { ...taskPayload(IDS.employee, "Missing estimate", "60000000-0000-4000-8000-000000000009"), time_needed_minutes: null }, /Time needed must be between 1 and 7,200 minutes/],
      ...[0, -1, 7201, 1.5].map((estimate, index) => [`estimate ${estimate}`, { ...taskPayload(IDS.employee, `Invalid estimate ${index}`, `60000000-0000-4000-8000-${String(index + 10).padStart(12, "0")}`), time_needed_minutes: estimate }])
    ];
    for (const [label, payload, expected] of invalidPayloads) {
      await assert.rejects(() => write(db, IDS.admin, "create", payload), expected || (error => Boolean(error)), label);
    }
    const duplicateTask = await write(db, IDS.admin, "create", taskPayload(IDS.employee, "Exact duplicate title", "60000000-0000-4000-8000-000000000020"));
    await assert.rejects(() => write(db, IDS.admin, "create", taskPayload(IDS.employee, "Exact duplicate title", "60000000-0000-4000-8000-000000000021")), /This exact task name already exists for that employee/);
    assert.equal((await db.query("select count(*)::int as count from public.gla_tasks where task_name='Exact duplicate title' and assigned_to=$1", [IDS.employee])).rows[0].count, 1);
    assert.equal(duplicateTask.assigned_to, IDS.employee);
    const optionalBriefTask = await write(db, IDS.admin, "create", {
      ...taskPayload(IDS.employee, "Optional brief link", "10000000-0000-4000-8000-000000000020"), task_link: null
    });
    assert.equal(optionalBriefTask.task_link, null);
    const maxBriefPrefix = "https://outside.example/";
    const maxBriefUrl = `${maxBriefPrefix}${"x".repeat(2048 - maxBriefPrefix.length)}`;
    assert.equal(maxBriefUrl.length, 2048);
    const maxBriefTask = await write(db, IDS.admin, "create", {
      ...taskPayload(IDS.employee, "Maximum length brief link", "10000000-0000-4000-8000-000000000021"), task_link: maxBriefUrl
    });
    assert.equal(maxBriefTask.task_link, maxBriefUrl);
    for (const [name, requestId, taskLink] of [
      ["Over-limit brief link", "10000000-0000-4000-8000-000000000022", `${maxBriefUrl}x`],
      ["Credential brief link", "10000000-0000-4000-8000-000000000023", "https://worker:secret@outside.example/proof"],
      ["Non-HTTP brief link", "10000000-0000-4000-8000-000000000024", "ftp://outside.example/file"]
    ]) {
      await assert.rejects(() => write(db, IDS.admin, "create", {
        ...taskPayload(IDS.employee, name, requestId), task_link: taskLink
      }), /Task link must be an HTTP or HTTPS URL/);
    }
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_manager_memberships where employee_id=$1 and category='Technology' and is_active", [IDS.employee])).rows[0].count, 0);
    const adminPersonalTask = await write(db, IDS.admin, "create", {
      ...taskPayload(IDS.employee, "Admin personal assignment", "10000000-0000-4000-8000-000000000008"), category: "Technology"
    });
    assert.equal(adminPersonalTask.task_giver_id, IDS.admin);
    assert.equal(adminPersonalTask.assigned_to, IDS.employee);
    assert.equal(adminPersonalTask.approver_id, IDS.admin);
    await db.query("update public.gla_task_manager_memberships set is_active=false where manager_id=$1 and employee_id=$2", [IDS.manager, IDS.employee]);
    assert.equal((await write(db, IDS.manager, "create", taskPayload(IDS.employee, "First task", "10000000-0000-4000-8000-000000000001"))).id, task.id);
    await db.query("update public.gla_task_manager_memberships set is_active=true where manager_id=$1 and employee_id=$2", [IDS.manager, IDS.employee]);
    await assert.rejects(() => write(db, IDS.otherManager, "update_planning", {
      task_id: task.id, version: 1, submission_deadline: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(), time_needed_minutes: 60
    }), /Only the original giver can edit task planning/);
    await assert.rejects(() => write(db, IDS.manager, "update_planning", { task_id: task.id, time_needed_minutes: 60 }), /Task version is required/);

    const forgedReviewerTask = await write(db, IDS.employee, "create", {
      ...taskPayload(IDS.employee, "Forged reviewer self task", "10000000-0000-4000-8000-000000000003", new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString()),
      approver_id: IDS.otherManager
    });
    assert.equal(forgedReviewerTask.approver_id, null);
    const selfTask = await write(db, IDS.employee, "create", {
      ...taskPayload(IDS.employee, "Employee self task", "10000000-0000-4000-8000-000000000004", new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString()),
      approver_id: IDS.manager
    });
    assert.equal(selfTask.task_giver_id, IDS.employee);
    assert.equal(selfTask.approver_id, null);
    assert.equal(selfTask.category, "Performance");
    assert.notEqual(selfTask.assignment_membership_id, secondManagerLink);
    const selfAssignmentNotice = (await db.query("select recipient_id,details from public.gla_task_notifications where task_id=$1 and notification_type='assignment'", [selfTask.id])).rows[0];
    assert.equal(selfAssignmentNotice.recipient_id, IDS.manager);
    assert.deepEqual(selfAssignmentNotice.details.recipient_roles, ["category_manager"]);
    const linkedManagerTask = await write(db, IDS.admin, "create", {
      ...taskPayload(IDS.employee, "Linked manager correction denied", "10000000-0000-4000-8000-000000000034"), category: "Socials"
    });
    await write(db, IDS.employee, "start", { task_id: linkedManagerTask.id, version: 1 });
    await endSessionForFixture(db, linkedManagerTask.id, IDS.employee);
    const linkedManagerSession = (await db.query("select id,ended_at from public.gla_task_time_sessions where task_id=$1", [linkedManagerTask.id])).rows[0];
    await assert.rejects(() => write(db, IDS.otherManager, "correct_session", {
      task_id: linkedManagerTask.id, version: 3, session_id: linkedManagerSession.id, ended_at: linkedManagerSession.ended_at
    }), /Only the task-giving Manager or a GlaTask Admin may correct session time/);
    await write(db, IDS.employee, "start", { task_id: selfTask.id, version: 1 });
    const selfSubmitted = await write(db, IDS.employee, "submit", { task_id: selfTask.id, version: 2, request_id: "20000000-0000-4000-8000-000000000010", proof_text: "Employee self-work complete" });
    assert.equal(selfSubmitted.status, "completed");
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_notifications where task_id=$1 and notification_type='approval' and recipient_id=$2", [selfTask.id, IDS.manager])).rows[0].count, 1);
    const managerSelfTask = await write(db, IDS.otherManager, "create", {
      ...taskPayload(IDS.otherManager, "Manager without reports self task", "10000000-0000-4000-8000-000000000005", new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString())
    });
    assert.equal(managerSelfTask.assigned_to, IDS.otherManager);
    assert.equal(managerSelfTask.approver_id, null);
    await write(db, IDS.otherManager, "start", { task_id: managerSelfTask.id, version: 1 });
    const managerSelfSubmitted = await write(db, IDS.otherManager, "submit", { task_id: managerSelfTask.id, version: 2, request_id: "20000000-0000-4000-8000-000000000011", proof_text: "Manager self-work complete" });
    assert.equal(managerSelfSubmitted.status, "completed");

    const second = await write(db, IDS.manager, "create", taskPayload(IDS.employee, "Second task", "10000000-0000-4000-8000-000000000002"));
    const missingSessionTask = await write(db, IDS.manager, "create", taskPayload(IDS.employee, "Submission requires recorded work", "10000000-0000-4000-8000-000000000031"));
    await db.query("update public.gla_tasks set status='in_progress',version=version+1 where id=$1", [missingSessionTask.id]);
    await assert.rejects(() => write(db, IDS.employee, "submit", {
      task_id: missingSessionTask.id, version: 2, request_id: "20000000-0000-4000-8000-000000000021", proof_text: "Proof without a session"
    }), /Start the task before submitting/);
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_submissions where task_id=$1", [missingSessionTask.id])).rows[0].count, 0);
    const retainedAccessTask = await write(db, IDS.manager, "create", taskPayload(IDS.employee, "Existing work after link ends", "10000000-0000-4000-8000-000000000025"));
    const noPauseTask = await write(db, IDS.manager, "create", taskPayload(IDS.employee, "No pause and fresh start", "10000000-0000-4000-8000-000000000028"));
    await assert.rejects(() => write(db, IDS.manager, "start", { task_id: noPauseTask.id, version: 1 }), /Only the current assignee can work on this task/);
    assert.equal((await write(db, IDS.employee, "start", { task_id: noPauseTask.id, version: 1 })).status, "in_progress");
    await assert.rejects(() => write(db, IDS.employee, "pause", { task_id: noPauseTask.id, version: 2 }), /Pausing and resuming work are disabled/);
    await assert.rejects(() => write(db, IDS.employee, "resume", { task_id: noPauseTask.id, version: 2 }), /Pausing and resuming work are disabled/);
    assert.equal((await db.query("select count(*)::int as total, count(*) filter (where ended_at is null)::int as open from public.gla_task_time_sessions where task_id=$1", [noPauseTask.id])).rows[0].open, 1);
    await endSessionForFixture(db, noPauseTask.id, IDS.employee);
    assert.equal((await write(db, IDS.employee, "start", { task_id: noPauseTask.id, version: 3 })).status, "in_progress");
    assert.deepEqual((await db.query("select count(*)::int as total, count(*) filter (where ended_at is null)::int as open from public.gla_task_time_sessions where task_id=$1", [noPauseTask.id])).rows[0], { total: 2, open: 1 });
    await endSessionForFixture(db, noPauseTask.id, IDS.employee);
    assert.deepEqual((await db.query("select count(*)::int as total, count(*) filter (where ended_at is null)::int as open from public.gla_task_time_sessions where task_id=$1", [noPauseTask.id])).rows[0], { total: 2, open: 0 });
    const managerControlTask = await write(db, IDS.manager, "create", taskPayload(IDS.employee, "Giver control after link ends", "10000000-0000-4000-8000-000000000026"));
    const departedWorkerTask = await write(db, IDS.manager, "create", taskPayload(IDS.employee, "Departed worker reassignment", "10000000-0000-4000-8000-000000000027"));
    await db.query(`insert into public.gla_task_time_sessions(task_id,worker_id,started_at,ended_at)
      values($1,$2,now()-interval '1 hour',now()-interval '30 minutes')`, [departedWorkerTask.id, IDS.employee]);
    await db.query(`insert into public.gla_task_manager_memberships(manager_id,employee_id,team_key,source_division,source_team,category,is_active)
      values($1,$2,'replacement','TEST','Replacement manager','Performance',true)`, [IDS.manager, IDS.otherManager]);
    const adminRunningTask = await write(db, IDS.manager, "create", taskPayload(IDS.otherManager, "Admin reassignment closes timer", "10000000-0000-4000-8000-000000000032"));
    await db.query("update public.gla_task_manager_memberships set is_active=false where manager_id=$1 and employee_id=$2", [IDS.manager, IDS.employee]);
    assert.equal((await write(db, IDS.employee, "start", { task_id: retainedAccessTask.id, version: 1 })).status, "in_progress");
    const retainedSubmission = await write(db, IDS.employee, "submit", {
      task_id: retainedAccessTask.id, version: 2, request_id: "20000000-0000-4000-8000-000000000025", proof_text: "Existing work remains available"
    });
    assert.equal(retainedSubmission.status, "waiting_approval");
    await assert.rejects(() => write(db, IDS.employee, "start", { task_id: retainedAccessTask.id, version: 3 }), /cannot be started in its current state/);
    await assert.rejects(() => write(db, IDS.employee, "resume", { task_id: retainedAccessTask.id, version: 3 }), /Pausing and resuming work are disabled/);
    assert.equal((await write(db, IDS.manager, "approve", { task_id: retainedAccessTask.id, version: 3 })).status, "completed");
    await assert.rejects(() => write(db, IDS.employee, "start", { task_id: retainedAccessTask.id, version: 4 }), /Completed and cancelled tasks are read-only/);
    await assert.rejects(() => write(db, IDS.employee, "resume", { task_id: retainedAccessTask.id, version: 4 }), /Pausing and resuming work are disabled/);
    const plannedAfterLinkEnd = await write(db, IDS.manager, "update_planning", {
      task_id: managerControlTask.id, version: 1, task_name: "Giver control retained"
    });
    assert.equal(plannedAfterLinkEnd.task_name, "Giver control retained");
    assert.equal((await write(db, IDS.manager, "cancel", {
      task_id: managerControlTask.id, version: 2, reason: "Cancel after team link ended"
    })).status, "cancelled");
    await assert.rejects(() => write(db, IDS.employee, "start", { task_id: managerControlTask.id, version: 3 }), /Completed and cancelled tasks are read-only/);
    await assert.rejects(() => write(db, IDS.employee, "resume", { task_id: managerControlTask.id, version: 3 }), /Pausing and resuming work are disabled/);
    await write(db, IDS.employee, "start", { task_id: departedWorkerTask.id, version: 1 });
    await write(db, IDS.otherManager, "start", { task_id: adminRunningTask.id, version: 1 });
    await db.query("update public.employee_users set is_active=false where id=$1", [IDS.employee]);
    const reassignedAfterDeparture = await write(db, IDS.manager, "reassign", {
      task_id: departedWorkerTask.id, version: 2, assigned_to: IDS.otherManager, reason: "Worker account deactivated"
    });
    assert.equal(reassignedAfterDeparture.assigned_to, IDS.otherManager);
    assert.equal(reassignedAfterDeparture.status, "not_started");
    const preservedSessions = (await db.query("select started_at,ended_at,extract(epoch from (ended_at-started_at))::int as seconds from public.gla_task_time_sessions where task_id=$1 order by started_at", [departedWorkerTask.id])).rows;
    assert.equal(preservedSessions.length, 2);
    assert.equal(preservedSessions[0].seconds, 1800);
    assert.ok(preservedSessions[1].ended_at);
    assert.ok(preservedSessions[1].seconds >= 0);
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_time_sessions where task_id=$1 and worker_id=$2", [departedWorkerTask.id, IDS.otherManager])).rows[0].count, 0);
    const adminReassignedRunning = await write(db, IDS.admin, "reassign", {
      task_id: adminRunningTask.id, version: 2, assigned_to: IDS.manager, reason: "Move active work to a backup"
    });
    assert.equal(adminReassignedRunning.status, "not_started");
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_time_sessions where task_id=$1 and ended_at is null", [adminRunningTask.id])).rows[0].count, 0);
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_time_sessions where task_id=$1 and ended_at is not null", [adminRunningTask.id])).rows[0].count, 1);
    const departureNotices = (await db.query("select recipient_id,details from public.gla_task_notifications where task_id=$1 and notification_type='reassignment'", [departedWorkerTask.id])).rows;
    assert.deepEqual(new Set(departureNotices.map(row => row.recipient_id)), new Set([IDS.employee, IDS.otherManager]));
    assert.ok(departureNotices.some(row => row.recipient_id === IDS.employee && row.details.recipient_roles.includes("former_worker")));
    assert.ok(departureNotices.some(row => row.recipient_id === IDS.otherManager && row.details.recipient_roles.includes("assignee")));
    await db.query("update public.employee_users set is_active=true where id=$1", [IDS.employee]);
    await db.query("update public.gla_task_manager_memberships set is_active=true where manager_id=$1 and employee_id=$2", [IDS.manager, IDS.employee]);
    const started = await write(db, IDS.employee, "start", { task_id: task.id, version: 1 });
    assert.equal(started.status, "in_progress");
    await write(db, IDS.employee, "start", { task_id: task.id, version: 1 });
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_time_sessions where ended_at is null")).rows[0].count, 1);
    await assert.rejects(() => write(db, IDS.employee, "start", { task_id: second.id, version: 1 }), /currently running task/);
    assert.deepEqual((await db.query("select task_id from public.gla_task_time_sessions where worker_id=$1 and ended_at is null", [IDS.employee])).rows, [{ task_id: task.id }]);
    const runningSessionId = (await db.query("select id from public.gla_task_time_sessions where task_id=$1 and ended_at is null", [task.id])).rows[0].id;
    await assert.rejects(() => write(db, IDS.manager, "correct_session", {
      task_id: task.id, version: 2, session_id: runningSessionId, ended_at: new Date().toISOString()
    }), /Ended session on an open task not found/);
    await assert.rejects(() => write(db, IDS.employee, "pause", { task_id: task.id, version: 2 }), /Pausing and resuming work are disabled/);
    await assert.rejects(() => write(db, IDS.employee, "resume", { task_id: task.id, version: 2 }), /Pausing and resuming work are disabled/);
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_time_sessions where task_id=$1 and ended_at is null", [task.id])).rows[0].count, 1);
    const maxProofPrefix = "https://drive.example/";
    const maxProofUrl = `${maxProofPrefix}${"x".repeat(2048 - maxProofPrefix.length)}`;
    assert.equal(maxProofUrl.length, 2048);
    const proofLinks = [maxProofUrl, "http://files.example/a", "https://other.example/b", "https://cdn.example/c", "https://docs.example/d"];
    await assert.rejects(() => write(db, IDS.employee, "submit", {
      task_id: task.id, version: 2, request_id: "20000000-0000-4000-8000-000000000004", proof_links: [`${maxProofUrl}x`]
    }), /valid HTTP or HTTPS URLs without credentials, up to 2,048 characters/);
    await assert.rejects(() => write(db, IDS.employee, "submit", {
      task_id: task.id, version: 2, request_id: "20000000-0000-4000-8000-000000000005", proof_links: ["https://worker:secret@drive.example/proof"]
    }), /valid HTTP or HTTPS URLs without credentials, up to 2,048 characters/);
    await assert.rejects(() => write(db, IDS.employee, "submit", {
      task_id: task.id, version: 2, request_id: "20000000-0000-4000-8000-000000000006", proof_links: [...proofLinks, "https://sixth.example/f"]
    }), /no more than five proof links/);
    await assert.rejects(() => write(db, IDS.employee, "submit", {
      task_id: task.id, version: 2, request_id: "20000000-0000-4000-8000-000000000012", proof_text: "x".repeat(81)
    }), /Proof text must be 80 characters or fewer/);
    await assert.rejects(() => write(db, IDS.employee, "submit", {
      task_id: task.id, version: 2, request_id: "20000000-0000-4000-8000-000000000013"
    }), /Submission proof is required/);
    await assert.rejects(() => write(db, IDS.employee, "submit", {
      task_id: task.id, version: 2, request_id: "20000000-0000-4000-8000-000000000014", proof_text: "mixed", proof_links: ["https://example.com/proof"]
    }), /Choose one proof format/);

    const submitted = await write(db, IDS.employee, "submit", {
      task_id: task.id, version: 2, request_id: "20000000-0000-4000-8000-000000000001", proof_links: proofLinks
    });
    assert.equal(submitted.status, "waiting_approval");
    assert.equal(submitted.submitted_at != null, true);
    const savedSubmission = (await db.query("select version,submitted_by,submitted_at,proof_links from public.gla_task_submissions where task_id=$1", [task.id])).rows[0];
    assert.equal(savedSubmission.version, 1);
    assert.equal(savedSubmission.submitted_by, IDS.employee);
    assert.ok(savedSubmission.submitted_at);
    assert.deepEqual(savedSubmission.proof_links, proofLinks);
    await assert.rejects(() => write(db, IDS.employee, "start", { task_id: task.id, version: 3 }), /cannot be started in its current state/);
    await assert.rejects(() => write(db, IDS.employee, "resume", { task_id: task.id, version: 3 }), /Pausing and resuming work are disabled/);
    await assert.rejects(() => write(db, IDS.employee, "complete", { task_id: task.id, version: 3 }), /Unsupported task operation/);
    await assert.rejects(() => write(db, IDS.employee, "submit", {
      task_id: task.id, version: 3, request_id: "20000000-0000-4000-8000-000000000020", proof_text: "replacement proof"
    }), /Only the assignee can submit active work/);
    await assert.rejects(() => write(db, IDS.employee, "approve", { task_id: task.id, version: 3 }), /not the designated approver/);
    await assert.rejects(() => write(db, IDS.employee, "update_planning", {
      task_id: task.id, version: 3, submission_deadline: new Date(Date.now() + 5 * 86400000).toISOString(), time_needed_minutes: 60
    }), /Task planning is frozen while waiting for approval/);
    await assert.rejects(() => write(db, IDS.employee, "delete_submission", { task_id: task.id, version: 3 }), /Unsupported task operation/);
    const unchangedPlan = (await db.query("select status,submission_deadline,time_needed_minutes,version from public.gla_tasks where id=$1", [task.id])).rows[0];
    assert.equal(unchangedPlan.status, "waiting_approval");
    assert.equal(new Date(unchangedPlan.submission_deadline).getTime(), new Date(task.submission_deadline).getTime());
    assert.equal(unchangedPlan.time_needed_minutes, task.time_needed_minutes);
    assert.equal(unchangedPlan.version, 3);
    assert.deepEqual((await db.query("select version,submitted_by,submitted_at,proof_links from public.gla_task_submissions where task_id=$1", [task.id])).rows[0], savedSubmission);
    const retry = await write(db, IDS.employee, "submit", {
      task_id: task.id, version: 3, request_id: "20000000-0000-4000-8000-000000000001", proof_links: proofLinks
    });
    assert.equal(retry.submission.execution_link, maxProofUrl);
    assert.deepEqual(retry.submission.proof_links, proofLinks);
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_submissions where task_id=$1", [task.id])).rows[0].count, 1);
    await write(db, IDS.employee, "comment", { task_id: task.id, version: 3, comment: "Please review my proof" });
    assert.equal((await db.query("select details->>'comment' as comment from public.gla_task_events where task_id=$1 and event_type='comment'", [task.id])).rows[0].comment, "Please review my proof");
    await assert.rejects(() => write(db, IDS.otherManager, "approve", { task_id: task.id, version: 3 }), /not the designated approver/);

    const completed = await write(db, IDS.manager, "approve", { task_id: task.id, version: 3 });
    assert.equal(completed.status, "completed");
    const approvedSubmission = (await db.query("select decision,reviewed_by,reviewed_at from public.gla_task_submissions where task_id=$1 and version=1", [task.id])).rows[0];
    assert.equal(approvedSubmission.decision, "approved");
    assert.equal(approvedSubmission.reviewed_by, IDS.manager);
    assert.ok(approvedSubmission.reviewed_at);
    await assert.rejects(() => write(db, IDS.manager, "approve", { task_id: task.id, version: completed.version }), /Completed and cancelled tasks are read-only/);
    assert.deepEqual((await db.query("select decision,reviewed_by,reviewed_at from public.gla_task_submissions where task_id=$1 and version=1", [task.id])).rows[0], approvedSubmission, "a repeated decision cannot replace the first review");
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_notifications where task_id=$1 and notification_type='approval'", [task.id])).rows[0].count, 1, "a repeated decision creates no second approval notice");
    const effort = await db.query("select count(*)::int as total, count(*) filter (where ended_at is null)::int as open from public.gla_task_time_sessions where task_id=$1", [task.id]);
    assert.deepEqual(effort.rows[0], { total: 1, open: 0 });
    const notificationTypes = await db.query("select notification_type from public.gla_task_notifications where task_id=$1 order by notification_type", [task.id]);
    assert.deepEqual(notificationTypes.rows.map(row => row.notification_type), ["approval", "assignment", "comment", "submission"]);
    const assignmentNotices = (await db.query("select recipient_id from public.gla_task_notifications where task_id=$1 and notification_type='assignment'", [task.id])).rows;
    assert.deepEqual(assignmentNotices, [{ recipient_id: IDS.employee }], "assignment notifies the worker, not the giver");
    const submissionNotices = (await db.query("select recipient_id,details->'recipient_roles' as roles from public.gla_task_notifications where task_id=$1 and notification_type='submission'", [task.id])).rows;
    assert.deepEqual(submissionNotices, [{ recipient_id: IDS.manager, roles: ["approver", "task_giver"] }], "a giver who is also reviewer receives one combined notice");
    const approvalNotices = (await db.query("select recipient_id from public.gla_task_notifications where task_id=$1 and notification_type='approval'", [task.id])).rows;
    assert.deepEqual(approvalNotices, [{ recipient_id: IDS.employee }], "approval notifies the worker and suppresses the approving giver's self-notice");

    const textTask = await write(db, IDS.manager, "create", taskPayload(IDS.employee, "80-character proof boundary", "10000000-0000-4000-8000-000000000029"));
    await write(db, IDS.employee, "start", { task_id: textTask.id, version: 1 });
    const exactText = "x".repeat(80);
    const textSubmission = await write(db, IDS.employee, "submit", {
      task_id: textTask.id, version: 2, request_id: "20000000-0000-4000-8000-000000000015", proof_text: exactText
    });
    assert.equal(textSubmission.status, "waiting_approval");
    assert.equal((await db.query("select proof_text from public.gla_task_submissions where task_id=$1", [textTask.id])).rows[0].proof_text, exactText);
    await db.query("update public.gla_task_submissions set submitted_at=clock_timestamp()-interval '25 hours' where task_id=$1", [textTask.id]);
    await db.query("select public.gla_task_emit_due_reminders()");
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_notifications where task_id=$1 and details->>'reminder_kind'='reviewer'", [textTask.id])).rows[0].count, 1);
    await db.query("select public.gla_task_emit_due_reminders()");
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_notifications where task_id=$1 and details->>'reminder_kind'='reviewer'", [textTask.id])).rows[0].count, 1, "repeated sweeps in one 24-hour period deduplicate");
    await db.query("update public.gla_task_submissions set submitted_at=clock_timestamp()-interval '49 hours' where task_id=$1", [textTask.id]);
    await db.query("select public.gla_task_emit_due_reminders()");
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_notifications where task_id=$1 and details->>'reminder_kind'='reviewer'", [textTask.id])).rows[0].count, 2, "a new 24-hour period receives one reminder");
    await write(db, IDS.manager, "request_changes", { task_id: textTask.id, version: 3, feedback: "Please revise the work" });
    await db.query("select public.gla_task_emit_due_reminders()");
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_notifications where task_id=$1 and details->>'reminder_kind'='reviewer'", [textTask.id])).rows[0].count, 2, "review reminders stop during rework");
    await write(db, IDS.employee, "start", { task_id: textTask.id, version: 4 });
    await write(db, IDS.employee, "submit", { task_id: textTask.id, version: 5, request_id: "20000000-0000-4000-8000-000000000040", proof_text: "Revised work" });
    await db.query("update public.gla_task_submissions set submitted_at=clock_timestamp()-interval '25 hours' where task_id=$1 and version=2", [textTask.id]);
    await db.query("select public.gla_task_emit_due_reminders()");
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_notifications where task_id=$1 and details->>'reminder_kind'='reviewer'", [textTask.id])).rows[0].count, 3, "the reviewer reminder cycle restarts for the resubmission");

    const fileTask = await write(db, IDS.manager, "create", taskPayload(IDS.employee, "Private proof file boundary", "10000000-0000-4000-8000-000000000030"));
    await write(db, IDS.employee, "start", { task_id: fileTask.id, version: 1 });
    const fileProof = {
      attachment_path: `${fileTask.id}/${IDS.employee}/proof.pdf`, attachment_name: "proof.pdf",
      attachment_content_type: "application/pdf", attachment_size: 1
    };
    await assert.rejects(() => write(db, IDS.employee, "submit", {
      task_id: fileTask.id, version: 2, request_id: "20000000-0000-4000-8000-000000000016", ...fileProof, attachment_path: `${fileTask.id}/${IDS.manager}/proof.pdf`
    }), /Attachment must be your uploaded/);
    await assert.rejects(() => write(db, IDS.employee, "submit", {
      task_id: fileTask.id, version: 2, request_id: "20000000-0000-4000-8000-000000000017", ...fileProof, attachment_size: 0
    }), /Attachment must be your uploaded/);
    await assert.rejects(() => write(db, IDS.employee, "submit", {
      task_id: fileTask.id, version: 2, request_id: "20000000-0000-4000-8000-000000000018", ...fileProof, attachment_size: 2097153
    }), /Attachment must be your uploaded/);
    const fileSubmission = await write(db, IDS.employee, "submit", {
      task_id: fileTask.id, version: 2, request_id: "20000000-0000-4000-8000-000000000019", ...fileProof
    });
    assert.equal(fileSubmission.status, "waiting_approval");
    assert.deepEqual((await db.query("select attachment_path,attachment_size from public.gla_task_submissions where task_id=$1", [fileTask.id])).rows[0], {
      attachment_path: fileProof.attachment_path, attachment_size: 1
    });
    const employeeNotice = (await db.query("select id from public.gla_task_notifications where task_id=$1 and recipient_id=$2 order by created_at limit 1", [task.id, IDS.employee])).rows[0].id;
    assert.equal((await db.query("select public.gla_task_mark_notifications_read($1,array[$2]::uuid[]) as updated", [IDS.otherManager, employeeNotice])).rows[0].updated, 0);
    assert.equal((await db.query("select public.gla_task_mark_notifications_read($1,array[$2]::uuid[]) as updated", [IDS.employee, employeeNotice])).rows[0].updated, 1);
    await db.query("update public.gla_task_notifications set read_at=null where id=$1", [employeeNotice]);
    assert.equal((await db.query("select public.gla_task_mark_tab_events_seen($1,'my_tasks') as updated", [IDS.employee])).rows[0].updated >= 1, true);
    assert.deepEqual((await db.query("select tab_seen_at is not null as seen,read_at is null as still_unread from public.gla_task_notifications where id=$1", [employeeNotice])).rows[0], { seen: true, still_unread: true });
    const managerSubmission = (await db.query("insert into public.gla_task_notifications(recipient_id,task_id,notification_type,details,dedupe_key) values($1,$2,'submission','{}','test-submission-tab-seen') returning id", [IDS.manager, task.id])).rows[0].id;
    assert.equal((await db.query("select public.gla_task_mark_tab_events_seen($1,'to_approve') as updated", [IDS.manager])).rows[0].updated >= 1, true);
    assert.equal((await db.query("select tab_seen_at is not null as seen from public.gla_task_notifications where id=$1", [managerSubmission])).rows[0].seen, true);
    await assert.rejects(() => db.query("select public.gla_task_mark_tab_events_seen($1,'to-approve')", [IDS.employee]), /Invalid GlaTask tab/);

    const reassignmentTask = await write(db, IDS.manager, "create", taskPayload(IDS.employee, "Reassignment test", "10000000-0000-4000-8000-000000000006"));
    await write(db, IDS.employee, "comment", { task_id: reassignmentTask.id, version: 1, comment: "Earlier work update" });
    await write(db, IDS.employee, "start", { task_id: reassignmentTask.id, version: 1 });
    await write(db, IDS.employee, "submit", { task_id: reassignmentTask.id, version: 2, request_id: "20000000-0000-4000-8000-000000000002", proof_links: ["https://example.test/second"] });
    const reassigned = await write(db, IDS.admin, "reassign", { task_id: reassignmentTask.id, version: 3, assigned_to: IDS.otherManager, reason: "Balance the allocation" });
    assert.equal(reassigned.status, "not_started");
    assert.equal(reassigned.task_giver_id, IDS.manager);
    assert.equal(reassigned.assigned_to, IDS.otherManager);
    const priorSubmission = (await db.query("select decision,proof_links from public.gla_task_submissions where task_id=$1", [reassignmentTask.id])).rows[0];
    assert.equal(priorSubmission.decision, "superseded");
    assert.deepEqual(priorSubmission.proof_links, ["https://example.test/second"]);
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_events where task_id=$1 and event_type='comment' and details->>'comment'='Earlier work update'", [reassignmentTask.id])).rows[0].count, 1);
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_events where task_id=$1 and event_type='reassigned' and reason='Balance the allocation'", [reassignmentTask.id])).rows[0].count, 1);

    const reminderExpected = (await db.query(`with recipients as (
      select distinct t.id as task_id,r.recipient_id,t.submission_deadline from public.gla_tasks t
      cross join lateral unnest(array[t.assigned_to,t.task_giver_id]) as r(recipient_id)
      where t.submission_deadline is not null and t.status not in ('waiting_approval','completed','cancelled')
        and (t.status<>'needs_changes' or t.submission_deadline>clock_timestamp() or exists(
          select 1 from public.gla_task_events pe where pe.task_id=t.id and pe.event_type='planning_changed'
            and pe.created_at>(select coalesce(max(rc.created_at),'-infinity'::timestamptz) from public.gla_task_events rc where rc.task_id=t.id and rc.event_type='request_changes')
            and pe.details->'before'->>'submission_deadline' is distinct from pe.details->'after'->>'submission_deadline'
        ))
        and (t.submission_deadline at time zone 'Asia/Kolkata')::date <= (clock_timestamp() at time zone 'Asia/Kolkata')::date
    ) select count(*) filter (where (submission_deadline at time zone 'Asia/Kolkata')::date=(clock_timestamp() at time zone 'Asia/Kolkata')::date
        and (clock_timestamp() at time zone 'Asia/Kolkata')::time>=time '09:00')::int as due_today,
      count(*) filter (where (submission_deadline at time zone 'Asia/Kolkata')::date=(clock_timestamp() at time zone 'Asia/Kolkata')::date
        and (clock_timestamp() at time zone 'Asia/Kolkata')::time>=time '09:00'
        and not exists(select 1 from public.gla_task_notifications n where n.task_id=recipients.task_id and n.recipient_id=recipients.recipient_id
          and n.dedupe_key='due_today:'||recipients.task_id::text||':'||recipients.recipient_id::text||':'||(clock_timestamp() at time zone 'Asia/Kolkata')::date::text))::int as due_today_pending,
      count(*) filter (where submission_deadline<=clock_timestamp() and (
        not exists(select 1 from public.gla_task_notifications n where n.task_id=recipients.task_id and n.recipient_id=recipients.recipient_id and n.notification_type='overdue')
        or (extract(isodow from clock_timestamp() at time zone 'Asia/Kolkata')<>7 and (clock_timestamp() at time zone 'Asia/Kolkata')::time>=time '10:00')
      ))::int as overdue from recipients`)).rows[0];
    const reminders1 = await db.query("select public.gla_task_emit_due_reminders() as count");
    const reminders2 = await db.query("select public.gla_task_emit_due_reminders() as count");
    assert.equal(reminders1.rows[0].count, reminderExpected.due_today_pending + reminderExpected.overdue);
    const dueTodayRows = await db.query(`select n.recipient_id,t.assigned_to,t.task_giver_id,n.details from public.gla_task_notifications n
      join public.gla_tasks t on t.id=n.task_id where n.details->>'reminder_kind'='due_today'
        and t.status not in ('waiting_approval','completed','cancelled')
        and (t.submission_deadline at time zone 'Asia/Kolkata')::date=(clock_timestamp() at time zone 'Asia/Kolkata')::date`);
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
    await db.query("select public.gla_task_admin_config($1,'set_user_role',$2::jsonb)", [IDS.admin, JSON.stringify({ user_id: IDS.manager, gla_task_role: "MANAGER", gla_task_categories: ["Performance"], reason: "Prepare test manager access" })]);
    await db.query("select public.gla_task_admin_config($1,'upsert_membership',$2::jsonb)", [IDS.admin, JSON.stringify({ manager_id: IDS.manager, employee_id: IDS.employee, team_key: "legacy_test", source_division: "TEST", source_team: "Legacy test worker", category: "Performance", is_active: true, reason: "Prepare test employee relationship" })]);
    await db.query("select public.gla_task_admin_config($1,'set_user_role',$2::jsonb)", [IDS.admin, JSON.stringify({ user_id: IDS.employee, gla_task_role: "EMPLOYEE", gla_task_categories: [], reason: "Grant test employee access through Admin configuration" })]);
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
      approver_id: IDS.manager, reason: "Resolve incomplete legacy task values"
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

test("workflow acceptance covers Operations membership, rework, permanent closure and Admin self-work", {
  skip: !enginePath && "Set GLATASK_PGLITE_PATH to run isolated PostgreSQL coverage"
}, async () => {
  const db = await database();
  try {
    await installFresh(db);
    await db.exec(SQL("gla_task_workbook_membership_seed.sql"));
    const sweta = "7477e25a-9724-4fa0-9498-891204d2e064";
    const sujit = "23e2a282-8b64-4703-8c8e-89d11e9d6f6c";
    await db.query("select public.gla_task_admin_config($1,'set_user_role',$2::jsonb)", [IDS.admin, JSON.stringify({ user_id: sujit, gla_task_role: "EMPLOYEE", gla_task_categories: [], reason: "Grant test employee access through Admin configuration" })]);
    await db.query("select public.gla_task_admin_config($1,'upsert_membership',$2::jsonb)", [IDS.admin, JSON.stringify({ manager_id: sweta, employee_id: IDS.admin, team_key: "admin_worker_test", source_division: "TEST", source_team: "Admin worker review boundary", category: "Operations", is_active: true, reason: "Prepare Admin-assignee review authorization test" })]);
    const adminWorkerTask = await write(db, sweta, "create", {
      ...taskPayload(IDS.admin, "Admin worker needs Manager review", "40000000-0000-4000-8000-000000000015"), category: "Operations"
    });
    assert.equal(adminWorkerTask.approver_id, sweta);
    await write(db, IDS.admin, "start", { task_id: adminWorkerTask.id, version: 1 });
    await write(db, IDS.admin, "submit", { task_id: adminWorkerTask.id, version: 2, request_id: "50000000-0000-4000-8000-000000000015", proof_text: "Admin worker submission" });
    await assert.rejects(() => write(db, IDS.admin, "approve", { task_id: adminWorkerTask.id, version: 3 }), /not the designated approver/);
    assert.equal((await db.query("select status from public.gla_tasks where id=$1", [adminWorkerTask.id])).rows[0].status, "waiting_approval");
    const adminWorkerApproved = await write(db, sweta, "approve", { task_id: adminWorkerTask.id, version: 3 });
    assert.equal(adminWorkerApproved.status, "completed");
    assert.equal((await db.query("select decision,reviewed_by from public.gla_task_submissions where task_id=$1", [adminWorkerTask.id])).rows[0].reviewed_by, sweta);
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
    }), /You are not authorised to assign tasks to this employee under the selected category\./);
    await db.query("update public.gla_task_manager_memberships set is_active=false where id=$1", [task.assignment_membership_id]);
    await assert.rejects(() => write(db, sweta, "create", {
      ...taskPayload(sujit, "Inactive link", "40000000-0000-4000-8000-000000000003"), category: "Operations"
    }), /You are not authorised to assign tasks to this employee under the selected category\./);
    await db.query("update public.gla_task_manager_memberships set is_active=true where id=$1", [task.assignment_membership_id]);

    const employeePlanTask = await write(db, sweta, "create", {
      ...taskPayload(sujit, "Employee cannot edit planning", "40000000-0000-4000-8000-000000000018", originalDeadline), category: "Operations"
    });
    await write(db, sujit, "start", { task_id: employeePlanTask.id, version: 1 });
    await endSessionForFixture(db, employeePlanTask.id, sujit);
    const employeeSessionsBefore = (await db.query("select id,worker_id,started_at,ended_at from public.gla_task_time_sessions where task_id=$1 order by id", [employeePlanTask.id])).rows;
    await assert.rejects(() => write(db, sujit, "update_planning", {
      task_id: employeePlanTask.id, version: 3, submission_deadline: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(),
      time_needed_minutes: 60, reason: "Employee attempts to extend manager-assigned work"
    }), /Only the original giver can edit task planning/);
    const employeeEditDenied = (await db.query("select submission_deadline,time_needed_minutes,original_deadline_at,original_time_needed_minutes,version from public.gla_tasks where id=$1", [employeePlanTask.id])).rows[0];
    assert.equal(new Date(employeeEditDenied.submission_deadline).toISOString(), new Date(originalDeadline).toISOString());
    assert.equal(employeeEditDenied.time_needed_minutes, 30);
    assert.equal(new Date(employeeEditDenied.original_deadline_at).toISOString(), new Date(originalDeadline).toISOString());
    assert.equal(employeeEditDenied.original_time_needed_minutes, 30);
    assert.equal(employeeEditDenied.version, 3);
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_events where task_id=$1 and event_type='planning_changed'", [employeePlanTask.id])).rows[0].count, 0);
    const employeeSessionsAfter = (await db.query("select id,worker_id,started_at,ended_at from public.gla_task_time_sessions where task_id=$1 order by id", [employeePlanTask.id])).rows;
    assert.deepEqual(employeeSessionsAfter, employeeSessionsBefore, "denied planning edits preserve recorded effort inputs");

    const deadlineWithoutReason = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
    await assert.rejects(() => write(db, sweta, "update_planning", {
      task_id: task.id, version: 1, submission_deadline: deadlineWithoutReason, time_needed_minutes: 45
    }), /Provide a reason for changing the deadline or estimate/);
    const unchangedAfterReasonlessEdit = (await db.query("select submission_deadline,time_needed_minutes,original_deadline_at,original_time_needed_minutes,version from public.gla_tasks where id=$1", [task.id])).rows[0];
    assert.equal(new Date(unchangedAfterReasonlessEdit.submission_deadline).toISOString(), new Date(originalDeadline).toISOString());
    assert.equal(unchangedAfterReasonlessEdit.time_needed_minutes, 30);
    assert.equal(new Date(unchangedAfterReasonlessEdit.original_deadline_at).toISOString(), new Date(originalDeadline).toISOString());
    assert.equal(unchangedAfterReasonlessEdit.original_time_needed_minutes, 30);
    assert.equal(unchangedAfterReasonlessEdit.version, 1);
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_events where task_id=$1 and event_type='planning_changed'", [task.id])).rows[0].count, 0);

    await db.query("select public.gla_task_admin_config($1,'set_user_role',$2::jsonb)", [IDS.admin, JSON.stringify({ user_id: IDS.employee, gla_task_role: "EMPLOYEE", gla_task_categories: [], reason: "Enable destination-category transfer test" })]);
    const categoryTransferTask = await write(db, sweta, "create", {
      ...taskPayload(sujit, "Category transfer", "40000000-0000-4000-8000-000000000013"), category: "Operations"
    });
    await assert.rejects(() => write(db, sweta, "reassign", {
      task_id: categoryTransferTask.id, version: 1, assigned_to: IDS.employee, category: "Performance", approver_id: IDS.manager, reason: "Attempt non-Admin category transfer"
    }), /Only an admin can change a task category/);
    await assert.rejects(() => write(db, IDS.admin, "reassign", {
      task_id: categoryTransferTask.id, version: 1, assigned_to: sujit, category: "Performance", approver_id: IDS.manager, reason: "Reject ineligible destination worker"
    }), /replacement is not eligible in the destination category/);
    const categoryTransferred = await write(db, IDS.admin, "reassign", {
      task_id: categoryTransferTask.id, version: 1, assigned_to: IDS.employee, category: "Performance", approver_id: IDS.manager, reason: "Move to eligible Performance team"
    });
    assert.equal(categoryTransferred.category, "Performance");
    assert.equal(categoryTransferred.assigned_to, IDS.employee);
    assert.equal(categoryTransferred.approver_id, IDS.manager);

    const revisedDeadline = new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString();
    const revised = await write(db, sweta, "update_planning", {
      task_id: task.id, version: 1, submission_deadline: revisedDeadline, time_needed_minutes: 50, reason: "Adjust commitment"
    });
    assert.equal(revised.task_giver_id, sweta);
    assert.equal(new Date(revised.original_deadline_at).toISOString(), new Date(originalDeadline).toISOString());
    assert.equal(revised.original_time_needed_minutes, 30);
    const planningAudit = (await db.query("select reason,details from public.gla_task_events where task_id=$1 and event_type='planning_changed' order by created_at desc limit 1", [task.id])).rows[0];
    assert.equal(planningAudit.reason, "Adjust commitment");
    assert.equal(planningAudit.details.before.time_needed_minutes, 30);
    assert.equal(planningAudit.details.after.time_needed_minutes, 50);
    assert.equal(new Date(planningAudit.details.before.submission_deadline).toISOString(), new Date(originalDeadline).toISOString());
    assert.equal(new Date(planningAudit.details.after.submission_deadline).toISOString(), new Date(revisedDeadline).toISOString());
    const planningNotice = (await db.query("select details from public.gla_task_notifications where task_id=$1 and recipient_id=$2 and notification_type='planning_change'", [task.id, sujit])).rows[0];
    assert.deepEqual(planningNotice.details.recipient_roles, ["assignee"]);
    await write(db, sujit, "start", { task_id: task.id, version: 2 });
    await assert.rejects(() => write(db, sweta, "update_planning", {
      task_id: task.id, version: 2, time_needed_minutes: 65, reason: "Stale update"
    }), /changed elsewhere/);
    await write(db, sujit, "submit", { task_id: task.id, version: 3, request_id: "50000000-0000-4000-8000-000000000001", proof_text: "Version one" });
    await assert.rejects(() => write(db, sweta, "request_changes", { task_id: task.id, version: 4, feedback: "   " }), /Feedback is required/);
    assert.equal((await db.query("select status from public.gla_tasks where id=$1", [task.id])).rows[0].status, "waiting_approval");
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_notifications where task_id=$1 and notification_type='rework'", [task.id])).rows[0].count, 0);
    await write(db, sweta, "request_changes", { task_id: task.id, version: 4, feedback: "Please correct the labels" });
    await write(db, sujit, "start", { task_id: task.id, version: 5 });
    await write(db, sujit, "submit", { task_id: task.id, version: 6, request_id: "50000000-0000-4000-8000-000000000002", proof_text: "Version two" });
    await db.query("update public.gla_task_submissions set submitted_at=clock_timestamp()-interval '2 hours' where request_id='50000000-0000-4000-8000-000000000002'");
    await db.query("update public.gla_tasks set submission_deadline=clock_timestamp()-interval '1 hour' where id=$1", [task.id]);
    await write(db, sweta, "approve", { task_id: task.id, version: 7 });
    const reviewHistory = (await db.query("select version,proof_text,decision,feedback,reviewed_by,reviewed_at from public.gla_task_submissions where task_id=$1 order by version", [task.id])).rows;
    assert.equal(reviewHistory.length, 2);
    assert.deepEqual(reviewHistory.map(row => [row.version, row.proof_text, row.decision, row.feedback]), [
      [1, "Version one", "changes_requested", "Please correct the labels"],
      [2, "Version two", "approved", null]
    ]);
    assert.equal(reviewHistory[0].reviewed_by, sweta);
    assert.ok(reviewHistory[0].reviewed_at);
    const completed = (await db.query("select status,task_giver_id,original_deadline_at,original_time_needed_minutes,completed_at from public.gla_tasks where id=$1", [task.id])).rows[0];
    assert.equal(completed.status, "completed");
    assert.equal(completed.task_giver_id, sweta);
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_submissions where task_id=$1", [task.id])).rows[0].count, 2);
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_time_sessions where task_id=$1 and ended_at is not null", [task.id])).rows[0].count, 2);
    const delivery = (await db.query("select s.submitted_at,t.submission_deadline,t.completed_at from public.gla_task_submissions s join public.gla_tasks t on t.id=s.task_id where s.request_id='50000000-0000-4000-8000-000000000002'" )).rows[0];
    assert.ok(delivery.submitted_at < delivery.submission_deadline);
    assert.ok(delivery.completed_at > delivery.submission_deadline);

    const repeatReworkTask = await write(db, sweta, "create", {
      ...taskPayload(sujit, "Repeated rework without limit", "40000000-0000-4000-8000-000000000014", new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString()), category: "Operations"
    });
    const repeatedProofs = ["First attempt", "Second attempt", "Third attempt"];
    const repeatRequestIds = [
      "20000000-0000-4000-8000-000000000031",
      "20000000-0000-4000-8000-000000000032",
      "20000000-0000-4000-8000-000000000033"
    ];
    let repeatVersion = 1;
    for (let attempt = 0; attempt < repeatedProofs.length; attempt += 1) {
      await write(db, sujit, "start", { task_id: repeatReworkTask.id, version: repeatVersion++ });
      await write(db, sujit, "submit", { task_id: repeatReworkTask.id, version: repeatVersion++, request_id: repeatRequestIds[attempt], proof_text: repeatedProofs[attempt] });
      if (attempt < repeatedProofs.length - 1) {
        await write(db, sweta, "request_changes", { task_id: repeatReworkTask.id, version: repeatVersion++, feedback: `Rework ${attempt + 1}` });
      }
    }
    await write(db, sweta, "request_changes", { task_id: repeatReworkTask.id, version: repeatVersion, feedback: "Rework 3" });
    assert.equal((await db.query("select status from public.gla_tasks where id=$1", [repeatReworkTask.id])).rows[0].status, "needs_changes");
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_submissions where task_id=$1", [repeatReworkTask.id])).rows[0].count, 3);
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_submissions where task_id=$1 and decision='changes_requested'", [repeatReworkTask.id])).rows[0].count, 3);

    await assert.rejects(() => write(db, IDS.admin, "update_planning", {
      task_id: task.id, version: 8, task_name: "Edited after completion", reason: "Try to change a closed task"
    }), /Completed and cancelled tasks are read-only\. Create a new task for further work\./);
    await assert.rejects(() => write(db, IDS.admin, "reopen", { task_id: task.id, version: 8, new_status: "needs_changes", reason: "Reopen for a follow-up" }), /Completed and cancelled tasks are read-only/);
    await assert.rejects(() => write(db, IDS.admin, "reassign", { task_id: task.id, version: 8, assigned_to: IDS.otherManager, reason: "Try to reassign completed work" }), /Completed and cancelled tasks are read-only/);
    await assert.rejects(() => write(db, sujit, "reopen", { task_id: task.id, version: 8, new_status: "needs_changes", reason: "Try worker reopen" }), /Completed and cancelled tasks are read-only/);
    await assert.rejects(() => write(db, sujit, "reassign", { task_id: task.id, version: 8, assigned_to: IDS.otherManager, reason: "Try worker reassignment" }), /Completed and cancelled tasks are read-only/);
    const completedAfterDeniedWrites = (await db.query("select status,task_name,completed_at from public.gla_tasks where id=$1", [task.id])).rows[0];
    assert.equal(completedAfterDeniedWrites.status, "completed");
    assert.equal(completedAfterDeniedWrites.task_name, "Operations task");
    assert.ok(completedAfterDeniedWrites.completed_at);

    const reassignment = await write(db, sweta, "create", {
      ...taskPayload(sujit, "Approver reassignment", "40000000-0000-4000-8000-000000000004"), category: "Operations"
    });
    const reassigned = await write(db, IDS.admin, "reassign", {
      task_id: reassignment.id, version: 1, assigned_to: sweta, reason: "Move work to its current approver"
    });
    assert.equal(reassigned.task_giver_id, sweta);
    assert.equal(reassigned.assigned_to, sweta);
    assert.equal(reassigned.approver_id, null);
    assert.equal(reassigned.status, "not_started");

    const cancelRequestTask = await write(db, sweta, "create", {
      ...taskPayload(sujit, "Cancellation request", "40000000-0000-4000-8000-000000000005"), category: "Operations"
    });
    await write(db, sujit, "comment", { task_id: cancelRequestTask.id, version: 1, comment: "Please clarify this task" });
    const commentNotice = (await db.query("select details from public.gla_task_notifications where task_id=$1 and recipient_id=$2 and notification_type='comment'", [cancelRequestTask.id, sweta])).rows[0];
    assert.equal(commentNotice.details.comment, "Please clarify this task");
    const commentEvent = (await db.query("select id,actor_id,event_type,details,created_at from public.gla_task_events where task_id=$1 and event_type='comment'", [cancelRequestTask.id])).rows[0];
    assert.equal(commentEvent.actor_id, sujit);
    assert.equal(commentEvent.event_type, "comment");
    assert.equal(commentEvent.details.comment, "Please clarify this task");
    assert.ok(commentEvent.created_at);
    await assert.rejects(() => write(db, IDS.admin, "edit_comment", { task_id: cancelRequestTask.id, version: 1, event_id: commentEvent.id, comment: "Silently changed" }), /Unsupported task operation/);
    await assert.rejects(() => write(db, IDS.admin, "delete_comment", { task_id: cancelRequestTask.id, version: 1, event_id: commentEvent.id }), /Unsupported task operation/);
    const unchangedComment = (await db.query("select actor_id,details,created_at from public.gla_task_events where id=$1", [commentEvent.id])).rows[0];
    assert.equal(unchangedComment.actor_id, sujit);
    assert.equal(unchangedComment.details.comment, "Please clarify this task");
    assert.equal(unchangedComment.created_at.toISOString(), commentEvent.created_at.toISOString());
    await assert.rejects(() => write(db, IDS.otherManager, "cancel", { task_id: cancelRequestTask.id, version: 1, reason: "Not the original giver" }), /Only the original giver or admin can cancel/);
    await assert.rejects(() => write(db, IDS.admin, "cancel", { task_id: cancelRequestTask.id, version: 1 }), /Cancellation reason is required/);
    assert.deepEqual((await db.query("select status,version from public.gla_tasks where id=$1", [cancelRequestTask.id])).rows[0], { status: "not_started", version: 1 });
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_events where task_id=$1 and event_type='cancelled'", [cancelRequestTask.id])).rows[0].count, 0);
    const afterComment = (await db.query("select status,version from public.gla_tasks where id=$1", [cancelRequestTask.id])).rows[0];
    assert.equal(afterComment.status, "not_started");
    assert.equal(afterComment.version, 1);
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_events where task_id=$1 and event_type in ('request_change','request_cancel')", [cancelRequestTask.id])).rows[0].count, 0);
    await assert.rejects(() => write(db, sujit, "request_change", { task_id: cancelRequestTask.id, version: 1, comment: "Please change the deadline", reason: "Deadline conflict" }), /Unsupported task operation/);
    await assert.rejects(() => write(db, sujit, "request_cancel", { task_id: cancelRequestTask.id, version: 1, comment: "Blocked by a dependency", reason: "Blocked by a dependency" }), /Unsupported task operation/);
    const afterDeniedRequests = (await db.query("select status,version from public.gla_tasks where id=$1", [cancelRequestTask.id])).rows[0];
    assert.equal(afterDeniedRequests.status, "not_started");
    assert.equal(afterDeniedRequests.version, 1);
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_events where task_id=$1 and event_type in ('request_change','request_cancel')", [cancelRequestTask.id])).rows[0].count, 0);
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_events where task_id=$1 and event_type='comment'", [cancelRequestTask.id])).rows[0].count, 1);
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_events where task_id=$1 and event_type='request_cancel'", [cancelRequestTask.id])).rows[0].count, 0);
    await db.query("update public.gla_tasks set submission_deadline=now()-interval '1 minute' where id=$1", [cancelRequestTask.id]);
    await write(db, sujit, "start", { task_id: cancelRequestTask.id, version: 1 });
    const cancelled = await write(db, IDS.admin, "cancel", { task_id: cancelRequestTask.id, version: 2, reason: "Admin closes after review" });
    assert.equal(cancelled.status, "cancelled");
    const cancellationNotices = (await db.query("select recipient_id,details from public.gla_task_notifications where task_id=$1 and notification_type='cancellation'", [cancelRequestTask.id])).rows;
    assert.deepEqual(new Set(cancellationNotices.map(row => row.recipient_id)), new Set([sweta, sujit]));
    assert.ok(cancellationNotices.some(row => row.recipient_id === sujit && row.details.reason === "Admin closes after review"));
    assert.ok(cancellationNotices.some(row => row.recipient_id === sweta && row.details.recipient_roles.includes("task_giver") && row.details.recipient_roles.includes("reviewer")));
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_time_sessions where task_id=$1 and ended_at is null", [cancelRequestTask.id])).rows[0].count, 0);
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_time_sessions where task_id=$1 and ended_at is not null", [cancelRequestTask.id])).rows[0].count, 1);
    const cancellationTime = cancelled.cancelled_at;
    await assert.rejects(() => write(db, IDS.admin, "reopen", { task_id: cancelRequestTask.id, version: 2, new_status: "not_started", reason: "Work is active again" }), /Completed and cancelled tasks are read-only/);
    await assert.rejects(() => write(db, IDS.admin, "reassign", { task_id: cancelRequestTask.id, version: 2, assigned_to: IDS.otherManager, reason: "Try to reassign cancelled work" }), /Completed and cancelled tasks are read-only/);
    await assert.rejects(() => write(db, sujit, "reopen", { task_id: cancelRequestTask.id, version: 2, new_status: "not_started", reason: "Try worker reopen" }), /Completed and cancelled tasks are read-only/);
    await assert.rejects(() => write(db, sujit, "reassign", { task_id: cancelRequestTask.id, version: 2, assigned_to: IDS.otherManager, reason: "Try worker reassignment" }), /Completed and cancelled tasks are read-only/);
    await assert.rejects(() => write(db, IDS.admin, "update_planning", { task_id: cancelRequestTask.id, version: 2, task_name: "Edited after cancellation", reason: "Attempt to alter closed history" }), /Completed and cancelled tasks are read-only\. Create a new task for further work\./);
    const cancelledAfterDeniedReopen = (await db.query("select status,cancelled_at from public.gla_tasks where id=$1", [cancelRequestTask.id])).rows[0];
    assert.equal(cancelledAfterDeniedReopen.status, "cancelled");
    assert.equal(new Date(cancelledAfterDeniedReopen.cancelled_at).toISOString(), new Date(cancellationTime).toISOString());
    const replacementAfterCancellation = await write(db, IDS.admin, "create", {
      ...taskPayload(sujit, "Replacement after cancellation", "40000000-0000-4000-8000-000000000042"), category: "Operations"
    });
    assert.notEqual(replacementAfterCancellation.id, cancelRequestTask.id);
    assert.equal(replacementAfterCancellation.status, "not_started");
    assert.equal((await db.query("select status from public.gla_tasks where id=$1", [cancelRequestTask.id])).rows[0].status, "cancelled");

    const inactiveCancellationTask = await write(db, sweta, "create", {
      ...taskPayload(sujit, "Final notice after cancellation", "40000000-0000-4000-8000-000000000012"), category: "Operations"
    });
    await write(db, sujit, "start", { task_id: inactiveCancellationTask.id, version: 1 });
    await write(db, sujit, "submit", { task_id: inactiveCancellationTask.id, version: 2, request_id: "50000000-0000-4000-8000-000000000012", proof_text: "Ready for review" });
    await db.query("update public.gla_tasks set submission_deadline=now()-interval '1 minute' where id=$1", [inactiveCancellationTask.id]);
    await db.query("update public.employee_users set is_active=false where id=$1", [sujit]);
    await write(db, IDS.admin, "cancel", { task_id: inactiveCancellationTask.id, version: 3, reason: "Close work for inactive account" });
    const inactiveCancellationNotice = (await db.query("select details from public.gla_task_notifications where task_id=$1 and recipient_id=$2 and notification_type='cancellation'", [inactiveCancellationTask.id, sujit])).rows[0];
    assert.ok(inactiveCancellationNotice.details.recipient_roles.includes("assignee"));
    assert.equal((await db.query("select decision from public.gla_task_submissions where task_id=$1", [inactiveCancellationTask.id])).rows[0].decision, "superseded");
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_notifications where task_id=$1 and notification_type='cancellation'", [inactiveCancellationTask.id])).rows[0].count, 2);
    await db.query("select public.gla_task_emit_due_reminders()");
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_notifications where task_id=any($1::uuid[]) and notification_type in ('due_today','overdue')", [[cancelRequestTask.id, inactiveCancellationTask.id]])).rows[0].count, 0);
    await db.query("update public.employee_users set is_active=true where id=$1", [sujit]);

    const delegationTask = await write(db, IDS.admin, "create", {
      ...taskPayload(sujit, "Approval delegation notifications", "40000000-0000-4000-8000-000000000010"), category: "Operations"
    });
    assert.equal(delegationTask.approver_id, IDS.admin);
    await write(db, sujit, "start", { task_id: delegationTask.id, version: 1 });
    await write(db, sujit, "submit", { task_id: delegationTask.id, version: 2, request_id: "50000000-0000-4000-8000-000000000010", proof_text: "Ready for review" });
    await assert.rejects(() => write(db, IDS.admin, "delegate_approval", {
      task_id: delegationTask.id, version: 3, approver_id: sweta, reason: "   "
    }), /Choose a different active category manager/);
    await assert.rejects(() => write(db, IDS.admin, "delegate_approval", {
      task_id: delegationTask.id, version: 3, approver_id: sujit, reason: "Do not assign review to the worker"
    }), /Choose a different active category manager/);
    await db.query("update public.employee_users set is_active=false where id=$1", [sweta]);
    await assert.rejects(() => write(db, IDS.admin, "delegate_approval", {
      task_id: delegationTask.id, version: 3, approver_id: sweta, reason: "Reviewer is temporarily unavailable"
    }), /Choose a different active category manager/);
    await db.query("update public.employee_users set is_active=true where id=$1", [sweta]);
    const delegated = await write(db, IDS.admin, "delegate_approval", {
      task_id: delegationTask.id, version: 3, approver_id: sweta, reason: "Delegate to category manager"
    });
    assert.equal(delegated.approver_id, sweta);
    await assert.rejects(() => write(db, IDS.admin, "approve", { task_id: delegationTask.id, version: 4 }), /not the designated approver/);
    const delegationNotices = (await db.query("select recipient_id,details from public.gla_task_notifications where task_id=$1 and notification_type='approval_delegation'", [delegationTask.id])).rows;
    assert.deepEqual(new Set(delegationNotices.map(row => row.recipient_id)), new Set([sujit, sweta]));
    assert.ok(!delegationNotices.some(row => row.recipient_id === IDS.admin), "the Admin acting as giver and former reviewer receives no self-action notice");
    assert.ok(delegationNotices.some(row => row.recipient_id === sweta && row.details.recipient_roles.includes("new_reviewer")));
    assert.ok(delegationNotices.some(row => row.recipient_id === sujit && row.details.recipient_roles.includes("assignee")));
    assert.equal((await write(db, sweta, "approve", { task_id: delegationTask.id, version: 4 })).status, "completed");

    await db.query("select public.gla_task_admin_config($1,'set_user_role',$2::jsonb)", [IDS.admin, JSON.stringify({ user_id: IDS.tech, gla_task_role: "ADMIN", gla_task_categories: [], reason: "Enable Tech-designated Admin delegation acceptance test" })]);
    await db.query("select public.gla_task_admin_config($1,'set_user_role',$2::jsonb)", [IDS.admin, JSON.stringify({ user_id: IDS.otherManager, gla_task_role: "MANAGER", gla_task_categories: ["Operations"], reason: "Enable eligible Operations review delegation test" })]);
    const techDelegationTask = await write(db, IDS.tech, "create", {
      ...taskPayload(sujit, "Tech review delegation and history", "40000000-0000-4000-8000-000000000014"), category: "Operations"
    });
    assert.equal(techDelegationTask.approver_id, IDS.admin, "Tech-designated giver defaults to Anshul");
    await write(db, sujit, "start", { task_id: techDelegationTask.id, version: 1 });
    await write(db, sujit, "submit", { task_id: techDelegationTask.id, version: 2, request_id: "50000000-0000-4000-8000-000000000014", proof_text: "First Tech submission" });
    const preservedBeforeDelegation = (await db.query("select submission_deadline,time_needed_minutes,original_deadline_at,original_time_needed_minutes from public.gla_tasks where id=$1", [techDelegationTask.id])).rows[0];
    const submissionBeforeDelegation = (await db.query("select version,proof_text,feedback,submitted_at,decision,reviewed_by from public.gla_task_submissions where task_id=$1", [techDelegationTask.id])).rows[0];
    const eventsBeforeDelegation = (await db.query("select count(*)::int as count from public.gla_task_events where task_id=$1", [techDelegationTask.id])).rows[0].count;
    const sessionsBeforeDelegation = (await db.query("select count(*)::int as count,sum(extract(epoch from (ended_at-started_at))) as seconds from public.gla_task_time_sessions where task_id=$1", [techDelegationTask.id])).rows[0];
    const techDelegated = await write(db, IDS.tech, "delegate_approval", {
      task_id: techDelegationTask.id, version: 3, approver_id: IDS.otherManager, reason: "Anshul is unavailable; delegate to eligible Operations manager"
    });
    assert.equal(techDelegated.approver_id, IDS.otherManager);
    assert.equal(techDelegated.status, "waiting_approval");
    assert.deepEqual((await db.query("select submission_deadline,time_needed_minutes,original_deadline_at,original_time_needed_minutes from public.gla_tasks where id=$1", [techDelegationTask.id])).rows[0], preservedBeforeDelegation);
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_submissions where task_id=$1", [techDelegationTask.id])).rows[0].count, 1);
    assert.deepEqual((await db.query("select version,proof_text,feedback,submitted_at,decision,reviewed_by from public.gla_task_submissions where task_id=$1", [techDelegationTask.id])).rows[0], submissionBeforeDelegation);
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_events where task_id=$1", [techDelegationTask.id])).rows[0].count, eventsBeforeDelegation + 1, "delegation adds an audit event without replacing prior history");
    assert.deepEqual((await db.query("select count(*)::int as count,sum(extract(epoch from (ended_at-started_at))) as seconds from public.gla_task_time_sessions where task_id=$1", [techDelegationTask.id])).rows[0], sessionsBeforeDelegation);
    const techDelegationNotices = (await db.query("select recipient_id,details from public.gla_task_notifications where task_id=$1 and notification_type='approval_delegation'", [techDelegationTask.id])).rows;
    assert.equal(techDelegationNotices.length, 3, "each distinct participant gets at most one delegation notice");
    assert.deepEqual(new Set(techDelegationNotices.map(row => row.recipient_id)), new Set([IDS.admin, IDS.otherManager, sujit]));
    assert.ok(techDelegationNotices.some(row => row.recipient_id === IDS.admin && row.details.message === "This task has been reassigned to another reviewer." && row.details.can_open === false));
    assert.ok(techDelegationNotices.some(row => row.recipient_id === IDS.otherManager && row.details.message === "A task has been delegated to you for approval."));
    assert.ok(techDelegationNotices.some(row => row.recipient_id === sujit && row.details.message === "Your task's approver has been changed to Manager Two."));
    assert.ok(!techDelegationNotices.some(row => row.recipient_id === IDS.tech), "the acting Tech giver receives no self-action notice");
    const delegationAudit = (await db.query("select actor_id,reason,details,created_at from public.gla_task_events where task_id=$1 and event_type='approval_delegated'", [techDelegationTask.id])).rows[0];
    assert.equal(delegationAudit.actor_id, IDS.tech);
    assert.equal(delegationAudit.reason, "Anshul is unavailable; delegate to eligible Operations manager");
    assert.ok(delegationAudit.created_at);
    assert.equal(delegationAudit.details.before.approver_id, IDS.admin);
    assert.equal(delegationAudit.details.after.approver_id, IDS.otherManager);
    await assert.rejects(() => write(db, IDS.admin, "approve", { task_id: techDelegationTask.id, version: 4 }), /not the designated approver/);
    assert.equal((await db.query("select status from public.gla_tasks where id=$1", [techDelegationTask.id])).rows[0].status, "waiting_approval");
    await write(db, IDS.otherManager, "request_changes", { task_id: techDelegationTask.id, version: 4, feedback: "Please add the missing details" });
    await write(db, sujit, "start", { task_id: techDelegationTask.id, version: 5 });
    await write(db, sujit, "submit", { task_id: techDelegationTask.id, version: 6, request_id: "50000000-0000-4000-8000-000000000016", proof_text: "Second Tech submission" });
    assert.equal((await db.query("select approver_id from public.gla_tasks where id=$1", [techDelegationTask.id])).rows[0].approver_id, IDS.otherManager);
    assert.equal((await write(db, IDS.otherManager, "approve", { task_id: techDelegationTask.id, version: 7 })).status, "completed");

    const managerDelegationTask = await write(db, sweta, "create", {
      ...taskPayload(sujit, "Manager giver delegation notice", "40000000-0000-4000-8000-000000000017"), category: "Operations"
    });
    await write(db, sujit, "start", { task_id: managerDelegationTask.id, version: 1 });
    await write(db, sujit, "submit", { task_id: managerDelegationTask.id, version: 2, request_id: "50000000-0000-4000-8000-000000000017", proof_text: "Ready for Admin delegation" });
    await write(db, IDS.admin, "delegate_approval", {
      task_id: managerDelegationTask.id, version: 3, approver_id: IDS.otherManager, reason: "Assign review to the available category manager"
    });
    const managerDelegationNotices = (await db.query("select recipient_id,details from public.gla_task_notifications where task_id=$1 and notification_type='approval_delegation'", [managerDelegationTask.id])).rows;
    assert.equal(managerDelegationNotices.length, 3, "overlapping giver/former-reviewer roles still produce one notice for that person");
    assert.deepEqual(new Set(managerDelegationNotices.map(row => row.recipient_id)), new Set([sweta, sujit, IDS.otherManager]));
    const giverDelegationNotice = managerDelegationNotices.find(row => row.recipient_id === sweta);
    assert.equal(giverDelegationNotice.details.message, "The reviewer for your assigned task has been changed to Manager Two.");
    assert.deepEqual(new Set(giverDelegationNotice.details.recipient_roles), new Set(["task_giver"]));
    assert.equal((await write(db, IDS.otherManager, "approve", { task_id: managerDelegationTask.id, version: 4 })).status, "completed");

    const adminReviewTask = await write(db, IDS.admin, "create", {
      ...taskPayload(sujit, "Designated Admin can request changes", "40000000-0000-4000-8000-000000000013"), category: "Operations"
    });
    assert.equal(adminReviewTask.approver_id, IDS.admin);
    await write(db, sujit, "start", { task_id: adminReviewTask.id, version: 1 });
    await write(db, sujit, "submit", { task_id: adminReviewTask.id, version: 2, request_id: "50000000-0000-4000-8000-000000000013", proof_text: "Needs correction" });
    const adminRework = await write(db, IDS.admin, "request_changes", { task_id: adminReviewTask.id, version: 3, feedback: "Please correct the submitted labels" });
    assert.equal(adminRework.status, "needs_changes");
    const adminFeedback = (await db.query("select feedback,reviewed_by from public.gla_task_submissions where task_id=$1 and decision='changes_requested'", [adminReviewTask.id])).rows[0];
    assert.equal(adminFeedback.feedback, "Please correct the submitted labels");
    assert.equal(adminFeedback.reviewed_by, IDS.admin);

    const correctableTask = await write(db, sweta, "create", {
      ...taskPayload(sujit, "Correctable time", "40000000-0000-4000-8000-000000000007"), category: "Operations"
    });
    await write(db, sujit, "start", { task_id: correctableTask.id, version: 1 });
    await endSessionForFixture(db, correctableTask.id, sujit);
    const session = (await db.query("select id from public.gla_task_time_sessions where task_id=$1", [correctableTask.id])).rows[0];
    await db.query("update public.gla_task_time_sessions set started_at=clock_timestamp()-interval '5 minutes',ended_at=clock_timestamp()-interval '1 minute' where id=$1", [session.id]);
    const correctedEnd = (await db.query("select clock_timestamp()-interval '2 minutes' as ended_at")).rows[0].ended_at;
    await write(db, sweta, "correct_session", { task_id: correctableTask.id, version: 3, session_id: session.id, ended_at: correctedEnd });
    const correction = (await db.query("select ended_at,corrected_by from public.gla_task_time_sessions where id=$1", [session.id])).rows[0];
    assert.equal(correction.corrected_by, sweta);
    const correctionAudit = (await db.query("select details from public.gla_task_events where task_id=$1 and event_type='session_corrected'", [correctableTask.id])).rows[0].details;
    assert.ok(correctionAudit.ended_at_before);
    assert.ok(correctionAudit.ended_at_after);
    const overlapTask = await write(db, sweta, "create", {
      ...taskPayload(sujit, "Overlapping time", "40000000-0000-4000-8000-000000000008"), category: "Operations"
    });
    await db.query("insert into public.gla_task_time_sessions(task_id,worker_id,started_at,ended_at) values($1,$2,clock_timestamp()-interval '150 seconds',clock_timestamp()-interval '30 seconds')", [overlapTask.id, sujit]);
    const overlappingEnd = (await db.query("select clock_timestamp()-interval '90 seconds' as ended_at")).rows[0].ended_at;
    await assert.rejects(() => write(db, sweta, "correct_session", { task_id: correctableTask.id, version: 3, session_id: session.id, ended_at: overlappingEnd }), /overlap another session/);

    const adminSelf = await write(db, IDS.admin, "create", {
      ...taskPayload(IDS.admin, "Admin self task", "40000000-0000-4000-8000-000000000006"), category: "Technology", task_giver_id: IDS.manager
    });
    assert.equal(adminSelf.task_giver_id, IDS.admin);
    assert.equal(adminSelf.approver_id, null);
    await write(db, IDS.admin, "start", { task_id: adminSelf.id, version: 1 });
    const adminSelfSubmitted = await write(db, IDS.admin, "submit", { task_id: adminSelf.id, version: 2, request_id: "50000000-0000-4000-8000-000000000003", proof_text: "Admin self-work complete" });
    assert.equal(adminSelfSubmitted.status, "completed");
    const completedSession = (await db.query("select id,ended_at from public.gla_task_time_sessions where task_id=$1", [adminSelf.id])).rows[0];
    await assert.rejects(() => write(db, IDS.admin, "correct_session", {
      task_id: adminSelf.id, version: 4, session_id: completedSession.id, ended_at: completedSession.ended_at
    }), /Completed and cancelled tasks are read-only/);
    await assert.rejects(() => write(db, IDS.admin, "approve", { task_id: adminSelf.id, version: 4 }), /Completed and cancelled tasks are read-only/);
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_events where task_id=$1 and event_type='self_auto_completed'", [adminSelf.id])).rows[0].count, 1);

    const reviewerTransferTask = await write(db, IDS.admin, "create", {
      ...taskPayload(sujit, "Review transfer before deactivation", "40000000-0000-4000-8000-000000000011"), category: "Operations"
    });
    await write(db, sujit, "start", { task_id: reviewerTransferTask.id, version: 1 });
    await write(db, sujit, "submit", { task_id: reviewerTransferTask.id, version: 2, request_id: "50000000-0000-4000-8000-000000000011", proof_text: "Ready for reviewer transfer" });
    const reviewerTransfer = await write(db, IDS.admin, "delegate_approval", {
      task_id: reviewerTransferTask.id, version: 3, approver_id: sweta, reason: "Transfer review before account deactivation"
    });
    assert.equal(reviewerTransfer.approver_id, sweta);
    await db.query("update public.employee_users set is_active=false where id=$1", [IDS.admin]);
    const reviewedBySuccessor = await write(db, sweta, "approve", { task_id: reviewerTransferTask.id, version: 4 });
    assert.equal(reviewedBySuccessor.status, "completed");
  } finally {
    await db.close();
  }
});

test("J01 Operations and Socials examples preserve time, approvals, efficiency and recipient notices", {
  skip: !enginePath && "Set GLATASK_PGLITE_PATH to run isolated PostgreSQL coverage"
}, async () => {
  const db = await database();
  try {
    await installFresh(db);
    await db.exec(SQL("gla_task_workbook_membership_seed.sql"));
    const manager = "7477e25a-9724-4fa0-9498-891204d2e064", worker = "23e2a282-8b64-4703-8c8e-89d11e9d6f6c";
    await db.query("select public.gla_task_admin_config($1,'set_user_role',$2::jsonb)", [IDS.admin, JSON.stringify({ user_id: manager, gla_task_role: "MANAGER", gla_task_categories: ["Operations", "Socials"], reason: "Prepare both J01 task categories" })]);
    await db.query("select public.gla_task_admin_config($1,'set_user_role',$2::jsonb)", [IDS.admin, JSON.stringify({ user_id: worker, gla_task_role: "EMPLOYEE", gla_task_categories: [], reason: "Grant J01 worker access" })]);
    for (const category of ["Operations", "Socials"]) {
      await db.query("select public.gla_task_admin_config($1,'upsert_membership',$2::jsonb)", [IDS.admin, JSON.stringify({ manager_id: manager, employee_id: worker, team_key: `j01_${category.toLowerCase()}`, source_division: "J01", source_team: category, category, is_active: true, reason: `Prepare J01 ${category} assignment` })]);
    }
    const now = Date.now(), anchor = new Date(now - 5 * 60 * 60 * 1000), atMinute = minute => new Date(anchor.getTime() + minute * 60_000).toISOString();
    const ops = await write(db, manager, "create", {
      ...taskPayload(worker, "Prepare today's dispatch summary", "80000000-0000-4000-8000-000000000001", new Date(now + 6 * 60 * 60 * 1000).toISOString()),
      category: "Operations", time_needed_minutes: 60
    });
    await write(db, worker, "start", { task_id: ops.id, version: 1 });
    await endSessionForFixture(db, ops.id, worker);
    let opsSessions = (await db.query("select id from public.gla_task_time_sessions where task_id=$1 order by started_at", [ops.id])).rows;
    await db.query("update public.gla_task_time_sessions set started_at=$1,ended_at=$2 where id=$3", [atMinute(10), atMinute(35), opsSessions[0].id]);
    await write(db, worker, "start", { task_id: ops.id, version: 3 });
    await endSessionForFixture(db, ops.id, worker);
    opsSessions = (await db.query("select id from public.gla_task_time_sessions where task_id=$1 order by started_at", [ops.id])).rows;
    await db.query("update public.gla_task_time_sessions set started_at=$1,ended_at=$2 where id=$3", [atMinute(50), atMinute(85), opsSessions[1].id]);
    const opsSubmission = await write(db, worker, "submit", { task_id: ops.id, version: 5, request_id: "81000000-0000-4000-8000-000000000001", proof_text: "Dispatch summary complete" });
    assert.equal(opsSubmission.status, "waiting_approval");
    const opsDelivery = (await db.query("select submitted_at,deadline_at_submission from public.gla_task_submissions where task_id=$1", [ops.id])).rows[0];
    assert.ok(opsDelivery.submitted_at <= opsDelivery.deadline_at_submission);
    await write(db, manager, "approve", { task_id: ops.id, version: 6 });
    const opsActual = (await db.query("select sum(extract(epoch from (ended_at-started_at)))::int as seconds from public.gla_task_time_sessions where task_id=$1", [ops.id])).rows[0].seconds;
    assert.equal(opsActual, 60 * 60);
    assert.equal(Math.round((60 * 60 / opsActual) * 1000) / 10, 100);
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_notifications where task_id=$1 and notification_type='assignment' and recipient_id=$2", [ops.id, worker])).rows[0].count, 1);
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_notifications where task_id=$1 and notification_type='submission' and recipient_id=$2", [ops.id, manager])).rows[0].count, 1);
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_notifications where task_id=$1 and notification_type='approval' and recipient_id=$2", [ops.id, worker])).rows[0].count, 1);

    const socials = await write(db, manager, "create", {
      ...taskPayload(worker, "Create three Instagram sale creatives", "80000000-0000-4000-8000-000000000002", new Date(now + 4 * 60 * 60 * 1000).toISOString()),
      category: "Socials", time_needed_minutes: 120
    });
    await write(db, worker, "start", { task_id: socials.id, version: 1 });
    await endSessionForFixture(db, socials.id, worker);
    let socialsSessions = (await db.query("select id from public.gla_task_time_sessions where task_id=$1 order by started_at", [socials.id])).rows;
    await db.query("update public.gla_task_time_sessions set started_at=$1,ended_at=$2 where id=$3", [atMinute(30), atMinute(150), socialsSessions[0].id]);
    await write(db, worker, "submit", { task_id: socials.id, version: 3, request_id: "81000000-0000-4000-8000-000000000002", proof_text: "First creative set" });
    await write(db, manager, "request_changes", { task_id: socials.id, version: 4, feedback: "Change the background colour and increase the discount text size." });
    await write(db, worker, "start", { task_id: socials.id, version: 5 });
    await endSessionForFixture(db, socials.id, worker);
    socialsSessions = (await db.query("select id from public.gla_task_time_sessions where task_id=$1 order by started_at", [socials.id])).rows;
    await db.query("update public.gla_task_time_sessions set started_at=$1,ended_at=$2 where id=$3", [atMinute(210), atMinute(240), socialsSessions[1].id]);
    await write(db, worker, "submit", { task_id: socials.id, version: 7, request_id: "81000000-0000-4000-8000-000000000003", proof_text: "Corrected creative set" });
    await write(db, manager, "approve", { task_id: socials.id, version: 8 });
    const socialsResult = (await db.query(`select t.status,t.original_time_needed_minutes,t.original_deadline_at,
      (select sum(extract(epoch from (ts.ended_at-ts.started_at)))::int from public.gla_task_time_sessions ts where ts.task_id=t.id) as actual_seconds,
      (select count(*)::int from public.gla_task_submissions s where s.task_id=t.id) as submissions,
      (select count(*)::int from public.gla_task_submissions s where s.task_id=t.id and s.decision='changes_requested') as reworks,
      (select bool_and(s.submitted_at<=s.deadline_at_submission) from public.gla_task_submissions s where s.task_id=t.id) as all_submissions_on_time
      from public.gla_tasks t where t.id=$1`, [socials.id])).rows[0];
    assert.equal(socialsResult.status, "completed");
    assert.equal(socialsResult.actual_seconds, 150 * 60);
    assert.equal(Math.round((socialsResult.original_time_needed_minutes * 60 / socialsResult.actual_seconds) * 1000) / 10, 80);
    assert.equal(socialsResult.submissions, 2);
    assert.equal(socialsResult.reworks, 1);
    assert.equal(socialsResult.all_submissions_on_time, true);
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_notifications where task_id=$1 and notification_type='rework' and recipient_id=$2", [socials.id, worker])).rows[0].count, 1);
    await db.query("select public.gla_task_emit_due_reminders()");
    assert.equal((await db.query("select count(*)::int as count from public.gla_task_notifications where task_id=any($1::uuid[]) and notification_type in ('deadline_soon','overdue')", [[ops.id, socials.id]])).rows[0].count, 0);
  } finally {
    await db.close();
  }
});

test("Completed Tasks numbering backfills deterministically, audits assignment, and never reuses deleted numbers", {
  skip: !enginePath && "Set GLATASK_PGLITE_PATH to run isolated PostgreSQL coverage"
}, async t => {
  const db = await database();
  t.after(() => db.close());
  await installFresh(db);
  const contentMembership = (await db.query("select id from public.gla_task_manager_memberships where manager_id=$1 and employee_id=$2 and team_key='content'", [IDS.manager, IDS.employee])).rows[0].id;
  const designMembership = (await db.query(`insert into public.gla_task_manager_memberships(manager_id,employee_id,team_key,source_division,source_team,category,is_active)
    values($1,$2,'design','DESIGN TEAM','EMPLOYEE','Performance',true) returning id`, [IDS.manager, IDS.employee])).rows[0].id;
  const allowlistMembership = (await db.query(`insert into public.gla_task_manager_memberships(manager_id,employee_id,team_key,source_division,source_team,category,is_active)
    values($1,$2,'assign_allowlist','ADMIN','EMPLOYEE','Performance',true) returning id`, [IDS.admin, IDS.employee])).rows[0].id;
  const older = (await db.query(`insert into public.gla_tasks(task_giver_id,assigned_to,category,task_name,status,created_at)
    values($1,$2,'Performance','Older','completed','2026-01-01T00:00:00Z') returning id`, [IDS.manager, IDS.employee])).rows[0];
  const newer = (await db.query(`insert into public.gla_tasks(task_giver_id,assigned_to,category,task_name,status,created_at)
    values($1,$2,'Performance','Newer','completed','2026-01-02T00:00:00Z') returning id`, [IDS.manager, IDS.employee])).rows[0];
  const tieA = "10000000-0000-4000-8000-000000000010", tieB = "10000000-0000-4000-8000-000000000011";
  await db.query(`insert into public.gla_tasks(id,task_giver_id,assigned_to,category,task_name,status,created_at) values
    ($1,$3,$4,'Performance','Tie A','completed','2026-01-03T00:00:00Z'),
    ($2,$3,$4,'Performance','Tie B','completed','2026-01-03T00:00:00Z')`, [tieA, tieB, IDS.manager, IDS.employee]);
  const preflight = (await db.query(SQL("migrations/20261221_glatask/04_check_completed_tasks.sql"))).rows;
  assert.ok(preflight.some(row => row.item === "Task numbers" && row.status === "UPDATE"));
  assert.ok(preflight.every(row => row.status !== "STOP"));
  await db.exec(SQL("migrations/20261221_glatask/03_completed_tasks.sql"));
  await db.query("update public.employee_users set gla_task_role='EMPLOYEE' where id=$1", [IDS.employee]);
  await db.query("update public.employee_users set gla_task_role='MANAGER' where id=$1", [IDS.otherManager]);
  await db.query("update public.employee_users set gla_task_role='ADMIN' where id=$1", [IDS.admin]);
  const assigned = (await db.query("select id,task_number from public.gla_tasks order by task_number")).rows;
  assert.equal(assigned.length, 4);
  assert.equal(assigned[0].id, older.id);
  assert.equal(assigned[0].task_number, 1);
  assert.equal(assigned[1].id, newer.id);
  assert.equal(assigned[1].task_number, 2);
  assert.deepEqual(assigned.slice(2).map(row => [row.id,row.task_number]), [[tieA,3],[tieB,4]], "same-time backfill uses UUID order as a deterministic tie-breaker");
  await assert.rejects(() => db.query("update public.gla_tasks set task_number=500 where id=$1", [older.id]), /Task number cannot be changed/);
  await assert.rejects(() => db.query("delete from public.gla_tasks where id=$1", [newer.id]), /foreign key constraint/);
  await db.query("select setval('public.gla_tasks_task_number_seq',9999,true)");
  await db.query("begin");
  const rolledBackNumber = (await db.query(`insert into public.gla_tasks(task_giver_id,assigned_to,category,task_name,status)
    values($1,$2,'Performance','Rolled back assignment','completed') returning task_number`, [IDS.manager, IDS.employee])).rows[0].task_number;
  assert.equal(rolledBackNumber, 10000);
  await db.query("rollback");
  const inserted = (await db.query(`insert into public.gla_tasks(task_giver_id,assigned_to,category,task_name,status,task_number)
    values($1,$2,'Performance','Next','completed',1) returning id,task_number`, [IDS.manager, IDS.employee])).rows[0];
  assert.equal(inserted.task_number, 10001, "rolled-back number stays consumed and a supplied number is ignored");
  const taggedTasks = {};
  for (const [team, membershipId] of [["content", contentMembership], ["design", designMembership]]) {
    taggedTasks[team] = (await db.query(`insert into public.gla_tasks(task_giver_id,assigned_to,assignment_membership_id,category,task_name,status,created_at)
      values($1,$2,$3,'Performance',$4,'completed','2026-01-04T00:00:00Z') returning id`, [IDS.manager, IDS.employee, membershipId, `Team ${team}`])).rows[0].id;
  }
  const allowlistTaskId = (await db.query(`insert into public.gla_tasks(task_giver_id,assigned_to,assignment_membership_id,category,task_name,status,created_at)
    values($1,$2,$3,'Performance','Admin allowlist task','completed','2026-01-05T00:00:00Z') returning id`, [IDS.admin, IDS.employee, allowlistMembership])).rows[0].id;
  const concurrent = await Promise.all(Array.from({ length: 8 }, (_, index) => db.query(`insert into public.gla_tasks(task_giver_id,assigned_to,category,task_name,status)
    values($1,$2,'Performance',$3,'completed') returning task_number`, [IDS.manager, IDS.employee, `Concurrent ${index}`])));
  const concurrentNumbers = concurrent.map(result => result.rows[0].task_number);
  assert.equal(new Set(concurrentNumbers).size, concurrentNumbers.length);
  const makeCompleted = async (name, originalMinutes, submittedAt) => {
    const row = (await db.query(`insert into public.gla_tasks(task_giver_id,assigned_to,approver_id,category,task_name,submission_deadline,time_needed_minutes,original_time_needed_minutes,status)
      values($1,$2,$1,'Performance',$3,'2026-12-22T12:00:00Z',90,$4,'completed') returning id`, [IDS.manager, IDS.employee, name, originalMinutes])).rows[0];
    if (submittedAt) await db.query(`insert into public.gla_task_submissions(task_id,version,request_id,submitted_by,submitted_at,decision,reviewed_by,reviewed_at)
      values($1,1,gen_random_uuid(),$2,$3,'approved',$4,$3)`, [row.id, IDS.employee, submittedAt, IDS.manager]);
    return row.id;
  };
  const revisedId = await makeCompleted("Approved after revision", 60, "2026-12-21T12:00:00Z");
  await db.query("update public.gla_task_submissions set decision='changes_requested',reviewed_at='2026-12-21T11:30:00Z' where task_id=$1", [revisedId]);
  await db.query(`insert into public.gla_task_submissions(task_id,version,request_id,submitted_by,submitted_at,decision,reviewed_by,reviewed_at)
    values($1,2,gen_random_uuid(),$2,'2026-12-21T12:00:00Z','approved',$3,'2026-12-21T12:30:00Z')`, [revisedId, IDS.employee, IDS.manager]);
  await db.query(`insert into public.gla_task_time_sessions(task_id,worker_id,started_at,ended_at) values
    ($1,$2,'2026-12-21T05:00:00Z','2026-12-21T05:30:00Z'),($1,$2,'2026-12-21T06:00:00Z','2026-12-21T06:30:00Z')`, [revisedId, IDS.employee]);
  const estimateOnlyId = await makeCompleted("Estimate without recorded work", 30, "2026-12-21T09:00:00Z");
  const actualOnlyId = await makeCompleted("Recorded work without estimate", null, "2026-12-21T10:00:00Z");
  await db.query("insert into public.gla_task_time_sessions(task_id,worker_id,started_at,ended_at) values($1,$2,'2026-12-21T07:00:00Z','2026-12-21T07:20:00Z')", [actualOnlyId, IDS.employee]);
  await db.query(`insert into public.gla_tasks(task_giver_id,assigned_to,category,task_name,status,created_at)
    select $1,$2,'Performance','Page row '||n,'completed','2025-01-01T00:00:00Z'::timestamptz+n*interval '1 second'
    from generate_series(1,7) n`, [IDS.manager, IDS.employee]);
  const list = (await db.query("select public.gla_task_completed_list($1,1,'',null,null,null,null,null) as result", [IDS.manager])).rows[0].result;
  assert.equal(list.total, 25, "authorized history is counted in SQL before paging");
  assert.equal(list.rows.length, 20);
  assert.deepEqual(list.people, [{ id: IDS.employee, name: "Employee One" }], "person options are authorized assignees in the filtered task set");
  assert.deepEqual(list.teams.map(team => team.value).sort(), ["content", "design"], "team options come only from authorized saved assignment memberships");
  const contentFiltered = (await db.query("select public.gla_task_completed_list($1,1,'',null,'content',null,null,null) as result", [IDS.manager])).rows[0].result;
  assert.equal(contentFiltered.total, 1);
  assert.equal(contentFiltered.rows[0].id, taggedTasks.content, "team filter uses the task's saved membership, not the employee's other memberships");
  assert.deepEqual(contentFiltered.people, [{ id: IDS.employee, name: "Employee One" }]);
  const designFiltered = (await db.query("select public.gla_task_completed_list($1,1,'',null,'design',null,null,null) as result", [IDS.manager])).rows[0].result;
  assert.equal(designFiltered.total, 1);
  assert.equal(designFiltered.rows[0].id, taggedTasks.design);
  await assert.rejects(() => db.query("select public.gla_task_completed_list($1,1,'',null,'online_marketing',null,null,null)", [IDS.manager]), /Invalid team filter/);
  const secondPage = (await db.query("select public.gla_task_completed_list($1,2,'',null,null,null,null,null) as result", [IDS.manager])).rows[0].result;
  assert.equal(secondPage.rows.length, 5);
  assert.equal([...list.rows, ...secondPage.rows].find(row => row.id === inserted.id).task_number, "10001", "task numbers remain exact strings above #9999");
  assert.equal(secondPage.rows.find(row => row.id === older.id).submitted_at, null, "missing historical submission time is not fabricated");
  assert.equal(new Set([...list.rows, ...secondPage.rows].map(row => row.id)).size, 25, "pages have no duplicate tasks or gaps");
  const approvedRows = (await db.query("select public.gla_task_completed_list($1,1,'',null,null,null,'2026-12-21','2026-12-21') as result", [IDS.manager])).rows[0].result;
  assert.equal(approvedRows.total, 3, "IST filtering uses final successful submissions");
  const revisedRow = approvedRows.rows.find(row => row.id === revisedId);
  assert.equal(revisedRow.submitted_at, "2026-12-21T12:00:00+00:00", "date and sort time come from the approved revision");
  assert.equal(revisedRow.actual_seconds, 3600, "each session across the revision attempts is counted once");
  assert.equal(revisedRow.productivity_percent, 100, "productivity uses the preserved original estimate");
  assert.equal(approvedRows.rows.find(row => row.id === estimateOnlyId).productivity_percent, null);
  assert.equal(approvedRows.rows.find(row => row.id === actualOnlyId).productivity_percent, null);
  assert.equal(approvedRows.summary.estimated_seconds, 5400, "estimated summary includes every available estimate");
  assert.equal(approvedRows.summary.actual_seconds, 4800, "actual summary includes every available session total");
  assert.equal(approvedRows.summary.productivity_percent, 100, "overall productivity excludes incomplete estimate/actual pairs");
  const employeeList = (await db.query("select public.gla_task_completed_list($1,1,'',null,null,null,null,null) as result", [IDS.employee])).rows[0].result;
  assert.equal(employeeList.total, 26, "employees see their assigned completed work");
  assert.equal(employeeList.rows.find(row => row.id === allowlistTaskId).team_key, null, "Admin-allowlist assignment is not presented as a department team");
  const adminList = (await db.query("select public.gla_task_completed_list($1,1,'',null,null,null,null,null) as result", [IDS.admin])).rows[0].result;
  assert.equal(adminList.total, 1, "Admin sees tasks they gave");
  assert.deepEqual(adminList.teams, [], "Admin allowlist tasks do not become a named team option");
  const unrelatedList = (await db.query("select public.gla_task_completed_list($1,1,'',null,null,null,null,null) as result", [IDS.otherManager])).rows[0].result;
  assert.equal(unrelatedList.total, 0, "unrelated managers cannot use the listing RPC to see tasks");
  const personFiltered = (await db.query("select public.gla_task_completed_list($1,1,'',null,null,$2,null,null) as result", [IDS.manager, IDS.otherManager])).rows[0].result;
  assert.equal(personFiltered.total, 0, "a person filter cannot widen the manager's authorized records");
  assert.equal((await db.query("select count(*)::int as n from public.gla_task_events where event_type='task_number_assigned'")).rows[0].n, 26);
  await assert.rejects(() => db.query("delete from public.gla_task_events where event_type='task_number_assigned'"), /Task number audit history cannot be changed or deleted/);
  await db.exec(SQL("migrations/20261221_glatask/03_completed_tasks.sql"));
  assert.equal((await db.query("select task_number from public.gla_tasks where id=$1", [older.id])).rows[0].task_number, 1);
  const report = (await db.query(SQL("migrations/20261221_glatask/04_check_completed_tasks.sql"))).rows;
  assert.ok(report.every(row => row.status !== "STOP"));
  assert.equal(report.find(row => row.item === "Completed Tasks database listing").status, "OK");
  assert.equal(report.find(row => row.item === "Completed Tasks team filter").status, "OK");
  assert.equal(report.find(row => row.item === "Completed tasks without successful submission timestamp").status, "REVIEW");
});

test("20261221 existing-project upgrade migrates reviewers and applies Anshul/Admin review rules", {
  skip: !enginePath && "Set GLATASK_PGLITE_PATH to run isolated PostgreSQL coverage"
}, async t => {
  const db = await database();
  t.after(() => db.close());
  await installFresh(db);
  await db.exec("create schema storage; create table storage.buckets(id text primary key,public boolean not null,file_size_limit bigint,allowed_mime_types text[]); create table storage.objects(bucket_id text not null,name text not null,metadata jsonb not null default '{}'); insert into storage.buckets values('gla-task-attachments',false,2097152,array['application/pdf','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','text/csv','text/plain']);");
  await db.exec("alter table public.gla_task_manager_memberships add column can_assign_tasks boolean; update public.gla_task_manager_memberships set can_assign_tasks=true;");
  await db.query("update public.employee_users set gla_task_role='EMPLOYEE' where id=$1", [IDS.employee]);
  await db.query("update public.employee_users set gla_task_role='ADMIN',gla_task_categories='{}' where id=$1", [IDS.otherManager]);
  const legacyAssigned = await db.query(`insert into public.gla_tasks(task_giver_id,assigned_to,approver_id,category,task_name,submission_deadline,time_needed_minutes,status)
    values($1,$2,$3,'Performance','Legacy pending approval',now()+interval '1 day',30,'waiting_approval') returning id,version`, [IDS.manager, IDS.employee, IDS.otherManager]);
  const legacySelf = await db.query(`insert into public.gla_tasks(task_giver_id,assigned_to,approver_id,category,task_name,submission_deadline,time_needed_minutes,status)
    values($1,$1,$2,'Performance','Legacy self task',now()+interval '1 day',30,'not_started') returning id`, [IDS.manager, IDS.otherManager]);

  await db.exec(SQL("migrations/20261221_glatask/02_upgrade.sql"));
  const writeHash = (await db.query("select md5(replace(prosrc,chr(13),'')) as hash from pg_proc where proname='gla_task_write'")).rows[0].hash;
  assert.equal(writeHash, "ec659bdd0a13edeb3ba1c4edfd2cbd45", "the postflight function fingerprint matches the SQL checker");
  const tabSeenHash = (await db.query("select md5(replace(prosrc,chr(13),'')) as hash from pg_proc where proname='gla_task_mark_tab_events_seen'")).rows[0].hash;
  assert.equal(tabSeenHash, "98176a43ced2ebd14bbdcca2acf77a0c", "the postflight tab-cue fingerprint matches the SQL checker");
  const report = (await db.query(SQL("migrations/20261221_glatask/01_check.sql"))).rows;
  const expectedFunctions = [
    "public.gla_task_admin_config(uuid,text,jsonb)", "public.gla_task_emit_due_reminders()",
    "public.gla_task_mark_notifications_read(uuid,uuid[])", "public.gla_task_mark_tab_events_seen(uuid,text)",
    "public.gla_task_notify(uuid,uuid,text,text,jsonb)", "public.gla_task_write(uuid,text,jsonb)"
  ];
  assert.deepEqual(expectedFunctions.map(name => report.find(row => row.item === name)?.status), Array(6).fill("OK"));
  assert.equal(report.find(row => row.item === "Existing task reviewers").status, "OK");
  assert.equal(report.find(row => row.item === "Anshul assignment account").status, "OK");
  assert.ok(!report.some(row => row.status === "STOP"), "postflight has no blocking schema or function result");
  const migrated = (await db.query("select id,approver_id,version,status from public.gla_tasks where id=any($1::uuid[])", [[legacyAssigned.rows[0].id, legacySelf.rows[0].id]])).rows;
  assert.equal(migrated.find(row => row.id === legacyAssigned.rows[0].id).approver_id, IDS.manager);
  assert.equal(migrated.find(row => row.id === legacyAssigned.rows[0].id).version, legacyAssigned.rows[0].version + 1);
  assert.equal(migrated.find(row => row.id === legacySelf.rows[0].id).approver_id, null);
  assert.equal((await db.query("select count(*)::int as count from public.gla_task_events where event_type='reviewer_migration'")).rows[0].count, 2);

  const unrestricted = await write(db, IDS.admin, "create", {
    ...taskPayload(IDS.employee, "Anshul cross-category task", "40000000-0000-4000-8000-000000000061"), category: "Technology"
  });
  assert.equal(unrestricted.approver_id, IDS.admin);
  await write(db, IDS.employee, "start", { task_id: unrestricted.id, version: 1 });
  await write(db, IDS.employee, "stop_for_submission", { task_id: unrestricted.id, version: 2 });
  await write(db, IDS.employee, "submit", { task_id: unrestricted.id, version: 3, request_id: "50000000-0000-4000-8000-000000000061", proof_text: "Ready" });
  const reviewedByOtherAdmin = await write(db, IDS.otherManager, "approve", { task_id: unrestricted.id, version: 4 });
  assert.equal(reviewedByOtherAdmin.status, "completed");
  assert.equal((await db.query("select reviewed_by from public.gla_task_submissions where task_id=$1", [unrestricted.id])).rows[0].reviewed_by, IDS.otherManager);

  await assert.rejects(() => write(db, IDS.otherManager, "create", {
    ...taskPayload(IDS.employee, "Admin still needs allowlist", "40000000-0000-4000-8000-000000000062"), category: "Technology"
  }), /Admin assignment allowlist/);
});
