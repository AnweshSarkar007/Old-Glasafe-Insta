# GlaTask manual rollout and recovery

GlaTask schema changes are SQL source only until a human applies them in Supabase. Do not run these files from Render startup or an application route.

For the current consolidated membership model, run the read-only [2026-12-23 compatibility check](../backend/sql/migrations/20261223_glatask_readonly_compatibility_check.sql) before rollout. Review all required column results, RPC signatures, active permission counts, task/audit counts and the full active manager/employee/category/team mapping. In particular, `can_assign_tasks` must be present and its enabled rows must match the reviewed assignments. The script does not modify data. It complements the older 2026-12-21 upgrade check, whose workbook roster is a historical 36-row seed and should not be used as the expected consolidated roster.

On 2026-12-23, read-only checks of the configured project found all expected roster columns present, all five RPC signatures required by the current app installed, 57 active memberships with all 57 assignment-enabled, zero tasks, 73 `admin_config_%` audit events, and no inactive memberships. The full active manager/team mapping matches the requested roster counts: Subhadeep 9, Abhishek 6, Sweta 10, Trishita 9, with Anshul's two Technology rows. An authenticated Playwright check against `localhost:5000` rendered the expected Admin, Manager and Employee Design options, Admin Content/Tech/Socials options, and Workload employee counts of Admin 24, Subhadeep 9, Trishita 9 and Ishita 18, with no browser exceptions. The direct read-only `04_check_completed_tasks.sql` preflight found the optional permanent-numbering migration absent. The current Completed Tasks route now reads existing task/submission/session/membership tables directly, so it does not require that migration or add a production column. After the local server restart, its API returned 200 and the browser rendered the empty state with zero tasks and no page errors. No live SQL was applied.

## Founder’s Office manager category (2026-12-23)

For the consolidated installation run only [the Founders Office migration](../backend/sql/migrations/20261223_glatask_founders_office_category.sql) in Supabase SQL Editor. Replace YOUR_ADMIN_EMAIL with the applying GlaTask Admin's email and run the entire file. Skip the standalone admin RPC. The transaction checks the installed constraint and manager validator, extends them in place, and uses the existing audited role action to add Founders Office while keeping Operations. A mismatch stops the transaction. Confirm the final result shows only Sweta Thapa with both categories. Restart the backend and refresh the Admin portal. Founders Office filters Team Tasks and Admin Workload by manager, and Operations remains Sweta's task category.

## Existing project with assignment permissions (2026-12-21)

Use this path for the six-table installation whose live write function checks `gla_task_manager_memberships.can_assign_tasks`. The generic write file would remove that restriction. The two files below replace the generic instructions for this release. Skip the fresh schema, legacy migration, both standalone RPC files, role bootstrap and workbook import. The bootstrap would revoke existing Employee access.

1. Save a current backup or recovery point covering the data, function definitions and grants. In the correct Supabase SQL Editor, run the entire [01_check.sql](../backend/sql/migrations/20261221_glatask/01_check.sql) and keep the results. This reads an existing workflow database and Storage metadata. If it errors or reports STOP, resolve that issue before applying. UPDATE marks expected differences from this snapshot. If the database has newer custom functions, compare them first. Function checksums include formatting except carriage returns.
2. Inspect REVIEW rows separately. Confirm the Storage bucket `gla-task-attachments` is private, limited to 2,097,152 bytes, with the five MIME types listed in the check. Configure it through Supabase Storage if missing. File proof needs an uploaded object with matching task, assignee, size and MIME metadata. A private bucket alone does not verify Storage access policies. Confirm participant downloads through the app. Review missing workbook links with the owner. Never reconcile by total count. The reviewer migration preserves submissions and decisions, but intentionally changes existing task reviewer IDs to the task giver (self-assigned tasks remain without a reviewer), including tasks waiting for approval. Review the preflight mismatch count before applying.
3. During a quiet period, run the entire [02_upgrade.sql](../backend/sql/migrations/20261221_glatask/02_upgrade.sql) once as the database owner. It takes table locks, adds proof fields, copies legacy execution links into empty proof lists, makes execution links optional, removes the implicit GlaTask role default and NOT NULL requirement for audited revocation, and migrates task reviewer IDs. Changed task rows get a version increment and an audit event; task status, assignments, memberships, submissions, decisions and timer rows are preserved. It replaces six functions and requests a PostgREST schema reload. A failed transaction rolls back. If the editor leaves a failed transaction open, run `rollback;` in that session. After commit, use the saved recovery point for recovery and reconcile any newer writes before restoring.
4. Run 01 again. Expect OK for schema, all six functions and existing reviewer consistency, with no STOP or UPDATE rows and no unexplained changes in INFO counts. Confirm through the matching app that permitted self-work submits once, invalid proof leaves the timer running, a valid submission ends it, and assigned work reaches its task giver. Anshul may assign to any active GlaTask user; other Admins retain the allowlist. Any Admin may review Anshul-given tasks. Use Start first for older In Progress tasks without a running session.

