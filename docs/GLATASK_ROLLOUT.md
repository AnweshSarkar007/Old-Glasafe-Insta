# GlaTask manual rollout and recovery

GlaTask schema changes are SQL source only until a human applies them in Supabase. Do not run these files from Render startup or an application route.

The notification routing update changes `gla_task_write()` and `gla_task_emit_due_reminders()` in `backend/sql/gla_task_write_rpc.sql`. Reapply that file manually in Supabase before deploying the matching app code. Assignees receive assignment, rework, approval, due-today, and overdue notices; task givers receive assignment, submission, approval, due-today, and overdue notices; approvers receive submission-for-review notices. Due-day checks use the task's IST calendar date and overdue reminders are daily. No early 24-hour notices are generated. The API filters excluded event types and legacy early reminders without deleting stored notification rows. This update reuses existing notification types and requires no schema change. The SQL has not been applied to the live database as part of this code change.

The unseen-tab cue update adds `gla_task_notifications.tab_seen_at` and the service-role-only `gla_task_mark_tab_events_seen` function in `backend/sql/gla_task_write_rpc.sql`. Fresh and legacy schema files include the column; applying the updated write RPC also adds it idempotently to existing installations. Reapply `gla_task_write_rpc.sql` manually before deploying the matching app code. My Tasks cues track unseen assignment and assigned-reassignment events for the current assignee until the task is completed or cancelled; To Approve cues track submissions only while the task is still waiting for review. Opening a tab marks its corresponding event types seen and does not change notification-panel `read_at` state.

Employee self-assignment behavior also changes the create and submit branches of `gla_task_write` in `backend/sql/gla_task_write_rpc.sql`. Reapply that RPC file manually in Supabase before deploying the matching app code. Employee self-assigned tasks store no approver and complete on submission; other task assignment and approval flows are unchanged. The existing nullable `approver_id` column is reused, so no schema migration is needed.

## Current configured-project check

On 2026-12-09, read-only Supabase REST checks confirmed all six GlaTask tables and `employee_users.gla_task_role` exist in the configured project. The active roster has 31 memberships (29 manager/person links and two explicit Technology links), with the expected manager roles/categories. This supersedes the 2026-12-07 check that found no GlaTask schema. No database change was applied during this reconciliation.

The app session identity was verified in code: `requireAuth` reloads `decoded.id` from `employee_users.id`, and that UUID is the `req.user.id`. The read-only employee lookup confirmed Anshul's existing account at `7c78167a-0f1d-493a-abdc-d103eacfbb2d` / `anshul@glasafe.com`; its current global role is `ADMIN`. GlaTask role is a separate protected field.

## Before applying

1. Take a current Supabase backup or point-in-time recovery marker. Export the current `employee_users` rows and, if it exists in the target project, `gla_tasks` rows. Record counts and retain the exports outside this repository.
2. Review [GLATASK_WORKBOOK_MAPPING.md](GLATASK_WORKBOOK_MAPPING.md). The refreshed seed contains 31 links (29 manager/person links plus two explicit Technology links). Four workbook relationships for Pragna and Utsav remain unlinked because no employee accounts were found; VIDEO EDITOR is a role placeholder. The configured project already has the 31 active links, so do not reapply the seed there just to refresh documentation; seed application appends administrative audit events.
3. Confirm no one has created GlaTask tables manually since the read-only check. Select one schema path below, never both.

## Fresh schema path

Apply these files manually, in order:

1. `backend/sql/create_gla_tasks.sql`
2. `backend/sql/gla_task_write_rpc.sql`
3. `backend/sql/gla_task_admin_config_rpc.sql`
4. Review and then apply `backend/sql/gla_task_workbook_membership_seed.sql`

The seed is idempotent for relationship rows through `(manager_id, employee_id, team_key)` upserts. Re-running it appends another set of administrative configuration audit events, so treat it as an import run and record the run date.

## Existing legacy-table path

If the target has the original `gla_tasks` table, take the backup first and apply `backend/sql/migrations/20261207_gla_task_workflow.sql` instead of `create_gla_tasks.sql`. Then apply the two RPC files and the reviewed workbook seed in the order above. The migration preserves task giver, assignee, task name/link, deadline, estimate, and existing completion values. It flags rows missing a category, a positive estimate, or an approver with `legacy_review_required`; no history, giver, approver, category, or original value is invented. Non-admin actions remain blocked for those rows until Anshul resolves the missing values through the recorded admin workflow.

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

Expected checks: the fresh workflow has six GlaTask tables (tasks, manager memberships, time sessions, submissions, events, notifications); `employee_users` remains the identity source. Notifications are durable in-app records with deduplication, and the server periodically stores due/overdue reminders. The prepared seed creates 31 active memberships: seven Performance for Subhadeep, five E-Commerce for Abhishek, seven Socials for Trishita, ten Operations for Sweta Thapa (source manager spelling: Shweta), and two Technology links. `authenticated_can_write`, `anon_can_mark_notifications`, and `authenticated_can_read_notifications` must be false; service-role access/execution checks must be true. Also verify direct browser-role table writes are denied, one employee cannot have two open sessions, and the API rejects a forged giver/approver or an unrelated manager.

## Recovery

If a schema apply fails, stop before deploying the app. A transaction-wrapped schema/migration file rolls back its own DDL/data changes. Restore the pre-apply Supabase snapshot if a manual step partially applied or postflight checks show unintended data changes. Do not drop the GlaTask tables as a rollback: that would destroy task, session, submission, membership, and audit history. Reconcile the failed step and preserve the exported rows before retrying.

After the schema and RPCs pass postflight checks, a human can decide when to deploy the repository changes. Pushing to `origin/main` triggers Render deployment and remains a human action.
