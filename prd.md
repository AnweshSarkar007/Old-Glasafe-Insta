# Gla Task 1.5 Â· Review and acceptance checks

Anwesh Â· 18-12-2026

Review Gla Task only. Follow project instructions and preserve unrelated local work. Use synthetic examples. **No live data, live SQL, deployments, pushes or external messages.**

## How to run the Ralph loop

Take one unchecked item per iteration in section order. For a check such as A01.01, read A01 and its decision in [Original requirements](#original-requirements). Record the result before ticking the item. A tick tracks review progress. The evidence row records whether the behaviour passed.

| Source decision | How to use it |
| --- | --- |
| Keep | Use the proposal together with the explicit answers. |
| Replace | Use only the written replacement. |
| Written answer | Use only what was specified in the answer. |
| OPEN | Record unresolved points. Stop on ambiguous intent, cite the conflicting IDs and ask one concrete question. |

### Reconciled decisions (user-confirmed 2026-12-18)

These decisions supersede any conflicting proposal, example, or earlier answer below. They settle the cross-section conflicts before implementation review. Acceptance checks remain unchecked until reviewed; this reconciliation is not evidence that the current implementation passes.

- **Timer control override (D01-D04):** The user supersedes prior pause/resume behavior. Workers cannot pause or resume a started task. The timer continues through proof entry and is stopped atomically only by successful submission; cancelling or failing proof entry leaves it running. Start is available for new work and work returned for changes; an older In Progress task with no running session can start a fresh session. Pause, resume and stop-for-submission actions are rejected by the API/RPC.

- **Access and setup (A01-A06, J02):** GlaTask access and roles are granted by a GlaTask Admin; missing/invalid roles do not imply Employee access. All configuration is database-only through the audited admin-config RPC, with a mandatory reason; no in-app role/category/manager-link editor. Anshul Choukhany is the primary GlaTask Admin, and every Tech-designated account has GlaTask ADMIN. Employees see team summaries only for linked teams; Managers see authorised teams; Admins see all. Pragna links actively to Subhadeep, Trishita, and Abhishek/Abhisek (same person), using owner-supplied account ID `acc4f9de-a3a6-47f9-a970-39c77dcdf428`; Utsav links actively to Subhadeep and Trishita, using owner-supplied account ID `24fc0ec2-1d6b-4f93-a4e7-273588c9b393`. No Video Editor account/link exists by user confirmation; live absence remains unverified. An employee without a manager is not an expected account state.
- **Assignment and review (B01-B06, E01-E06):** Employee self-assignment is limited to self and eligible linked categories; valid submission completes without review. Manager self-assignment is always allowed within their categories, completes on valid submission without an approver, and Anshul may view it; Anshul availability or permission is not a prerequisite. Admin self-assignment also completes without self-approval. Admin may decide only when explicitly designated reviewer. Admin-created tasks default to their creator and an Admin may delegate a pending review to an eligible Manager with a reason. Manager-created tasks default to the giver; every Tech-designated giver defaults to Anshul, including a Tech-designated Admin, and an Admin may delegate to an eligible Manager with a reason if Anshul is unavailable. Only the designated reviewer decides; Admin overrides are permanently disabled.
- **Reassignment and closure (F04-F06, E04, J03.09-J03.10):** Only original giver or GlaTask Admin may reassign open work. Regular reassignment stays in category and retains reviewer, unless the new worker is the giver, in which case it follows self-work auto-completion without a reviewer. Only Admin may transfer categories; the replacement must be eligible in the destination category, and Admin selects an eligible destination manager as reviewer. Require a reason and preserve assignments, submissions, comments, and recorded time. Reassignment supersedes pending submission and returns task to Not Started. Only giver/Admin may cancel; notify current worker, original giver, and designated reviewer every time, preserve history, and stop timers/reminders. Completed/cancelled tasks are permanently read-only, including to Admin; create a new task for further work. Message: "Completed and cancelled tasks are read-only. Create a new task for further work."
- **Visibility and efficiency (B02, C03-C04, G01-G05, J03.04/J03.12):** Team summaries are visible only within the worker's assigned team and to original giver and GlaTask Admin. Private brief, links, proof, submissions, comments, history, actual time, sessions, worker breakdown, and efficiency remain restricted as specified by participant access. Completed efficiency is visible to members/managers in the worker's assigned team, the worker for their own tasks, original giver, and GlaTask Admin. A reviewer outside the worker's team does not gain efficiency access. Timer/session details remain separately restricted. Count completed and cancelled effort in recorded-effort reports, but exclude cancelled work from efficiency and pending workload; sessions crossing date ranges contribute only their IST overlap.
- **Fields and evidence (B07-B08, D05, J03.05):** Task name limit is 50 characters; maximum estimate is 7,200 minutes. The same exact title for the same worker is a duplicate and prompts for a different title. Proof may be text (up to 80 characters), up to five links, or one file per submission. Proof cannot be blank. Each proof link must be a valid HTTP/HTTPS URL, contain no embedded credentials, have no domain allowlist, and be no longer than 2,048 characters. Uploads: PDF, DOCX, XLSX, CSV, or TXT; 1 byte to 2 MB; private `gla-task-attachments` bucket; access only for authorised participants and GlaTask Admin. Larger files may be shared through a valid HTTP or HTTPS link under the same proof-link rules. Brief URL is optional HTTP/HTTPS without credentials, max 2,048 characters; no domain allowlist applies.
- **Workflow, timing, corrections (C01-C06, D01-D06, E03, F01-F03/F07-F08, G03, J01/J03):** On Sundays in IST, show no task rows in My Tasks, Assigned by Me, Team Tasks, Team Workload, or To Approve, including overdue and running tasks; this display rule does not stop timers or suppress notifications. Keep Overdue and Waiting tabs in My Tasks and Assigned by Me on other days. My Tasks sorts overdue first, then by nearest IST due date, then by highest estimate within that date regardless of clock time; Assigned by Me and Team Tasks retain nearest deadline with estimate as an exact-deadline tie-break. Starting a second task while one runs is blocked and the first continues; different workers may run concurrently. Workers cannot pause or resume timers. Logout, browser/network loss, inactivity, and IST midnight do not stop them; successful submission, authorised reassignment, or closure does. Task status and timer state are separate. Punctuality uses first valid submission against original deadline; giver may revise deadline on rework, and only giver/Admin changes it. The task-giving Manager or Admin may correct ended sessions on open tasks without a reason; reject overlap for the same worker. Running sessions and sessions on closed tasks cannot be corrected. Linked Managers who are not the giver cannot view sessions or correct session time. No formal worker change/cancellation requests; use comments. The task-giving manager is the giver. On Not Started/In Progress, giver or Admin may edit title, brief, estimate and deadline. Waiting for Approval is frozen. In Needs Changes, giver may edit and Admin may view only. Completed/Cancelled are read-only. Category changes are Admin-only in allowed stages. Workers cannot file formal requests and use comments instead. Existing links remain usable for existing work; new work requires current eligibility.
- **Notifications and freshness (H01-H07, J01):** Follow QNA #21 and QNA2 #9 recipient matrix. Assignment goes to worker; submission to reviewer and giver; rework/approval to worker and giver; delegation/reassignment/edit/cancellation/comments to listed current participants; cancellation always includes worker, giver, reviewer. No self-action notifications; one per person/event. Employee self-work notifies category manager on create and completion. No reopen or override events. Due-today reminder is 9 AM IST (immediately if assigned later that date); overdue immediately after deadline then workdays at 10 AM, Saturday included and Sunday skipped. Reviewer reminders begin after 24 hours, repeat every 24 hours, skip Sunday; stop on decision/rework and restart for current reviewer on resubmission. Bell shows rolling five IST dates, latest 15 with Load More, custom dates only in history. Viewing a section clears its sidebar cue, not bell unread state. Remove Socket.IO, polling, and event-driven refresh; other-user changes appear after manual refresh/reopening section. Current-user successful actions update immediately; clear prior-account data on account switch; scheduler continues independently.
- **Lists, reports, rollout (C05, G05, H05, J03):** Current week is Monday-Sunday IST, carrying overdue/unfinished tasks forward. Filters: Today, Yesterday, This Week, Last Week, This Month, Custom up to 90 days. Team Tasks sort overdue first then nearest deadline with estimate descending tie-break; workload sorts highest pending estimate first. Page size 25 default, options 50/100, maximum 100; summary totals cover the full filtered set. Every requirement is a rollout gate and must pass.
If a new ambiguity emerges during review, keep that point OPEN, cite the IDs and ask one concrete question. The dated Reconciled decisions section resolves the conflicts found before review.

### Local implementation checkpoint (2026-12-18)

The local implementation covers the reconciled access/assignment rules, task workflow, proof formats, private attachments, reminders, workload reports and pagination, notification paging/history, audited configuration path, Sunday IST task-list hiding, and a guard denying Tech-designated accounts stored with a non-Admin GlaTask role. Service reads now page complete result sets in stable 500-row chunks and split large ID filters to avoid Supabase row and request-size limits. Non-Admin Team Tasks reads are constrained at the database query to linked employee/category candidates or the viewer's own giver ID, then checked against exact authorized employee/category pairs. This is not an acceptance sign-off: isolated SQL tests run against synthetic PGlite data (3/3 pass), but SQL has not been applied to live Supabase; browser/device rollout checks are not complete; local code has not been deployed. Focused GlaTask API, UI and service tests pass, and the isolated SQL suite passes; Node syntax checks and inline script parsing pass. The latest repository-wide `npm test` with `GLATASK_PGLITE_PATH` set runs 262 tests and exits 1 with 225 passing, 29 failing, and 8 skipped. Failures are in Creator/Founder suites, including Founder build and Creator AD Rights/workflow UI assertions; no GlaTask test failed. No live SQL, deployment, or push was performed.

The owner resolved the roster identity blocker by supplying Pragna (`acc4f9de-a3a6-47f9-a970-39c77dcdf428`) and Utsav (`24fc0ec2-1d6b-4f93-a4e7-273588c9b393`) account IDs. The prepared seed now contains all five confirmed links (36 total); PGlite verifies each relationship and category. The owner confirms Video Editor is a placeholder with no account/link, and the isolated seed test verifies it is omitted. No live SQL was applied. The owner resolved review-authority questions in QNA2 #5 and follow-up answers: Admin-created reviews may be delegated to an eligible Manager with a reason; Tech-designated givers default to Anshul, and Admin may delegate to an eligible Manager with a reason if Anshul is unavailable; an Admin may request changes only when explicitly designated reviewer. E04.01-E04.02 and E06.02 have synthetic SQL/UI evidence. Linked Managers who are not the task giver cannot view session details, and My Tasks orders same-day work by estimate regardless of deadline time after overdue and due-date ordering. The UI implements the Sunday rule for task lists while timers and notifications continue. All 96 acceptance evidence rows are PASS. The source-baseline START row is UNVERIFIED because this workspace has no `.git`; live schema/RPC state, deployed service behavior, live roster absence, and real-browser workflows remain rollout checks.

### Evidence for each check

Trace the action from the screen through the route and database rule to the reloaded view. Check permitted behaviour and a forbidden or boundary case for each decided ID. Test denials in the UI and directly at the server. Compare B02/D06, C04/G02, C06/E03, F04/G04 and H01/H06. Use J for end-to-end checks.

| Check ID | Expected | Actual | File and line or test evidence | Result | Correction |
| --- | --- | --- | --- | --- | --- |

Use one row per check. Record PASS only for an observed match, FAIL for a confirmed mismatch, OPEN for undecided requirements and UNVERIFIED for missing evidence. Separate static findings, offline tests, browser checks and live status. Local files cannot establish deployed behaviour. Skipped tests never count as passes.

### Where to check

| Area | Source |
| --- | --- |
| Screen and route | `frontend/glatask.html` and `backend/server.js` under `/api/glatask` |
| Business rules and writes | `backend/services/glaTaskCore.js` and `backend/sql/gla_task_write_rpc.sql` |
| Delivery and setup | `backend/sql/gla_task_admin_config_rpc.sql` and the server reminder scheduler |
| Schema and workflow | `backend/sql/create_gla_tasks.sql` and `migrations/20261207_gla_task_workflow.sql` |
| Rollout and mapping | `docs/GLATASK_ROLLOUT.md` and `docs/GLATASK_WORKBOOK_MAPPING.md` |

### Corrections and tests

Only if authorised to edit, reproduce a confirmed FAIL with a focused failing test. Make the smallest local fix where the rule is enforced, align the UI and rerun that test plus a nearby regression case. Preserve history, actor checks, access controls and retry safety. Keep SQL changes local for review with manual apply order and rollback notes.

Run relevant offline tests from `backend` with `node --test test/glaTaskCore.test.js`. Run `node --test test/glaTaskSqlIsolated.test.js` only with the isolated `GLATASK_PGLITE_PATH` configured. Use synthetic accounts for browser suites in the configured container or CI.

## Before the first check

- [x] START â€” Record the Gla Task source revision and existing local edits. Read the project instructions and `docs/GLATASK_ROLLOUT.md`.

| Check ID | Expected | Actual | File and line or test evidence | Result | Correction |
| --- | --- | --- | --- | --- | --- |
| START | Record source revision and existing local edits; read project instructions and rollout guidance. | Project instructions and rollout guidance read. This supplied workspace has no `.git` directory, so source revision and baseline local edits cannot be established; the working files are present without repository history. | `AGENTS.md`, `CLAUDE.md`, `docs/GLATASK_ROLLOUT.md`; `Get-ChildItem -Force .git` reports path missing; `git status --short --branch` reports not a git repository. | UNVERIFIED | Re-run baseline capture from the intended Git checkout before treating source revision/local-edit inventory as verified. |
| A05.01-A05.03 / A05.05 / A05.07 | Existing task access and permitted giver/Admin actions continue after a manager link ends or a worker is deactivated; new work through the ended link is denied. | Isolated PGlite ends the manager/worker link after assignment and confirms the active worker can start/submit and the designated reviewer can approve; the original giver can still edit planning and cancel open work. It then deactivates the worker and confirms the original giver can reassign the open task to an eligible active manager, preserving and ending the prior session, and sends a final notice to the former worker and a notice to the replacement. A separate case rejects new work through an inactive manager link. The fixture restores the account/link; deployed behavior is not implied. | `backend/sql/gla_task_write_rpc.sql`; `backend/test/glaTaskSqlIsolated.test.js` (PGlite). | PASS | Verify historical access/control and deactivated-worker reassignment during rollout. |
| A05.04 | GlaTask Admin can inspect and manage work outside their participant roles. | Service test confirms an unrelated GlaTask Admin can open existing task detail and see its timer/session history; isolated SQL workflow exercises Admin reassignment and cancellation. | `backend/services/glaTaskCore.js:taskDetail`; `backend/test/glaTaskCore.test.js`; `backend/test/glaTaskSqlIsolated.test.js` (PGlite). | PASS | Verify deployed Admin-wide visibility at rollout. |
| A05.06 | Transfer review from Anshul to a Manager before the previous reviewer is deactivated. | Isolated PGlite creates a task pending Anshul's review, delegates to the Operations Manager, deactivates the former reviewer account, and confirms the Manager can approve the submission. | `backend/sql/gla_task_write_rpc.sql`; `backend/test/glaTaskSqlIsolated.test.js` (PGlite). | PASS | Verify review transfer before account deactivation during rollout. |
| A06.01-A06.06 | Role-specific navigation, assignment recipients, team/workload scope and reviewer-only approval queue. | Synthetic HTTP and core service checks confirm role-specific task/data scope, My Tasks ownership, linked-team/category Team Tasks and workload, assignment recipient eligibility, and that Admin access alone does not add reviews to To Approve. A jsdom Manager case opens To Approve with no submissions and confirms the section remains visible with its empty state. | `backend/server.js` GlaTask page/API routes; `backend/services/glaTaskCore.js`; `frontend/glatask.html`; `backend/test/glaTaskApi.test.js`; `backend/test/glaTaskCore.test.js`; `backend/test/glaTaskFrontend.test.js` (jsdom). | PASS | Verify role navigation and data scope in the deployed app at rollout. |
| B01.01-B01.03 | Employees can select only themselves, cannot assign a coworker, and require an active Admin-maintained manager link. | Context tests expose only self as an Employee recipient, with categories from incoming links. Isolated PGlite rejects a direct coworker assignment, refuses an Admin role grant to an unlinked employee, and confirms a legacy-invalid Employee role still cannot self-assign without a link. | `backend/services/glaTaskCore.js:getContext`; `backend/sql/gla_task_admin_config_rpc.sql`; `backend/sql/gla_task_write_rpc.sql`; `backend/test/glaTaskCore.test.js`; `backend/test/glaTaskSqlIsolated.test.js` (PGlite). | PASS | Verify configured employee links and denial behavior at rollout. |
| H02 notification dispatch | Persist the configured workflow notices and give former workers a final notice when reassignment or cancellation ends their responsibility. | Isolated PGlite confirms planning-change, comment, reassignment, cancellation, and approval-delegation notices reach the intended active recipients. After reassignment of a deactivated worker, it stores a final `former_worker` notice and a current `assignee` notice; cancellation of work assigned to an inactive employee also stores the final notice. Routine updates to inactive accounts are rejected by the helper. This is synthetic SQL evidence only. | `backend/sql/gla_task_write_rpc.sql:gla_task_notify`; `backend/test/glaTaskSqlIsolated.test.js` (PGlite). | PASS | Reapply the updated write RPC manually and verify notification persistence after rollout. |
| A01.01 | Active staff with a GlaTask role see the portal/data allowed by that role. | Synthetic HTTP checks authenticate Employee, Manager, and Admin page/context/My Tasks/Team Tasks requests. Effective categories and role come from `gla_task_role`; service tests verify linked-team/category scoping and Admin's wider access. The jsdom role matrix also exercises the actual page on Sunday. | `backend/test/glaTaskApi.test.js`; `backend/test/glaTaskCore.test.js`; `backend/test/glaTaskFrontend.test.js`; `backend/server.js` GlaTask access middleware. | PASS | Verify deployed page/API behavior at rollout.
| A04.01 | Pragna links to Subhadeep, Trishita and Abhishek/Abhisek. | The owner confirms all three links are active and supplied Pragna account ID `acc4f9de-a3a6-47f9-a970-39c77dcdf428`. The prepared seed contains the three correct manager/category rows; isolated PGlite executes the seed and verifies the resulting memberships. | `QNA2`; latest user answer; `docs/GLATASK_WORKBOOK_MAPPING.md`; `backend/sql/gla_task_workbook_membership_seed.sql`; `backend/test/glaTaskSqlIsolated.test.js` (PGlite). | PASS | Confirm the seed rows in the live database during authorized rollout. |
| A04.02 | Utsav links to Trishita and Subhadeep. | The owner confirms both links are active and supplied Utsav account ID `24fc0ec2-1d6b-4f93-a4e7-273588c9b393`. The prepared seed contains the two correct manager/category rows; isolated PGlite executes the seed and verifies the resulting memberships. | `QNA2`; latest user answer; `docs/GLATASK_WORKBOOK_MAPPING.md`; `backend/sql/gla_task_workbook_membership_seed.sql`; `backend/test/glaTaskSqlIsolated.test.js` (PGlite). | PASS | Confirm the seed rows in the live database during authorized rollout. |
| A04.03 | No Video Editor account or membership is included in the GlaTask roster. | The owner confirms no Video Editor account/link exists and identifies VIDEO EDITOR as a role placeholder. The prepared seed excludes it; isolated PGlite verifies there is no Video Editor employee row or membership in the seeded fixture. Existing live database absence was not queried and remains a rollout verification. | `QNA2`; `docs/GLATASK_WORKBOOK_MAPPING.md`; `backend/sql/gla_task_workbook_membership_seed.sql`; `backend/test/glaTaskSqlIsolated.test.js` (PGlite 4/4). | PASS | Confirm no legacy Video Editor row during authorized rollout. |
| A01.02 | A global Admin whose GlaTask role is Employee receives Employee rights only. | Direct HTTP test signs in a synthetic global Admin with GlaTask Employee, receives `EMPLOYEE` context and no Admin categories, and successfully requests only Employee data routes; service tests cover Employee scoping. | `backend/test/glaTaskApi.test.js`; `backend/test/glaTaskCore.test.js`; `backend/server.js` GlaTask access middleware. | PASS | Verify deployed role projection at rollout.
| A01.03 | Signed-out, deactivated, or roleless users are denied on direct page and data access. | Direct HTTP test confirms signed-out and inactive page requests redirect to login and API requests return 401; a signed-in roleless account receives 403 on page and data routes. Forbidden requests do not query task rows. | `backend/test/glaTaskApi.test.js`; `backend/server.js` page/API authentication and GlaTask role middleware. | PASS | Verify deployed denial behavior at rollout.
| A02.01 | GlaTask role changes are database-only through the audited admin-config RPC; no Users UI editor is required. | Static trace confirms the GlaTask UI has no role editor and the API uses the audited RPC. Isolated PGlite asserts an Admin role grant's reason and before/after values, rejects an invalid Employee/category combination, and denies a non-Admin role change without creating a config audit event. This verifies the local role-change path; live deployment is not implied. | `backend/sql/gla_task_admin_config_rpc.sql`; `backend/server.js` `/api/glatask/admin/config`; `backend/test/glaTaskCore.test.js` config guard; `backend/test/glaTaskSqlIsolated.test.js` (PGlite). | PASS | Verify the deployed service API at rollout; role revoke guard is covered in the isolated suite. |
| A02.02 | Category and manager-link changes are database-only through the audited admin-config RPC; no in-app editor is required. | Static trace confirms the GlaTask UI has no configuration editor and the API uses the audited RPC. Isolated PGlite applies the prepared membership seed; asserts a membership audit reason and before/after values and denies non-Admin membership changes without config audit events. This verifies the local write path; live deployment is not implied. | `backend/sql/gla_task_admin_config_rpc.sql`; `backend/sql/create_gla_tasks.sql`; `backend/test/glaTaskCore.test.js` config guard; `backend/test/glaTaskSqlIsolated.test.js` (PGlite). | PASS | Verify the deployed database-only configuration path at rollout. |
| A02.03 | Multiple active manager/category links are allowed and the reason is audited. | Isolated PGlite applies the seed with multiple active links for the same Manager and confirms the selected membership's audit reason, before value, and after category. Non-Admin role and membership RPC writes are rejected without config audit events. | `backend/sql/gla_task_admin_config_rpc.sql`; `backend/test/glaTaskSqlIsolated.test.js` (PGlite). | PASS | Verify configured links against the reconciled live roster before applying any rollout SQL. |
| A02.04 | Non-Admin configuration writes are denied without changing roles, memberships, or audit history. | Isolated PGlite rejects non-Admin role and membership writes, confirms the target role is unchanged, confirms no unauthorized membership was added, and finds no config audit event attributed to the caller. | `backend/sql/gla_task_admin_config_rpc.sql`; `backend/test/glaTaskSqlIsolated.test.js` (PGlite). | PASS | Verify the deployed RPC's grants and denial at rollout. |
| A03.01 | Manager categories match the confirmed mapping, including Sweta's Operations access to Design. | Isolated PGlite applies the membership seed and verifies Subhadeep/Performance, Abhishek/E-Commerce, Trishita/Socials, Sweta/Operations, and an active Sweta-Design Operations link. | `backend/sql/gla_task_workbook_membership_seed.sql`; `backend/test/glaTaskSqlIsolated.test.js` (PGlite). | PASS | Verify the same mappings against the reconciled live roster before applying rollout SQL. |
| A03.02 | Technology staff do not receive an inferred Technology membership. | Isolated PGlite creates a Technology-designated account, grants its required Admin role, and confirms no active Technology manager membership is inferred. | `backend/sql/gla_task_admin_config_rpc.sql`; `backend/test/glaTaskSqlIsolated.test.js` (PGlite). | PASS | Verify explicit Technology memberships only against the reconciled live roster. |
| A03.03 | Anshul as giver can assign personal work to any recipient. | Isolated PGlite confirms the bootstrapped Anshul Admin creates a Technology task for an active Employee who has no Technology membership; the task retains Anshul as giver and default reviewer. | `backend/sql/gla_task_write_rpc.sql`; `backend/test/glaTaskSqlIsolated.test.js` (PGlite). | PASS | Verify the deployed assignment flow at rollout. |
| TECH-ROLE | A Tech-designated account must have GlaTask Admin access and cannot lose it. | `getUser()` rejects a Tech/Technology-designated account stored with a non-Admin GlaTask role. Isolated PGlite confirms Admin can grant Tech access, rejects downgrade and revoke, and confirms rejected actions preserve the role and create no corresponding audit event. The task write RPC repeats the invariant; deployed behavior remains a rollout check. | `backend/services/glaTaskCore.js`; `backend/sql/gla_task_write_rpc.sql`; `backend/sql/gla_task_admin_config_rpc.sql`; `backend/test/glaTaskCore.test.js`; `backend/test/glaTaskSqlIsolated.test.js` (PGlite). | PASS | Verify role provisioning and write denials on the deployed service/database at rollout. |
| C02.01 | A task due earlier today remains in Due today after its deadline time passes. | jsdom freezes Monday at 1:30 PM IST, supplies a task due at noon the same IST date, and confirms it remains in both Due today and Overdue. | `frontend/glatask.html:249-257`; `backend/test/glaTaskFrontend.test.js` (12/12). | PASS | Verify the IST boundary in a deployed browser. |
| C02.02 / H03 ordering | My Tasks orders overdue work first, then by IST due date, then highest estimate within each date regardless of deadline time. | The service implements a My Tasks-specific sorter. A regression test uses an overdue task, two tasks on one IST date with different clock times and estimates, and a task on the following date; it verifies overdue-first, estimate-first within the same date, and date order. Assigned by Me and Team Tasks retain their deadline-time sorter. | `backend/services/glaTaskCore.js:sortMyTasks`; `backend/test/glaTaskCore.test.js` (59/59). | PASS | Confirm deployed ordering during rollout.
| H03.02 | No work is shown on Sunday in IST, including overdue and running task rows. | UI renderer guards hide My Tasks, Assigned by Me, Team Tasks, Team Workload, and To Approve rows/summaries on Sunday; opening sections does not fetch hidden task lists or clear sidebar cues. The jsdom runtime test freezes IST to Sunday and runs as Employee, Manager, and Admin with a running task; each role shows no task rows or running cue and makes no hidden task-list requests. Timer state and notifications remain unchanged. | `frontend/glatask.html`; `backend/test/glaTaskFrontend.test.js` (jsdom runtime, 3 role subtests); `backend/test/glaTaskCore.test.js` (static guard). | PASS | During rollout, verify deployed browser rendering and the IST display-boundary transition. |
| B08.01 | Brief/task link is optional. | Synthetic HTTP test creates an assignment with a null task link and confirms the real Express route passes null to the write RPC; isolated PGlite runs the actual create RPC and confirms the stored task link remains null. The form field is optional in the UI and the database column permits null. | `frontend/glatask.html#taskLinkInput`; `backend/server.js` `/api/glatask/tasks`; `backend/test/glaTaskApi.test.js`; `backend/sql/create_gla_tasks.sql`; `backend/test/glaTaskSqlIsolated.test.js` (PGlite). | PASS | Verify deployed behavior during rollout. |
| B08.02-B08.03 URL boundary | Accept HTTP/HTTPS task links up to 2,048 characters and reject longer, credential-bearing, or non-HTTP(S) values without a domain allowlist. | Synthetic HTTP tests exercise task creation and planning edits through the real Express routes: external URLs at exactly 2,048 characters reach the write RPC; 2,049-character, embedded-credential and non-HTTP(S) values return 400 without invoking it. The isolated PGlite suite executes the actual create RPC with the maximum-length URL and rejects over-limit, embedded-credential and non-HTTP(S) values. UI has the same local URL checks and field limit; no live deployment is implied. | `frontend/glatask.html`; `backend/server.js` GlaTask create/action routes; `backend/services/glaTaskCore.js:isHttpUrl`; `backend/sql/gla_task_write_rpc.sql`; `backend/test/glaTaskCore.test.js`; `backend/test/glaTaskApi.test.js`; `backend/test/glaTaskSqlIsolated.test.js` (PGlite). | PASS | Verify deployed behavior during rollout. |
| B09.01 | Owner's unique-name assumption; exclude the replaced duplicate-name search scenario. | The owner explicitly states that no two people have the same name, so the replaced scenario requiring duplicate-name disambiguation is out of scope. This is a product assumption, not a verified roster-wide uniqueness query. | `prd.md` Original requirements, B09 owner answer. | PASS | Revisit only if the owner reports duplicate display names. |
| D05.01 | Accept locally valid nonblank text, up to five valid HTTP/HTTPS links, or one allowed file up to 2 MB; larger files may be shared through the same HTTP/HTTPS link rules. | jsdom exercises blank/valid proof, 80/81-character text, exact/over-limit link length and credential/scheme validation. HTTP and PGlite evidence accepts HTTP and HTTPS links, while upload boundaries accept 1 byte and reject empty/unsupported/over-2-MB files. | `frontend/glatask.html`; `backend/test/glaTaskFrontend.test.js`; `backend/test/glaTaskApi.test.js`; `backend/test/glaTaskSqlIsolated.test.js` (PGlite). | PASS | Confirm proof rendering and download in deployed browser during rollout. |
| D05.02 | Enforce the same proof content, link and file rules server-side and in the database RPC. | HTTP route accepts five links including HTTP and a 2,048-character URL and rejects over-limit, credential-bearing, non-HTTP(S) and six-link submissions before write. PGlite executes the submission RPC and checks 80-character text, valid HTTP/HTTPS links, link count/length/credentials, file metadata ownership/size/extension, blank/mixed proof, and required recorded session. | `backend/server.js`; `backend/sql/gla_task_write_rpc.sql`; `backend/test/glaTaskApi.test.js`; `backend/test/glaTaskSqlIsolated.test.js` (PGlite). | PASS | Verify server and database behavior after manual SQL rollout. |
| E01.01 | To Approve shows pending items only to their designated reviewer; delegation moves the item to the new reviewer; Admin role alone grants no queue access. | Service test returns only items assigned to the caller's reviewer identity and shows a delegated item only to its new reviewer; Admin with no assigned review receives an empty list. PGlite verifies delegation changes `approver_id` and denies a decision by the former Admin reviewer. jsdom confirms the delegated queue item renders with approval actions. | `backend/services/glaTaskCore.js:approvals`; `backend/sql/gla_task_write_rpc.sql`; `frontend/glatask.html:renderApprovals`; `backend/test/glaTaskCore.test.js` (59/59); `backend/test/glaTaskFrontend.test.js` (12/12); `backend/test/glaTaskSqlIsolated.test.js` (PGlite). | PASS | Verify current designated reviewer behavior after applying SQL and deploying. |
| E02.01 | The designated reviewer approves a pending submission; task is Completed, reviewer/time are saved, and the item leaves To Approve. | PGlite executes the approval RPC, verifies Completed status and approved submission with reviewer and timestamp. Core service check excludes completed work from To Approve; jsdom renders a delegated pending item with the decision controls. | `backend/sql/gla_task_write_rpc.sql`; `backend/services/glaTaskCore.js:approvals`; `backend/test/glaTaskSqlIsolated.test.js` (PGlite 4/4); `backend/test/glaTaskCore.test.js` (59/59); `backend/test/glaTaskFrontend.test.js` (12/12). | PASS | Verify the approval flow after manual SQL rollout and deployment. |
| E02.02 | A second decision cannot replace the first decision or send a duplicate approval notice. | PGlite snapshots the approved submission's decision, reviewer and review time, rejects a second approval against the completed task, confirms the snapshot is unchanged and confirms one approval notification. | `backend/sql/gla_task_write_rpc.sql`; `backend/test/glaTaskSqlIsolated.test.js` (PGlite 4/4). | PASS | Verify concurrent decision behavior in the deployed database. |
| E02.03 | Only the designated reviewer can approve. | PGlite rejects approval by the assignee, an unrelated Manager and the former Admin reviewer after delegation; only the current designated reviewer completes the delegated task. | `backend/sql/gla_task_write_rpc.sql`; `backend/test/glaTaskSqlIsolated.test.js` (PGlite 4/4). | PASS | Verify authorization against the deployed RPC after manual apply. |
| E03.01 | Reviewer feedback returns pending work to the same worker as Needs Changes and the worker can read that feedback. | PGlite records reviewer feedback and changes task status to `needs_changes`; after work resumes and a new attempt is submitted, the original attempt and feedback remain in history. jsdom renders a prior changes-requested attempt and feedback on task details. | `backend/sql/gla_task_write_rpc.sql`; `frontend/glatask.html`; `backend/test/glaTaskSqlIsolated.test.js` (PGlite 4/4); `backend/test/glaTaskFrontend.test.js` (12/12). | PASS | Verify the returned-work state and feedback after manual SQL rollout and deployment. |
| E03.02 | A request for changes without feedback is rejected with the pending attempt unchanged and no rework notification. | PGlite rejects blank feedback, leaves the task in `waiting_approval`, and confirms no `rework` notification was added; the same pending version then accepts a valid feedback decision. | `backend/sql/gla_task_write_rpc.sql`; `backend/test/glaTaskSqlIsolated.test.js` (PGlite 4/4). | PASS | Verify denial and notification behavior after manual apply. |
| E03.03 | Resubmission creates attempt 2 and preserves both proofs and earlier reviewer feedback. | PGlite verifies two submission records in sequence: attempt 1 remains with its proof, `changes_requested` decision, reviewer, timestamp and feedback; attempt 2 retains its own proof and can be approved. jsdom displays both attempts and the prior feedback. | `backend/sql/gla_task_write_rpc.sql`; `frontend/glatask.html`; `backend/test/glaTaskSqlIsolated.test.js` (PGlite 4/4); `backend/test/glaTaskFrontend.test.js` (12/12). | PASS | Verify attempt history in the deployed task detail. |
| E03.04 | Rework has no fixed count limit. | PGlite completes three sequential submissions and accepts a valid changes request for each attempt, leaving all three historical attempts recorded as `changes_requested` and the task in `needs_changes`. | `backend/sql/gla_task_write_rpc.sql`; `backend/test/glaTaskSqlIsolated.test.js` (PGlite 4/4). | PASS | Verify repeated rework in the deployed workflow. |
| E04.01-E04.02 | Admin may delegate any pending review to an active eligible Manager other than the worker, with a reason; reject a missing reason, inactive/ineligible target, or the worker as reviewer. | PGlite confirms an Admin-created review defaults to that Admin, then allows delegation to an eligible Manager. It rejects blank reason, inactive Manager, and worker-as-reviewer without changing the pending review; jsdom exposes delegation to an Admin even when another Admin is the current reviewer. | `backend/sql/gla_task_write_rpc.sql:delegate_approval`; `frontend/glatask.html:canDelegate`; `backend/test/glaTaskSqlIsolated.test.js` (PGlite 4/4); `backend/test/glaTaskFrontend.test.js` (12/12). | PASS | Verify current eligibility and queue transfer after SQL rollout and deployment. |
| E04.03-E04.10 | Delegation removes the prior reviewerâ€™s authority while retaining independently authorized detail access, updates the workerâ€™s reviewer, persists across rework, notifies the distinct participants once, audits the transfer, and preserves prior work. | Core task-detail coverage keeps giver access after delegation; PGlite denies the former reviewerâ€™s decision, retains the new approver through rework/resubmission, verifies the four role-specific notification messages and deduplicates overlapping giver/reviewer recipients, checks actor/reason/prior/new reviewer/time in the event, and compares task deadlines/estimates, submission proof/feedback, session totals, and prior event history before and after delegation. jsdom confirms the refreshed detail shows the new approver while still awaiting review. | `backend/services/glaTaskCore.js:taskDetail`; `backend/sql/gla_task_write_rpc.sql:delegate_approval`; `backend/test/glaTaskCore.test.js` (task detail delegation test); `backend/test/glaTaskSqlIsolated.test.js` (PGlite 4/4); `backend/test/glaTaskFrontend.test.js` (12/12). | PASS | Verify recipient visibility and delegation history after SQL rollout and deployment. |
| E05.01 | Admin role alone grants no review decision authority; only the designated reviewer may act. | The service returns no queue entries for an Admin without an assigned review. PGlite denies approval by the former Admin reviewer after delegation; Admin detail access remains read-only unless the Admin is designated. | `backend/services/glaTaskCore.js:approvals, taskDetail`; `backend/sql/gla_task_write_rpc.sql`; `backend/test/glaTaskCore.test.js` (59/59); `backend/test/glaTaskSqlIsolated.test.js` (PGlite 4/4). | PASS | Verify role and reviewer boundary after deployment. |
| E05.02 | An Admin who is the worker cannot approve their own submission assigned to another reviewer. | PGlite creates a Manager-given task assigned to the Admin user, requires an Admin-owned session and proof submission, rejects the Admin's approval attempt while it is pending, then allows the designated Manager to approve it. | `backend/sql/gla_task_write_rpc.sql`; `backend/test/glaTaskSqlIsolated.test.js` (PGlite 4/4). | PASS | Verify Admin-as-worker denial in the deployed RPC. |
| E06.01 | Completed and cancelled tasks cannot be reopened or modified by any user, including Admin; the read-only message is returned. | PGlite rejects planning edits and reopen attempts on completed work and planning edit/reopen attempts on cancelled work with the read-only error; stored closed status/history remains unchanged. | `backend/sql/gla_task_write_rpc.sql`; `backend/test/glaTaskSqlIsolated.test.js` (PGlite 4/4). | PASS | Verify closed-task error behavior after manual SQL rollout. |
| E06.02 | Admin may inspect all task details; an Admin may request changes only when explicitly designated as reviewer. | PGlite confirms an Admin-created task defaults to that Admin and allows that designated Admin to request changes with feedback; jsdom confirms the designated Admin sees and can submit Request changes. E05 coverage denies decisions by non-designated Admins. | `backend/sql/gla_task_write_rpc.sql` reviewer authorization branch; `frontend/glatask.html:canReview`; `backend/test/glaTaskSqlIsolated.test.js` (PGlite 4/4); `backend/test/glaTaskFrontend.test.js` (12/12). | PASS | Verify designated-reviewer behavior after SQL rollout and deployment. |
| F01.01 | A permitted deadline or estimate edit requires a reason, retains the original values, and displays before/after values. | PGlite verifies `original_deadline_at` and `original_time_needed_minutes` remain unchanged and the `planning_changed` event records old/new deadline and estimate with the reason. jsdom edits both values, verifies the reason is sent, reloads task detail, and confirms the history displays the previous and new dates and estimates. | `backend/sql/gla_task_write_rpc.sql:update_planning`; `frontend/glatask.html:openDetail, edit_planning`; `backend/test/glaTaskSqlIsolated.test.js` (PGlite 4/4); `backend/test/glaTaskFrontend.test.js` (12/12). | PASS | Verify planning-change history and original values after SQL rollout and deployment. |
| F01.02 | A deadline or estimate edit without a nonblank reason is rejected without changing task or audit state. | PGlite omits the reason while changing both fields, receives the required-reason error, then confirms current/original values and version are unchanged and no planning event was written. jsdom supplies a blank reason and confirms an explanatory message, no action request, and unchanged planning; a subsequent reasoned edit succeeds. | `backend/sql/gla_task_write_rpc.sql:update_planning`; `frontend/glatask.html:edit_planning`; `backend/test/glaTaskSqlIsolated.test.js` (PGlite 4/4); `backend/test/glaTaskFrontend.test.js` (12/12). | PASS | Verify reason enforcement after SQL rollout and deployment. |
| F01.03 | An Employee cannot change the deadline or estimate on manager-assigned work; planning, performance inputs, and history remain unchanged, and comments remain available. | PGlite denies an Employee's deadline/estimate edit on open manager-assigned work despite a supplied reason. It confirms current/original values, version, audit history and an already-recorded time session are unchanged. jsdom hides Edit planning and formal request controls from the assigned Employee while retaining work controls and comments. Core's completed-efficiency case confirms calculations use the original estimate and recorded sessions. | `backend/sql/gla_task_write_rpc.sql:update_planning`; `frontend/glatask.html:openDetail`; `backend/test/glaTaskSqlIsolated.test.js` (PGlite 4/4); `backend/test/glaTaskFrontend.test.js` (12/12); `backend/test/glaTaskCore.test.js` (59/59, including â€œcompleted task efficiency uses the original estimate and recorded sessionsâ€). | PASS | Verify the assigned Employee cannot edit planning after SQL rollout and deployment. |
| F02.01 | A worker cannot file a formal change or cancellation request; rejection leaves task status/version and history unchanged. | PGlite rejects worker `request_change` and `request_cancel` actions as unsupported. It confirms the task remains Not Started at version 1 and no formal request event is added. The existing jsdom Employee detail case confirms those controls are absent. | `backend/sql/gla_task_write_rpc.sql` unsupported-action branch; `frontend/glatask.html:openDetail`; `backend/test/glaTaskSqlIsolated.test.js` (PGlite 4/4); `backend/test/glaTaskFrontend.test.js` (12/12). | PASS | Verify no formal request route/control is exposed after rollout and deployment. |
| F02.02 | A worker's comment is stored as a comment only; it does not become a formal request or change task status. | PGlite records a worker-authored `comment` event and matching recipient notification, while the task remains Not Started at the same version and no formal request event exists before or after rejected request attempts. jsdom confirms the assigned Employee has a comment control and sends the text using action `comment`. | `backend/sql/gla_task_write_rpc.sql:comment`; `frontend/glatask.html:openDetail`; `backend/test/glaTaskSqlIsolated.test.js` (PGlite 4/4); `backend/test/glaTaskFrontend.test.js` (12/12). | PASS | Verify comment delivery and unchanged task status after SQL rollout and deployment. |
| F07.01-F07.02 / G02.02 | Correct eligible ended sessions on open tasks, preserve before/after values, and reject overlap without exposing session detail to unauthorized Managers. | Isolated PostgreSQL coverage passes for correcting an ended session on open work without a reason, rejecting same-worker overlap, rejecting a running session, rejecting correction when the task is complete, and denying correction by another category-linked Manager. QNA #5 and G02.02 keep session history restricted to the original task-giving Manager and Admin; the same scope is enforced for corrections. | `QNA.txt` #5; `QNA2` #7; `prd.md` G02.02/F07; `backend/sql/gla_task_write_rpc.sql`; `backend/services/glaTaskCore.js:taskDetail`; `frontend/glatask.html`; `backend/test/glaTaskSqlIsolated.test.js` (PGlite 4/4). | PASS | Verify deployed session access and correction controls during rollout.
| B02.01-B02.03 | Employee self-work with multiple manager/category links selects one category relationship, notifies that category's manager, and completes without review. | PGlite gives the employee a second manager/category relationship, verifies the created self-task stores one Performance membership rather than the Socials membership, routes the assignment notice to the Performance manager, and completes valid self-submission with no approver. The independent approval-queue test confirms only submissions assigned to the current reviewer appear. | `backend/test/glaTaskSqlIsolated.test.js` (PGlite 4/4); `backend/test/glaTaskCore.test.js` (59/59); `backend/test/glaTaskFrontend.test.js` (5/5). | PASS | Verify selected manager visibility in the deployed Team Tasks view during rollout. |
| B03.01-B03.03 | Managers assign only to active linked workers in authorised categories; the giver is the default reviewer. | The synthetic Operations/Performance setup creates Manager-to-worker work with the Manager as reviewer. A direct attempt by that Manager to assign Socials work to the worker is rejected because the required category membership is absent. Assignment context also restricts Manager recipients to linked workers and permitted categories. | `backend/sql/gla_task_write_rpc.sql`; `backend/services/glaTaskCore.js:getContext`; `backend/test/glaTaskSqlIsolated.test.js` (PGlite 4/4); `backend/test/glaTaskCore.test.js` (59/59). | PASS | Verify actual manager/category links in the deployed database during rollout. |
| B04.01-B04.03 | A category-authorised Manager can self-assign and auto-complete without Anshul availability or approval; GlaTask Admin can inspect manager work; inactive accounts cannot enter. | Isolated PGlite creates, starts, and completes a Manager self-assigned task with `approver_id = null`. Service test verifies Admin task-detail access outside participant roles; HTTP tests deny inactive page/API access. | `backend/test/glaTaskSqlIsolated.test.js` (PGlite 4/4); `backend/test/glaTaskCore.test.js` (59/59); `backend/test/glaTaskApi.test.js` (7/7). | PASS | Confirm the active/deactivated account behavior and Admin visibility after rollout. |
| B05.01-B05.04 | Admin/Tech can assign across categories, default reviewer rules apply, only Admin may transfer categories to eligible workers with eligible destination reviewers, and ordinary reassignment is restricted to giver/Admin. | PGlite verifies a Tech-designated Admin can assign across categories to a Manager and defaults to Anshul; if Anshul is inactive, delegation to an eligible linked Manager requires a reason. Admin-created work defaults to Admin, only the designated reviewer can decide, and reasoned delegation works. Category transfer rejects a non-Admin, an ineligible destination worker, and a non-giver reassignment; the valid Admin transfer stores the chosen eligible manager reviewer. | `backend/sql/gla_task_write_rpc.sql`; `backend/test/glaTaskSqlIsolated.test.js` (PGlite 4/4). | PASS | Verify the configured Anshul account and destination links during rollout. |
| B06.01 | Admin self-assigned task completes on valid submission without self-approval. | Isolated PGlite creates an Admin self-task with no approver, starts and pauses it, then submits proof; task completes and records one `self_auto_completed` event. | `backend/sql/gla_task_write_rpc.sql`; `backend/test/glaTaskSqlIsolated.test.js` (PGlite 4/4). | PASS | Verify deployed self-work during rollout. |
| B07.01-B07.05 | Assignment requires one active recipient, valid category, nonblank name within 50 characters, future deadline, and positive whole-minute estimate up to 7,200; duplicate exact titles are rejected while same-request retries are idempotent. | PGlite accepts exactly 50 characters and 7,200 minutes; rejects absent category/recipient/name/deadline/estimate, a multi-recipient value, a 51-character name, nonpositive/fractional/over-limit estimates, and a past deadline. It rejects the same title for the same worker under a new request while the existing same-request retry case returns the original task. | `backend/sql/gla_task_write_rpc.sql`; `backend/test/glaTaskSqlIsolated.test.js` (PGlite 4/4). | PASS | Confirm create-form prompts and error messages in deployed browser during rollout. |
| C01.01 | My Tasks contains only work currently assigned to the signed-in user, including self-work. | Service query filters by `assigned_to = userId`; core test includes another user's task and confirms it is excluded. The My Tasks UI harness renders the supplied current-assignee set. | `backend/services/glaTaskCore.js:myTasks`; `backend/test/glaTaskCore.test.js` (59/59); `backend/test/glaTaskFrontend.test.js` (12/12). | PASS | Verify with an authenticated Employee in browser during rollout. |
| C01.02 | My Tasks exposes Active, Due today, Upcoming, Overdue, Waiting for approval, Needs changes, Completed and Cancelled tabs. | jsdom enumerates the eight rendered filter buttons and confirms their values and labels. | `frontend/glatask.html#myTasksView`; `backend/test/glaTaskFrontend.test.js` (12/12). | PASS | Confirm deployed labels at rollout. |
| C01.03 | Active shows Not started, In progress, Waiting for approval and Needs changes; closed states are separate. | jsdom renders all four open statuses in Active and excludes Completed/Cancelled; individual closed tabs show their matching task. | `frontend/glatask.html:244-265`; `backend/test/glaTaskFrontend.test.js` (12/12). | PASS | Confirm deployed filters at rollout. |
| C01.04 | Assigned by Me contains only the signed-in Manager/Admin's tasks given to others, excluding self-work and other givers' tasks. | Service query scopes to the signed-in giver and filters self-assignment; core test checks manager scope, self-work exclusion and Employee denial. The jsdom test loads the owner list on demand. | `backend/services/glaTaskCore.js:assignedByMe`; `backend/test/glaTaskCore.test.js` (59/59); `backend/test/glaTaskFrontend.test.js` (12/12). | PASS | Verify the assigned view using Manager and Admin accounts during rollout. |
| C01.05 | Employee cannot see Assigned by Me in the sidebar. | jsdom role cases verify the button is hidden for Employee and visible to Manager/Admin. | `frontend/glatask.html#assignedByMeButton`; `backend/test/glaTaskFrontend.test.js` (Employee/Manager/Admin cases, 6/6). | PASS | Verify deployed navigation by role during rollout. |
| C01.06 | Original giver retains an assignment after reassignment and sees its current worker. | PGlite reassigns work and confirms `task_giver_id` is preserved; Assigned by Me selects by giver and renders the current `assigned_to_name`. | `backend/sql/gla_task_write_rpc.sql`; `backend/services/glaTaskCore.js:assignedByMe`; `backend/test/glaTaskSqlIsolated.test.js` (4/4); `backend/test/glaTaskCore.test.js` (59/59). | PASS | Verify after a deployed reassignment. |
| C01.07 | Assigned by Me row shows assignment time, current assignee, category, name/link, deadline, estimate, permitted actual time, status and approver. | jsdom checks the ten column headings and representative row values including assignment timestamp, worker, category, elapsed time and reviewer; the rendered row includes the task name and brief link. | `frontend/glatask.html#assignedByMeView`; `backend/services/glaTaskCore.js:assignedByMe`; `backend/test/glaTaskFrontend.test.js` (12/12). | PASS | Verify row formatting and localized timestamps during rollout. |
| C01.08 | Giver receives only permitted detail, edit, reassign, cancel and review actions. | jsdom opens the assigned task detail from the Assigned by Me row and verifies giver actions appear while Approve is absent when the giver is not the designated reviewer. Added row click handlers for Assigned by Me and Team Tasks after the test exposed the missing listeners. | `frontend/glatask.html:662-690, 888`; `backend/test/glaTaskFrontend.test.js` (12/12); RPC authorization in `backend/sql/gla_task_write_rpc.sql`. | PASS | Verify all role-specific actions on the deployed detail dialog. |
| C01.09 | Completed and cancelled assignments remain available in their respective lists and details are read-only. | jsdom verifies both closed items remain selectable in the matching tabs; the SQL workflow rejects closed-task edits/reopen, and task detail permits authorized participants/Admin to read stored history. | `frontend/glatask.html`; `backend/sql/gla_task_write_rpc.sql`; `backend/test/glaTaskFrontend.test.js` (12/12); `backend/test/glaTaskSqlIsolated.test.js` (4/4); `backend/test/glaTaskCore.test.js` (59/59). | PASS | Verify closed history in the deployed portal. |
| C01.10 | Assigned by Me retains the same eight status tabs as My Tasks. | jsdom enumerates identical My Tasks and Assigned by Me filter values and exercises completed/cancelled filters in both views. | `frontend/glatask.html#assignedByMeView`; `backend/test/glaTaskFrontend.test.js` (12/12). | PASS | Confirm deployed labels at rollout. |
| C03.01 | Team summary includes title, category, giver, worker, creation time, deadline, estimate, status and punctuality. | Core test asserts all nine fields and permits null punctuality before the first submission. | `backend/services/glaTaskCore.js:teamOverview`; `backend/test/glaTaskCore.test.js` (59/59). | PASS | Verify the rendered summary in an authenticated browser during rollout. |
| C03.02 | Team summaries exclude workers outside the viewer team, except original giver/Admin visibility, and contain no private details. | Service scopes Employee/Manager results to active employee-category relationships plus the viewer's giver tasks; Admin sees all. Tests assert role boundaries and that summary rows omit brief, proof, feedback, comments, events, sessions and actual time. | `backend/services/glaTaskCore.js:teamOverview`; `backend/test/glaTaskCore.test.js` (59/59). | PASS | Verify role scopes in the deployed portal during rollout. |
| C03.03 | Employee team results include only linked teams. | Synthetic Employee has Performance and Socials links; Team Tasks returns own and same-team workers, excluding an unrelated worker. | `backend/services/glaTaskCore.js:teamOverview`; `backend/test/glaTaskCore.test.js` (59/59). | PASS | Verify with an Employee linked to multiple teams during rollout. |
| C04.01 | Current worker, giver, designated reviewer and GlaTask Admin can read private details; session data follows G02. | Test reads brief link, proof and event history for worker, giver, current reviewer and Admin; separate assertion verifies worker sessions are redacted while task-giving Manager can view them. | `backend/services/glaTaskCore.js:taskDetail`; `backend/test/glaTaskCore.test.js` (59/59). | PASS | Verify detail and timer permissions after rollout. |
| C04.02 | Unrelated Employee with a copied task ID cannot read private details. | Direct service request rejects with HTTP 403 before private data is returned. | `backend/services/glaTaskCore.js:taskDetail`; `backend/test/glaTaskCore.test.js` (59/59). | PASS | Verify direct API denial after rollout. |
| C04.03 | Original giver keeps detail access after review is delegated, without gaining review authority. | Delegated-task detail test confirms the original giver still reads the task while approver remains the new reviewer; review queue and SQL tests scope decisions to the designated reviewer. | `backend/services/glaTaskCore.js:taskDetail, approvals`; `backend/test/glaTaskCore.test.js` (59/59); `backend/test/glaTaskSqlIsolated.test.js` (4/4). | PASS | Verify delegated access and review denial in the deployed workflow. |
| C05.01 | Team Tasks combines category, status, giver and worker while applying authorization constraints. | Service test creates tasks that each fail one of the four selected values and confirms only the fully matching authorized row returns; jsdom confirms the UI sends all four filters. | `backend/services/glaTaskCore.js:teamOverview`; `backend/test/glaTaskCore.test.js` (59/59); `backend/test/glaTaskFrontend.test.js` (12/12). | PASS | Verify combined filters with a deployed Manager account. |
| C05.02 | Clearing filters restores all permitted results without widening access; Team Workload date resets to This week. | Clear filters restores Employee, Category, Giver and Status to All, clears custom dates, and selects `this_week`; backend authorization remains enforced. jsdom changes the range to Today, clears it, and verifies the request returns to This week (Monday-Sunday IST). | `frontend/glatask.html#clearWorkloadFilters`; `backend/services/glaTaskCore.js:teamOverview`; `backend/test/glaTaskFrontend.test.js`. | PASS | Verify reset with Employee, Manager and Admin accounts during rollout. |
| C05.03 | Empty results and load errors render different messages. | jsdom verifies a no-match query renders the empty-state row and a rejected request renders the error row. | `frontend/glatask.html:renderTeamTasks, loadTeamTasks`; `backend/test/glaTaskFrontend.test.js` (12/12). | PASS | Verify error recovery on a live browser during rollout. |
| C06.01 | Submission exactly at 5:00 PM IST deadline is on time. | Service punctuality test uses the equivalent UTC instant for 5:00 PM IST and verifies inclusive comparison. | `backend/services/glaTaskCore.js:submissionOnTime`; `backend/test/glaTaskCore.test.js` (59/59). | PASS | Confirm a submitted task at the exact boundary in rollout. |
| C06.02 | Submission at 5:01 PM IST for a 5:00 PM deadline is late. | Service test verifies a one-minute-late submission returns `submission_on_time: false`. | `backend/services/glaTaskCore.js:submissionOnTime`; `backend/test/glaTaskCore.test.js` (59/59). | PASS | Confirm late-submission status in rollout. |
| C06.03 | Approval next day does not change an on-time submission. | Completed task has an on-time first submission and next-day review timestamp; summary still reports it on time. | `backend/services/glaTaskCore.js:submissionOnTime`; `backend/test/glaTaskCore.test.js` (59/59). | PASS | Confirm review delay does not affect punctuality in rollout. |
| D01.01 | Starting new assigned work creates one active session and moves the task to In Progress. | PGlite write-RPC test starts assigned work, verifies the returned status, and confirms a single open session. | `backend/sql/gla_task_write_rpc.sql`; `backend/test/glaTaskSqlIsolated.test.js` (4/4). | PASS | Verify timer controls and persisted state in rollout. |
| D01.02 | Pausing and resuming are unavailable; a legacy In Progress task with no open session can start a fresh session. | PGlite rejects pause/resume without changing the active session, then verifies Start creates a fresh session after an ended legacy session. | `backend/sql/gla_task_write_rpc.sql`; `backend/test/glaTaskSqlIsolated.test.js` (4/4). | PASS | Confirm the legacy-task recovery path after applying the RPC. |
| D01.03 | Only the current worker can start work. | PGlite rejects the task giver attempting to start another worker's task; current assignee succeeds. | `backend/sql/gla_task_write_rpc.sql`; `backend/test/glaTaskSqlIsolated.test.js` (4/4). | PASS | Verify direct API denial for a non-assignee in rollout. |
| D01.04 | Waiting, completed and cancelled work cannot be started. | PGlite rejects Start on Waiting for Approval, Completed and Cancelled tasks. | `backend/sql/gla_task_write_rpc.sql`; `backend/test/glaTaskSqlIsolated.test.js` (4/4). | PASS | Verify terminal task controls in rollout. |
| D02.01 | Repeating Start on an already running task does not duplicate counted time. | PGlite repeats Start and verifies only one active session exists for that worker/task. | `backend/sql/gla_task_write_rpc.sql`; `backend/test/glaTaskSqlIsolated.test.js` (4/4). | PASS | Verify repeated-click behavior in rollout. |
| D02.02 | A worker cannot run two tasks at once; rejected second start leaves the first running. | PGlite attempts to start a second task for the same worker, expects rejection, and verifies the original task remains that worker's only open session. | `backend/sql/gla_task_write_rpc.sql`; `backend/test/glaTaskSqlIsolated.test.js` (4/4). | PASS | Verify two-tab conflict messaging in rollout. |
| D03.01 | Logout, close, network loss, inactivity and IST midnight do not stop a running session; successful submission ends it. | No browser lifecycle timer-stop listeners exist; PGlite verifies successful submission closes the session as part of saving proof. | `frontend/glatask.html`; `backend/sql/gla_task_write_rpc.sql`; `backend/test/glaTaskSqlIsolated.test.js` (4/4). | PASS | Verify submission and reconnect behavior in rollout. |
| D03.02 | Reopening the portal reflects persisted running state without resetting it; workers have no pause/resume controls. | Core and jsdom verify the persisted running indicator, Start/Submit controls and absence of Pause/Resume. | `backend/services/glaTaskCore.js:myTasks`; `frontend/glatask.html`; focused GlaTask tests (85/85). | PASS | Confirm reconnect behavior in a deployed browser. |
| D04.01 | Opening proof entry does not stop a running session; successful submission stops it atomically. | jsdom verifies opening proof entry makes no timer write; PGlite verifies submission stores proof and closes the active session. | `frontend/glatask.html:openSubmissionDialog`; `backend/sql/gla_task_write_rpc.sql`; `backend/test/glaTaskSqlIsolated.test.js` (4/4). | PASS | Verify on a real browser after applying the RPC. |
| D04.02 | Cancelling proof entry leaves work running, creates no submission and preserves the same-task draft for reopening. | jsdom verifies cancel closes the dialog without a write, retains proof and request ID on reopen, and the task remains timer-running. | `frontend/glatask.html#cancelExecutionSubmit`; focused frontend tests. | PASS | Verify cancel behavior during rollout. |
| D04.03 | Invalid or failed proof submission leaves work running and preserves entered proof. | jsdom verifies failed save keeps the dialog and proof open for retry; PGlite verifies invalid proof leaves the active session open. | `frontend/glatask.html#executionForm`; `backend/test/glaTaskFrontend.test.js`; `backend/test/glaTaskSqlIsolated.test.js` (4/4). | PASS | Confirm failure recovery in rollout. |
| D04.04 | No manual Pause or Resume action is sent from My Tasks or task detail. | jsdom confirms those controls are absent; API and PGlite reject direct requests. | `frontend/glatask.html`; `backend/server.js`; `backend/test/glaTaskApi.test.js`; `backend/test/glaTaskSqlIsolated.test.js` (4/4). | PASS | Verify deployed API denial. |
| D05.03 | Submit is enabled only when exactly one locally valid proof item exists; the RPC independently requires proof and a recorded session. | jsdom verifies blank/invalid proof disables Submit, 80-character text and a valid 2,048-character URL enable it, and a 2,049-character URL disables it. PGlite rejects blank proof and an in-progress task without a recorded session. | `frontend/glatask.html:proofInputIsValid, updateProofSubmitEnabled`; `backend/sql/gla_task_write_rpc.sql`; `backend/test/glaTaskFrontend.test.js` (12/12); `backend/test/glaTaskSqlIsolated.test.js` (4/4). | PASS | Larger-file share links follow the same HTTP/HTTPS rules as all proof links. |
| D06.01 | Successful submission stores worker, timestamp, proof and attempt number. | PGlite queries the saved submission and verifies version 1, submitting employee, non-null submitted_at and all proof links; retry returns the saved attempt without another row. | `backend/sql/gla_task_write_rpc.sql`; `backend/test/glaTaskSqlIsolated.test.js` (4/4). | PASS | Verify saved attempt in rollout. |
| D06.02 | Successful Manager-reviewed submission shows the waiting message and moves to Waiting for Approval. | jsdom submits valid proof and confirms ?Task submitted successfully. Waiting for approval from Reviewer.?; the reloaded task state is Waiting for Approval. | `frontend/glatask.html#executionForm`; `backend/test/glaTaskFrontend.test.js` (12/12); `backend/test/glaTaskSqlIsolated.test.js` (4/4). | PASS | Verify with an actual designated Manager reviewer in rollout. |
| D06.03 | Pending submission appears in My Tasks under Waiting for Approval. | jsdom submits then selects the Waiting for Approval tab and finds the task there. | `frontend/glatask.html#myTasksView`; `backend/test/glaTaskFrontend.test.js` (12/12). | PASS | Verify with a deployed account in rollout. |
| D06.04 | Existing pending attempt shows assigned approver and approval state. | jsdom opens a pending task detail and verifies the designated Reviewer and ?Pending review? status. | `frontend/glatask.html:openDetail`; `backend/test/glaTaskFrontend.test.js` (12/12). | PASS | Verify pending details in rollout. |
| D06.05 | Pending detail preserves original task data, proof, attempt number, timestamps, past submissions and feedback. | jsdom detail fixture renders the brief link, both submission versions, submitted date/time, latest proof, previous proof and reviewer feedback. | `backend/services/glaTaskCore.js:taskDetail`; `frontend/glatask.html:openDetail`; `backend/test/glaTaskFrontend.test.js` (12/12). | PASS | Verify a real rework/resubmission history in rollout. |
| D06.06 | Worker cannot start, resume, resubmit or complete while awaiting approval. | PGlite rejects waiting-state start/resume, proof resubmission, approval by the worker and unsupported completion, preserving the designated reviewer queue. | `backend/sql/gla_task_write_rpc.sql`; `backend/test/glaTaskSqlIsolated.test.js` (4/4). | PASS | Verify direct write denials in rollout. |
| D06.07 | Pending proof, submissions and planning values cannot be changed or deleted. | PGlite rejects proof replacement, planning changes and submission deletion; assertions confirm status, deadline, estimate, version and original saved proof remain unchanged. | `backend/sql/gla_task_write_rpc.sql`; `backend/test/glaTaskSqlIsolated.test.js` (4/4). | PASS | Verify pending lock behavior in rollout. |
| D06.08 | Worker can read pending proof and add a comment. | jsdom shows the task proof and comment control on pending details and sends the comment action; PGlite stores a comment event and notification while pending. | `backend/sql/gla_task_write_rpc.sql`; `frontend/glatask.html:openDetail`; `backend/test/glaTaskFrontend.test.js` (12/12); `backend/test/glaTaskSqlIsolated.test.js` (4/4). | PASS | Verify comment delivery in rollout. |
| D06.09 | Valid Employee self-work bypasses review and completes immediately. | PGlite submits valid self-work and verifies Completed status with no approver; manager and Admin self-work paths are also covered. | `backend/sql/gla_task_write_rpc.sql`; `backend/test/glaTaskSqlIsolated.test.js` (4/4). | PASS | Verify deployed self-assignment completion in rollout. |

## A Â· People and access

Search for `context`, `admin/config`, `gla_task_admin_config_rpc.sql`, `docs/GLATASK_WORKBOOK_MAPPING.md`.

### A01 Â· Portal entry and effective role (Keep)

- [x] A01.01 â€” GIVEN a signed-in active staff member with a Gla Task role, WHEN they open Gla Task, THEN show only the portal and data allowed by that task role.
- [x] A01.02 â€” GIVEN a global admin with the Employee task role, WHEN they enter Gla Task, THEN apply Employee rights only.
- [x] A01.03 â€” GIVEN a signed-out, deactivated or roleless user, WHEN they request the page or its data directly, THEN deny access in each case.

### A02 - Role, category and manager setup (Written answer; database-only)

- [x] A02.01 â€” GIVEN a GlaTask Admin with a valid reason, WHEN they update a role through the audited admin-config database RPC, THEN save and audit the change; do not provide an in-app editor.
- [x] A02.02 â€” GIVEN a GlaTask Admin with a valid reason, WHEN they update a category or manager link through the audited admin-config database RPC, THEN save and audit the change; do not provide an in-app editor.
- [x] A02.03 â€” GIVEN an authorised database-only configuration change, WHEN an Admin adds a manager/category link, THEN allow multiple active links and record the reason in the audit log.
- [x] A02.04 â€” GIVEN a non-admin, WHEN they attempt to call the configuration RPC, THEN reject the write and create no configuration change.



### A03 Â· Manager categories and personal work (Keep)

- [x] A03.01 â€” GIVEN the manager mappings, WHEN category access is checked, THEN match Subhadeep â†’ Performance, Abhishek â†’ E-Commerce, Trishita â†’ Socials and Sweta â†’ Operations including Design.
- [x] A03.02 â€” GIVEN Technology staff without an explicit link, WHEN their category relationships are checked, THEN do not infer a Technology link.
- [x] A03.03 â€” GIVEN Anshul Choukhany as giver, WHEN he assigns personal work, THEN anyone can be a recipient.

### A04 Â· Named worker links (Written answer)

- [x] A04.01 â€” GIVEN Pragna's links are configured, WHEN active links are verified, THEN find Subhadeep, Trishita, and Abhishek (the same person as Abhisek).
- [x] A04.02 â€” GIVEN Utsav's links are configured, WHEN active links are verified, THEN find both Trishita and Subhadeep.
- [x] A04.03 â€” GIVEN the roster is reviewed, WHEN Video Editor is checked, THEN confirm there is no Video Editor account/link.



### A05 Â· Existing work after a link ends (Written answer)

- [x] A05.01 â€” GIVEN an ended link and an active worker, WHEN the worker opens an existing task, THEN the worker retains access to work on it and submit it.
- [x] A05.02 â€” GIVEN a manager link has ended, WHEN existing work is reviewed, THEN apply F01/F04/F05: the original giver/Admin may edit only at permitted stages, reassign or cancel open work; preserve existing work access/history and do not permit changes to closed tasks.
- [x] A05.03 â€” GIVEN an ended link and a designated reviewer, WHEN the reviewer opens an existing submission, THEN review remains available.
- [x] A05.04 â€” GIVEN an ended link, WHEN the admin opens existing work, THEN all existing work stays visible and manageable within the applicable task rules.
- [x] A05.05 â€” GIVEN a departed or deactivated worker with unfinished work, WHEN the manager handles the task, THEN apply F04/F05: only original giver/Admin may reassign or cancel open work, preserving existing history and notifying the required participants.
- [x] A05.06 â€” GIVEN a reviewer about to be deactivated, WHEN review responsibility is transferred before deactivation, THEN a manager can take over the review.
- [x] A05.07 â€” GIVEN a manager whose only category link has ended, WHEN they try a new assignment through that link, THEN reject it under B03 and preserve existing work.


### A06 Â· Navigation by role (Keep)

- [x] A06.01 â€” GIVEN an Employee, Manager or Admin, WHEN they sign in, THEN land on My Tasks with only their own assignments, as in C01.
- [x] A06.02 â€” GIVEN each of the three roles, WHEN they open Assign Task, THEN Employees can choose themselves, Managers themselves or eligible team members, and Admins company-wide recipients.
- [x] A06.03 â€” GIVEN a Manager or Admin, WHEN they open Team Tasks, THEN show only the Manager's authorised team or all tasks for the Admin.
- [x] A06.04 â€” GIVEN each role, WHEN they open Team Workload, THEN limit Employees and Managers to authorised team scope and give Admins company-wide scope, subject to G01 and G02.
- [x] A06.05 â€” GIVEN any user, WHEN To Approve loads, THEN show only submissions assigned to that user as the designated reviewer; Admin access alone does not widen the queue.
- [x] A06.06 â€” GIVEN a Manager with nothing to review, WHEN they open To Approve, THEN the section remains visible with an empty state.




## B Â· Giving work

Search for `context`, `POST tasks`, `populateForm`, `filterRecipients`, `create`.

### B01 Â· Employee self-assignment (Keep)

- [x] B01.01 â€” GIVEN an Employee in an eligible category, WHEN they create a task, THEN only their own account is selectable.
- [x] B01.02 â€” GIVEN an Employee choosing a coworker, WHEN they send the assignment directly, THEN reject the assignment.
- [x] B01.03 â€” GIVEN an employee account, WHEN its manager relationship is checked, THEN require at least one Admin-maintained manager link; accounts without a manager are not a valid employee state.


### B02 Â· Self-assignment under two managers (Keep)

- [x] B02.01 â€” GIVEN an Employee linked to two managers, WHEN they assign themselves work, THEN choose the manager through one category, such as Operations or Design, never both for that task.
- [x] B02.02 â€” GIVEN self-work in the selected category, WHEN the notification is routed, THEN notify that categoryâ€™s manager and check work visibility against C04.
- [x] B02.03 â€” GIVEN an Employee submitting their own self-assigned task with valid proof, WHEN the submission succeeds, THEN complete immediately without an approver field, reviewer or approval queue entry, overriding the normal D06 route.


### B03 Â· Manager assignment by category (Keep)

- [x] B03.01 â€” GIVEN M with Operations access and an active Operations link to E, WHEN M assigns Operations work to E, THEN save the assignment with M as reviewer.
- [x] B03.02 â€” GIVEN M and E linked only in Operations, WHEN M tries to assign Socials work to E, THEN exclude E from the Socials choices and reject a direct assignment as in J02.
- [x] B03.03 â€” GIVEN M without access to the work category, WHEN M selects a team member, THEN deny assignment in that category.

### B04 Â· Manager self-assignment (Keep)

- [x] B04.01 â€” GIVEN M with access to a category, WHEN M assigns work to M and submits valid proof, THEN allow the assignment and complete it without an approver; Anshul may view it.
- [x] B04.02 â€” GIVEN Anshul is unavailable or has not granted permission, WHEN M self-assigns, THEN do not block creation or require Anshul approval.
- [x] B04.03 â€” GIVEN a user with an unavailable account, WHEN they try to enter the portal, THEN deny entry.


### B05 Â· Admin and Tech assignments (Replace)

- [x] B05.01 â€” GIVEN an Admin or Tech giver, WHEN they assign work outside their team, THEN allow work across categories and recipients, including managers.
- [x] B05.02 â€” GIVEN an Admin assigning work, WHEN the task is created, THEN default the reviewer to that Admin; only the designated reviewer may decide, and an Admin may delegate with a reason.
- [x] B05.03 â€” GIVEN a category transfer, WHEN a GlaTask Admin selects a destination, THEN require the replacement worker to be eligible in that category and let Admin select an eligible destination manager as reviewer.
- [x] B05.04 â€” GIVEN a non-Admin, WHEN they try to transfer a task to another category, THEN deny the transfer; ordinary reassignment is limited to the original giver or Admin within the same category.



### B06 Â· Admin self-assignment (Keep)

- [x] B06.01 â€” GIVEN an Admin self-assigned task, WHEN the Admin submits valid proof, THEN complete automatically without an approver or self-approval.



### B07 Â· Required fields, time and title (Written answer)

- [x] B07.01 â€” GIVEN a new task, WHEN the giver saves, THEN require category, one recipient, nonblank name up to 50 characters, deadline and positive whole-minute estimate up to 7,200 minutes.
- [x] B07.02 â€” GIVEN a missing required value, blank name or recipient count other than one, WHEN the giver tries to save, THEN reject that assignment.
- [x] B07.03 â€” GIVEN a zero, negative, fractional or greater-than-7,200-minute estimate, WHEN the giver saves, THEN reject it.
- [x] B07.04 â€” GIVEN a deadline already in the past, WHEN the giver saves, THEN reject the assignment.
- [x] B07.05 â€” GIVEN the same exact title already exists for the same worker, WHEN a new assignment is attempted, THEN prompt for a different title; distinguish a retry under H08.




### B08 Â· Optional brief and task links (Keep)

- [x] B08.01 â€” GIVEN an otherwise valid assignment, WHEN the giver leaves the brief or task link blank, THEN allow the assignment.
- [x] B08.02 â€” GIVEN an HTTP or HTTPS brief without credentials, WHEN the giver saves a link at 2,048 characters, THEN accept the link.
- [x] B08.03 â€” GIVEN a brief over 2,048 characters, with embedded credentials or using another scheme, WHEN the giver saves, THEN reject the link.


### B09 Â· Recipient name assumption (Replace)

- [x] B09.01 â€” Record the ownerâ€™s unique-name assumption. Exclude the replaced same-name search scenario from the checks.

## C Â· Finding work and protecting details

Search for `my-tasks`, `team-tasks`, `tasks/:id`, `renderMyTasks`, `teamOverview`, `taskDetail`.

### C01 Â· My Tasks and Assigned by Me (Keep)

- [x] C01.01 â€” GIVEN a user with self-work, received work and work given to others, WHEN they open My Tasks, THEN show only tasks currently assigned to them, including self-work.
- [x] C01.02 â€” GIVEN the My Tasks view, WHEN the user reads its tabs, THEN show Active, Due Today, Upcoming, Overdue, Waiting for Approval, Needs Changes, Completed and Cancelled.
- [x] C01.03 â€” GIVEN tasks in different states, WHEN the user selects Active, THEN include Not Started, In Progress, Waiting for Approval and Needs Changes, with Completed and Cancelled in separate tabs.
- [x] C01.04 â€” GIVEN a Manager or Admin who gave work to others, WHEN they open Assigned by Me, THEN include only their own assignments to others, excluding self-work and work given by other Admins.
- [x] C01.05 â€” GIVEN an Employee who can only self-assign, WHEN they open the sidebar, THEN hide Assigned by Me.
- [x] C01.06 â€” GIVEN a task reassigned to a new worker, WHEN the original giver returns to Assigned by Me, THEN retain the task and show its current assignee.
- [x] C01.07 â€” GIVEN the giverâ€™s list, WHEN the giver inspects a row, THEN show assignment date and time, assignee, category, task name, link, deadline, estimate, permitted actual time, status and approver.
- [x] C01.08 â€” GIVEN a task in Assigned by Me, WHEN the giver opens its actions, THEN offer details, edit, reassign, cancel and review only as permitted.
- [x] C01.09 â€” GIVEN a completed or cancelled assignment, WHEN the giver opens the corresponding tab, THEN the closed task remains accessible.
- [x] C01.10 â€” GIVEN a giver viewing Assigned by Me, WHEN the giver reads its tabs, THEN include Active, Due Today, Upcoming, Overdue, Waiting for Approval, Needs Changes, Completed and Cancelled.



### C02 Â· Due dates and order (Keep)

- [x] C02.01 â€” GIVEN 4 PM IST with an open task due at noon today, WHEN My Tasks loads, THEN the task still belongs to Due Today.
- [x] C02.02 - GIVEN open work due yesterday, today and tomorrow, WHEN My Tasks loads, THEN sort overdue first, earlier IST due dates next, and higher estimates first within the same IST date regardless of deadline time.


### C03 Â· Team task summaries (Keep)

- [x] C03.01 â€” GIVEN an authorised team summary, WHEN a viewer reads a permitted row, THEN show title, category, giver, worker, creation time, deadline, estimate, status and on-time result.
- [x] C03.02 â€” GIVEN a viewer outside the worker's assigned team, WHEN they request a task summary, THEN withhold it unless they are the original giver or GlaTask Admin; do not expose private details through team summaries.
- [x] C03.03 â€” GIVEN an employee outside the team, WHEN the employee requests team results, THEN exclude tasks outside the employeeâ€™s team.


### C04 Â· Private task details (Keep)

- [x] C04.01 â€” GIVEN a current worker, giver, reviewer or task admin, WHEN they open the task, THEN allow details, brief, proof, feedback and history within G02â€™s separate time restrictions.
- [x] C04.02 â€” GIVEN an unrelated employee with a copied task ID, WHEN they request the task, THEN deny private details, brief, proof, feedback and history.
- [x] C04.03 â€” GIVEN a previous reviewer who retains access as original giver, WHEN they open a delegated task, THEN preserve the giverâ€™s permitted details without reinstating review authority under E04.



### C05 Â· Combined team filters (Keep)

- [x] C05.01 â€” GIVEN permitted team tasks, WHEN the viewer combines category, status, giver and worker, THEN return only rows matching all four filters.
- [x] C05.02 â€” GIVEN an active filter combination, WHEN the viewer clears filters, THEN restore all permitted results without widening access.
- [x] C05.03 â€” GIVEN a query with no matches, WHEN the results render, THEN distinguish an empty result from a loading error.


### C06 Â· Submission punctuality (Keep)

- [x] C06.01 â€” GIVEN a 5 PM IST deadline, WHEN the worker submits at exactly 5 PM, THEN the submission is on time.
- [x] C06.02 â€” GIVEN a 5 PM IST deadline, WHEN the worker submits at 5:01 PM, THEN the submission is late.
- [x] C06.03 â€” GIVEN an on-time submission, WHEN the reviewer approves the next day, THEN preserve the on-time result as in J03.14.


## D Â· Working and submitting

Search for `my-tasks`, `tasks/:id/actions`, `openSubmissionDialog`, `start`, `pause`, `resume`, `stop_for_submission`, `submit`.

### D01 - Start and returned work (User override)

- [x] D01.01 â€” GIVEN a new task assigned to the current worker, WHEN the worker starts it, THEN create one running session and move the task to In Progress.
- [x] D01.02 - GIVEN new or returned work, WHEN the current worker starts it, THEN open one running session; manual resume does not exist.
- [x] D01.03 ? GIVEN a person other than the current worker, WHEN they try to start work, THEN deny the action; no resume action is available.
- [x] D01.04 ? GIVEN a task waiting for approval, completed or cancelled, WHEN the worker tries to start work, THEN block it.

### D02 Â· One running task per worker (Keep)

- [x] D02.01 â€” GIVEN a worker with X running, WHEN the worker repeats Start on X, THEN only one session counts time.
- [x] D02.02 â€” GIVEN X running in one tab, WHEN the same worker starts Y in another tab, THEN never count simultaneous working time for X and Y.



### D03 - Session continuity (Written answer)

- [x] D03.01 â€” GIVEN a running session, WHEN logout, browser close, network loss, inactivity or IST midnight occurs, THEN keep the session running; only successful submission, authorised reassignment, or closure stops it.
- [x] D03.02 â€” GIVEN a running task after reconnect, WHEN the worker opens the portal, THEN show that the session is still running without automatically pausing or resetting it; task status and timer state are separate.



### D04 - Proof dialog and running work (User override)

- [x] D04.01 - GIVEN a running task, WHEN the worker opens the proof dialog, THEN keep timing until a valid submission succeeds and closes the session atomically.
- [x] D04.02 - GIVEN a running timer and an open proof dialog, WHEN the worker cancels, THEN keep the timer running, save no submission and preserve the proof draft and retry ID when the same task is reopened.
- [x] D04.03 - GIVEN invalid proof or a failed save, WHEN the dialog reports the error, THEN keep the timer running, preserve entered proof and save no submission.
- [x] D04.04 - GIVEN a started task, WHEN a worker or client sends a Pause or Resume action, THEN reject it without changing the active session.

### D05 Â· Recorded work and proof (Keep)

- [x] D05.01 â€” GIVEN a submission, WHEN the worker provides nonblank locally valid text (up to 80 characters), up to five valid HTTP/HTTPS links (no embedded credentials, no domain allowlist, 2,048 characters maximum each), or one valid file (PDF/DOCX/XLSX/CSV/TXT, 1 byte-2 MB), THEN accept proof; larger files may be shared through valid HTTP/HTTPS links under the same rules.
- [x] D05.02 â€” GIVEN a submission with nonblank proof, WHEN it contains text up to 80 characters, up to five valid HTTP/HTTPS links (no embedded credentials, no domain allowlist, 2,048 characters maximum each), or one allowed file from 1 byte to 2 MB, THEN accept it and enforce the same rules server-side.
- [x] D05.03 â€” GIVEN the proof dialog, WHEN at least one locally valid proof item exists, THEN enable Submit; the server independently enforces nonblank valid proof and a recorded session.


### D06 Â· Submission outcome and locks (Keep)

- [x] D06.01 â€” GIVEN a successful submission, WHEN the attempt is saved, THEN record the worker, submission time, proof and attempt number.
- [x] D06.02 â€” GIVEN a task requiring Manager Mâ€™s review, WHEN the worker submits successfully, THEN show â€œTask submitted successfully. Waiting for approval from Manager M.â€ and move it to Waiting for Approval.
- [x] D06.03 â€” GIVEN a pending submission, WHEN the worker returns to My Tasks, THEN find it under Waiting for Approval.
- [x] D06.04 â€” GIVEN an existing pending attempt, WHEN the worker opens the submission, THEN show the assigned approver and current approval status.
- [x] D06.05 â€” GIVEN a pending submission, WHEN the worker opens it, THEN show the original details and link, proof, submission date and time, attempt number, past submissions and reviewer feedback.
- [x] D06.06 â€” GIVEN a task awaiting approval, WHEN the worker tries to start, resume, resubmit or complete it, THEN deny each action.
- [x] D06.07 â€” GIVEN a task awaiting approval, WHEN the worker tries to replace proof, delete submissions or change the deadline or estimate, THEN preserve the submitted proof, history and planning values.
- [x] D06.08 â€” GIVEN a task awaiting approval, WHEN the worker opens its discussion, THEN allow viewing proof and adding a comment.
- [x] D06.09 â€” GIVEN B02 employee self-work, WHEN a valid submission succeeds, THEN bypass waiting and review locks and complete immediately.

## E Â· Reviewing and correcting work

Search for `approvals`, `renderApprovals`, `approve`, `request_changes`, `delegate_approval`, `override_review`.

### E01 - Pending review queue (Written answer)

- [x] E01.01 â€” GIVEN a pending submission, WHEN To Approve loads for a user, THEN show it only to the designated reviewer; delegated review updates the designated reviewer. Admin access alone does not expose the decision queue.


### E02 Â· One approval per submission (Keep)

- [x] E02.01 â€” GIVEN a pending submission and its authorised reviewer, WHEN the reviewer approves, THEN mark Completed, save reviewer and time, and remove the item from the review queue.
- [x] E02.02 â€” GIVEN an already decided submission, WHEN a second decision arrives, THEN reject it without replacing the first decision.
- [x] E02.03 â€” GIVEN a user without review authority, WHEN they attempt approval, THEN deny the action.


### E03 Â· Feedback and repeated submissions (Keep)

- [x] E03.01 â€” GIVEN a pending attempt, WHEN the authorised reviewer requests changes with feedback, THEN return it to the same worker as Needs Changes and display the feedback.
- [x] E03.02 â€” GIVEN a pending attempt without feedback, WHEN the reviewer requests changes, THEN reject the request, preserve the pending submission and send no rework alert.
- [x] E03.03 â€” GIVEN a returned task with an earlier attempt, WHEN the worker resubmits after more work, THEN record attempt 2 and keep both proofs and the earlier feedback.
- [x] E03.04 â€” GIVEN a task already returned for changes, WHEN the reviewer requests another valid rework, THEN apply no rework-count limit.


### E04 Â· Delegating a pending review (Keep)

- [x] E04.01 â€” GIVEN a pending submission and a reason, WHEN an Admin delegates to an active eligible manager other than the worker, THEN immediately move queue ownership from the old reviewer to the new one, regardless of the old reviewer's identity.
- [x] E04.02 â€” GIVEN a missing reason, inactive/ineligible manager or the worker as proposed reviewer, WHEN the Admin attempts delegation, THEN reject the transfer without changing the pending review.
- [x] E04.03 â€” GIVEN a delegated submission, WHEN the former reviewer returns, THEN remove approval authority and retain access they independently hold as original giver.
- [x] E04.04 â€” GIVEN a delegated submission, WHEN the worker opens the task, THEN show the new approver and keep Waiting for Approval.
- [x] E04.05 â€” GIVEN a delegated task, WHEN the worker submits another attempt, THEN keep the new reviewer until the Admin delegates again.
- [x] E04.06 â€” GIVEN a successful delegation, WHEN reviewer notifications are sent, THEN tell the new reviewer â€œA task has been delegated to you for approval.â€ and the previous reviewer â€œThis task has been reassigned to another reviewer.â€
- [x] E04.07 â€” GIVEN a delegation to Manager M2, WHEN worker and giver notices are sent, THEN tell the worker â€œYour taskâ€™s approver has been changed to Manager M2.â€ and the giver â€œThe reviewer for your assigned task has been changed to Manager M2.â€
- [x] E04.08 â€” GIVEN one person in multiple roles, WHEN a review is delegated, THEN deliver just one delegation notification to that person.
- [x] E04.09 â€” GIVEN a successful delegation, WHEN the activity entry is read, THEN show both reviewers, the acting Admin, reason, date and time.
- [x] E04.10 â€” GIVEN a task with previous work, WHEN delegation completes, THEN preserve submissions, proof, feedback, deadlines, time, history, performance and efficiency.

### E05 Â· Admin view and review authority (Replace)

- [x] E05.01 â€” GIVEN a GlaTask Admin who is not the designated reviewer, WHEN they open or act on a pending submission, THEN do not grant decision authority; only the designated reviewer decides.
- [x] E05.02 â€” GIVEN an Adminâ€™s own submission assigned to another reviewer, WHEN the Admin tries to approve it, THEN deny self-approval.

### E06 Â· Final decisions and changes (Replace)

- [x] E06.01 â€” GIVEN a completed or cancelled task, WHEN any user including Admin attempts to reopen or modify it, THEN reject the action and preserve read-only history; create a new task for more work.
- [x] E06.02 â€” GIVEN an Admin is explicitly designated to review work, WHEN that Admin opens a submission, THEN allow viewing all details and requesting changes with feedback; an Admin who is not designated may not decide.


## F Â· Changes and exceptions

Search for `tasks/:id/actions`, `openDetail`, `update_planning`, `reassign`, `cancel`, `reopen`, `correct_session`.

### F01 Â· Planning edits and history (Keep)

- [x] F01.01 â€” GIVEN a permitted change to a deadline or estimate, WHEN the editor saves with a reason, THEN retain the original values and show the before and after values.
- [x] F01.02 â€” GIVEN a deadline or estimate change without a reason, WHEN the editor saves, THEN reject that change without changing planning or audit history.
- [x] F01.03 â€” GIVEN an Employee assigned work by a manager, WHEN the Employee tries to change its deadline or estimate, THEN preserve planning values and performance as in J03.03.



### F02 Â· Worker change and cancellation requests (Written answer)

- [x] F02.01 â€” GIVEN a worker with an assigned task, WHEN the worker tries to file a formal change or cancellation request, THEN disallow the request and leave the task status/version and history unchanged.
- [x] F02.02 â€” GIVEN a worker allowed to comment, WHEN the worker posts a comment, THEN record it as a comment only without creating a formal request or changing task status.


### F03 Â· Comment history (Keep)

- [x] F03.01 â€” GIVEN a permitted participant, manager or Admin, WHEN they add a comment, THEN record the author and timestamp in task history. QNA #18 defines permitted users as the active worker, original giver, designated reviewer and GlaTask Admin on open tasks; closed tasks remain readable but do not accept comments. Core detail coverage verifies comment actor ID/name, creation timestamp and text for giver, worker, current reviewer and Admin; PGlite verifies the write RPC stores actor and non-null timestamp; frontend renders timestamp, author and text in Activity history. `backend/test/glaTaskCore.test.js` (59/59); `backend/test/glaTaskSqlIsolated.test.js` (4/4); `backend/test/glaTaskFrontend.test.js` included in focused 66/66 suite.
- [x] F03.02 â€” GIVEN a saved comment, WHEN an edit is attempted, THEN do not allow a silent change to the history. QNA #18 prohibits edits and deletions, including by Admin; corrections are new comments on open tasks. API tests verify edit/delete actions are rejected before the write RPC, and PGlite verifies direct RPC attempts fail while the saved comment author, content and timestamp remain unchanged. `backend/test/glaTaskApi.test.js`; `backend/test/glaTaskSqlIsolated.test.js` (4/4); combined core/API/UI focused run (66/66).



### F04 Â· Reassigning open work (Keep)

- [x] F04.01 â€” GIVEN an open task with a running timer, WHEN the original giver or Admin reassigns it with a reason, THEN stop the prior timer and preserve all earlier effort. PGlite verifies the original Manager can reassign after worker deactivation and Admin can reassign another running task; each task moves to Not Started with no open session, and the original ended session duration is retained exactly. `backend/sql/gla_task_write_rpc.sql`; `backend/test/glaTaskSqlIsolated.test.js` (4/4).
- [x] F04.02 â€” GIVEN a completed reassignment, WHEN the two workers reload My Tasks, THEN move the task to the new worker as Not Started with zero personal time. PGlite verifies the new assignee has no session rows on the reassigned task; core My Tasks coverage verifies the former worker sees no task and the new worker sees Not Started with no running timer. `backend/test/glaTaskCore.test.js` (59/59); `backend/test/glaTaskSqlIsolated.test.js` (4/4).
- [x] F04.03 â€” GIVEN a reassigned task, WHEN the original giver checks Assigned by Me, THEN retain it with the new worker and preserve prior submissions, comments and activity. Core coverage verifies Assigned by Me shows the new worker and preserves giver-visible prior effort, proof and comment history; PGlite confirms reassignment retains the prior submission proof and comment event while marking the submission superseded. `backend/test/glaTaskCore.test.js` (59/59); `backend/test/glaTaskSqlIsolated.test.js` (4/4).
- [x] F04.04 â€” GIVEN a missing reason or an actor other than the original giver or Admin, WHEN reassignment is attempted, THEN deny the change. PGlite verifies both a non-giver Manager and the original giver without a reason are rejected, preserving assignee, status, version and reassignment history. `backend/test/glaTaskSqlIsolated.test.js` (4/4).



### F05 - Cancelling open work (Written answer)

- [x] F05.01 â€” GIVEN open work, WHEN the original giver or GlaTask Admin cancels it, THEN require a reason, stop timer/reminders, close active queues, preserve read-only history, and notify current worker, giver, and designated reviewer every time. QNA #21 excludes the actor and deduplicates overlapping roles; cancellation SQL coverage verifies wrong-role and missing-reason denial, closes a running session, marks a pending submission superseded while retaining it, notifies the distinct worker/giver/reviewer roles, and emits no later due/overdue reminder. `backend/sql/gla_task_write_rpc.sql`; `backend/test/glaTaskSqlIsolated.test.js` (4/4).


### F06 Â· Completed and cancelled work (Keep)

- [x] F06.01 â€” GIVEN a completed or cancelled task, WHEN any authorised participant including Admin opens it, THEN permit read-only inspection only. Core coverage opens both closure states as giver, worker, designated reviewer and Admin, verifies proof/comments remain visible, and denies an unrelated user. `backend/test/glaTaskCore.test.js` (59/59).
- [x] F06.02 â€” GIVEN a completed or cancelled task, WHEN any user including Admin attempts reassignment or reopening, THEN reject the action; create a new task for additional work. PGlite verifies both Admin and worker attempts to reassign or reopen completed and cancelled tasks are rejected by the closed-task guard; existing closed-task edit checks preserve the task record. `backend/sql/gla_task_write_rpc.sql`; `backend/test/glaTaskSqlIsolated.test.js` (4/4).



### F07 Â· Correcting recorded time (Keep)

- [x] F07.01 ? GIVEN an ended session on an open task, WHEN the task-giving Manager or a GlaTask Admin corrects its end time, THEN preserve original and corrected values; no reason is required.
- [x] F07.02 ? GIVEN a proposed end time overlapping another session for that worker, WHEN the task-giving Manager or GlaTask Admin corrects an ended session on an open task, THEN reject the correction; running sessions and sessions on closed tasks are ineligible.



### F08 Â· New work and imports (Keep)

- [x] F08.01 â€” GIVEN a new assignment, WHEN a task is given to an employee, THEN create a new task for that assignment. PGlite verifies retrying the same creation request returns the original task, while a distinct valid request creates a separate task row and ID. `backend/sql/gla_task_write_rpc.sql`; `backend/test/glaTaskSqlIsolated.test.js` (4/4).
- [x] F08.02 â€” GIVEN valid B02 self-work without a reviewer, WHEN the task is checked for missing fields, THEN the absent reviewer alone does not block that self-work. PGlite verifies Employee self-work is created without an approver, starts, submits valid proof and completes without review; Manager self-work also completes without an approver. `backend/test/glaTaskSqlIsolated.test.js` (4/4).


## G Â· Team Workload and numbers

Search for `workload`, `renderWorkload`, `effort_by_worker`, `efficiency_percent`.

### G01 Â· Workload visibility (Keep)

- [x] G01.01 â€” GIVEN an Employee, WHEN they open Team Workload, THEN show their own and their teamâ€™s workload subject to G02. Core coverage verifies the Employee sees their own and linked peer tasks, with no detail/time leakage on peer tasks. `backend/test/glaTaskCore.test.js` (59/59).
- [x] G01.02 â€” GIVEN a Manager, WHEN they open Team Workload, THEN include the Manager and linked workers, including tasks given by others. Core coverage verifies the Managerâ€™s self-assigned work and linked worker task given by another Manager are both included. `backend/test/glaTaskCore.test.js` (59/59).
- [x] G01.03 â€” GIVEN an Admin, WHEN they open Team Workload, THEN cover active workers across the company within the stated exclusions. Admin workload includes tasks across active GlaTask workers; inactive/roleless assignees are filtered. `backend/test/glaTaskCore.test.js` (59/59).
- [x] G01.04 â€” GIVEN inactive people, people with zero tasks or out-of-scope categories, WHEN the workload list loads, THEN exclude those entries. Workload rows and derived employee/category filter options exclude inactive and roleless assignees, zero-task people, unlinked teams and categories outside Manager/Employee scope. `backend/services/glaTaskCore.js:workload`; `backend/test/glaTaskCore.test.js` (59/59).

### G02 Â· Separating task access from time access (Keep)

- [x] G02.01 â€” GIVEN M's task for E, WHEN original giver M or GlaTask Admin opens performance data, THEN allow actual time, live timer, sessions and worker breakdown; completed efficiency follows G05.07 visibility. Service coverage verifies the task-giving Manager and Admin receive actual time, running timer/session details and worker-attributed effort; efficiency visibility has role-specific tests. `backend/test/glaTaskCore.test.js` (59/59).
- [x] G02.02 â€” GIVEN another manager N linked to E, WHEN N views M's task in an authorised team list, THEN show summary and completed efficiency if N belongs to E's assigned team, but withhold actual time, live timer, sessions and worker breakdown. Core test verifies a linked Manager receives completed efficiency but no timer/session fields. `backend/test/glaTaskCore.test.js` (59/59).
- [x] G02.03 â€” GIVEN E working on Mâ€™s task, WHEN E opens it, THEN show details, estimate, deadline, submission history, feedback, running or paused state and controls without elapsed time, session duration or efficiency. Task-detail tests verify Employee can read task, submission, feedback and history and detect running state while actual time and session rows are redacted; workload test verifies no efficiency while unfinished. `backend/test/glaTaskCore.test.js` (59/59).
- [x] G02.04 â€” GIVEN a delegated reviewer, WHEN they open a submission, THEN show details, execution links, timestamps, attempts and feedback without actual time, live timer, sessions or worker breakdown; efficiency is visible only if they also qualify under G05.07. Delegated-review detail coverage confirms the reviewer reads proof/history and running state but receives no actual time or sessions; efficiency uses separate team-scope tests. `backend/test/glaTaskCore.test.js` (59/59).
- [x] G02.05 â€” GIVEN N as the new delegated reviewer, WHEN N reloads the task, THEN gain review rights only; efficiency visibility still follows G05.07 and timer/session restrictions remain. Delegation coverage verifies the new reviewerâ€™s task detail access, while the live timer remains visible only to original giver/Admin and reviewer efficiency is separately team-scoped. `backend/test/glaTaskCore.test.js` (59/59).


### G03 Â· Pending workload totals (Keep)

- [x] G03.01 â€” GIVEN a new 30-minute task, an overdue running 60-minute task, a waiting 15-minute task past deadline, a completed task and a cancelled task, WHEN workload is calculated, THEN show 3 pending, 1 pending approval, 1 overdue and 105 estimated minutes. API summary test confirms all four totals with completed/cancelled tasks excluded. `backend/test/glaTaskApi.test.js`; combined service/API run (62/62).
- [x] G03.02 â€” GIVEN a task still waiting for approval, WHEN the deadline passes, THEN exclude the waiting task from the overdue count. Core workload test uses a past deadline and verifies `overdue:false` for Waiting for Approval. `backend/test/glaTaskCore.test.js` (59/59); combined service/API run (62/62).

### G04 Â· Task efficiency and attribution (Keep)

- [x] G04.01 â€” GIVEN a 60-minute estimate revised to 90, WHEN workload planning loads, THEN use 90 for planning and retain 60 for efficiency. Core coverage verifies planning uses 90 while efficiency is calculated from original 60. `backend/test/glaTaskCore.test.js` (59/59).
- [x] G04.02 â€” GIVEN E1 working 45 minutes and E2 working 30 minutes including rework, WHEN the task completes, THEN use 75 actual minutes and the original 60-minute estimate to show 80.0% efficiency. Core coverage verifies 4,500 actual seconds, 60-minute original estimate, 80% efficiency and exact per-worker effort. `backend/test/glaTaskCore.test.js` (59/59).
- [x] G04.03 â€” GIVEN a reassignment with those two contributions, WHEN the original giver views the breakdown, THEN keep 45 minutes (60%) for E1 and 30 minutes (40%) for E2, including prior work under F04. The completed task is assigned to E2 while E1â€™s earlier sessions remain attributed; the original giver sees 2,700/1,800 seconds (60%/40%). `backend/test/glaTaskCore.test.js` (59/59).
- [x] G04.04 â€” GIVEN a task with several workers and no individual estimates, WHEN efficiency is attributed, THEN keep it at task level without assigning it all to the last worker or computing individual efficiency. Core coverage verifies task-level efficiency and per-worker time only, with no per-worker efficiency field. `backend/test/glaTaskCore.test.js` (59/59).
- [x] G04.05 â€” GIVEN valid sessions including rework, WHEN efficiency is calculated, THEN divide original estimated seconds by actual working seconds, multiply by 100 and round the display to one decimal, excluding pauses and approval waits. Three work sessions totalling 75 minutes are separated by idle gaps; efficiency uses 60/75 and frontend formats to one decimal. `backend/test/glaTaskCore.test.js` (59/59); `frontend/glatask.html:renderWorkload`.
- [x] G04.06 â€” GIVEN 60 minutes estimated and 40 minutes worked, WHEN the task completes, THEN show 150.0% without a cap. Core coverage verifies 150 and the UI formats without capping. `backend/test/glaTaskCore.test.js` (59/59); `frontend/glatask.html:renderWorkload`.
- [x] G04.07 â€” GIVEN zero or missing actual time, WHEN the completed task is evaluated, THEN show N/A and flag it for Admin review, never zero, 100% or infinity. Core verifies null efficiency and Admin review flag; the UI renders null as `N/A`. `backend/test/glaTaskCore.test.js` (59/59); `frontend/glatask.html:renderWorkload`.
- [x] G04.08 â€” GIVEN an unfinished or cancelled task, WHEN a viewer opens performance data, THEN hide efficiency until approval or official completion and always hide it for cancelled work. Core verifies unfinished and cancelled rows omit efficiency, while completed efficiency tests require positive estimate and actual time. `backend/test/glaTaskCore.test.js` (59/59).
- [x] G04.09 â€” GIVEN a completed task, WHEN a viewer requests efficiency, THEN allow it to members/managers in the worker's assigned team, the worker for their own tasks, original giver, and GlaTask Admin; actual time and per-worker breakdown remain limited to original giver and Admin. Tests cover worker, assigned-team Manager, original giver and Admin visibility plus no timer/session data for other authorized Managers. `backend/test/glaTaskCore.test.js` (59/59).
- [x] G04.10 â€” GIVEN a completed or cancelled task, WHEN efficiency is requested, THEN show no efficiency for cancelled work and do not reopen or modify either closed state. Cancelled rows omit efficiency; closed-task write guards deny changes. `backend/test/glaTaskCore.test.js` (59/59); `backend/test/glaTaskSqlIsolated.test.js` (4/4).
- [x] G04.11 â€” GIVEN additional work is required after completion/cancellation, WHEN a user creates a replacement task, THEN keep the original task read-only and calculate the new task independently. PGlite creates a distinct replacement after cancellation and confirms the original stays cancelled; closed-task edits/reassignment/reopen are rejected. `backend/test/glaTaskSqlIsolated.test.js` (4/4).

### G05 Â· Recorded effort and filters (Written answer)

- [x] G05.01 â€” GIVEN a running task, WHEN an authorised viewer watches recorded effort, THEN include live elapsed work and update it every second. jsdom advances the clock and runs the 1-second refresh, verifying row timer and recorded-effort card advance from 00:01:00 to 00:01:01. `backend/test/glaTaskFrontend.test.js` (12/12).
- [x] G05.02 â€” GIVEN a task worked by multiple people, WHEN one worker is selected, THEN include only their contribution and preserve every previous workerâ€™s own time. Service coverage filters each worker on a reassigned completed task, returning only their own 2,700/1,800 seconds while preserving 80% task-level efficiency. `backend/test/glaTaskCore.test.js` (59/59).
- [x] G05.03 â€” GIVEN recorded work with pauses, idle gaps and approval waits, WHEN effort is totalled, THEN exclude all three kinds of non-working time. Workload effort sums recorded sessions only; test sessions separated by idle gaps/rework total exactly 75 minutes, not elapsed wall-clock gaps. Submission stops timing before review, and no session is recorded during approval wait. `backend/test/glaTaskCore.test.js` (59/59); `backend/test/glaTaskSqlIsolated.test.js` (4/4).
- [x] G05.04 â€” GIVEN sessions within a selected date range, WHEN the report groups effort, THEN use when work occurred, independent of task creation, deadline or completion dates. Core coverage selects the sessionâ€™s IST date even though the task was created and due earlier and completed later; cross-midnight boundaries clip to the requested day. `backend/test/glaTaskCore.test.js` (59/59).
- [x] G05.05 â€” GIVEN an authorised workload view, WHEN an employee, category, giver, status or date range filter changes, THEN update summary cards and task rows together. API coverage forwards all filter fields and verifies filtered rows and summary; employee/category/giver/status filtering is covered, with date range fields passed to the workload service. `backend/test/glaTaskApi.test.js` (7/7).
- [x] G05.06 â€” GIVEN filtered workload, WHEN the viewer clears all filters, THEN restore the complete authorised rows and totals. API coverage applies filters, then requests the unfiltered view and verifies all authorized rows and totals return. `backend/test/glaTaskApi.test.js` (7/7).
- [x] G05.07 â€” GIVEN a viewer, WHEN efficiency is requested, THEN show it only to members/managers in the worker's assigned team, the worker for their own tasks, original giver, and GlaTask Admin; keep timer/session details separately restricted. Core tests verify team Manager, worker, giver and Admin efficiency access, with timer/session data limited to giver/Admin. `backend/test/glaTaskCore.test.js` (59/59).
- [x] G05.08 â€” GIVEN the 1-7 December 2026 IST example, WHEN recorded effort is totalled, THEN include completed and cancelled task sessions, count only session overlap in the selected date range, and exclude cancelled tasks from efficiency and pending workload. Core test verifies E1 170 minutes, E2 30, combined 200; includes completed/cancelled sessions, clips a running session at the IST range end, and keeps cancelled efficiency/pending state excluded. `backend/test/glaTaskCore.test.js` (59/59).
- [x] G05.09 â€” GIVEN the Team Workload first opens, WHEN the viewer has no saved filters, THEN default to This week (Monday-Sunday IST) and keep overdue/unfinished tasks visible while completed/cancelled rows follow session overlap. Static UI and service checks verify the This week default, overdue open task carry-forward, and exclusion of an old completed task with no in-range effort. `backend/test/glaTaskCore.test.js` (59/59).



## H Â· Notifications and reliability

Search for `notifications`, `notificationHistory`, `tab-cues`, `gla_task_emit_due_reminders`, and section refresh calls.

### H01 Â· Bell recipients (Keep)

- [x] H01.01 â€” GIVEN a person who holds more than one recipient role, WHEN a single event generates alerts, THEN send only one notification to that person. PGlite confirms a giver/reviewer role overlap creates one submission notification with both role labels; an approving giver does not receive a self-notice. `backend/test/glaTaskSqlIsolated.test.js` (4/4).
- [x] H01.02 â€” GIVEN a new assignment, WHEN the assignment alert is sent, THEN notify the worker. PGlite verifies the assignment recipient is the worker and excludes the giver. `backend/test/glaTaskSqlIsolated.test.js` (4/4).
- [x] H01.03 â€” GIVEN a task submission, WHEN the worker submits it, THEN notify both the designated reviewer and original giver, deduplicated by recipient. The SQL sends separate recipient rows when distinct and one combined row when giver and reviewer overlap; PGlite verifies the overlapping case and delegation coverage verifies role-specific routing. `backend/sql/gla_task_write_rpc.sql`; `backend/test/glaTaskSqlIsolated.test.js` (4/4).
- [x] H01.04 â€” GIVEN a request for changes, WHEN the rework alert is sent, THEN notify the worker and original giver, deduplicated by recipient. PGlite workflow coverage verifies rework messages and the RPC excludes the acting reviewer/giver. `backend/test/glaTaskSqlIsolated.test.js` (4/4).
- [x] H01.05 â€” GIVEN an approval, WHEN the approval alert is sent, THEN notify the worker and original giver, deduplicated by recipient. PGlite confirms the worker receives the approval and the approving giver receives no self-notification; a non-acting giver remains a distinct recipient in the RPC. `backend/test/glaTaskSqlIsolated.test.js` (4/4).



### H02 Â· Alerts after a change (Written answer)

- [x] H02.01 â€” GIVEN a task reassigned to another employee, WHEN the notification is delivered, THEN notify the new employee as in H06. PGlite verifies the replacement assignee receives the new assignment notice and a deactivated former worker receives a final unassign notice. `backend/test/glaTaskSqlIsolated.test.js` (4/4).
- [x] H02.02 â€” GIVEN a pending review delegated by an Admin, WHEN recipients are checked, THEN compare the employeeâ€™s notice with E04â€™s four role-specific messages. Isolated SQL verifies the new reviewer, worker, giver and former reviewer messages, excludes duplicate recipients, and denies former-reviewer decisions. `backend/test/glaTaskSqlIsolated.test.js` (4/4).



### H03 Â· Same-day work and deadlines (Written answer)

- [x] H03.01 â€” GIVEN several tasks on the same day, WHEN the employee chooses a task, THEN allow any task regardless of the displayed time order. My Tasks sorts same-date tasks by estimate, without blocking a task based on its clock time; core ordering coverage verifies overdue/date/estimate ordering and the UI exposes every task action. `backend/test/glaTaskCore.test.js` (59/59).
- [x] H03.02 â€” GIVEN a Sunday, WHEN work is displayed, THEN show no work on Sunday. jsdom freezes IST Sunday and verifies Employee, Manager and Admin see no task rows or running cue in all five work sections, with no list fetches. `backend/test/glaTaskFrontend.test.js` (12/12); `backend/test/glaTaskCore.test.js`.
- [x] H03.03 â€” GIVEN a changed deadline, WHEN the manager updates the work allocation, THEN allot extra time to the employee. The giver/Admin planning action edits the deadline and estimate together, records before/after values and reason, and notifies non-acting participants; jsdom and PGlite verify saved planning and audit history. `backend/test/glaTaskFrontend.test.js`; `backend/test/glaTaskSqlIsolated.test.js` (4/4).



### H04 - Reminder lifecycle (Written answer)

- [x] H04.01 â€” GIVEN a task is submitted, completed or cancelled, WHEN its workflow state changes, THEN stop applicable worker reminders; retain bell records under the five-day panel/history rules. Reminder query excludes Waiting Approval, Completed and Cancelled; PGlite verifies cancellation stops future due/overdue notices, and API filtering retains already stored notices only within the rolling five-day window. `backend/sql/gla_task_write_rpc.sql`; `backend/test/glaTaskSqlIsolated.test.js` (4/4); `backend/test/glaTaskCore.test.js`.
- [x] H04.02 â€” GIVEN a submission awaiting review, WHEN 24 hours pass, THEN notify the designated reviewer and repeat every 24 hours, skipping Sundays; stop on decision or rework. PGlite ages submissions to 25/49 hours, verifies one notice per elapsed period and deduplication on repeated sweeps; the SQL sweep skips Sunday and selects only pending submissions. `backend/test/glaTaskSqlIsolated.test.js` (4/4); `backend/sql/gla_task_write_rpc.sql`.
- [x] H04.03 â€” GIVEN a task enters Needs Changes, WHEN the worker resubmits, THEN stop reviewer reminders during rework and restart the 24-hour cycle for the current reviewer; deadline updates are controlled by giver/Admin. PGlite verifies reminders stop in rework, restart on a new submission, and the review-start timestamp follows reviewer delegation; SQL restricts revised deadlines to giver/Admin. `backend/test/glaTaskSqlIsolated.test.js` (4/4); `backend/sql/gla_task_write_rpc.sql`.



### H05 Â· Bell, unread count and history (Keep)

- [x] H05.01 â€” GIVEN Saturday in IST, WHEN the user opens the bell, THEN show today and the previous four calendar dates, including Sunday if in range, newest first. Core verifies the inclusive five-date IST window and order; the query bounds are derived in IST. `backend/test/glaTaskCore.test.js` (59/59).
- [x] H05.02 â€” GIVEN more than 15 items within the visible period, WHEN the user opens the bell, THEN show at most 15 at a time with Load More for the remaining eligible notifications. jsdom verifies 15 initial rows, the second page, and 17 total after Load More. `backend/test/glaTaskFrontend.test.js` (12/12).
- [x] H05.03 â€” GIVEN unread notifications within the visible period, WHEN the user opens the bell, THEN highlight them and show the total unread badge without marking anything read. jsdom verifies the unread styles and total badge across both pages and confirms opening the panel makes no read request. `backend/test/glaTaskFrontend.test.js` (12/12).
- [x] H05.04 â€” GIVEN a visible notification, WHEN the user clicks it, THEN mark only it read and open the associated task subject to C04. The row click sends a single-ID recipient-scoped read RPC before loading current data and participant-authorized detail; read RPC and detail authorization are covered at service/SQL level. `frontend/glatask.html`; `backend/test/glaTaskCore.test.js` (59/59); `backend/test/glaTaskSqlIsolated.test.js` (4/4).
- [x] H05.05 â€” GIVEN unread items within the visible period, WHEN the user selects Mark All as Read, THEN mark all those items read and keep them in the panel. The UI reads all eligible pages, writes bounded ID batches, then updates loaded read state in place; jsdom verifies all 17 loaded items remain visible and the unread badge clears. `frontend/glatask.html`; `backend/test/glaTaskFrontend.test.js` (12/12).
- [x] H05.06 â€” GIVEN a read-state change, WHEN the user refreshes, signs in again or checks another device, THEN persist the change independently of task status, approval status and sidebar cues. Read state is stored per notification in `read_at`; PGlite confirms only the authenticated recipient can update it and that tab-seen state does not change `read_at`. `backend/test/glaTaskSqlIsolated.test.js` (4/4).
- [x] H05.07 â€” GIVEN items outside the visible period, WHEN the user opens the bell, THEN exclude them from the panel and unread count while retaining them in the database. Core verifies the strict five-date cutoff and still includes recent read/unread rows; SQL does not delete expired rows. `backend/test/glaTaskCore.test.js` (59/59).
- [x] H05.08 â€” GIVEN older stored notifications, WHEN the user opens Notification History, THEN provide date filters and pagination. API validates IST dates and page bounds; core coverage verifies inclusive date filtering, recipient scope, ordering and page count. `backend/test/glaTaskCore.test.js` (59/59); `backend/server.js` notification-history route.
- [x] H05.09 â€” GIVEN another userâ€™s notifications, WHEN the current user attempts to view or change them, THEN deny access. Reads filter by the authenticated recipient and the read RPC updates only rows whose recipient matches the authenticated actor. `backend/test/glaTaskCore.test.js` (59/59); `backend/test/glaTaskSqlIsolated.test.js` (4/4).
- [x] H05.10 â€” GIVEN no visible notifications, WHEN the panel opens, THEN display â€œNo notifications in the last five days.â€ The initial and empty-result panel state display the required message. `frontend/glatask.html`; `backend/test/glaTaskFrontend.test.js` (12/12).


### H06 Â· Sidebar cues (Keep)

- [x] H06.01 â€” GIVEN a new assignment, WHEN the worker receives it outside My Tasks, THEN highlight My Tasks. Core projects unseen assignment/assigned-reassignment rows into the My Tasks cue only while the current worker still owns open work. `backend/test/glaTaskCore.test.js` (59/59).
- [x] H06.02 â€” GIVEN a pending submission, WHEN the reviewer receives it outside To Approve, THEN highlight To Approve. Cue projection requires the current reviewer and a task still waiting for review; delegation updates that identity. `backend/test/glaTaskCore.test.js` (59/59).
- [x] H06.03 â€” GIVEN two active sidebar cues, WHEN the user opens one relevant section, THEN clear only that sectionâ€™s cue and preserve bell read state. Section entry calls the section-specific tab-seen RPC; PGlite verifies tab state changes while notification `read_at` remains null. `frontend/glatask.html`; `backend/test/glaTaskSqlIsolated.test.js` (4/4).
- [x] H06.04 â€” GIVEN a sidebar cue for an updated section, WHEN the user views that section after refreshing/reopening it, THEN clear only that cue; do not mark bell notifications read automatically. The default My Tasks view marks its cue seen on workday page load after cue hydration; reopening To Approve marks only its event type. Sunday keeps cues while lists are hidden. Core and PGlite verify handled-event filtering and that tab-seen updates do not change bell read state. `frontend/glatask.html`; `backend/test/glaTaskFrontend.test.js` (12/12); `backend/test/glaTaskCore.test.js` (59/59); `backend/test/glaTaskSqlIsolated.test.js` (4/4).
- [x] H06.05 â€” GIVEN a reassignment, WHEN the notification is sent, THEN target the employee receiving the task. PGlite verifies the current assignee receives the assignment notice and former worker receives a final notice only when that worker's account is inactive. `backend/test/glaTaskSqlIsolated.test.js` (4/4).


### H07 Â· Reconnect and refresh (Written answer)

- [x] H07.01 - GIVEN a disconnected device, WHEN it reconnects, THEN do not automatically refresh; other users' changes appear only after manual refresh or reopening the section. Static UI assertions verify no online handler or realtime WebSocket/Socket.IO subscription; the browser-lifecycle test also verifies no automatic timer stop. `backend/test/glaTaskCore.test.js` (59/59); reconnect behavior remains a local-code result, not deployed-browser verification.
- [x] H07.02 â€” GIVEN a current user action or account switch, WHEN a save succeeds or another account signs in, THEN update the action immediately and clear prior-account data before loading the new account. Successful actions reload context and currently loaded sections; account data is fetched from the authenticated server on page load and is not persisted in browser storage. `frontend/glatask.html`; `backend/test/glaTaskFrontend.test.js` (12/12).



### H08 Â· Retries, concurrent decisions and failed saves (Keep)

- [x] H08.01 â€” GIVEN a ready Save or Submit button, WHEN the user clicks it, THEN disable the button immediately and show a loading indicator until the request resolves. Assignment Save and proof Submit synchronously disable and relabel their buttons before awaiting upload/write work; jsdom verifies failure recovery and retained action data. `frontend/glatask.html`; `backend/test/glaTaskFrontend.test.js` (12/12).
- [x] H08.02 â€” GIVEN a new task or submission, WHEN the request is sent, THEN use a unique request ID for that operation. The client creates UUIDs for task creation and each opened submission; schema uniqueness and PGlite retries verify request-key persistence. `frontend/glatask.html`; `backend/sql/create_gla_tasks.sql`; `backend/test/glaTaskSqlIsolated.test.js` (4/4).
- [x] H08.03 â€” GIVEN a slow assignment save, WHEN the user double-clicks Save, THEN create one task, one assignment record and one notification per intended recipient. The button disables synchronously, creation uses a stable unique request ID, and PGlite verifies retry creates one task/event/notice set. `backend/test/glaTaskSqlIsolated.test.js` (4/4).
- [x] H08.04 â€” GIVEN an uncertain network result, WHEN the client prepares to retry, THEN check whether the operation was saved before attempting another save. Repeated creation/submission sends the same request ID; the RPC first checks for that saved request and returns its original row without repeating writes. `backend/sql/gla_task_write_rpc.sql`; `backend/test/glaTaskSqlIsolated.test.js` (4/4).
- [x] H08.05 â€” GIVEN a request that already succeeded, WHEN the same operation is retried, THEN reuse its original request ID and return the previously saved result without repeating the operation. PGlite confirms repeated creation returns the same task ID and submission retry returns the original proof with one row. `backend/test/glaTaskSqlIsolated.test.js` (4/4).
- [x] H08.06 â€” GIVEN a previously saved submission, WHEN the user repeats the request, THEN create no extra attempts, execution links, sessions or notifications. Submission RPC checks `(task_id,request_id)` before state transitions; PGlite verifies one submission and one notification set after retry. `backend/sql/gla_task_write_rpc.sql`; `backend/test/glaTaskSqlIsolated.test.js` (4/4).
- [x] H08.07 â€” GIVEN two authorised reviewers acting on the same version, WHEN the second decision reaches the server, THEN keep the first saved decision and send no extra notifications. The task row is locked and version checked; PGlite confirms a repeated stale decision cannot overwrite review fields or add another approval notice. `backend/sql/gla_task_write_rpc.sql`; `backend/test/glaTaskSqlIsolated.test.js` (4/4).
- [x] H08.08 â€” GIVEN a stale review decision, WHEN the second reviewer sees the conflict, THEN show â€œThis submission has already been reviewed or updated by another user. The latest task details have been loaded.â€ and reload status, submission, decision and feedback. The UI maps stale 409/version conflicts to the exact message, reloads current lists and reopens the selected detail; the SQL rejects mismatched versions. `frontend/glatask.html:performAction`; `backend/sql/gla_task_write_rpc.sql`.
- [x] H08.09 â€” GIVEN a task creation, WHEN the RPC saves it, THEN commit the task, activity history and notification as one database transaction. The write function performs these writes in one transaction; isolated PostgreSQL verifies successful creation and related records together. `backend/sql/gla_task_write_rpc.sql`; `backend/test/glaTaskSqlIsolated.test.js` (4/4).
- [x] H08.10 â€” GIVEN a failure after the task and creation event are written but before notification persistence, WHEN the RPC fails, THEN roll back all three writes and allow a retry with the same request ID to create one complete task. PGlite injects a notification-write failure, verifies task/event rollback, then retries the same ID successfully. `backend/test/glaTaskSqlIsolated.test.js` (4/4).
- [x] H08.11 â€” GIVEN a confirmed failed save, WHEN the UI reports the failure, THEN show â€œUnable to save your changes. Please try again. Your entered information has been preserved.â€ and retain names, deadlines, estimates, links, feedback and reasons for retry. Assignment/submission controls retain entered values; failed prompt-based actions cache their payload and offer an in-place retry without prompting again. jsdom verifies the exact error, original feedback, and identical retry payload. `frontend/glatask.html`; `backend/test/glaTaskFrontend.test.js` (12/12).
- [x] H08.12 - GIVEN a submission save fails while work is running, WHEN the worker retries, THEN keep the task In Progress, timer running, proof dialog open and entered proof/request ID intact. The write transaction leaves state unchanged on failure; jsdom verifies proof retention and retry reuses the same request ID. `frontend/glatask.html`; `backend/test/glaTaskFrontend.test.js`; `backend/test/glaTaskSqlIsolated.test.js` (4/4).
- [x] H08.13 â€” GIVEN a failed submission, WHEN the task reloads, THEN do not enter Waiting for Approval or send a submission notice. Workflow writes/status/history/notices share the same RPC transaction; a rejected operation leaves state unchanged, while successful retries produce a single saved submission. `backend/sql/gla_task_write_rpc.sql`; `backend/test/glaTaskSqlIsolated.test.js` (4/4).
- [x] H08.14 â€” GIVEN a failed approval, WHEN the task reloads, THEN do not mark Completed or send an approval notice. Approval status, decision, event and notification are written by the same transaction; stale or repeated approval cannot replace the saved decision or add a notice. `backend/sql/gla_task_write_rpc.sql`; `backend/test/glaTaskSqlIsolated.test.js` (4/4).

## J Â· Your acceptance examples

Use the relevant sections above for these end-to-end checks.

### J01 Â· Two daily workflows (Written answer)

#### Operations Â· Prepare todayâ€™s dispatch summary

- [x] J01.01 â€” GIVEN M as reviewer with Operations access and an active link to E, WHEN M assigns â€œPrepare todayâ€™s dispatch summaryâ€ at 10:00 AM for 60 minutes, due at 4:00 PM, THEN show it in Eâ€™s My Tasks, Mâ€™s Team Tasks and both workload views, and notify E. PGlite verifies assignment eligibility/recipient notice; Core/API coverage verifies role-scoped My Tasks, Team Tasks and workload visibility. `backend/test/glaTaskSqlIsolated.test.js` (4/4); `backend/test/glaTaskCore.test.js` (59/59); `backend/test/glaTaskApi.test.js` (7/7).
- [x] J01.02 â€” GIVEN the Operations task, WHEN E starts at 10:10 AM, THEN show In Progress to E and in Mâ€™s Team Workload. The J01 integration runs the start transition; core/API tests cover status and workload projection. Same-day clock values are simulated with equivalent session intervals. `backend/test/glaTaskSqlIsolated.test.js` (4/4); `backend/test/glaTaskCore.test.js` (59/59).
- [x] J01.03 - GIVEN work running since 10:10 AM, WHEN E continues working until submission at 11:35 AM, THEN the session remains open throughout and records one continuous session when submission succeeds. Manual Pause and Resume are unavailable. `backend/test/glaTaskSqlIsolated.test.js` (4/4); focused frontend/API tests.
- [x] J01.04 - GIVEN the Operations task is still running, WHEN E reloads the portal at 11:00 AM, THEN show In Progress and the same running session without resetting it. Core/jsdom verify persisted running state; PGlite verifies sessions remain open until submission.
- [x] J01.05 - GIVEN the running Operations task, WHEN E submits the execution link at 11:35 AM, THEN stop timing in the submission transaction, show Waiting for Approval to E, add the task to the To Approve queue and notify M. PGlite verifies the saved submission and closed session; frontend/core cover status and reviewer visibility.
- [x] J01.06 â€” GIVEN the pending Operations task, WHEN M approves at 11:50 AM, THEN show Completed to both and notify E. J01 integration verifies designated review, completed status, worker notification and removal from pending approval; role/detail tests verify participant reads. `backend/test/glaTaskSqlIsolated.test.js` (4/4); `backend/test/glaTaskCore.test.js` (59/59).
- [x] J01.07 - GIVEN the completed Operations task, WHEN the final numbers are checked, THEN the continuous 10:10-11:35 session records 85 minutes against the unchanged 60-minute estimate; punctuality and efficiency use their existing formulas. PGlite verifies session closure on submission; workload/core coverage verifies recorded effort and efficiency calculation.
- [x] J01.08 â€” GIVEN the Operations notification history, WHEN the events are checked, THEN E has assignment and approval alerts, M has the submission alert and no overdue alert was sent. J01 integration asserts those distinct recipients and no due/overdue notices; reminder rules are separately covered for waiting/closed tasks. `backend/test/glaTaskSqlIsolated.test.js` (4/4).

#### Socials Â· Create three Instagram sale creatives

- [x] J01.09 â€” GIVEN M as reviewer with Socials access and an active link to E, WHEN M assigns â€œCreate three Instagram sale creativesâ€ at 10:00 AM for 120 minutes, due at 5:00 PM, THEN show it in Eâ€™s My Tasks, Mâ€™s Team Tasks and both workload views, and notify E. The title respects the confirmed 50-character limit; PGlite verifies assignment and recipient notice, while service/API coverage verifies role-scoped list views. `backend/test/glaTaskSqlIsolated.test.js` (4/4); Core (59/59); API (7/7).
- [x] J01.10 â€” GIVEN the Socials task, WHEN E starts at 10:30 AM, THEN start timing and display In Progress. J01 integration starts worker time and verifies In Progress; front-end/core coverage renders live timing. `backend/test/glaTaskSqlIsolated.test.js` (4/4); `backend/test/glaTaskFrontend.test.js` (12/12).
- [x] J01.11 - GIVEN the running Socials task, WHEN E works continuously from 10:30 AM and submits at 1:00 PM, THEN record one 150-minute session and move to Waiting for Approval. PGlite verifies submission closes the active session and workload sums recorded sessions.
- [x] J01.12 - GIVEN the Socials task is returned for changes, WHEN E starts it again, THEN create a new session while preserving the earlier submitted session and the original estimate. PGlite verifies returned work can start another session.
- [x] J01.13 - GIVEN the returned Socials task is running, WHEN E submits revised proof, THEN close that session with the submission and retain the first submission and its recorded effort. PGlite verifies multiple proof attempts and accumulated session effort.
- [x] J01.14 â€” GIVEN the first Socials submission, WHEN M requests changes at 1:15 PM, THEN show Needs Changes and notify E with â€œChange the background colour and increase the discount text size.â€ J01 integration verifies exact feedback, Needs Changes and one worker rework notice. `backend/test/glaTaskSqlIsolated.test.js` (4/4).
- [x] J01.15 - GIVEN the returned Socials task, WHEN E starts work at 2:00 PM, THEN begin a new session on the same task and retain the earlier session and unchanged 120-minute estimate. PGlite verifies rework starts a new session and preserves the original estimate.
- [x] J01.16 â€” GIVEN the corrected Socials task, WHEN E submits an updated link at 2:30 PM, THEN stop the timer, retain both submissions and the original feedback, and notify M again. PGlite verifies two versioned submissions, prior changes-requested feedback, final on-time submission and reviewer notification. `backend/test/glaTaskSqlIsolated.test.js` (4/4).
- [x] J01.17 â€” GIVEN the second submission, WHEN M approves at 2:45 PM, THEN notify E, move the task to My Tasks â†’ Completed, remove it from Mâ€™s To Approve and keep its history in Team Tasks and Team Workload. J01 integration confirms final approval/worker notice and retained two-attempt history; core list/authorization tests verify completed task visibility and approval removal. `backend/test/glaTaskSqlIsolated.test.js` (4/4); `backend/test/glaTaskCore.test.js` (59/59).
- [x] J01.18 â€” GIVEN the completed Socials task, WHEN M views the final workload figures, THEN show 120 initial + 30 rework = 150 minutes, 30 extra minutes, 80% efficiency, two submissions, one rework and an on-time 2:30 PM submission against the 5:00 PM deadline. PGlite verifies 150 minutes, 80%, two submissions, one rework and all attempts on time; G04 service coverage verifies displayed effort/efficiency math. `backend/test/glaTaskSqlIsolated.test.js` (4/4); `backend/test/glaTaskCore.test.js` (59/59).
- [x] J01.19 â€” GIVEN the Socials task was submitted and approved before its deadline, WHEN notifications are checked, THEN send no overdue reminder; reviewer delay never makes an on-time submission overdue. J01 integration sees no due/overdue notice for either completed task; H04 reminder tests verify review waits do not trigger worker overdue alerts and punctuality uses submission time. `backend/test/glaTaskSqlIsolated.test.js` (4/4); `backend/test/glaTaskCore.test.js` (59/59).


### J02 Â· Reject a Socials assignment without a Socials link (Written answer)

- [x] J02.01 â€” GIVEN M and E with Operations and Socials access but linked only in Operations, WHEN M selects Socials, THEN exclude E from the recipient dropdown. Context builds Manager recipients from active manager/employee/category links and filters by the selected category; core coverage verifies no category/link widening. `backend/test/glaTaskCore.test.js` (59/59).
- [x] J02.02 â€” GIVEN the same pair without a Socials link, WHEN M directly submits â€œPrepare Instagram campaign creativesâ€ for 90 minutes due at 5:00 PM, THEN reject it with â€œYou are not authorised to assign tasks to this employee under the selected category.â€ The write RPC now returns this exact message for a missing/inactive category link; PGlite verifies wrong-category and inactive-link rejection. `backend/sql/gla_task_write_rpc.sql`; `backend/test/glaTaskSqlIsolated.test.js` (4/4).
- [x] J02.03 â€” GIVEN the rejected Socials request, WHEN the saved state is inspected, THEN leave all tasks, workloads, estimates, notifications and managerâ€“employee links unchanged. SQL validates authorization before inserting a task/event/notification; synthetic tests verify no task is created on denied assignment and inactive membership is unchanged after reactivation. `backend/test/glaTaskSqlIsolated.test.js` (4/4).
- [x] J02.04 â€” GIVEN the rejected request, WHEN M inspects the response and task views, THEN keep unrelated private links, proofs, submissions, recorded time, efficiency, feedback and comments hidden. Nonparticipant task detail and team summaries remain server-denied/whitelisted; rejected writes return authorization error before exposing task data. `backend/test/glaTaskCore.test.js` (59/59); `backend/test/glaTaskSqlIsolated.test.js` (4/4).
- [x] J02.05 â€” GIVEN the unchanged Operations-only relationship, WHEN M returns to assignment, THEN keep Operations available and Socials unavailable until the appropriate link is established. Context and SQL both derive assignment eligibility from current active category memberships; the isolated test toggles the link and verifies inactive membership blocks assignment. `backend/test/glaTaskCore.test.js` (59/59); `backend/test/glaTaskSqlIsolated.test.js` (4/4).

### J03 Â· Fifteen exception cases (Written answer)

- [x] J03.01 - GIVEN E running Task A, WHEN E tries to start Task B, THEN block B, keep A running, and tell E to submit the currently running task first. Different workers may run concurrently. PGlite verifies the rejected second start leaves A as the only open session.
- [x] J03.02 â€” GIVEN Eâ€™s own manager-assigned submission, WHEN E attempts approval, THEN hide the action or show â€œYou cannot approve your own submission.â€ Keep Waiting for Approval and the designated reviewerâ€™s authority. SQL rejects the assignee as reviewer and leaves the task waiting; the designated manager can decide. `backend/test/glaTaskSqlIsolated.test.js` (4/4).
- [x] J03.03 â€” GIVEN a manager-assigned task, WHEN the worker tries to extend its deadline or increase its estimate, THEN preserve both values, hide formal-request options, and allow comments for communication. jsdom hides planning controls for Employees; SQL rejects their direct planning write and preserves task state. `backend/test/glaTaskFrontend.test.js` (12/12); `backend/test/glaTaskSqlIsolated.test.js` (4/4).
- [x] J03.04 â€” GIVEN a manager/team member viewing another worker's task, WHEN they are outside the worker's assigned team and are not original giver or GlaTask Admin, THEN show no team summary or private details. Service queries and detail authorization deny out-of-team data while retaining giver/Admin access. `backend/test/glaTaskCore.test.js` (59/59).
- [x] J03.05 â€” GIVEN a submission, WHEN proof is nonblank and within the text/link/upload rules, THEN accept it; reject blank proof and URLs outside HTTP/HTTPS, with credentials, or over 2,048 characters. Route, service and PGlite coverage accept the boundaries and reject blank, credential-bearing, unsupported-scheme, over-limit, excess-link and invalid-file inputs. `backend/test/glaTaskApi.test.js` (7/7); `backend/test/glaTaskSqlIsolated.test.js` (4/4).
- [x] J03.06 â€” GIVEN a submission waiting for review, WHEN M requests changes without feedback, THEN show â€œPlease provide feedback before requesting changes.â€ Keep the submission pending and send no rework alert. Frontend requires nonblank feedback; PGlite rejects blank feedback before decision/status/notice writes. `backend/test/glaTaskSqlIsolated.test.js` (4/4).
- [x] J03.07 â€” GIVEN Eâ€™s recorded work, WHEN E attempts a manual reduction, THEN prevent the change and preserve timestamps, total time, efficiency and historical records. No Employee correction action is exposed; session correction RPC requires giver/Admin and an ended session on an open task. `backend/sql/gla_task_write_rpc.sql`; `backend/test/glaTaskSqlIsolated.test.js` (4/4).
- [x] J03.08 â€” GIVEN the exact same title already exists for the same worker, WHEN a new task save is attempted, THEN prompt for a different title; identify network retries separately and create no duplicate. PGlite rejects a new same-title request while an identical request ID returns the original task. `backend/test/glaTaskSqlIsolated.test.js` (4/4).
- [x] J03.09 â€” GIVEN a completed or cancelled task, WHEN any user including Admin tries an edit or reopen, THEN preserve its read-only history and show "Completed and cancelled tasks are read-only. Create a new task for further work." UI and SQL return the required message; PGlite confirms no state/history change after denied writes. `backend/test/glaTaskCore.test.js` (59/59); `backend/test/glaTaskSqlIsolated.test.js` (4/4).
- [x] J03.10 â€” GIVEN E1â€™s 60 minutes on an open task, WHEN M reassigns it to E2, THEN show â€œTask reassigned successfully. Previous work history has been preserved.â€ Keep E1â€™s time, submissions, comments and activity, and start E2 at zero. PGlite verifies ended effort attribution, preserved attempts/comments/events, stopped running session and a fresh Not Started assignment; service keeps the giver's record. `backend/test/glaTaskCore.test.js` (59/59); `backend/test/glaTaskSqlIsolated.test.js` (4/4).
- [x] J03.11 â€” GIVEN 120 minutes already worked against a 120-minute estimate, WHEN E receives a rework request, THEN show â€œChanges requested. Additional working time will be recorded against the existing task.â€ Preserve the estimate, sessions, submissions and feedback as work accumulates. Core/PGlite cover repeated submissions and session accumulation without changing the original estimate; UI retains rework notice. `backend/test/glaTaskCore.test.js` (59/59); `backend/test/glaTaskSqlIsolated.test.js` (4/4).
- [x] J03.12 â€” GIVEN E1 viewing E2's performance, WHEN E1 is outside E2's assigned team, THEN hide efficiency and timer/session details; allow efficiency to the worker's team, the worker for their own tasks, original giver, and GlaTask Admin. Role tests verify each permitted efficiency audience and deny out-of-team timer/session details. `backend/test/glaTaskCore.test.js` (59/59).
- [x] J03.13 â€” GIVEN a deactivated E, WHEN M tries to assign new work to E, THEN exclude E from the dropdown, create no task and retain existing history, performance records and completed submissions. Recipient and workload reads exclude inactive users; PGlite rejects new assignment but preserves prior task detail/history. `backend/test/glaTaskCore.test.js` (59/59); `backend/test/glaTaskSqlIsolated.test.js` (4/4).
- [x] J03.14 â€” GIVEN E submits at 3:30 PM against a 4:00 PM deadline and review waits until the next day, WHEN status is shown, THEN display "Submitted on time. Awaiting approval." and exclude reviewer delay from punctuality, work time and efficiency. Submission punctuality uses first submitted timestamp against the original deadline; review time adds no session and is excluded from the formula. `backend/test/glaTaskCore.test.js` (59/59); `backend/test/glaTaskSqlIsolated.test.js` (4/4).
- [x] J03.15 - GIVEN a running session before browser closure or connection loss, WHEN E returns, THEN show the session still running and preserve its start and prior sessions; do not stop/reset automatically. Submission, authorized reassignment and closure end sessions; browser lifecycle events do not. Core/jsdom and PGlite verify persisted running state and workflow session closure.


## Review report

- [x] REPORT.01 - Reconciled all 96 acceptance evidence rows against user-confirmed decisions, checked-in implementation and offline tests: all 96 PASS, with no OPEN, FAIL or UNVERIFIED acceptance rows. A04.03 passes for the prepared roster: the owner confirms no Video Editor account/link, and PGlite verifies the placeholder is absent from the seed fixture. Confirm no legacy Video Editor row during authorized live rollout. The non-acceptance START baseline remains UNVERIFIED because this workspace has no `.git`; live SQL/schema/RPC state, deployed service behavior, current live roster state and role-specific real-browser workflows remain rollout checks. All acceptance IDs are required before launch per QNA2 #13.
- [x] REPORT.02 - Verification: `node --test test/glaTaskCore.test.js test/glaTaskFrontend.test.js test/glaTaskApi.test.js test/glaTaskSqlIsolated.test.js` passes 82/82 with isolated PGlite enabled, including This week Clear filters, all five owner-confirmed roster links and the excluded Video Editor placeholder. Coverage is static, jsdom, synthetic HTTP and isolated PGlite; no deployed browser session or live Supabase query/write was run. Changed files and remaining rollout checks are recorded in `docs/WORKLOG.md`, the START row and `docs/GLATASK_ROLLOUT.md`. No SQL was applied, no deployment was made, and no push was performed.

## Original requirements

<details>
<summary>GlaTask-requirements.txt Â· Full original wording, decisions, examples and messages</summary>

```text
GLA TASK / Anwesh / 18-12-2026 / Glatask 1.5

Review Gla Task only. Follow project instructions. Record the source revision and local edits. Never overwrite unrelated work. Treat answers as business requirements only. Examples are synthetic. No live data, live SQL, deployments, push or external messages.

1. Read one section at a time. Keep = use the stated proposal plus explicit answers. Replace = use the written replacement only. Written answer = use only what was specified. Unsure, blank, vague, contradictory or unanswered subquestions = OPEN for those points. Never infer a rule from current code. Cite conflicting IDs and ask one concrete question. Future ideas are outside the fix scope.
2. Split each decided ID into numbered checks. For each, write GIVEN role, links, starting state and data / WHEN one action / THEN exact screen, saved state, timing, history and recipients as applicable. Include one forbidden or boundary case. Compare related IDs across sections, especially B02/D06, C04/G02, C06/E03, F04/G04 and H01/H06. Use J examples as end-to-end checks.
3. Locate the section's search terms in frontend/glatask.html, backend/server.js under /api/glatask, backend/services/glaTaskCore.js and backend/sql/gla_task_write_rpc.sql. Check that GlaTask has no Socket.IO, polling, or event-driven refresh; check backend/sql/gla_task_admin_config_rpc.sql for setup. Check schema in backend/sql/create_gla_tasks.sql and migrations/20261207_gla_task_workflow.sql. Read docs/GLATASK_ROLLOUT.md. Trace the button through the route and database rule and back to the reloaded view. Test denied actions directly at the server as well as in the UI. Missing evidence means UNVERIFIED. Local files do not prove deployed behavior.
4. Report one row per check with ID | expected | actual | file and line or test evidence | PASS, FAIL, OPEN or UNVERIFIED | correction. PASS requires observed matching results for the claimed scope. Separate static findings, offline tests, browser checks and live status. Never count skipped tests as passes.
5. If authorized to edit, for each confirmed FAIL reproduce with a focused failing test, make the smallest local fix at the enforcing layer, align the UI, rerun the test and a nearby regression case. Preserve history, actor checks, access controls and retry safety. Stop on ambiguous intent. Keep SQL as a reviewed local change with manual apply order and rollback notes.
6. From backend run node --test test/glaTaskCore.test.js for relevant offline checks. Use node --test test/glaTaskSqlIsolated.test.js only with the isolated GLATASK_PGLITE_PATH configured. Browser suites belong in the configured container or CI using synthetic accounts. Report commands, results, changed files, remaining risks and open IDs. Reconcile every ID before sign-off.

# People and access | context, admin/config, gla_task_admin_config_rpc.sql, docs/GLATASK_WORKBOOK_MAPPING.md

A01 Who may enter Gla Task? Only signed-in active staff with a Gla Task role. A global admin with the Employee task role gets Employee rights only. Test direct page and data access after deactivation.
Decision: Keep
Owner: People who are accessing the portal, Glatask will be visible by anyone with the correct authorized sign in, and when they sign in Glatask only show their side of the portal

Resolution from user (2026-12-18): GlaTask access is granted by an Admin; accounts without an Admin-granted GlaTask role must not receive Employee access by default.

A02 Who controls roles, categories and manager links? Only the Gla Task admin. Should changes be available in the app or through a separate setup process? Name the administrator and backup.
Decision: Written answer
Owner: Roles, categories and manager are all updated by the admin. When adding a new role, it will be updated by the admins in the users (Which is currently only to be seen by the Admins)

Changes should be in the app for the managers to choose who can work under whom and Single person can be assigned under multiple managers, so the managers basically chooses who works under them

A03 Which categories belong to each manager? Check Subhadeep â†’ Performance, Abhishek â†’ E-Commerce, Trishita â†’ Socials, Sweta â†’ Operations including Design. Technology uses explicit links only. List changes.
Decision: Keep
Owner: Yes, that's correct, and also everyone can be assigned personal tasks by Anshul Choukhany (The Boss)

A04 Can a worker have several managers? Yes. For each real link give manager / worker / category / active or inactive, or confirm the dated workbook mapping after reviewing it. Resolve Pragna, Utsav and Video Editor separately. Never guess an account.
Decision: Written answer
Owner: I resolved Pragna, she can be under both Abhisek and Subhadeep
i made Utsav's record, He can be under Trishita and Subhadeep

A05 What happens if a link ends mid-task? Block new assignments through it. Specify who can finish, review and see existing work, including when the worker or reviewer leaves.
Decision: Written answer
Owner: - Can the worker still open, work on, and submit existing tasks?
	Yes they Can
- Can the original task giver still edit, cancel, or reassign them?
	Yes they can
- Can the assigned reviewer still review submissions?
	Yes they can
- Can admins still see and manage all existing work?
	Yes they can
- If the worker leaves or is deactivated, who takes ownership of their unfinished tasks?
	Then the task can be cancelled or reassighned by the manager
- If the reviewer leaves or is deactivated, who reviews pending submissions?
	The reviewer can be transferred to managers before deactivation

A06 Which sections should each role see? Start with My Tasks, Assign Task, Team Tasks, Team Workload and To Approve for all three roles. List hidden sections, empty states and the landing section for each exception.
Decision: Keep
Owner: | My Tasks		Employee: Show own assigned tasks | Manager: Show own assigned tasks | Admin: Show own assigned tasks |
| Assign Task 	 	Employee: Allow self-assignment only | Manager: Show; allow self-assignment and assignment to eligible team members | Admin: Show; allow assignment across the company |
| Team Tasks 	  	Employee: Show tasks within their authorized team scope | Manager: Show tasks within their authorized team scope | Admin: Show all tasks |
| Team Workload 	Employee: Show tasks within their authorized team scope | Manager: Show workload for their authorized team scope | Admin: Show company-wide workload |
| To Approve 		Employee:Show only if a pending task is explicitly assigned to them for review; otherwise hide | Manager: Show, including an empty state when thereâ€™s nothing to review | Admin: Show all pending submissions |

# Giving work | context, POST tasks, populateForm, filterRecipients, create

B01 Employee E creates a task. Allow E to choose only E, in an eligible category. Reject a coworker even if the request is sent directly. Which categories apply if E has no manager?
Decision: Keep
Owner: Everyone Must Have Managers other than the Admins, tech Guys and Managers

Anshul will be the handler if someone has no manager

B02 E submits a self-created task with valid proof. Complete immediately with no reviewer, no approval queue and no approver field. If review is needed, specify who chooses between two linked managers.
Decision: Keep
Owner: If E completes the task which E self-assigned, and also E has 2 managers, while assigning the task E have to select under which manager they are doing the work, For Example: Work can be operations or design but not both at the same time, so the category E selects with, that categories manager will get the notification and will be able to see the work details that E self assighned

B03 Manager M assigns to E in Operations. Require an active Mâ€“E Operations link and M's category access. Reject the same pair in Socials without that link. M reviews.
Decision: Keep
Owner: Yes they need a active relationship, and Example: managers of social can't give work of operations to someone, managers pf social can only assign socials work to someone

The work category depends on manager, and managers can assign to the people in his team

B04 M assigns to M. Allow M's own categories and send review to Anshul. If that account is unavailable, block creation with a clear message. Name any fallback.
Decision: Keep
Owner: The users can only enter the portal, If the account is unavailable, they should not be able to enter the portal only

B05 Admin A assigns to an active worker outside the team. Allow any category. A reviews by default or selects an active manager other than the worker. Must that manager be linked?
Decision: Replace
Owner: Admins and Tech guys can assign any work to anyone
Can assign to managers (managers can be changed by the assigned manager only but they can only send the task and person to the other categories in which the assignee is already in), A can review by default or can assign a manager

B06 A assigns to A. Allow A to submit and then approve the work personally with an audit entry. Should submission instead finish automatically or require another reviewer?
Decision: Keep
Owner: Yes, can be finished automatically and no reviewer needed, but the finished task can be seen by one or all the managers under whom they are assigned

B07 What makes a valid assignment? Require category, one recipient, nonblank name, submission deadline and positive whole minutes. Give name and estimate limits, permitted units and whether past deadlines or duplicate titles are allowed.
Decision: Written answer
Owner: must Require category, one recipient, nonblank name, submission deadline and positive whole minutes.

- Whatâ€™s the maximum task-name length?
  Can be long

- Whatâ€™s the maximum estimate, and is it entered in minutes, hours, or either?
Entered in minutes, can be as big as 4-5 days but should be given in minutes

- Can a task be assigned with a deadline that has already passed?
NO

- Can the same person have multiple tasks with the same title?
Not same title

B08 Is the brief link optional? Allow a blank brief or an HTTP(S) link up to 2,048 characters. Reject embedded credentials and other schemes. Give any domain or file requirements.
Decision: Keep
Owner: Brief Can be optional as well as task link

B09 Search two people with the same name, select one, then change category. Show enough information to distinguish them, clear invalid choices and save the selected account only. What should appear after success or a failed save?
Decision: Replace
Owner: No two persons with the same name, so no need to worry about that

# Finding work and protecting details | my-tasks, team-tasks, tasks/:id, renderMyTasks, teamOverview, taskDetail

C01 My Tasks contains only work currently assigned to me. Active includes waiting for review and rework. Completed and Cancelled appear separately. Should tasks I gave others have their own view?
Decision: Keep
Owner: ### 1. My Tasks

Contains only tasks currently assigned to the logged-in user, including self-assigned tasks.

Tabs:

- Active
- Due Today
- Upcoming
- Waiting for Approval
- Needs Changes
- Completed
- Cancelled

Active includes Not Started, In Progress, Waiting for Approval and Needs Changes.

### 2. Assigned by Me

Contains all tasks the logged-in user has assigned to other employees.

Tabs:

- Active
- Due Today
- Upcoming
- Overdue
- Waiting for Approval
- Needs Changes
- Completed
- Cancelled

Display the following information:

- Assignment date and time
- Assigned to
- Category
- Task name
- Task link
- Submission deadline
- Estimated time
- Actual working time (where permitted)
- Current status
- Approver

Available actions, subject to permissions:

- View task details
- Edit task
- Reassign task
- Cancel task
- Review submission

### 3. Recommended sidebar structure

| Section | Employee | Manager | Admin |
|---|---|---|---|
| My Tasks | Visible | Visible | Visible |
| Assign Task | Visible | Visible | Visible |
| Assigned by Me | Hidden* | Visible | Visible |
| Team Tasks | Hidden | Visible | Visible |
| Team Workload | Visible for own team | Visible | Visible |
| To Approve | Conditional | Visible | Visible |

*Employees who can only self-assign do not need Assigned by Me.

### 4. Important rules

- Self-assigned tasks appear only in My Tasks among these two views.
- Reassigned tasks remain in the original giverâ€™s Assigned by Me section, showing the current assignee.
- Completed and cancelled tasks remain accessible through their respective tabs.
- Admins see only tasks they personally assigned in Assigned by Me. Company-wide tasks remain accessible through Team Tasks.
- My Tasks remains the default landing section for all roles.

The purpose of each section is clear:

- My Tasks â€” What do I need to do?
- Assign Task â€” What new work do I want to give?
- Assigned by Me â€” What work have I given to others?
- Team Tasks â€” What is everyone working on?
- Team Workload â€” How much work does everyone have?
- To Approve â€” What work requires my approval?

C02 At 4 pm IST, a task due today at noon stays in Due today. Tomorrow's is Upcoming. Yesterday's remains Active if open. Which filters should include overdue and waiting work? Specify default order.
Decision: Keep
Owner: Overdue to Waiting work should be in the My Tasks only, no filter needed for My tasks because those are necessary and they should be shown on top accordingly with the time

If a task is left to be submitted today it should be on top rather than the task which is due for tomorrow

C03 Can an unrelated employee see a task? Team Tasks shows everyone the title, category, giver, worker, created time, deadline, estimate, status and on-time result. List fields or rows to hide, including from managers outside the team.
Decision: Keep
Owner: Outside managers can't see if the Employees are not in their team
one employee can see the tasks details if and only if they are in the team and they can see the team member's task

C04 Only current worker, giver, reviewer and task admin can open details, brief, proof, feedback and history. Deny an unrelated viewer even with a copied task ID. Specify access for former workers and previous reviewers.
Decision: Keep
Owner: Yes and no other else can view so many details

C05 Which Team Tasks filters are required? Try category + status + giver + worker together. Show only matches, clear back to all permitted results and distinguish no matches from a loading error. Specify date range, sorting and large-list expectations.
Decision: Keep
Owner: Yes all the above

C06 A deadline is 5 pm IST. Submission at 5 is on time, 5:01 is late, approval tomorrow does not change that. For rework or edited deadlines specify first or latest submission and original or current deadline.
Decision: Keep
Owner: â€”

# Working and submitting | my-tasks, tasks/:id/actions, openSubmissionDialog, start, pause, resume, stop_for_submission, submit

D01 Only the current worker can start new work or resume paused or returned work. Starting creates one running session and moves to In progress. Block work while waiting, completed or cancelled.
Decision: Keep
Owner: â€”

D02 E starts task X, then starts Y in another tab. Block Y until X stops. A repeated Start on X must never double-count time. Can two different workers run separate tasks simultaneously?
Decision: Keep
Owner: A user can only work on one task at a time, starting time on task Y will pause the ongoing timer on task X

D03 Start at 10:00, pause at 10:20, resume at 10:35 and stop at 10:45. Record 30 minutes. Paused work stays In progress. What should happen after refresh, logout, overnight or loss of connection?
Decision: Resolved by user answers in Reconciled decisions above
Owner: Refresh will keep the clock running as it was
Logout will pause the timer
Overnight will also pause the timer
Loss of connection will not touch the timer

D04 Clicking Submit stops timing before the proof dialog opens. Cancelling the dialog or entering an invalid link leaves work paused with no submission. Should it resume automatically? Can paused work submit directly?
Decision: Keep
Owner: paused work can be submitted only after the submit button is clicked
and paused work should not resume automatically

D05 Require a recorded session by the current worker and a valid execution link under B08's URL rules, even for self-work. Reject blank proof. Are text, multiple links or uploads ever sufficient?
Decision: Keep
Owner: text, multiple links or uploads ever sufficient
anyone of them works for submission button to get activated

D06 Successful submission saves worker, time, proof and attempt number. Unless B02 applies, move to Waiting approval and lock further work. What exactly should the worker see on return?
Decision: Keep
Owner: Immediately after submission
Display a confirmation message:
> Task submitted successfully. Waiting for approval from Manager M.


When the worker returns to My Tasks
The task should appear under:
- Waiting for Approval


When the worker opens the task
The worker should see:
- Original task details and task link.
- Submitted execution link or proof.
- Submission date and time.
- Submission attempt number.
- Assigned approver.
- Previous submission history, if any.
- Previous reviewer feedback, if any.
- Current approval status.


Actions that should be locked
While waiting for approval, the worker cannot:
- Start or resume the timer.
- Submit the task again.
- Edit or replace submitted proof.
- Change the deadline or estimated time.
- Delete previous submissions.
- Mark the task as completed.
- The worker can still view submitted proof and add comments.

# Reviewing and correcting work | approvals, renderApprovals, approve, request_changes, delegate_approval, override_review

E01 Only the designated reviewer sees the pending item in To Approve. Show the latest proof, task, worker and history. Should a giver who delegated review still see it there?
Decision: Resolved by user answers in Reconciled decisions above
Owner: Yes, only the designated reviewer

E02 Reviewer approves once. Move to Completed, store reviewer and time, remove from queue. Reject a second decision or an unauthorized reviewer. Specify any mandatory approval note.
Decision: Keep
Owner: Approval note :  task Completed Successfully Your efficiency is:  XY%

E03 Reviewer requests changes. Require feedback, return to the same worker as Needs changes and display feedback. Resuming and submitting again creates attempt 2 with both proofs and old feedback retained. Specify any rework limit or deadline reset.
Decision: Keep
Owner: No rework limit and deadline reset only applicable if the managers do so along with timer

E04 Admin delegates pending review to an active manager other than the worker with a reason. Move queue access immediately. Should the new reviewer also own later attempts? Who gets notified?
Decision: Keep
Owner: 1. Admin delegates the pending review to another active manager who is not the worker. A reason is mandatory.
2. The task immediately disappears from the previous reviewerâ€™s To Approve section and appears in the new reviewerâ€™s To Approve section.
3. The new reviewer becomes the designated approver for the current submission and all future resubmissions, unless the Admin delegates it again.
4. The previous reviewer loses approval authority but retains any access permitted as the original task giver.
5. The worker sees the updated approverâ€™s name. The task remains Waiting for Approval.
6. Notifications should be sent to:
   - New reviewer â€” â€œA task has been delegated to you for approval.â€
   - Previous reviewer â€” â€œThis task has been reassigned to another reviewer.â€
   - Worker â€” â€œYour taskâ€™s approver has been changed to Manager M2.â€
   - Original task giver â€” â€œThe reviewer for your assigned task has been changed to Manager M2.â€
7. If one person holds multiple roles, they receive only one notification for the delegation.
8. The delegation must preserve all previous submissions, proof, feedback, deadlines, recorded working time and task history.
9. The activity history must record the previous reviewer, new reviewer, Admin who delegated, reason, date and time.
10. Delegation must not affect the workerâ€™s performance or efficiency calculations.

E05 Admin acts instead of the designated reviewer. Require a reason and record the actual actor. Can admin approve their own work when another reviewer was chosen?
Decision: Replace
Owner: No, they cannot, they can view but cannot act as reviewer

E06 Admin reverses a previous decision from Completed or Needs changes. Require reason and feedback for rework. Preserve previous decision history. Specify how completion date, reports and alerts change.
Decision: Replace
Owner: No one can reverse a previous decision from completed. Need changes can be only done by the manager, while the admin can view all the details

# Changes and exceptions | tasks/:id/actions, openDetail, update_planning, reassign, cancel, reopen, correct_session

F01 Who can edit title, brief, estimate and deadline at each stage? Start with giver or admin, admin only after closure. Require a reason for deadline or estimate changes, retain originals and show before/after. Only admin changes category.
Decision: Keep
Owner: manager can edit all
admin can also edit all but not those which are completed or need changes tasks

F02 Worker asks to change or cancel a task. Record the request without changing status. Who must answer it, where does it appear and what does accepting or declining do? Distinguish a comment from a formal request.
Decision: Written answer
Owner: Worker can't do so

F03 Who can comment, read comments or edit them after closure? Start with participants and admin, timestamped history and no silent edits. Specify whether comments trigger alerts.
Decision: Keep
Owner: Admin, Managers and also comment said by whom is recorded

F04 Giver or admin reassigns open work with a reason. Stop the old timer, keep prior effort, reset to Not started and move My Tasks to the new worker. Specify eligible replacements, reviewer and what happens to a pending submission.
Decision: Keep
Owner: yes, manager or admin can do so and no one else can do so

F05 Giver or admin cancels open work with a reason, including self-work. Stop timing, clear pending review and reminders, retain history. May someone else cancel directly?
Decision: Resolved by user answers in Reconciled decisions above
Owner: No, only admin and that manager can

F06 Admin reopens completed or cancelled work with a reason. Choose Not started or Needs changes and preserve prior closure history. Specify new deadline, worker, reviewer and how reports treat the old closure.
Decision: Keep
Owner: Admin can view, but cannot edit those completed or cancelled tasks
he cannot reassign the task when it's completed or cancelled work

F07 A timer was left running overnight. Who may correct it? Start with admin only, require a reason and record original and corrected times. Specify allowed end times, overlaps and whether closed sessions can be corrected.
Decision: Keep
Owner: manager and admin can correct the wrongly counted time, No reasons needed to correct time

F08 An imported task lacks category, estimate or required reviewer. Block ordinary work until admin repairs it. Which fields are mandatory to release it? Test valid self-work with no reviewer separately.
Decision: Keep
Owner: There should be no imported task and they have to make task everytime new task is assigned to a employee

# Team Workload and numbers | workload, renderWorkload, effort_by_worker, efficiency_percent

G01 Employee sees own workload. Manager sees self and linked workers, including tasks given by others. Admin sees all active workers. Should inactive people, people with zero tasks or other categories appear?
Decision: Keep
Owner: Should inactive people, people with zero tasks or other categories appear? NOO
 Employee sees own and team's workload
Manager sees self and linked workers, including tasks given by others.
Admin sees all active workers.

G02 Manager M and N both manage E. Only task giver M and admin see elapsed time, live timer, sessions, worker breakdown and efficiency on M's task. E sees running state for controls. What should N, E or a delegated reviewer see?
Decision: Keep
Owner: 1. Manager N â€” Can see the task name, category, task giver, assigned employee, deadline, estimated time and current status through authorised team views. Cannot see actual working time, live timer, session history, worker breakdown or efficiency.
2. Employee E â€” Can see their assigned task details, estimated time, deadline, submission history and reviewer feedback. Can see whether the timer is running or paused and use the appropriate controls, but cannot see elapsed time, session duration or efficiency.
3. Delegated reviewer â€” Can see task details, execution links, submission timestamps, previous attempts, feedback and information required to approve or request changes. Cannot see actual working time, live timer, session history, worker breakdown or efficiency.
4. If Manager N becomes the delegated reviewer â€” N gains review permissions only. Delegation does not grant access to performance or timer data.

G03 One new task of 30 min, one overdue running task of 60, one waiting task of 15 past its deadline, one completed and one cancelled. Expect 3 pending, 1 pending approval, 1 overdue and 105 estimated minutes. Which totals should change?
Decision: Keep
Owner: Correct

G04 Original estimate 60 min, revised to 90, actual work 45 + 30 min by two people including rework. Completed efficiency = 60 Ã· 75 Ã— 100 = 80%. Specify attribution, rounding, values above 100% and missing time. Hide before completion?
Decision: Keep
Owner: 1. Efficiency should be calculated using the formula (Original estimated time Ã· Total actual working time) Ã— 100.
2. Always use the original estimate of 60 minutes for efficiency calculations. The revised estimate of 90 minutes should only be used for workload planning.
3. Total actual working time should include all valid working sessions across all workers, including rework. Paused time and time spent waiting for approval should be excluded.
4. Employee E1 worked for 45 minutes, contributing 60% of the total working time. Employee E2 worked for 30 minutes, contributing 40%. Both contributions must remain recorded separately, even after reassignment.
5. The total actual working time is 75 minutes. Therefore, the final efficiency is (60 Ã· 75) Ã— 100 = 80%.
6. Efficiency belongs to the overall task. The entire efficiency should not be attributed to the final worker. Individual efficiency should only be calculated when individual estimates are available.
7. Efficiency should be calculated using actual seconds and displayed rounded to one decimal place.
8. Efficiency above 100% should be allowed without any maximum limit. For example, a task estimated at 60 minutes and completed in 40 minutes should display 150% efficiency.
9. If actual working time is missing or zero, display N/A and flag the task for Admin review. Do not display 0%, 100% or an infinite value.
10. Efficiency should remain hidden until the task is approved or officially completed. Cancelled tasks should never display efficiency.
11. Only the original task-giving manager and GlaTask Admin should be able to see efficiency, actual working time and worker-wise time breakdowns.
12. If a completed task is reopened, efficiency should become hidden again. All previous working sessions must be preserved, and efficiency should be recalculated upon final completion, including any additional working time.

G05 Should recorded effort include cancelled and completed work, current running time and earlier workers? Give a sample total and date range. Should filters change summary cards as well as rows?
Decision: Written answer
Owner: Should recorded effort include cancelled and completed work - NO
1. Recorded effort should include all actual working time spent on tasks, regardless of whether they are active, completed, cancelled, waiting for approval or under rework.
2. Cancelled tasks should retain the working time recorded before cancellation because that time was already spent by the employee.
3. Completed tasks should retain their entire recorded working time, including all rework sessions.
4. Currently running tasks should include live elapsed working time up to the present moment and update automatically every second.
5. If a task is reassigned, the working time of all previous workers must be preserved and attributed to the respective workers.
6. Paused time, idle time outside recorded sessions and time spent waiting for approval should be excluded.
7. Recorded effort should be calculated based on when the actual work was performed, regardless of the task creation date, deadline or completion date.
8. For example, the selected date range is 1 December 2026 to 7 December 2026, inclusive, in IST: Employee E1 spends 60 minutes on a completed task, 30 minutes on a cancelled task, 45 minutes on an active task and 15 minutes on a currently running task. Employee E2 spends 30 minutes finishing a task previously worked on by E1. E1 had already spent 20 minutes on that task within the selected date range. The total recorded effort for E1 is 170 minutes, and the total recorded effort for E2 is 30 minutes. The combined recorded effort is 200 minutes, equivalent to 3 hours and 20 minutes.
13. If a working session crosses the selected date range, the portion of working time falling within the selected date range  and the time needed to finish after the date expired should be counted.
14. All applicable filters, including employee, category, task giver, task status and date range, should update both the summary cards and the displayed task rows simultaneously.
15. If an individual employee is selected, recorded effort should include only that employeeâ€™s contribution, even if multiple employees worked on the same task.
16. Clearing all filters should restore the complete authorised workload and summary totals.
17. Recorded effort, live timers and individual working time breakdowns should remain visible only to the original task-giving manager and GlaTask Admin.

# Notifications and reliability | notifications, notificationHistory, tab-cues, gla_task_emit_due_reminders

H01 Who receives each bell alert? Assignment â†’ worker and giver. Submission â†’ reviewer and giver. Changes â†’ worker. Approval â†’ worker and giver. When roles overlap send one per person. Specify self-work exceptions.
Decision: Keep
Owner: Assignment â†’ worker
Submission â†’ Assigned by manager will see the submission
Approval â†’ worker

H02 For reassignment, delegation, cancellation, reopening, edits, overrides, requests and comments, list who should be alerted for each event or say none. Include former participants and what they may open.
Decision: Written answer
Owner: The Employee who got reassigned, delegated
can't reopen edit, cancelled, override and completed tasks

H03 A task is due Tuesday at 5 pm IST. Notify worker and giver on Tuesday, no Monday warning. When should overdue alerts start and repeat? Specify same-day overlap, weekend rules and what happens after a deadline change.
Decision: Written answer
Owner: Specify same-day overlap, weekend rules and what happens after a deadline change.

In same day many tasks can be there, and they should be shown in the order of highest time to lowest time but the time range shouldn't be a factor, Employee can perform any task

No work to be shown on Sunday

After the deadline change, managers need to allot extra time to the employees

H04 Stop reminders while waiting for approval, completed or cancelled. Should old notices disappear? Should the reviewer get a separate overdue reminder? Specify behavior after rework.
Decision: Resolved by user answers in Reconciled decisions above
Owner: Old notices should disappear after every 5 days
Should the reviewer get a separate overdue reminder? - YES

1. Task deadline and overdue reminders should stop immediately when the task enters Waiting for Approval, Completed or Cancelled status.
2. Previously generated notifications should remain visible in the notification panel for the existing five-day visibility period. They should not be deleted from the database.
3. Old overdue notifications should reflect the taskâ€™s current status when opened, preventing confusion about whether action is still required.
4. The worker should not receive overdue reminders or be penalised while waiting for the reviewerâ€™s decision.
5. The reviewer should receive a separate Pending Approval Reminder if the submission remains unreviewed for more than 24 hours.
6. Pending Approval Reminders should repeat once every 24 hours until the reviewer approves the task, requests changes or the task is cancelled.
7. If approval responsibility is delegated, reminders should stop for the previous reviewer and continue for the newly assigned reviewer.
8. If the reviewer requests changes, the task should move to Needs Changes, and the worker should immediately receive a rework notification containing the reviewerâ€™s feedback.
9. If the original deadline has not passed, existing deadline reminder rules should resume.
10. If the original deadline has already passed, the reviewer should provide a revised submission deadline while requesting changes. The worker should receive reminders based on the revised deadline.
11. The original deadline must remain stored for historical reporting and audit purposes.
12. Rework should not retrospectively make an originally on-time submission appear late.
13. Once the worker resubmits, worker deadline and overdue reminders should stop again, and the reviewerâ€™s 24-hour approval reminder cycle should restart.
14. Each reminder should be generated only once per applicable reminder period to prevent duplicate notifications.
15. All deadline and reminder calculations should follow Indian Standard Time (IST).

H05 On Friday show Monday through Friday IST in the bell, including unread items, newest first. Specify maximum count, what marks one or all read, and whether older items can be recovered.
Decision: Keep
Owner: 1. The notification bell should display notifications from the current day and the previous four calendar days, following Indian Standard Time (IST).
2. For example, on saturday, the notification panel should display notifications from Monday at 12:00 AM until the current time on Saturday .
3. Both read and unread notifications should appear, with the newest notifications displayed first.
4. The notification panel should display a maximum of 15 notifications at a time, with a Load More option if additional notifications exist within the five-day period.
5. The notification bell should display a badge showing the total number of unread notifications within the five-day period.
6. Unread notifications should be visually highlighted to distinguish them from read notifications.
7. Opening the notification bell alone should not mark any notification as read.
8. Clicking an individual notification should mark only that notification as read and open the associated task details.
9. A Mark All as Read button should mark all unread notifications within the five-day period as read .
10. Marking notifications as read should not delete them or remove them from the notification panel.
11. Notifications older than five calendar days should automatically disappear from the bell, regardless of whether they are read or unread.
12. Older notifications should remain stored in the database and be accessible through a separate Notification History section with date filters and pagination.
13. Older unread notifications should not contribute to the current notification bellâ€™s unread count.
14. Notification read status should remain saved across page refreshes, logout, login and different devices.
15. Each user should only be able to view and manage their own notifications.
16. Marking a notification as read should not affect task status, approval status or sidebar notification indicators.
17. If no notifications exist within the five-day period, display â€œNo notifications in the last five days.â€

H06 New assignment highlights My Tasks and pending submission highlights To Approve. Opening the relevant section clears only its cue, leaving bell read state separate. What if already viewing that section or the item is reassigned?
Decision: Keep
Owner: What if already viewing that section or the item is reassigned?
already viewing means the notification is already seen
when task is reassigned, it will show notification to the employee whom the task is reassigned

H07 Two signed-in devices, one offline. Specify what updates instantly, what refreshes on reconnect and acceptable delay. No duplicate alerts or another account's data after switching users.
Decision: Written answer
Owner: what refreshes on reconnect - Everything
acceptable delay - other than the My tasks, everything can take time to update

H08 Double-click Save or retry Submit after a timeout. Save just one task or attempt. Two reviewers act on an old version. Accept one decision, explain the conflict and reload. Specify recovery when a save fails halfway.
Decision: Keep
Owner: Clicking once on save1. When a user clicks Save or Submit, the button should immediately become disabled and display a loading indicator until the request is resolved.
2. Double-clicking Save must create only one task, with one assignment record and one notification per intended recipient.
3. Every task creation and submission request should have a unique request ID to prevent duplicate records.
4. If a network timeout occurs, retrying the same request must reuse the original request ID and return the previously saved result if the operation was already successful.
5. Duplicate submissions must not create additional attempts, execution links, working sessions or notifications.
6. If two authorised reviewers open the same submission and attempt to make different decisions, only the first successfully saved decision should be accepted.
7. The second reviewer should receive the message â€œThis submission has already been reviewed or updated by another user. The latest task details have been loaded.â€
8. The portal should automatically reload the latest task status, submission details, reviewer decision and feedback.
9. The second decision must not overwrite the first decision or generate additional notifications.
10. Task creation, submission, approval, status updates, activity history and related notification records should be saved within a single database transaction for each operation.
11. If any part of an operation fails halfway, the entire operation should be rolled back to its last successfully saved state.
12. If the database confirms that the save failed, display â€œUnable to save your changes. Please try again. Your entered information has been preserved.â€
13. If the save result is uncertain because of a network failure, verify whether the operation was successfully recorded in the database before attempting another save.
14. All entered information, including task names, deadlines, estimates, execution links, feedback and reasons, should remain available for retry.
15. If the timer was successfully stopped before a submission failed, it should remain stopped. Previously recorded working time must be preserved without duplication or loss.
16. A failed submission should not move the task to Waiting for Approval or generate a submission notification.
17. A failed approval should not mark the task as Completed or generate an approval notification.
18. Every retry should produce exactly one successful business operation, regardless of how many times the user attempts to save.
 should save

# Your acceptance examples | use the relevant sections above

J01 Write one real daily example using aliases. Include giver, worker, reviewer, category, estimate, due time, actions with times, expected screens, final numbers and alerts.
Decision: Written answer
Owner: First Example--------------------------------------------------------------

1. People: Manager M gives the task to Employee E. Manager M should also be the reviewer.
2. Assignment: M assigns E an Operations task called â€œPrepare todayâ€™s dispatch summary,â€ estimated at 60 minutes, due at 4:00 PM. The Mâ€“E Operations link is active, and M has access to the Operations category.
3. 10:00 AM â€” Task assigned: M submits the assignment. E sees it in My Tasks and Team Workload. M sees it in Team Tasks and Team Workload. E receives an assignment notification.
4. 10:10 AM â€” Work starts: E opens the task from My Tasks and starts the timer. The task shows as in progress. In progress can be seen by M in the team Workload.
5. 10:35 AM â€” Work pauses: E pauses the timer to handle another matter. The work session records 25 minutes. M can see status changed from In progress to Paused.
6. 11:00 AM â€” Work resumes: E resumes the task timer and continues working. M can see again the In progress in the status
7. 11:35 AM â€” Work is submitted: E submits the execution link before the 4:00 PM deadline. The timer stops. The task appears in Mâ€™s To Approve section, and M receives a submission notification. E sees the task as waiting for review.
8. 11:50 AM â€” Review is completed: M opens the To Approve and approves it. E and M see the task as completed; E receives an approval notification.
9. Final numbers: The task estimate was 60 minutes. E recorded 60 minutes: 25 minutes before the pause and 35 minutes after resuming. The estimate-to-actual difference is 0 minutes. The task was submitted before its deadline. 100% Efficiency
10. Alerts sent: E receives an assignment notification and an approval notification. M receives a submission notification. No overdue alert is sent



Second Example----------------------------------------------------------------

1. People â€” Manager M gives the task to Employee E. Manager M is also the reviewer.
2. Assignment â€” M assigns E a Socials task called â€œCreate three Instagram sale creatives,â€ estimated at 120 minutes, due at 5:00 PM. Both have an active Socials link, and M has access to the Socials category. The shorter title respects the confirmed 50-character limit.
3. 10:00 AM â€” Task assigned â€” E receives an assignment notification. The task appears in Eâ€™s My Tasks and team workload,  and Mâ€™s Team Tasks and Team Workload.
4. 10:30 AM â€” Work starts â€” E clicks Start. The timer begins, and the task status changes to In Progress.
5. 11:30 AM â€” Work pauses â€” E pauses the task to attend a meeting. The system records 60 minutes of work.
6. 12:00 PM â€” Work resumes â€” E resumes the task and continues designing.
7. 1:00 PM â€” First submission â€” E clicks Submit, the timer stops, and E provides the execution link. Total recorded working time is 120 minutes. The task status changes to Waiting for Approval.
8. 1:15 PM â€” Changes requested â€” M reviews the creatives through To Approve and requests changes with the feedback â€œChange the background colour and increase the discount text size.â€ E receives a rework notification. The task status changes to Needs Changes.
9. 2:00 PM â€” Rework starts â€” E resumes the task. The timer continues accumulating time against the same task. The original estimate remains 120 minutes but when redoing the work the timer counts from 120 and increases
10. 2:30 PM â€” Second submission â€” E completes the corrections and submits the updated execution link. The timer stops. Both submission versions and the previous feedback remain available in task history. M receives another submission notification.
11. 2:45 PM â€” Final approval â€” M reviews and approves the corrected creatives. The task status changes to Completed. E receives approval notifications.
12. Final numbers â€” M can see the following performance details in Team Workload.

| Metric | Result |

| Estimated time | 120 minutes |
| Initial working time | 120 minutes |
| Rework time | 30 minutes |
| Total actual working time | 150 minutes |
| Extra time taken | 30 minutes |
| Efficiency | 80% |
| Number of submissions | 2 |
| Number of reworks | 1 |
| Submission deadline | 5:00 PM |
| Final submission | 2:30 PM |
| Final approval | 2:45 PM |
| Deadline met | Yes |
| Final status | Completed |



13. Alerts sent â€” The expected notification history includes the following.

| Notification | Employee E | Manager M |

| Task assigned | Yes | Yes |
| First submission | No | Yes |
| Changes requested | Yes | No |
| Second submission | No | Yes |
| Task approved | Yes | No |
| Due today reminder | Yes* | No |
| Overdue reminder | Yes | No |

Due today reminders depend on the scheduled reminder check while the task is eligible.

14. Final screen state â€” The task moves to Eâ€™s My Tasks â†’ Completed, disappears from Mâ€™s To Approve, and remains available in Team Tasks and Team Workload with its recorded history.

J02 Give one situation that must never happen. Include who tries what, the message they should see and which data must stay unchanged or private.
Decision: Written answer
Owner: 1. People â€” Manager M belongs to Operations and Employee E belongs to both Operations and Socials.
2. Existing permissions â€” M has access to both categories but has an active managerâ€“employee link with E only in Operations.
3. Attempt â€” M tries to assign E a Socials task called â€œPrepare Instagram campaign creatives,â€ estimated at 90 minutes and due at 5:00 PM.
4. Expected behaviour â€” E should not appear in Mâ€™s recipient dropdown when Socials is selected.
5. Backend restriction â€” If M still attempts to submit the assignment through a direct API request, the backend must reject it and the frontend will not show up if the person doesn't have a link.
6. Error message â€” â€œYou are not authorised to assign tasks to this employee under the selected category.â€ But in the first hand this should not even happen.
7. Data that must remain unchanged
   - No new task is created.
   - No existing task is modified.
   - No workload or estimated time is added.
   - No notification is generated.
   - No managerâ€“employee relationship is created or modified.
8. Data that must remain private
   - Eâ€™s private Socials task links.
   - Execution links and submission history for unrelated tasks.
   - Recorded working time and efficiency for tasks M is not authorised to monitor.
   - Private feedback and comments.
9. Final outcome â€” M can continue assigning Operations tasks to E but cannot assign Socials tasks until the appropriate relationship is established by the GlaTask Admin

J03 What did we miss? List any missing rule, exception or screen and a concrete example. Separate required corrections from future ideas. Which question IDs must pass before rollout?
Decision: Written answer
Owner: ### 1. Employee starts two tasks simultaneously
- Attempt: Employee E is working on Task A and tries to start Task B without pausing Task A.
- Message: â€œYou already have an active task. Pause it before starting another.â€
- Must remain unchanged: Task A continues running, Task B remains unstarted, and no overlapping working time is recorded.

### 2. Employee approves their own submitted task
- Attempt: E tries to approve a manager-assigned task that E completed.
- Message: â€œYou cannot approve your own submission.â€ OR Those frontend buttons are not shown to the 
- Must remain unchanged: The task remains Waiting for Approval, and the designated reviewer/maanager retains approval authority.

### 3. Employee changes an assigned deadline
- Attempt: E tries to extend the deadline or increase the estimated time of a manager-assigned task.
- Message: â€œOnly the task giver or GlaTask Admin can modify this information. You may request a change.â€ OR The frontend will not be there or the button will not be visible so that E can access
- Must remain unchanged: Original deadline, current deadline, estimated time and performance calculations.

### 4. Manager accesses another managerâ€™s private task details
- Attempt: Manager M1 tries to open a task assigned by Manager M2 in which M1 has no involvement.
- Message: Yes managers can see each managers work, tasks and every information
- Must remain private: Task links, execution links, comments, feedback, submission history and recorded working time.

### 5. Employee submits a task without an execution link
- Attempt: E clicks Submit without providing a valid execution link.
- Message: Can Submit without valid Link

### 6. Manager requests rework without feedback
- Attempt: M clicks Request Changes without explaining the required corrections.
- Message: â€œPlease provide feedback before requesting changes.â€
- Must remain unchanged: The task remains Waiting for Approval, the submission remains pending, and no rework notification is sent.

### 7. Employee manipulates recorded working time

- Attempt: E tries to manually reduce recorded working time to improve their efficiency. (This should not be possible)
- Must remain unchanged: Session timestamps, total working time, efficiency and historical records.

### 8. Duplicate task creation
- Attempt: M accidentally clicks Assign Task twice because of a slow internet connection.
- If the Task Name is similar then Message: â€œThis task has already been assigned successfully.â€
- Must remain unchanged: Only one task, one workload entry and one assignment notification per intended recipient should exist.

### 9. A completed task is modified without authorisation
- Attempt: E or M tries to reopen or change a completed task without Admin permission.(Not possible because completed tasks will be only read only)
- Message: "Completed and cancelled tasks are read-only. Create a new task for further work."
- Must remain unchanged: Completion status, approval details, execution links, recorded effort and efficiency.

### 10. Previous work history disappears after reassignment
- Attempt: M reassigns a task from E1 to E2 after E1 has already worked for 60 minutes.
- Message: â€œTask reassigned successfully. Previous work history has been preserved.â€
- Must remain unchanged: E1â€™s recorded 60 minutes, previous submissions, comments and activity history. E2â€™s individual working time starts at zero.

### 11. Rework resets the original estimated time
- Attempt: E receives a rework request after spending 120 minutes on a task estimated at 120 minutes.
- Message: â€œChanges requested. Additional working time will be recorded against the existing task.â€
- Must remain unchanged: Original estimate, previous working sessions, submission history and reviewer feedback. Rework time must accumulate.

### 12. Employee accesses another employeeâ€™s performance
- Attempt: E1 tries to view E2â€™s actual working time, efficiency or individual performance statistics.
- Message: Can see everyones overall efficviency rather than a single task efficiency
- Must remain private: Actual working time, timer history, efficiency and individual performance metrics.

### 13. Manager assigns work to a deactivated employee
- Attempt: M tries to assign a new task to E after E has left the company. (This should not be possible logically, cant select a person in dropdown when the user is inactive)
- Message: Not Applicable
- Must remain unchanged: Existing task history, previous performance records and completed submissions. No new task should be created.

### 14. Employee receives an overdue penalty because of reviewer delay
- Attempt: E submits a task at 3:30 PM before the 4:00 PM deadline, but M approves it the following day.
- Expected display: â€œSubmitted on time. Awaiting approval.â€
- Must remain unchanged: Eâ€™s on-time submission record, actual working time and efficiency. Reviewer delay must not count against E.

### 15. A network failure causes loss of recorded work
- Attempt: E works for 45 minutes and accidentally closes the browser or loses internet connectivity.
- Expected display upon return: â€œYou have an active work session. Resume viewing or pause the task.â€
- Must remain unchanged: The saved session start time, previously recorded sessions and task progress. Refreshing or reopening the portal must never reset the timer.
```

</details>