## Optional Completed Tasks permanent numbering migration (not required by the current app)

Apply [03_completed_tasks.sql](../backend/sql/migrations/20261221_glatask/03_completed_tasks.sql) only after taking a recovery point and confirming `02_upgrade.sql` is installed. First run [04_check_completed_tasks.sql](../backend/sql/migrations/20261221_glatask/04_check_completed_tasks.sql) to inspect the baseline. Apply 03 as database owner during a quiet period, then run 04 again and require all numbering, listing-RPC and audit checks to be `OK` with no `STOP`. A `REVIEW` for completed tasks without a successful submission timestamp is informational for legacy records. Those rows remain visible in All time with a blank timestamp and are excluded from date-filtered results. The migration backfills numbers in creation-time and UUID order, creates future sequence-backed numbers, and writes immutable `task_number_assigned` events into `gla_task_events`. It also adds the service-role-only `gla_task_completed_list` RPC for authorization, filtering, summary aggregation and 20-row pagination in Postgres. It does not change task UUIDs or task versions. A rollback after commit should roll back the application code and leave task numbers, sequence, RPC and immutable audit history in place. Do not drop or reset the sequence after numbers have been assigned. No live application has been performed by this repository change.

This migration is optional and is not part of the current app rollout. It adds a permanent sequence-backed task number, audit triggers and the `gla_task_completed_list` RPC. Do not apply it just to make the current Completed Tasks page work. The current page reads existing tables and intentionally has no permanent task-number column or Task No display. Employees see completed tasks assigned to them; Managers and Admins see completed tasks they gave or were assigned. The displayed final submission time comes from the latest approved submission, or from the self-completion submission for self-assigned tasks. Completed history remains visible every day. The Team filter uses the saved assignment membership team key: `content`, `design`, `influencer_ugc`, `operations`, `socials`, and `tech`. Unlinked tasks and tasks linked only to an Admin assignment allowlist remain visible in All teams but are not assigned to a named team. Completed-task reopening remains unavailable under the current workflow.

Self-assigned work has no reviewer and completes on submission. For all other assignments, the task giver is the stored reviewer. Anshul-given tasks can be reviewed by Anshul or any active GlaTask Admin. Other tasks can only be decided by their task giver. Anshul can assign to any active GlaTask user across categories; other Admins require an enabled outgoing allowlist link. Managers retain category and membership restrictions. The UI and service expose Anshul-given pending work to all Admin reviewers and send them submission notices. SQL remains authoritative. Carry these checks forward when preparing future releases.

## Standard installation and release history

Time corrections are limited to the original task-giving Manager or a GlaTask Admin, matching task-detail session visibility. A Manager linked to the worker/category but not the task giver cannot inspect or correct session history. My Tasks sorts overdue first, then by IST due date and descending estimate within that date; Assigned by Me and Team Tasks retain nearest-deadline sorting. These RPC and service changes require the current SQL to be applied manually before deployment.

The current write RPC notification helper accepts the workflow event types emitted by its actions. It persists planning-change, comment, reassignment, cancellation, and approval-delegation notices, including a final responsibility-ending notice for an existing inactive former participant on reassignment, cancellation, or reviewer transfer. Routine updates and reminders still require an active account. Reapply the current `backend/sql/gla_task_write_rpc.sql` manually to an existing installation before deploying these fixes. Offline PGlite coverage verifies representative recipients and messages; no live apply is implied.

The updated `backend/sql/gla_task_write_rpc.sql` also changes `gla_task_submissions` to store up to five proof links, short proof text, and private attachment metadata. It accepts text (80 characters), valid HTTP/HTTPS links without embedded credentials (2,048 characters each), or one PDF/DOCX/XLSX/CSV/TXT file (1 byteâ€“2 MB). The backend uploads to the private `gla-task-attachments` bucket and provides short-lived signed downloads only after participant authorization. Apply the schema path and then this write RPC manually before deploying the matching app. Confirm the bucket remains private and allows only the five stated content types.

The reminder RPC now generates due-today notices at/after 9 AM IST (so tasks assigned later that day are picked up on the next one-minute sweep), sends an overdue notice as soon as the deadline has passed, then repeats at/after 10 AM IST on non-Sundays (Saturday included). It also reminds the current reviewer after each 24-hour interval while a submission is waiting; the reviewer cycle resets at resubmission or delegation. These notices use existing notification types. The API hides reminders when they no longer match current task status or deadline. This SQL has not been applied to the live database as part of this code change.

The unseen-tab cue update adds `gla_task_notifications.tab_seen_at` and the service-role-only `gla_task_mark_tab_events_seen` function in `backend/sql/gla_task_write_rpc.sql`. Fresh and legacy schema files include the column; applying the updated write RPC also adds it idempotently to existing installations. Reapply `gla_task_write_rpc.sql` manually before deploying the matching app code. My Tasks cues track unseen assignment and assigned-reassignment events for the current assignee until the task is completed or cancelled; To Approve cues track submissions only while the task is still waiting for review. Opening a tab marks its corresponding event types seen and does not change notification-panel `read_at` state.

Employee self-assignment behavior also changes the create and submit branches of `gla_task_write` in `backend/sql/gla_task_write_rpc.sql`. Reapply that RPC file manually in Supabase before deploying the matching app code. Employee self-assigned tasks store no approver and complete on submission; other task assignment and approval flows are unchanged. The existing nullable `approver_id` column is reused, so no schema migration is needed.

## Current configured-project check

On 2026-12-09, read-only Supabase REST checks confirmed all six GlaTask tables and `employee_users.gla_task_role` exist in the configured project. The active roster has 31 memberships (29 manager/person links and two explicit Technology links), with the expected manager roles/categories. This supersedes the 2026-12-07 check that found no GlaTask schema. No database change was applied during this reconciliation.

The app session identity was verified in code: `requireAuth` reloads `decoded.id` from `employee_users.id`, and that UUID is the `req.user.id`. The read-only employee lookup confirmed Anshul's existing account at `7c78167a-0f1d-493a-abdc-d103eacfbb2d` / `anshul@glasafe.com`; its current global role is `ADMIN`. GlaTask role is a separate protected field.

## Before applying

1. Take a current Supabase backup or point-in-time recovery marker. Export the current `employee_users` rows and, if it exists in the target project, `gla_tasks` rows. Record counts and retain the exports outside this repository.
2. Review [GLATASK_WORKBOOK_MAPPING.md](GLATASK_WORKBOOK_MAPPING.md). The 2026-12-09 read-only snapshot had 31 active links (29 manager/person links plus two Technology links). The prepared seed now contains 36 links, including the five user-confirmed relationships: Pragna -> Subhadeep, Trishita, Abhishek; Utsav -> Trishita, Subhadeep. The owner supplied both employee account IDs, and PGlite verifies the seed mappings. VIDEO EDITOR remains a role placeholder and is excluded from the seed; its current live absence remains unverified. The historical live count does not establish current roster state. Review the prepared seed and apply it manually only under the rollout authorization process; seed application appends audited configuration events.
3. Confirm no one has created GlaTask tables manually since the read-only check. Select one schema path below, never both.

## Fresh schema path

Apply these files manually, in order:

1. `backend/sql/create_gla_tasks.sql`
2. `backend/sql/gla_task_write_rpc.sql`
3. `backend/sql/gla_task_admin_config_rpc.sql`
4. Review and apply `backend/sql/gla_task_role_bootstrap.sql` to assign Tech Admin roles and revoke any legacy default Employee roles through the audited configuration RPC.
5. Review and then apply `backend/sql/gla_task_workbook_membership_seed.sql`

The seed is idempotent for relationship rows through `(manager_id, employee_id, team_key)` upserts. Re-running it appends another set of administrative configuration audit events, so treat it as an import run and record the run date.

For refresh-only employee task badges, deploy the backend and frontend code only after applying `backend/sql/migrations/20261224_gla_task_badge_notifications.sql` manually. On an existing consolidated installation, apply this migration against the current database without first running the generic write-RPC file, which would replace custom `can_assign_tasks` checks. The migration patches the installed write function in place, stores a one-time badge baseline, marks only older assignee notifications as seen, adds the batched badge acknowledgement RPC and index, and locks planning and reassignment after a `work_started` event. Re-running it preserves the original baseline and later unseen notifications. It does not delete or resubmit tasks and does not change notification-bell read state. New assignment and update notification rows remain unseen and are counted on the next portal load or refresh. No cron, polling or Realtime configuration is required.

## Existing legacy-table path

If the target has the original `gla_tasks` table, take the backup first and apply `backend/sql/migrations/20261207_gla_task_workflow.sql` instead of `create_gla_tasks.sql`. Then apply the write RPC, admin config RPC, role bootstrap, and reviewed workbook seed in that order. The migration preserves task giver, assignee, task name/link, deadline, estimate, and existing completion values. It flags rows missing a category, a positive estimate, or an approver with `legacy_review_required`; no history, giver, approver, category, or original value is invented. Non-admin actions remain blocked for those rows until Anshul resolves the missing values through the recorded admin workflow.

## Post-apply verification

Run read-only checks in Supabase after manual apply:

```sql
select table_name from information_schema.tables
where table_schema='public' and table_name like 'gla_task%'
order by table_name;

select gla_task_role, count(*) from public.employee_users group by gla_task_role order by gla_task_role;
select manager_id, category, count(*) from public.gla_task_manager_memberships
where is_active group by manager_id, category order by manager_id, category;
select count(*) as review_required from public.gla_tasks where legacy_review_required;
select status, count(*) from public.gla_tasks group by status order by status;
select has_function_privilege('authenticated','public.gla_task_write(uuid,text,jsonb)','EXECUTE') as authenticated_can_write,
       has_function_privilege('service_role','public.gla_task_write(uuid,text,jsonb)','EXECUTE') as service_can_write,
       has_function_privilege('anon','public.gla_task_mark_notifications_read(uuid,uuid[])','EXECUTE') as anon_can_mark_notifications,
       has_function_privilege('service_role','public.gla_task_emit_due_reminders()','EXECUTE') as service_can_emit_reminders;

select has_table_privilege('authenticated','public.gla_task_notifications','SELECT') as authenticated_can_read_notifications,
       has_table_privilege('service_role','public.gla_task_notifications','SELECT') as service_can_read_notifications;
```

Expected checks: the fresh workflow has six GlaTask tables (tasks, manager memberships, time sessions, submissions, events, notifications); `employee_users` remains the identity source. Notifications are durable in-app records with deduplication, and the server periodically stores due/overdue reminders. The prepared seed creates 36 active memberships: nine Performance for Subhadeep, six E-Commerce for Abhishek, nine Socials for Trishita, ten Operations for Sweta Thapa (source manager spelling: Shweta), and two Technology links. The 2026-12-09 live count of 31 is historical. `authenticated_can_write`, `anon_can_mark_notifications`, and `authenticated_can_read_notifications` must be false; service-role access/execution checks must be true. Also verify direct browser-role table writes are denied, one employee cannot have two open sessions, and the API rejects a forged giver/approver or an unrelated manager.

## Recovery

If a schema apply fails, stop before deploying the app. A transaction-wrapped schema/migration file rolls back its own DDL/data changes. Restore the pre-apply Supabase snapshot if a manual step partially applied or postflight checks show unintended data changes. Do not drop the GlaTask tables as a rollback: that would destroy task, session, submission, membership, and audit history. Reconcile the failed step and preserve the exported rows before retrying.

After the schema and RPCs pass postflight checks, a human can decide when to deploy the repository changes. Pushing to `origin/main` triggers Render deployment and remains a human action.
