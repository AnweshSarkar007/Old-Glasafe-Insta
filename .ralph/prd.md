# Gla Task 1.5 · Review and acceptance checks

Anwesh · 18-12-2026

Review Gla Task only. Follow project instructions and preserve unrelated local work. Use synthetic examples. **No live data, live SQL, deployments, pushes or external messages.**

## How to run the Ralph loop

Take one unchecked item per iteration in section order. For a check such as A01.01, read A01 and its decision in [Original requirements](#original-requirements). Record the result before ticking the item. A tick tracks review progress. The evidence row records whether the behaviour passed.

| Source decision | How to use it |
| --- | --- |
| Keep | Use the proposal together with the explicit answers. |
| Replace | Use only the written replacement. |
| Written answer | Use only what was specified in the answer. |
| OPEN | Record unresolved points. Stop on ambiguous intent, cite the conflicting IDs and ask one concrete question. |

An unanswered, vague or contradictory point stays OPEN even under a decided ID. A task that asks you to compare conflicting answers is for review only. Questions below the checklists identify those points. Never infer a business rule from the code. Leave future ideas outside the fix scope.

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
| Delivery and setup | `backend/services/socket.js` and `backend/sql/gla_task_admin_config_rpc.sql` |
| Schema and workflow | `backend/sql/create_gla_tasks.sql` and `migrations/20261207_gla_task_workflow.sql` |
| Rollout and mapping | `docs/GLATASK_ROLLOUT.md` and `docs/GLATASK_WORKBOOK_MAPPING.md` |

### Corrections and tests

Only if authorised to edit, reproduce a confirmed FAIL with a focused failing test. Make the smallest local fix where the rule is enforced, align the UI and rerun that test plus a nearby regression case. Preserve history, actor checks, access controls and retry safety. Keep SQL changes local for review with manual apply order and rollback notes.

Run relevant offline tests from `backend` with `node --test test/glaTaskCore.test.js`. Run `node --test test/glaTaskSqlIsolated.test.js` only with the isolated `GLATASK_PGLITE_PATH` configured. Use synthetic accounts for browser suites in the configured container or CI.

## Before the first check

- [ ] START — Record the Gla Task source revision and existing local edits. Read the project instructions and `docs/GLATASK_ROLLOUT.md`.

## A · People and access

Search for `context`, `admin/config`, `gla_task_admin_config_rpc.sql`, `docs/GLATASK_WORKBOOK_MAPPING.md`.

### A01 · Portal entry and effective role (Keep)

- [ ] A01.01 — GIVEN a signed-in active staff member with a Gla Task role, WHEN they open Gla Task, THEN show only the portal and data allowed by that task role.
- [ ] A01.02 — GIVEN a global admin with the Employee task role, WHEN they enter Gla Task, THEN apply Employee rights only.
- [ ] A01.03 — GIVEN a signed-out, deactivated or roleless user, WHEN they request the page or its data directly, THEN deny access in each case.

### A02 · Role, category and manager setup (Written answer)

- [ ] A02.01 — GIVEN an admin in the app, WHEN they update a role in Users, THEN the role is saved through the admin-only Users area.
- [ ] A02.02 — GIVEN an admin, WHEN they update a category or manager assignment, THEN the app saves the change.
- [ ] A02.03 — GIVEN a worker who already has a manager, WHEN another manager selects that worker in the app, THEN allow the worker to belong to both managers, with activation subject to the open A02 question.
- [ ] A02.04 — GIVEN a non-admin, WHEN they look for the admin Users area, THEN that area stays hidden.

> **OPEN · A02 / J02** — Does a manager’s selection establish an active category link, or must the Gla Task admin establish it?

> **OPEN · A02** — Who are the administrator and backup?

### A03 · Manager categories and personal work (Keep)

- [ ] A03.01 — GIVEN the manager mappings, WHEN category access is checked, THEN match Subhadeep → Performance, Abhishek → E-Commerce, Trishita → Socials and Sweta → Operations including Design.
- [ ] A03.02 — GIVEN Technology staff without an explicit link, WHEN their category relationships are checked, THEN do not infer a Technology link.
- [ ] A03.03 — GIVEN Anshul Choukhany as giver, WHEN he assigns personal work, THEN anyone can be a recipient.

### A04 · Named worker links (Written answer)

- [ ] A04.01 — GIVEN Pragna’s confirmed account, WHEN her manager links are reviewed, THEN check both Abhisek and Subhadeep.
- [ ] A04.02 — GIVEN Utsav’s confirmed account, WHEN his manager links are reviewed, THEN check both Trishita and Subhadeep.
- [ ] A04.03 — GIVEN an unconfirmed account, WHEN the workbook mapping is reviewed, THEN leave its identity unresolved.

> **OPEN · A03 / A04** — Do “Abhishek” and “Abhisek” identify the same account?

> **OPEN · A04** — Which dated mapping confirms the categories and active states of the links, including Video Editor?

### A05 · Existing work after a link ends (Written answer)

- [ ] A05.01 — GIVEN an ended link and an active worker, WHEN the worker opens an existing task, THEN the worker retains access to work on it and submit it.
- [ ] A05.02 — Compare the original giver’s stated ability to edit, cancel and reassign after a link ends with F01, F04 and F05. Flag any disputed permissions as OPEN.
- [ ] A05.03 — GIVEN an ended link and a designated reviewer, WHEN the reviewer opens an existing submission, THEN review remains available.
- [ ] A05.04 — GIVEN an ended link, WHEN the admin opens existing work, THEN all existing work stays visible and manageable within the applicable task rules.
- [ ] A05.05 — GIVEN a departed or deactivated worker with unfinished work, WHEN the manager handles the task, THEN check the stated cancellation and reassignment options against F04 and OPEN F05.
- [ ] A05.06 — GIVEN a reviewer about to be deactivated, WHEN review responsibility is transferred before deactivation, THEN a manager can take over the review.
- [ ] A05.07 — GIVEN a manager whose only category link has ended, WHEN they try a new assignment through that link, THEN reject it under B03 and preserve existing work.

> **OPEN · A05 / E04** — Who handles pending reviews if the reviewer leaves before a transfer?

### A06 · Navigation by role (Keep)

- [ ] A06.01 — GIVEN an Employee, Manager or Admin, WHEN they sign in, THEN land on My Tasks with only their own assignments, as in C01.
- [ ] A06.02 — GIVEN each of the three roles, WHEN they open Assign Task, THEN Employees can choose themselves, Managers themselves or eligible team members, and Admins company-wide recipients.
- [ ] A06.03 — GIVEN a Manager or Admin, WHEN they open Team Tasks, THEN show only the Manager’s authorised team or all tasks for the Admin.
- [ ] A06.04 — GIVEN each role, WHEN they open Team Workload, THEN limit Employees and Managers to authorised team scope and give Admins company-wide scope, subject to G01 and G02.
- [ ] A06.05 — GIVEN an Employee, WHEN the sidebar loads, THEN show To Approve only for an explicitly assigned pending review and hide it otherwise.
- [ ] A06.06 — GIVEN a Manager with nothing to review, WHEN they open To Approve, THEN the section remains visible with an empty state.

> **OPEN · A06 / C01 / C03** — Should Employees have a Team Tasks section or only see teammates’ work through other authorised views?

> **OPEN · A06 / E01 / E05** — Does the Admin see all pending submissions in To Approve or only designated reviews there?

## B · Giving work

Search for `context`, `POST tasks`, `populateForm`, `filterRecipients`, `create`.

### B01 · Employee self-assignment (Keep)

- [ ] B01.01 — GIVEN an Employee in an eligible category, WHEN they create a task, THEN only their own account is selectable.
- [ ] B01.02 — GIVEN an Employee choosing a coworker, WHEN they send the assignment directly, THEN reject the assignment.
- [ ] B01.03 — GIVEN a person without a manager, WHEN their assignment context is checked, THEN Anshul is the handler, with Admins, Tech and Managers exempt from the general manager requirement.

> **OPEN · B01** — Which categories may a person with no manager select?

### B02 · Self-assignment under two managers (Keep)

- [ ] B02.01 — GIVEN an Employee linked to two managers, WHEN they assign themselves work, THEN choose the manager through one category, such as Operations or Design, never both for that task.
- [ ] B02.02 — GIVEN self-work in the selected category, WHEN the notification is routed, THEN notify that category’s manager and check work visibility against C04.
- [ ] B02.03 — GIVEN an Employee submitting their own self-assigned task with valid proof, WHEN the submission succeeds, THEN complete immediately without an approver field, reviewer or approval queue entry, overriding the normal D06 route.

> **OPEN · B02 / C04 / G02** — Which details can the notified manager see if they are neither giver nor reviewer?

### B03 · Manager assignment by category (Keep)

- [ ] B03.01 — GIVEN M with Operations access and an active Operations link to E, WHEN M assigns Operations work to E, THEN save the assignment with M as reviewer.
- [ ] B03.02 — GIVEN M and E linked only in Operations, WHEN M tries to assign Socials work to E, THEN exclude E from the Socials choices and reject a direct assignment as in J02.
- [ ] B03.03 — GIVEN M without access to the work category, WHEN M selects a team member, THEN deny assignment in that category.

### B04 · Manager self-assignment (Keep)

- [ ] B04.01 — GIVEN M with access to a category, WHEN M assigns work to M, THEN allow M’s own categories and route review to Anshul.
- [ ] B04.02 — GIVEN Anshul’s account unavailable, WHEN M attempts self-assignment, THEN block creation with a clear message.
- [ ] B04.03 — GIVEN a user with an unavailable account, WHEN they try to enter the portal, THEN deny entry.

> **OPEN · B04** — Is there any fallback reviewer when Anshul is unavailable?

### B05 · Admin and Tech assignments (Replace)

- [ ] B05.01 — GIVEN an Admin or Tech giver, WHEN they assign work outside their team, THEN allow work across categories and recipients, including managers.
- [ ] B05.02 — GIVEN an Admin assigning work, WHEN they choose review responsibility, THEN the Admin reviews by default or selects a manager.
- [ ] B05.03 — GIVEN a task with an assigned manager, WHEN that manager transfers the task and person to another category, THEN only a category the assignee already belongs to is eligible.
- [ ] B05.04 — GIVEN someone other than the assigned manager, WHEN they try to change the assigned manager through this transfer, THEN deny the change.

> **OPEN · B05 / E04** — How does the assigned manager’s transfer differ from Admin delegation of a pending review?

> **OPEN · B05** — Who reviews Tech assignments and what restrictions apply to a selected manager?

### B06 · Admin self-assignment (Keep)

- [ ] B06.01 — Compare the two B06 completion paths with D06 and E05. Record the unresolved review step without choosing a path.

> **OPEN · B06 / D06 / E05** — Does Admin self-work finish automatically with no reviewer or require a separate audited self-approval?

> **OPEN · B06** — Which linked managers see the completed self-assigned task?

### B07 · Required fields, time and title (Written answer)

- [ ] B07.01 — GIVEN a new task, WHEN the giver saves a complete assignment, THEN require a category, one recipient, a nonblank name, a submission deadline and a positive whole-minute estimate.
- [ ] B07.02 — GIVEN a missing required value, blank name or recipient count other than one, WHEN the giver tries to save, THEN reject that assignment.
- [ ] B07.03 — GIVEN a zero, negative or fractional minute estimate, WHEN the giver saves, THEN reject the estimate.
- [ ] B07.04 — GIVEN a deadline already in the past, WHEN the giver saves, THEN reject the assignment.
- [ ] B07.05 — GIVEN an existing title for the same person, WHEN a new assignment repeats that title, THEN do not create another task with that title, distinguishing a retry under H08.

> **OPEN · B07** — What exact name length is meant by “Can be long”?

> **OPEN · B07** — What is the exact maximum in minutes for “4-5 days”?

> **OPEN · B07 / J03.08** — When does a similar title count as the same title?

### B08 · Optional brief and task links (Keep)

- [ ] B08.01 — GIVEN an otherwise valid assignment, WHEN the giver leaves the brief or task link blank, THEN allow the assignment.
- [ ] B08.02 — GIVEN an HTTP or HTTPS brief without credentials, WHEN the giver saves a link at 2,048 characters, THEN accept the link.
- [ ] B08.03 — GIVEN a brief over 2,048 characters, with embedded credentials or using another scheme, WHEN the giver saves, THEN reject the link.

> **OPEN · B08** — Are there any domain or file restrictions beyond the stated brief URL rules?

### B09 · Recipient name assumption (Replace)

- [ ] B09.01 — Record the owner’s unique-name assumption. Exclude the replaced same-name search scenario from the checks.

## C · Finding work and protecting details

Search for `my-tasks`, `team-tasks`, `tasks/:id`, `renderMyTasks`, `teamOverview`, `taskDetail`.

### C01 · My Tasks and Assigned by Me (Keep)

- [ ] C01.01 — GIVEN a user with self-work, received work and work given to others, WHEN they open My Tasks, THEN show only tasks currently assigned to them, including self-work.
- [ ] C01.02 — GIVEN the My Tasks view, WHEN the user reads its tabs, THEN show Active, Due Today, Upcoming, Waiting for Approval, Needs Changes, Completed and Cancelled.
- [ ] C01.03 — GIVEN tasks in different states, WHEN the user selects Active, THEN include Not Started, In Progress, Waiting for Approval and Needs Changes, with Completed and Cancelled in separate tabs.
- [ ] C01.04 — GIVEN a Manager or Admin who gave work to others, WHEN they open Assigned by Me, THEN include only their own assignments to others, excluding self-work and work given by other Admins.
- [ ] C01.05 — GIVEN an Employee who can only self-assign, WHEN they open the sidebar, THEN hide Assigned by Me.
- [ ] C01.06 — GIVEN a task reassigned to a new worker, WHEN the original giver returns to Assigned by Me, THEN retain the task and show its current assignee.
- [ ] C01.07 — GIVEN the giver’s list, WHEN the giver inspects a row, THEN show assignment date and time, assignee, category, task name, link, deadline, estimate, permitted actual time, status and approver.
- [ ] C01.08 — GIVEN a task in Assigned by Me, WHEN the giver opens its actions, THEN offer details, edit, reassign, cancel and review only as permitted.
- [ ] C01.09 — GIVEN a completed or cancelled assignment, WHEN the giver opens the corresponding tab, THEN the closed task remains accessible.
- [ ] C01.10 — GIVEN a giver viewing Assigned by Me, WHEN the giver reads the undisputed tabs, THEN include Active, Due Today, Upcoming, Needs Changes, Completed and Cancelled.

> **OPEN · C01 / C02** — Does Assigned by Me retain its Overdue and Waiting for Approval tabs when C02 says overdue and waiting work belong only in My Tasks?

> **OPEN · C01 / C02** — Should My Tasks keep the listed tabs when C02 says no filter is needed?

### C02 · Due dates and order (Keep)

- [ ] C02.01 — GIVEN 4 PM IST with an open task due at noon today, WHEN My Tasks loads, THEN the task still belongs to Due Today.
- [ ] C02.02 — GIVEN open work due yesterday, today and tomorrow, WHEN the user reads My Tasks, THEN yesterday’s remains Active, tomorrow’s is Upcoming and today’s outstanding submission precedes tomorrow’s.

> **OPEN · C02 / H03** — What determines the order of overdue, waiting and same-day work within My Tasks?

### C03 · Team task summaries (Keep)

- [ ] C03.01 — GIVEN an authorised team summary, WHEN a viewer reads a permitted row, THEN show title, category, giver, worker, creation time, deadline, estimate, status and on-time result.
- [ ] C03.02 — Compare C03’s exclusion of outside managers with J03.04’s statement about seeing other managers’ work. Keep the disputed visibility OPEN.
- [ ] C03.03 — GIVEN an employee outside the team, WHEN the employee requests team results, THEN exclude tasks outside the employee’s team.

> **OPEN · C03 / C04 / J03.04** — Can a teammate see only the summary fields or any of the protected details?

### C04 · Private task details (Keep)

- [ ] C04.01 — GIVEN a current worker, giver, reviewer or task admin, WHEN they open the task, THEN allow details, brief, proof, feedback and history within G02’s separate time restrictions.
- [ ] C04.02 — GIVEN an unrelated employee with a copied task ID, WHEN they request the task, THEN deny private details, brief, proof, feedback and history.
- [ ] C04.03 — GIVEN a previous reviewer who retains access as original giver, WHEN they open a delegated task, THEN preserve the giver’s permitted details without reinstating review authority under E04.

> **OPEN · C04** — Which details, if any, remain visible to former workers or previous reviewers who hold no other role?

> **OPEN · C04 / J03.04** — Can an uninvolved manager ever see the private fields listed in J03.04?

### C05 · Combined team filters (Keep)

- [ ] C05.01 — GIVEN permitted team tasks, WHEN the viewer combines category, status, giver and worker, THEN return only rows matching all four filters.
- [ ] C05.02 — GIVEN an active filter combination, WHEN the viewer clears filters, THEN restore all permitted results without widening access.
- [ ] C05.03 — GIVEN a query with no matches, WHEN the results render, THEN distinguish an empty result from a loading error.

> **OPEN · C05** — What date range, sort order and large-list behaviour should the team view support?

### C06 · Submission punctuality (Keep)

- [ ] C06.01 — GIVEN a 5 PM IST deadline, WHEN the worker submits at exactly 5 PM, THEN the submission is on time.
- [ ] C06.02 — GIVEN a 5 PM IST deadline, WHEN the worker submits at 5:01 PM, THEN the submission is late.
- [ ] C06.03 — GIVEN an on-time submission, WHEN the reviewer approves the next day, THEN preserve the on-time result as in J03.14.

> **OPEN · C06 / E03 / H04** — Which submission and deadline determine the reported result after rework or an edited deadline?

## D · Working and submitting

Search for `my-tasks`, `tasks/:id/actions`, `openSubmissionDialog`, `start`, `pause`, `resume`, `stop_for_submission`, `submit`.

### D01 · Start and resume (Keep)

- [ ] D01.01 — GIVEN a new task assigned to the current worker, WHEN the worker starts it, THEN create one running session and move the task to In Progress.
- [ ] D01.02 — GIVEN paused or returned work, WHEN the current worker resumes it, THEN resume work in a single running session.
- [ ] D01.03 — GIVEN a person other than the current worker, WHEN they try to start or resume work, THEN deny the action.
- [ ] D01.04 — GIVEN a task waiting for approval, completed or cancelled, WHEN the worker tries to start or resume, THEN block work.

### D02 · One running task per worker (Keep)

- [ ] D02.01 — GIVEN a worker with X running, WHEN the worker repeats Start on X, THEN only one session counts time.
- [ ] D02.02 — GIVEN X running in one tab, WHEN the same worker starts Y in another tab, THEN never count simultaneous working time for X and Y.

> **OPEN · D02 / J03.01** — Should starting Y pause X automatically or block Y while X keeps running?

> **OPEN · D02** — May two different workers run their own timers simultaneously?

### D03 · Session continuity (OPEN)

- [ ] D03.01 — Record the OPEN 10:00–10:20 and 10:35–10:45 example with its proposed 30 minutes. Compare the paused label with J01.03.
- [ ] D03.02 — Compare the OPEN refresh, logout, overnight and connection-loss answers with J03.15. Keep their decision status separate from the example.

> **OPEN · D03 / J01.03** — Should a paused task display In Progress or Paused to the manager?

> **OPEN · D03 / J03.15** — What event defines the overnight pause, and how should it interact with a disconnected session?

### D04 · Proof dialog and paused work (Keep)

- [ ] D04.01 — GIVEN a running task, WHEN the worker clicks Submit, THEN stop timing before opening the proof dialog.
- [ ] D04.02 — GIVEN a stopped timer and an open proof dialog, WHEN the worker cancels, THEN leave the task paused without a submission or automatic restart.
- [ ] D04.03 — GIVEN a rejected proof link, WHEN the dialog reports the error, THEN leave the task paused with no submission.
- [ ] D04.04 — GIVEN paused work, WHEN the worker clicks Submit, THEN allow the submission flow without automatically resuming the timer.

### D05 · Recorded work and proof (Keep)

- [ ] D05.01 — GIVEN a task with no session recorded by its current worker, WHEN that worker submits, THEN reject submission, including for self-work.
- [ ] D05.02 — GIVEN a recorded session and a valid execution link under B08, WHEN the current worker submits, THEN accept this form of proof.
- [ ] D05.03 — GIVEN a recorded session and text, multiple links or an upload, WHEN the worker supplies one of those forms of proof, THEN check Submit activation separately from server acceptance.

> **OPEN · D05 / B08 / J03.05** — Which proof types may be saved without a valid execution link, and can proof be entirely blank?

### D06 · Submission outcome and locks (Keep)

- [ ] D06.01 — GIVEN a successful submission, WHEN the attempt is saved, THEN record the worker, submission time, proof and attempt number.
- [ ] D06.02 — GIVEN a task requiring Manager M’s review, WHEN the worker submits successfully, THEN show “Task submitted successfully. Waiting for approval from Manager M.” and move it to Waiting for Approval.
- [ ] D06.03 — GIVEN a pending submission, WHEN the worker returns to My Tasks, THEN find it under Waiting for Approval.
- [ ] D06.04 — GIVEN an existing pending attempt, WHEN the worker opens the submission, THEN show the assigned approver and current approval status.
- [ ] D06.05 — GIVEN a pending submission, WHEN the worker opens it, THEN show the original details and link, proof, submission date and time, attempt number, past submissions and reviewer feedback.
- [ ] D06.06 — GIVEN a task awaiting approval, WHEN the worker tries to start, resume, resubmit or complete it, THEN deny each action.
- [ ] D06.07 — GIVEN a task awaiting approval, WHEN the worker tries to replace proof, delete submissions or change the deadline or estimate, THEN preserve the submitted proof, history and planning values.
- [ ] D06.08 — GIVEN a task awaiting approval, WHEN the worker opens its discussion, THEN allow viewing proof and adding a comment.
- [ ] D06.09 — GIVEN B02 employee self-work, WHEN a valid submission succeeds, THEN bypass waiting and review locks and complete immediately.

## E · Reviewing and correcting work

Search for `approvals`, `renderApprovals`, `approve`, `request_changes`, `delegate_approval`, `override_review`.

### E01 · Pending review queue (OPEN)

- [ ] E01.01 — Record the OPEN reviewer-only queue proposal, including the latest proof, task, worker and history. Compare the delegated giver’s access with E04 and the Admin view with A06.

> **OPEN · E01 / A06 / E04** — Who besides the designated reviewer can see a pending item in To Approve after delegation?

### E02 · One approval per submission (Keep)

- [ ] E02.01 — GIVEN a pending submission and its authorised reviewer, WHEN the reviewer approves, THEN mark Completed, save reviewer and time, and remove the item from the review queue.
- [ ] E02.02 — GIVEN an already decided submission, WHEN a second decision arrives, THEN reject it without replacing the first decision.
- [ ] E02.03 — GIVEN a user without review authority, WHEN they attempt approval, THEN deny the action.

> **OPEN · E02 / G02 / G04** — Who can see “task Completed Successfully Your efficiency is:  XY%” given the restrictions on efficiency?

### E03 · Feedback and repeated submissions (Keep)

- [ ] E03.01 — GIVEN a pending attempt, WHEN the authorised reviewer requests changes with feedback, THEN return it to the same worker as Needs Changes and display the feedback.
- [ ] E03.02 — GIVEN a pending attempt without feedback, WHEN the reviewer requests changes, THEN reject the request, preserve the pending submission and send no rework alert.
- [ ] E03.03 — GIVEN a returned task with an earlier attempt, WHEN the worker resubmits after more work, THEN record attempt 2 and keep both proofs and the earlier feedback.
- [ ] E03.04 — GIVEN a task already returned for changes, WHEN the reviewer requests another valid rework, THEN apply no rework-count limit.

> **OPEN · E03 / C06 / H04 / J03.11** — What may a manager reset when changing the deadline and timer without losing accumulated work?

### E04 · Delegating a pending review (Keep)

- [ ] E04.01 — GIVEN a pending submission and a reason, WHEN an Admin delegates to an active manager other than the worker, THEN immediately move the queue entry from the old reviewer to the new one.
- [ ] E04.02 — GIVEN a missing reason, inactive manager or the worker as proposed reviewer, WHEN the Admin attempts delegation, THEN reject the transfer.
- [ ] E04.03 — GIVEN a delegated submission, WHEN the former reviewer returns, THEN remove approval authority and retain access they independently hold as original giver.
- [ ] E04.04 — GIVEN a delegated submission, WHEN the worker opens the task, THEN show the new approver and keep Waiting for Approval.
- [ ] E04.05 — GIVEN a delegated task, WHEN the worker submits another attempt, THEN keep the new reviewer until the Admin delegates again.
- [ ] E04.06 — GIVEN a successful delegation, WHEN reviewer notifications are sent, THEN tell the new reviewer “A task has been delegated to you for approval.” and the previous reviewer “This task has been reassigned to another reviewer.”
- [ ] E04.07 — GIVEN a delegation to Manager M2, WHEN worker and giver notices are sent, THEN tell the worker “Your task’s approver has been changed to Manager M2.” and the giver “The reviewer for your assigned task has been changed to Manager M2.”
- [ ] E04.08 — GIVEN one person in multiple roles, WHEN a review is delegated, THEN deliver just one delegation notification to that person.
- [ ] E04.09 — GIVEN a successful delegation, WHEN the activity entry is read, THEN show both reviewers, the acting Admin, reason, date and time.
- [ ] E04.10 — GIVEN a task with previous work, WHEN delegation completes, THEN preserve submissions, proof, feedback, deadlines, time, history, performance and efficiency.

### E05 · Admin view and review authority (Replace)

- [ ] E05.01 — GIVEN another designated reviewer, WHEN an Admin opens the submission, THEN allow viewing without acting in the reviewer’s place.
- [ ] E05.02 — GIVEN an Admin’s own submission assigned to another reviewer, WHEN the Admin tries to approve it, THEN deny self-approval.

### E06 · Final decisions and changes (Replace)

- [ ] E06.01 — GIVEN a completed task, WHEN anyone attempts to reverse its decision, THEN leave the completed decision intact.
- [ ] E06.02 — GIVEN work requiring changes, WHEN an Admin opens the task, THEN allow viewing all details and reserve Needs Changes for the manager.

> **OPEN · E06 / B05 / E03** — Can an Admin designated as reviewer request changes given the manager-only answer?

## F · Changes and exceptions

Search for `tasks/:id/actions`, `openDetail`, `update_planning`, `reassign`, `cancel`, `reopen`, `correct_session`.

### F01 · Planning edits and history (Keep)

- [ ] F01.01 — GIVEN a permitted change to a deadline or estimate, WHEN the editor saves with a reason, THEN retain the original values and show the before and after values.
- [ ] F01.02 — GIVEN a deadline or estimate change without a reason, WHEN the editor saves, THEN reject that change.
- [ ] F01.03 — GIVEN an Employee assigned work by a manager, WHEN the Employee tries to change its deadline or estimate, THEN preserve planning values and performance as in J03.03.

> **OPEN · F01 / F06 / J03.09** — Which giver, manager or Admin can edit the title, brief, estimate and deadline at each stage, including Needs Changes and closure?

> **OPEN · F01 / B05** — Can managers change the category, or is category editing restricted to Admins?

### F02 · Worker change and cancellation requests (Written answer)

- [ ] F02.01 — GIVEN a worker with an assigned task, WHEN the worker tries to file a formal change or cancellation request, THEN disallow the request and leave the task status unchanged.
- [ ] F02.02 — GIVEN a worker allowed to comment, WHEN the worker posts a comment, THEN do not treat the comment as a formal request.

> **OPEN · F02 / J03.03** — Should the deadline error offer a change request when workers cannot make one?

### F03 · Comment history (Keep)

- [ ] F03.01 — GIVEN a permitted participant, manager or Admin, WHEN they add a comment, THEN record the author and timestamp in task history.
- [ ] F03.02 — GIVEN a saved comment, WHEN an edit is attempted, THEN do not allow a silent change to the history.

> **OPEN · F03 / C04 / D06** — Who can add, read or edit comments after closure?

> **OPEN · F03 / H02** — Which comments trigger alerts and who receives them?

### F04 · Reassigning open work (Keep)

- [ ] F04.01 — GIVEN an open task with a running timer, WHEN an authorised manager or Admin reassigns it with a reason, THEN stop the prior timer and preserve all earlier effort.
- [ ] F04.02 — GIVEN a completed reassignment, WHEN the two workers reload My Tasks, THEN move the task to the new worker as Not Started with zero personal time.
- [ ] F04.03 — GIVEN a reassigned task, WHEN the original giver checks Assigned by Me, THEN retain it with the new worker and preserve prior submissions, comments and activity.
- [ ] F04.04 — GIVEN a missing reason or an actor outside the permitted manager and Admin roles, WHEN reassignment is attempted, THEN deny the change.

> **OPEN · F04 / A05** — Which manager may reassign a task and which replacements are eligible?

> **OPEN · F04 / E04** — What happens to the reviewer and any pending submission during reassignment?

### F05 · Cancelling open work (OPEN)

- [ ] F05.01 — Record the OPEN cancellation scope for the manager, Admin and self-work. Compare the proposed reason, timer, queue, reminder and history effects with A05 and H04.

> **OPEN · F05 / A05** — Who can cancel open self-work and what happens to a pending review when they do?

### F06 · Completed and cancelled work (Keep)

- [ ] F06.01 — GIVEN a completed or cancelled task, WHEN an Admin views the task, THEN allow inspection of the closed work.
- [ ] F06.02 — GIVEN a completed or cancelled task, WHEN an Admin tries to reassign it, THEN deny reassignment.

> **OPEN · F06 / E06 / J03.09** — Can an Admin reopen a completed or cancelled task despite the read-only answer?

> **OPEN · F06 / G04** — If reopening is allowed, what state, deadline, worker, reviewer and reporting treatment apply?

### F07 · Correcting recorded time (Keep)

- [ ] F07.01 — GIVEN a session with an authorised correction, WHEN the correction is saved, THEN retain the original and corrected times.
- [ ] F07.02 — GIVEN an Employee, WHEN they try to change their recorded time manually, THEN preserve session timestamps, total time, efficiency and history.

> **OPEN · F07** — Can both managers and Admins correct time without a reason, or must corrections be Admin-only with a reason?

> **OPEN · F07** — Which end times, overlaps and closed sessions are eligible for correction?

### F08 · New work and imports (Keep)

- [ ] F08.01 — GIVEN a new assignment, WHEN a task is given to an employee, THEN create a new task for that assignment.
- [ ] F08.02 — GIVEN valid B02 self-work without a reviewer, WHEN the task is checked for missing fields, THEN the absent reviewer alone does not block that self-work.

> **OPEN · F08** — Does the no-import answer remove the proposed repair process for imported tasks with missing fields?

## G · Team Workload and numbers

Search for `workload`, `renderWorkload`, `effort_by_worker`, `efficiency_percent`.

### G01 · Workload visibility (Keep)

- [ ] G01.01 — GIVEN an Employee, WHEN they open Team Workload, THEN show their own and their team’s workload subject to G02.
- [ ] G01.02 — GIVEN a Manager, WHEN they open Team Workload, THEN include the Manager and linked workers, including tasks given by others.
- [ ] G01.03 — GIVEN an Admin, WHEN they open Team Workload, THEN cover active workers across the company within the stated exclusions.
- [ ] G01.04 — GIVEN inactive people, people with zero tasks or out-of-scope categories, WHEN the workload list loads, THEN exclude those entries.

### G02 · Separating task access from time access (Keep)

- [ ] G02.01 — GIVEN M’s task for E, WHEN the original task-giving manager M or Gla Task Admin opens performance data, THEN allow actual time, live timer, sessions, worker breakdown and completed-task efficiency.
- [ ] G02.02 — GIVEN another manager N linked to E, WHEN N views M’s task in an authorised team list, THEN show name, category, giver, worker, deadline, estimate and status without actual time, live timer, sessions, breakdown or efficiency.
- [ ] G02.03 — GIVEN E working on M’s task, WHEN E opens it, THEN show details, estimate, deadline, submission history, feedback, running or paused state and controls without elapsed time, session duration or efficiency.
- [ ] G02.04 — GIVEN a delegated reviewer, WHEN they open a submission, THEN show details, execution links, timestamps, attempts and feedback without actual time, live timer, sessions, worker breakdown or efficiency.
- [ ] G02.05 — GIVEN N as the new delegated reviewer, WHEN N reloads the task, THEN gain review rights only, with the same performance restrictions.

> **OPEN · G02 / J03.12** — Can Employees see anyone’s overall efficiency when individual performance is private?

### G03 · Pending workload totals (Keep)

- [ ] G03.01 — GIVEN a new 30-minute task, an overdue running 60-minute task, a waiting 15-minute task past deadline, a completed task and a cancelled task, WHEN workload is calculated, THEN show 3 pending, 1 pending approval, 1 overdue and 105 estimated minutes.
- [ ] G03.02 — GIVEN a task still waiting for approval, WHEN the deadline passes, THEN exclude the waiting task from the overdue count.

### G04 · Task efficiency and attribution (Keep)

- [ ] G04.01 — GIVEN a 60-minute estimate revised to 90, WHEN workload planning loads, THEN use 90 for planning and retain 60 for efficiency.
- [ ] G04.02 — GIVEN E1 working 45 minutes and E2 working 30 minutes including rework, WHEN the task completes, THEN use 75 actual minutes and the original 60-minute estimate to show 80.0% efficiency.
- [ ] G04.03 — GIVEN a reassignment with those two contributions, WHEN the original giver views the breakdown, THEN keep 45 minutes (60%) for E1 and 30 minutes (40%) for E2, including prior work under F04.
- [ ] G04.04 — GIVEN a task with several workers and no individual estimates, WHEN efficiency is attributed, THEN keep it at task level without assigning it all to the last worker or computing individual efficiency.
- [ ] G04.05 — GIVEN valid sessions including rework, WHEN efficiency is calculated, THEN divide original estimated seconds by actual working seconds, multiply by 100 and round the display to one decimal, excluding pauses and approval waits.
- [ ] G04.06 — GIVEN 60 minutes estimated and 40 minutes worked, WHEN the task completes, THEN show 150.0% without a cap.
- [ ] G04.07 — GIVEN zero or missing actual time, WHEN the completed task is evaluated, THEN show N/A and flag it for Admin review, never zero, 100% or infinity.
- [ ] G04.08 — GIVEN an unfinished or cancelled task, WHEN a viewer opens performance data, THEN hide efficiency until approval or official completion and always hide it for cancelled work.
- [ ] G04.09 — GIVEN a completed task, WHEN a viewer requests its metrics, THEN limit efficiency, actual time and per-worker breakdowns to the original task-giving manager and Gla Task Admin.
- [ ] G04.10 — GIVEN a reopened task, only if permitted under F06, WHEN it is viewed before final completion, THEN hide efficiency and preserve all earlier working sessions.
- [ ] G04.11 — GIVEN a reopened task, only if permitted under F06, WHEN it is completed again, THEN recalculate efficiency using earlier and additional working time.

### G05 · Recorded effort and filters (Written answer)

- [ ] G05.01 — GIVEN a running task, WHEN an authorised viewer watches recorded effort, THEN include live elapsed work and update it every second.
- [ ] G05.02 — GIVEN a task worked by multiple people, WHEN one worker is selected, THEN include only their contribution and preserve every previous worker’s own time.
- [ ] G05.03 — GIVEN recorded work with pauses, idle gaps and approval waits, WHEN effort is totalled, THEN exclude all three kinds of non-working time.
- [ ] G05.04 — GIVEN sessions within a selected date range, WHEN the report groups effort, THEN use when work occurred, independent of task creation, deadline or completion dates.
- [ ] G05.05 — GIVEN an authorised workload view, WHEN an employee, category, giver, status or date range filter changes, THEN update summary cards and task rows together.
- [ ] G05.06 — GIVEN filtered workload, WHEN the viewer clears all filters, THEN restore the complete authorised rows and totals.
- [ ] G05.07 — GIVEN a viewer other than the original task-giving manager or Gla Task Admin, WHEN they request recorded effort, THEN withhold effort, live timers and individual time breakdowns.
- [ ] G05.08 — Reconcile the 1–7 December 2026 IST example. The written inputs total E1 = 60 + 30 + 45 + 15 + 20 = 170 minutes, E2 = 30 and combined = 200 minutes (3 hours 20 minutes). Keep the inclusion rule OPEN.

> **OPEN · G05** — Should completed and cancelled effort count as in items 1–3 and the example, or be excluded as in the initial “NO”?

> **OPEN · G05** — When a session crosses the date range, does the report include the time needed to finish after the range ends?

## H · Notifications and reliability

Search for `notifications`, `tab-cues`, `services/socket.js`, `gla_task_emit_due_reminders`, `connectRealtime`.

### H01 · Bell recipients (Keep)

- [ ] H01.01 — GIVEN a person who holds more than one recipient role, WHEN a single event generates alerts, THEN send only one notification to that person.
- [ ] H01.02 — GIVEN a new assignment, WHEN the assignment alert is sent, THEN notify the worker.
- [ ] H01.03 — GIVEN a manager-assigned task, WHEN the worker submits it, THEN notify the assigning manager.
- [ ] H01.04 — GIVEN a request for changes, WHEN the rework alert is sent, THEN notify the worker.
- [ ] H01.05 — GIVEN an approval, WHEN the approval alert is sent, THEN notify the worker.

> **OPEN · H01 / J01** — Should the giver also receive assignment and approval alerts when distinct from the worker?

> **OPEN · H01 / B02 / E04** — Which recipients apply to self-work and to submissions with a delegated reviewer?

### H02 · Alerts after a change (Written answer)

- [ ] H02.01 — GIVEN a task reassigned to another employee, WHEN the notification is delivered, THEN notify the new employee as in H06.
- [ ] H02.02 — GIVEN a pending review delegated by an Admin, WHEN recipients are checked, THEN compare the employee’s notice with E04’s four role-specific messages.

> **OPEN · H02 / E04 / F03** — Which former participants receive alerts and what can they open?

> **OPEN · H02** — Who receives cancellation, reopening, edit, override, request and comment alerts, if anyone?

### H03 · Same-day work and deadlines (Written answer)

- [ ] H03.01 — GIVEN several tasks on the same day, WHEN the employee chooses a task, THEN allow any task regardless of the displayed time order.
- [ ] H03.02 — GIVEN a Sunday, WHEN work is displayed, THEN show no work on Sunday.
- [ ] H03.03 — GIVEN a changed deadline, WHEN the manager updates the work allocation, THEN allot extra time to the employee.

> **OPEN · H03 / C02** — Which time value determines the highest-to-lowest ordering on the same day?

> **OPEN · H03 / H04** — When should due and overdue alerts start and repeat, including weekdays, weekends and deadline changes?

### H04 · Reminder lifecycle (OPEN)

- [ ] H04.01 — Record the OPEN reminder states for Waiting for Approval, Completed and Cancelled. Compare stopping worker reminders, the five-day panel, retained records and current status on opening with H05 and J03.14.
- [ ] H04.02 — Record the OPEN reviewer cycle after more than 24 hours, repeats every 24 hours, reassignment on delegation, stop conditions and restart on resubmission. Check the proposed once-per-period rule in IST.
- [ ] H04.03 — Record the OPEN rework sequence for immediate feedback, a remaining or expired deadline, reminder resumption, original deadline history and protection of on-time submissions.

> **OPEN · H04 / E03 / C06** — Who sets the revised deadline after expiry when the reviewer and manager are different people?

> **OPEN · H04 / H05** — Which reminder and retention rules in the OPEN answer are confirmed?

### H05 · Bell, unread count and history (Keep)

- [ ] H05.01 — GIVEN Friday in IST, WHEN the user opens the bell, THEN show Monday through the current time Friday, newest first, including read and unread items.
- [ ] H05.02 — GIVEN more than 15 items within the visible period, WHEN the user opens the bell, THEN show at most 15 at a time with Load More for the remaining eligible notifications.
- [ ] H05.03 — GIVEN unread notifications within the visible period, WHEN the user opens the bell, THEN highlight them and show the total unread badge without marking anything read.
- [ ] H05.04 — GIVEN a visible notification, WHEN the user clicks it, THEN mark only it read and open the associated task subject to C04.
- [ ] H05.05 — GIVEN unread items within the visible period, WHEN the user selects Mark All as Read, THEN mark all those items read and keep them in the panel.
- [ ] H05.06 — GIVEN a read-state change, WHEN the user refreshes, signs in again or checks another device, THEN persist the change independently of task status, approval status and sidebar cues.
- [ ] H05.07 — GIVEN items outside the visible period, WHEN the user opens the bell, THEN exclude them from the panel and unread count while retaining them in the database.
- [ ] H05.08 — GIVEN older stored notifications, WHEN the user opens Notification History, THEN provide date filters and pagination.
- [ ] H05.09 — GIVEN another user’s notifications, WHEN the current user attempts to view or change them, THEN deny access.
- [ ] H05.10 — GIVEN no visible notifications, WHEN the panel opens, THEN display “No notifications in the last five days.”

> **OPEN · H05** — Does Saturday start on Tuesday under the five-calendar-day rule or on Monday as the Saturday example says?

### H06 · Sidebar cues (Keep)

- [ ] H06.01 — GIVEN a new assignment, WHEN the worker receives it outside My Tasks, THEN highlight My Tasks.
- [ ] H06.02 — GIVEN a pending submission, WHEN the reviewer receives it outside To Approve, THEN highlight To Approve.
- [ ] H06.03 — GIVEN two active sidebar cues, WHEN the user opens one relevant section, THEN clear only that section’s cue and preserve bell read state.
- [ ] H06.04 — GIVEN a user already in the relevant section, WHEN a matching item arrives, THEN treat the section cue as seen.
- [ ] H06.05 — GIVEN a reassignment, WHEN the notification is sent, THEN target the employee receiving the task.

> **OPEN · H06 / H01 / H05** — If the user is already in the relevant section, does “already seen” affect the bell or only the sidebar cue?

### H07 · Reconnect and refresh (Written answer)

- [ ] H07.01 — GIVEN a disconnected device, WHEN it reconnects, THEN refresh everything, including My Tasks.
- [ ] H07.02 — GIVEN two signed-in devices with one offline, WHEN the offline device reconnects, THEN measure My Tasks refresh separately from the other views that may take longer.

> **OPEN · H07** — Which changes must appear instantly on connected devices and what delay is acceptable for My Tasks and other views?

> **OPEN · H07** — Does the written reconnect answer also confirm the proposed duplicate-alert and account-switching checks?

### H08 · Retries, concurrent decisions and failed saves (Keep)

- [ ] H08.01 — GIVEN a ready Save or Submit button, WHEN the user clicks it, THEN disable the button immediately and show a loading indicator until the request resolves.
- [ ] H08.02 — GIVEN a new task or submission, WHEN the request is sent, THEN use a unique request ID for that operation.
- [ ] H08.03 — GIVEN a slow assignment save, WHEN the user double-clicks Save, THEN create one task, one assignment record and one notification per intended recipient.
- [ ] H08.04 — GIVEN an uncertain network result, WHEN the client prepares to retry, THEN check whether the operation was saved before attempting another save.
- [ ] H08.05 — GIVEN a request that already succeeded, WHEN the same operation is retried, THEN reuse its original request ID and return the previously saved result without repeating the operation.
- [ ] H08.06 — GIVEN a previously saved submission, WHEN the user repeats the request, THEN create no extra attempts, execution links, sessions or notifications.
- [ ] H08.07 — GIVEN two authorised reviewers acting on the same version, WHEN the second decision reaches the server, THEN keep the first saved decision and send no extra notifications.
- [ ] H08.08 — GIVEN a stale review decision, WHEN the second reviewer sees the conflict, THEN show “This submission has already been reviewed or updated by another user. The latest task details have been loaded.” and reload status, submission, decision and feedback.
- [ ] H08.09 — GIVEN creation, submission, approval or status change, WHEN the operation saves, THEN commit its changes, activity history and related notification records in one database transaction.
- [ ] H08.10 — GIVEN a failure partway through an operation, WHEN the transaction rolls back, THEN restore the last successfully saved state.
- [ ] H08.11 — GIVEN a confirmed failed save, WHEN the UI reports the failure, THEN show “Unable to save your changes. Please try again. Your entered information has been preserved.” and retain names, deadlines, estimates, links, feedback and reasons for retry.
- [ ] H08.12 — GIVEN a timer already stopped before a failed submission, WHEN the worker returns, THEN keep the timer stopped and preserve previous work exactly once.
- [ ] H08.13 — GIVEN a failed submission, WHEN the task reloads, THEN do not enter Waiting for Approval or send a submission notice.
- [ ] H08.14 — GIVEN a failed approval, WHEN the task reloads, THEN do not mark Completed or send an approval notice.

## J · Your acceptance examples

Use the relevant sections above for these end-to-end checks.

### J01 · Two daily workflows (Written answer)

#### Operations · Prepare today’s dispatch summary

- [ ] J01.01 — GIVEN M as reviewer with Operations access and an active link to E, WHEN M assigns “Prepare today’s dispatch summary” at 10:00 AM for 60 minutes, due at 4:00 PM, THEN show it in E’s My Tasks, M’s Team Tasks and both workload views, and notify E.
- [ ] J01.02 — GIVEN the Operations task, WHEN E starts at 10:10 AM, THEN show In Progress to E and in M’s Team Workload.
- [ ] J01.03 — GIVEN work running since 10:10 AM, WHEN E pauses at 10:35 AM, THEN record 25 minutes and compare M’s Paused label with OPEN D03.
- [ ] J01.04 — GIVEN the paused Operations task, WHEN E resumes at 11:00 AM, THEN show In Progress to M again.
- [ ] J01.05 — GIVEN the resumed Operations task, WHEN E submits the execution link at 11:35 AM, THEN stop timing, show waiting for review to E, add it to M’s To Approve and notify M.
- [ ] J01.06 — GIVEN the pending Operations task, WHEN M approves at 11:50 AM, THEN show Completed to both and notify E.
- [ ] J01.07 — GIVEN the completed Operations task, WHEN the final numbers are checked, THEN 25 + 35 = 60 working minutes, 0 minutes difference, on time and 100% efficiency.
- [ ] J01.08 — GIVEN the Operations notification history, WHEN the events are checked, THEN E has assignment and approval alerts, M has the submission alert and no overdue alert was sent.

#### Socials · Create three Instagram creatives for the upcoming sale

- [ ] J01.09 — GIVEN M as reviewer with Socials access and an active link to E, WHEN M assigns “Create three Instagram creatives for the upcoming sale” at 10:00 AM for 120 minutes, due at 5:00 PM, THEN show it in E’s My Tasks, M’s Team Tasks and both workload views, and notify E.
- [ ] J01.10 — GIVEN the Socials task, WHEN E starts at 10:30 AM, THEN start timing and display In Progress.
- [ ] J01.11 — GIVEN the running Socials task, WHEN E pauses at 11:30 AM, THEN record 60 minutes.
- [ ] J01.12 — GIVEN the paused Socials task, WHEN E resumes at noon, THEN continue the same task’s working time.
- [ ] J01.13 — GIVEN the resumed Socials task, WHEN E submits the execution link at 1:00 PM, THEN stop at 120 working minutes, move to Waiting for Approval and notify M.
- [ ] J01.14 — GIVEN the first Socials submission, WHEN M requests changes at 1:15 PM, THEN show Needs Changes and notify E with “Change the background colour and increase the discount text size.”
- [ ] J01.15 — GIVEN the returned Socials task, WHEN E resumes at 2:00 PM, THEN accumulate work from 120 minutes and preserve the 120-minute estimate.
- [ ] J01.16 — GIVEN the corrected Socials task, WHEN E submits an updated link at 2:30 PM, THEN stop the timer, retain both submissions and the original feedback, and notify M again.
- [ ] J01.17 — GIVEN the second submission, WHEN M approves at 2:45 PM, THEN notify E, move the task to My Tasks → Completed, remove it from M’s To Approve and keep its history in Team Tasks and Team Workload.
- [ ] J01.18 — GIVEN the completed Socials task, WHEN M views the final workload figures, THEN show 120 initial + 30 rework = 150 minutes, 30 extra minutes, 80% efficiency, two submissions, one rework and an on-time 2:30 PM submission against the 5:00 PM deadline.
- [ ] J01.19 — Compare the Socials alert table with H01 and H04. Preserve its assignment alerts for both, submission alerts for M, changes and approval for E, conditional due-today alert for E and disputed overdue entry for E.

> **OPEN · J01 / H01 / H04** — Why does the Socials example list an overdue alert for E when the task was approved before the deadline?

### J02 · Reject a Socials assignment without a Socials link (Written answer)

- [ ] J02.01 — GIVEN M and E with Operations and Socials access but linked only in Operations, WHEN M selects Socials, THEN exclude E from the recipient dropdown.
- [ ] J02.02 — GIVEN the same pair without a Socials link, WHEN M directly submits “Prepare Instagram campaign creatives” for 90 minutes due at 5:00 PM, THEN reject it with “You are not authorised to assign tasks to this employee under the selected category.”
- [ ] J02.03 — GIVEN the rejected Socials request, WHEN the saved state is inspected, THEN leave all tasks, workloads, estimates, notifications and manager–employee links unchanged.
- [ ] J02.04 — GIVEN the rejected request, WHEN M inspects the response and task views, THEN keep unrelated private links, proofs, submissions, recorded time, efficiency, feedback and comments hidden.
- [ ] J02.05 — GIVEN the unchanged Operations-only relationship, WHEN M returns to assignment, THEN keep Operations available and Socials unavailable until the appropriate link is established.

### J03 · Fifteen exception cases (Written answer)

- [ ] J03.01 — GIVEN E running Task A, WHEN E tries to start Task B, THEN never record overlapping time. Compare the proposed block and “You already have an active task. Pause it before starting another.” with the open D02 question.
- [ ] J03.02 — GIVEN E’s own manager-assigned submission, WHEN E attempts approval, THEN hide the action or show “You cannot approve your own submission.” Keep Waiting for Approval and the designated reviewer’s authority.
- [ ] J03.03 — GIVEN a manager-assigned task, WHEN E tries to extend its deadline or increase its estimate, THEN preserve both deadlines, estimate and performance. Check the hidden action or “Only the task giver or GlaTask Admin can modify this information. You may request a change.” against F02.
- [ ] J03.04 — Compare J03.04’s claim about managers seeing all information with its private-field list and C03, C04 and G02. Record the scope conflict as OPEN.
- [ ] J03.05 — Compare J03.05’s submission without a valid execution link with D05. Record the unresolved proof requirement as OPEN.
- [ ] J03.06 — GIVEN a submission waiting for review, WHEN M requests changes without feedback, THEN show “Please provide feedback before requesting changes.” Keep the submission pending and send no rework alert.
- [ ] J03.07 — GIVEN E’s recorded work, WHEN E attempts a manual reduction, THEN prevent the change and preserve timestamps, total time, efficiency and historical records.
- [ ] J03.08 — GIVEN a slow assignment request, WHEN M clicks Assign Task twice, THEN retain one task, one workload entry and one alert per intended recipient. Check “This task has already been assigned successfully.” against B07 and H08.
- [ ] J03.09 — GIVEN a completed task, WHEN E or M tries an unauthorised change or reopening, THEN preserve completion, approval, links, effort and efficiency. Compare “Only the GlaTask Admin can reopen or modify a completed task.” with the open F06 question.
- [ ] J03.10 — GIVEN E1’s 60 minutes on an open task, WHEN M reassigns it to E2, THEN show “Task reassigned successfully. Previous work history has been preserved.” Keep E1’s time, submissions, comments and activity, and start E2 at zero.
- [ ] J03.11 — GIVEN 120 minutes already worked against a 120-minute estimate, WHEN E receives a rework request, THEN show “Changes requested. Additional working time will be recorded against the existing task.” Preserve the estimate, sessions, submissions and feedback as work accumulates.
- [ ] J03.12 — GIVEN E1 viewing E2’s performance, WHEN E1 tries to access task-level metrics, THEN protect actual time, timer history and individual performance. Keep the overall-efficiency question open under G02.
- [ ] J03.13 — GIVEN a deactivated E, WHEN M tries to assign new work to E, THEN exclude E from the dropdown, create no task and retain existing history, performance records and completed submissions.
- [ ] J03.14 — GIVEN E’s 3:30 PM submission against a 4:00 PM deadline, WHEN approval waits until the next day, THEN display “Submitted on time. Awaiting approval.” while pending and exclude reviewer delay from punctuality, work time and efficiency.
- [ ] J03.15 — GIVEN 45 minutes of work before a browser closure or connection loss, WHEN E returns, THEN show “You have an active work session. Resume viewing or pause the task.” Preserve session start, prior sessions and progress without resetting the timer.

> **OPEN · J03** — Which IDs must pass before rollout?

## Review report

- [ ] REPORT.01 — Reconcile each source ID and its numbered evidence rows. List remaining OPEN and UNVERIFIED points and keep skipped checks out of the pass count.
- [ ] REPORT.02 — Report commands, results, changed files, remaining risks and open IDs, separating static findings, offline tests, browser checks and live status.

## Original requirements

<details>
<summary>GlaTask-requirements.txt · Full original wording, decisions, examples and messages</summary>

```text
GLA TASK / Anwesh / 18-12-2026 / Glatask 1.5

Review Gla Task only. Follow project instructions. Record the source revision and local edits. Never overwrite unrelated work. Treat answers as business requirements only. Examples are synthetic. No live data, live SQL, deployments, push or external messages.

1. Read one section at a time. Keep = use the stated proposal plus explicit answers. Replace = use the written replacement only. Written answer = use only what was specified. Unsure, blank, vague, contradictory or unanswered subquestions = OPEN for those points. Never infer a rule from current code. Cite conflicting IDs and ask one concrete question. Future ideas are outside the fix scope.
2. Split each decided ID into numbered checks. For each, write GIVEN role, links, starting state and data / WHEN one action / THEN exact screen, saved state, timing, history and recipients as applicable. Include one forbidden or boundary case. Compare related IDs across sections, especially B02/D06, C04/G02, C06/E03, F04/G04 and H01/H06. Use J examples as end-to-end checks.
3. Locate the section's search terms in frontend/glatask.html, backend/server.js under /api/glatask, backend/services/glaTaskCore.js and backend/sql/gla_task_write_rpc.sql. Check backend/services/socket.js for delivery and backend/sql/gla_task_admin_config_rpc.sql for setup. Check schema in backend/sql/create_gla_tasks.sql and migrations/20261207_gla_task_workflow.sql. Read docs/GLATASK_ROLLOUT.md. Trace the button through the route and database rule and back to the reloaded view. Test denied actions directly at the server as well as in the UI. Missing evidence means UNVERIFIED. Local files do not prove deployed behavior.
4. Report one row per check with ID | expected | actual | file and line or test evidence | PASS, FAIL, OPEN or UNVERIFIED | correction. PASS requires observed matching results for the claimed scope. Separate static findings, offline tests, browser checks and live status. Never count skipped tests as passes.
5. If authorized to edit, for each confirmed FAIL reproduce with a focused failing test, make the smallest local fix at the enforcing layer, align the UI, rerun the test and a nearby regression case. Preserve history, actor checks, access controls and retry safety. Stop on ambiguous intent. Keep SQL as a reviewed local change with manual apply order and rollback notes.
6. From backend run node --test test/glaTaskCore.test.js for relevant offline checks. Use node --test test/glaTaskSqlIsolated.test.js only with the isolated GLATASK_PGLITE_PATH configured. Browser suites belong in the configured container or CI using synthetic accounts. Report commands, results, changed files, remaining risks and open IDs. Reconcile every ID before sign-off.

# People and access | context, admin/config, gla_task_admin_config_rpc.sql, docs/GLATASK_WORKBOOK_MAPPING.md

A01 Who may enter Gla Task? Only signed-in active staff with a Gla Task role. A global admin with the Employee task role gets Employee rights only. Test direct page and data access after deactivation.
Decision: Keep
Owner: People who are accessing the portal, Glatask will be visible by anyone with the correct authorized sign in, and when they sign in Glatask only show their side of the portal

A02 Who controls roles, categories and manager links? Only the Gla Task admin. Should changes be available in the app or through a separate setup process? Name the administrator and backup.
Decision: Written answer
Owner: Roles, categories and manager are all updated by the admin. When adding a new role, it will be updated by the admins in the users (Which is currently only to be seen by the Admins)

Changes should be in the app for the managers to choose who can work under whom and Single person can be assigned under multiple managers, so the managers basically chooses who works under them

A03 Which categories belong to each manager? Check Subhadeep → Performance, Abhishek → E-Commerce, Trishita → Socials, Sweta → Operations including Design. Technology uses explicit links only. List changes.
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
| To Approve 		Employee:Show only if a pending task is explicitly assigned to them for review; otherwise hide | Manager: Show, including an empty state when there’s nothing to review | Admin: Show all pending submissions |

# Giving work | context, POST tasks, populateForm, filterRecipients, create

B01 Employee E creates a task. Allow E to choose only E, in an eligible category. Reject a coworker even if the request is sent directly. Which categories apply if E has no manager?
Decision: Keep
Owner: Everyone Must Have Managers other than the Admins, tech Guys and Managers

Anshul will be the handler if someone has no manager

B02 E submits a self-created task with valid proof. Complete immediately with no reviewer, no approval queue and no approver field. If review is needed, specify who chooses between two linked managers.
Decision: Keep
Owner: If E completes the task which E self-assigned, and also E has 2 managers, while assigning the task E have to select under which manager they are doing the work, For Example: Work can be operations or design but not both at the same time, so the category E selects with, that categories manager will get the notification and will be able to see the work details that E self assighned

B03 Manager M assigns to E in Operations. Require an active M–E Operations link and M's category access. Reject the same pair in Socials without that link. M reviews.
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

- What’s the maximum task-name length?
  Can be long

- What’s the maximum estimate, and is it entered in minutes, hours, or either?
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
- Reassigned tasks remain in the original giver’s Assigned by Me section, showing the current assignee.
- Completed and cancelled tasks remain accessible through their respective tabs.
- Admins see only tasks they personally assigned in Assigned by Me. Company-wide tasks remain accessible through Team Tasks.
- My Tasks remains the default landing section for all roles.

The purpose of each section is clear:

- My Tasks — What do I need to do?
- Assign Task — What new work do I want to give?
- Assigned by Me — What work have I given to others?
- Team Tasks — What is everyone working on?
- Team Workload — How much work does everyone have?
- To Approve — What work requires my approval?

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
Owner: —

# Working and submitting | my-tasks, tasks/:id/actions, openSubmissionDialog, start, pause, resume, stop_for_submission, submit

D01 Only the current worker can start new work or resume paused or returned work. Starting creates one running session and moves to In progress. Block work while waiting, completed or cancelled.
Decision: Keep
Owner: —

D02 E starts task X, then starts Y in another tab. Block Y until X stops. A repeated Start on X must never double-count time. Can two different workers run separate tasks simultaneously?
Decision: Keep
Owner: A user can only work on one task at a time, starting time on task Y will pause the ongoing timer on task X

D03 Start at 10:00, pause at 10:20, resume at 10:35 and stop at 10:45. Record 30 minutes. Paused work stays In progress. What should happen after refresh, logout, overnight or loss of connection?
Decision: OPEN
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
Decision: OPEN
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
2. The task immediately disappears from the previous reviewer’s To Approve section and appears in the new reviewer’s To Approve section.
3. The new reviewer becomes the designated approver for the current submission and all future resubmissions, unless the Admin delegates it again.
4. The previous reviewer loses approval authority but retains any access permitted as the original task giver.
5. The worker sees the updated approver’s name. The task remains Waiting for Approval.
6. Notifications should be sent to:
   - New reviewer — “A task has been delegated to you for approval.”
   - Previous reviewer — “This task has been reassigned to another reviewer.”
   - Worker — “Your task’s approver has been changed to Manager M2.”
   - Original task giver — “The reviewer for your assigned task has been changed to Manager M2.”
7. If one person holds multiple roles, they receive only one notification for the delegation.
8. The delegation must preserve all previous submissions, proof, feedback, deadlines, recorded working time and task history.
9. The activity history must record the previous reviewer, new reviewer, Admin who delegated, reason, date and time.
10. Delegation must not affect the worker’s performance or efficiency calculations.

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
Decision: OPEN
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
Owner: 1. Manager N — Can see the task name, category, task giver, assigned employee, deadline, estimated time and current status through authorised team views. Cannot see actual working time, live timer, session history, worker breakdown or efficiency.
2. Employee E — Can see their assigned task details, estimated time, deadline, submission history and reviewer feedback. Can see whether the timer is running or paused and use the appropriate controls, but cannot see elapsed time, session duration or efficiency.
3. Delegated reviewer — Can see task details, execution links, submission timestamps, previous attempts, feedback and information required to approve or request changes. Cannot see actual working time, live timer, session history, worker breakdown or efficiency.
4. If Manager N becomes the delegated reviewer — N gains review permissions only. Delegation does not grant access to performance or timer data.

G03 One new task of 30 min, one overdue running task of 60, one waiting task of 15 past its deadline, one completed and one cancelled. Expect 3 pending, 1 pending approval, 1 overdue and 105 estimated minutes. Which totals should change?
Decision: Keep
Owner: Correct

G04 Original estimate 60 min, revised to 90, actual work 45 + 30 min by two people including rework. Completed efficiency = 60 ÷ 75 × 100 = 80%. Specify attribution, rounding, values above 100% and missing time. Hide before completion?
Decision: Keep
Owner: 1. Efficiency should be calculated using the formula (Original estimated time ÷ Total actual working time) × 100.
2. Always use the original estimate of 60 minutes for efficiency calculations. The revised estimate of 90 minutes should only be used for workload planning.
3. Total actual working time should include all valid working sessions across all workers, including rework. Paused time and time spent waiting for approval should be excluded.
4. Employee E1 worked for 45 minutes, contributing 60% of the total working time. Employee E2 worked for 30 minutes, contributing 40%. Both contributions must remain recorded separately, even after reassignment.
5. The total actual working time is 75 minutes. Therefore, the final efficiency is (60 ÷ 75) × 100 = 80%.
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
15. If an individual employee is selected, recorded effort should include only that employee’s contribution, even if multiple employees worked on the same task.
16. Clearing all filters should restore the complete authorised workload and summary totals.
17. Recorded effort, live timers and individual working time breakdowns should remain visible only to the original task-giving manager and GlaTask Admin.

# Notifications and reliability | notifications, tab-cues, services/socket.js, gla_task_emit_due_reminders, connectRealtime

H01 Who receives each bell alert? Assignment → worker and giver. Submission → reviewer and giver. Changes → worker. Approval → worker and giver. When roles overlap send one per person. Specify self-work exceptions.
Decision: Keep
Owner: Assignment → worker
Submission → Assigned by manager will see the submission
Approval → worker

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
Decision: OPEN
Owner: Old notices should disappear after every 5 days
Should the reviewer get a separate overdue reminder? - YES

1. Task deadline and overdue reminders should stop immediately when the task enters Waiting for Approval, Completed or Cancelled status.
2. Previously generated notifications should remain visible in the notification panel for the existing five-day visibility period. They should not be deleted from the database.
3. Old overdue notifications should reflect the task’s current status when opened, preventing confusion about whether action is still required.
4. The worker should not receive overdue reminders or be penalised while waiting for the reviewer’s decision.
5. The reviewer should receive a separate Pending Approval Reminder if the submission remains unreviewed for more than 24 hours.
6. Pending Approval Reminders should repeat once every 24 hours until the reviewer approves the task, requests changes or the task is cancelled.
7. If approval responsibility is delegated, reminders should stop for the previous reviewer and continue for the newly assigned reviewer.
8. If the reviewer requests changes, the task should move to Needs Changes, and the worker should immediately receive a rework notification containing the reviewer’s feedback.
9. If the original deadline has not passed, existing deadline reminder rules should resume.
10. If the original deadline has already passed, the reviewer should provide a revised submission deadline while requesting changes. The worker should receive reminders based on the revised deadline.
11. The original deadline must remain stored for historical reporting and audit purposes.
12. Rework should not retrospectively make an originally on-time submission appear late.
13. Once the worker resubmits, worker deadline and overdue reminders should stop again, and the reviewer’s 24-hour approval reminder cycle should restart.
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
13. Older unread notifications should not contribute to the current notification bell’s unread count.
14. Notification read status should remain saved across page refreshes, logout, login and different devices.
15. Each user should only be able to view and manage their own notifications.
16. Marking a notification as read should not affect task status, approval status or sidebar notification indicators.
17. If no notifications exist within the five-day period, display “No notifications in the last five days.”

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
7. The second reviewer should receive the message “This submission has already been reviewed or updated by another user. The latest task details have been loaded.”
8. The portal should automatically reload the latest task status, submission details, reviewer decision and feedback.
9. The second decision must not overwrite the first decision or generate additional notifications.
10. Task creation, submission, approval, status updates, activity history and related notification records should be saved within a single database transaction for each operation.
11. If any part of an operation fails halfway, the entire operation should be rolled back to its last successfully saved state.
12. If the database confirms that the save failed, display “Unable to save your changes. Please try again. Your entered information has been preserved.”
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
2. Assignment: M assigns E an Operations task called “Prepare today’s dispatch summary,” estimated at 60 minutes, due at 4:00 PM. The M–E Operations link is active, and M has access to the Operations category.
3. 10:00 AM — Task assigned: M submits the assignment. E sees it in My Tasks and Team Workload. M sees it in Team Tasks and Team Workload. E receives an assignment notification.
4. 10:10 AM — Work starts: E opens the task from My Tasks and starts the timer. The task shows as in progress. In progress can be seen by M in the team Workload.
5. 10:35 AM — Work pauses: E pauses the timer to handle another matter. The work session records 25 minutes. M can see status changed from In progress to Paused.
6. 11:00 AM — Work resumes: E resumes the task timer and continues working. M can see again the In progress in the status
7. 11:35 AM — Work is submitted: E submits the execution link before the 4:00 PM deadline. The timer stops. The task appears in M’s To Approve section, and M receives a submission notification. E sees the task as waiting for review.
8. 11:50 AM — Review is completed: M opens the To Approve and approves it. E and M see the task as completed; E receives an approval notification.
9. Final numbers: The task estimate was 60 minutes. E recorded 60 minutes: 25 minutes before the pause and 35 minutes after resuming. The estimate-to-actual difference is 0 minutes. The task was submitted before its deadline. 100% Efficiency
10. Alerts sent: E receives an assignment notification and an approval notification. M receives a submission notification. No overdue alert is sent



Second Example----------------------------------------------------------------

1. People — Manager M gives the task to Employee E. Manager M is also the reviewer.
2. Assignment — M assigns E a Socials task called “Create three Instagram creatives for the upcoming sale,” estimated at 120 minutes, due at 5:00 PM. Both have an active Socials link, and M has access to the Socials category.
3. 10:00 AM — Task assigned — E receives an assignment notification. The task appears in E’s My Tasks and team workload,  and M’s Team Tasks and Team Workload.
4. 10:30 AM — Work starts — E clicks Start. The timer begins, and the task status changes to In Progress.
5. 11:30 AM — Work pauses — E pauses the task to attend a meeting. The system records 60 minutes of work.
6. 12:00 PM — Work resumes — E resumes the task and continues designing.
7. 1:00 PM — First submission — E clicks Submit, the timer stops, and E provides the execution link. Total recorded working time is 120 minutes. The task status changes to Waiting for Approval.
8. 1:15 PM — Changes requested — M reviews the creatives through To Approve and requests changes with the feedback “Change the background colour and increase the discount text size.” E receives a rework notification. The task status changes to Needs Changes.
9. 2:00 PM — Rework starts — E resumes the task. The timer continues accumulating time against the same task. The original estimate remains 120 minutes but when redoing the work the timer counts from 120 and increases
10. 2:30 PM — Second submission — E completes the corrections and submits the updated execution link. The timer stops. Both submission versions and the previous feedback remain available in task history. M receives another submission notification.
11. 2:45 PM — Final approval — M reviews and approves the corrected creatives. The task status changes to Completed. E receives approval notifications.
12. Final numbers — M can see the following performance details in Team Workload.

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



13. Alerts sent — The expected notification history includes the following.

| Notification | Employee E | Manager M |

| Task assigned | Yes | Yes |
| First submission | No | Yes |
| Changes requested | Yes | No |
| Second submission | No | Yes |
| Task approved | Yes | No |
| Due today reminder | Yes* | No |
| Overdue reminder | Yes | No |

Due today reminders depend on the scheduled reminder check while the task is eligible.

14. Final screen state — The task moves to E’s My Tasks → Completed, disappears from M’s To Approve, and remains available in Team Tasks and Team Workload with its recorded history.

J02 Give one situation that must never happen. Include who tries what, the message they should see and which data must stay unchanged or private.
Decision: Written answer
Owner: 1. People — Manager M belongs to Operations and Employee E belongs to both Operations and Socials.
2. Existing permissions — M has access to both categories but has an active manager–employee link with E only in Operations.
3. Attempt — M tries to assign E a Socials task called “Prepare Instagram campaign creatives,” estimated at 90 minutes and due at 5:00 PM.
4. Expected behaviour — E should not appear in M’s recipient dropdown when Socials is selected.
5. Backend restriction — If M still attempts to submit the assignment through a direct API request, the backend must reject it and the frontend will not show up if the person doesn't have a link.
6. Error message — “You are not authorised to assign tasks to this employee under the selected category.” But in the first hand this should not even happen.
7. Data that must remain unchanged
   - No new task is created.
   - No existing task is modified.
   - No workload or estimated time is added.
   - No notification is generated.
   - No manager–employee relationship is created or modified.
8. Data that must remain private
   - E’s private Socials task links.
   - Execution links and submission history for unrelated tasks.
   - Recorded working time and efficiency for tasks M is not authorised to monitor.
   - Private feedback and comments.
9. Final outcome — M can continue assigning Operations tasks to E but cannot assign Socials tasks until the appropriate relationship is established by the GlaTask Admin

J03 What did we miss? List any missing rule, exception or screen and a concrete example. Separate required corrections from future ideas. Which question IDs must pass before rollout?
Decision: Written answer
Owner: ### 1. Employee starts two tasks simultaneously
- Attempt: Employee E is working on Task A and tries to start Task B without pausing Task A.
- Message: “You already have an active task. Pause it before starting another.”
- Must remain unchanged: Task A continues running, Task B remains unstarted, and no overlapping working time is recorded.

### 2. Employee approves their own submitted task
- Attempt: E tries to approve a manager-assigned task that E completed.
- Message: “You cannot approve your own submission.” OR Those frontend buttons are not shown to the 
- Must remain unchanged: The task remains Waiting for Approval, and the designated reviewer/maanager retains approval authority.

### 3. Employee changes an assigned deadline
- Attempt: E tries to extend the deadline or increase the estimated time of a manager-assigned task.
- Message: “Only the task giver or GlaTask Admin can modify this information. You may request a change.” OR The frontend will not be there or the button will not be visible so that E can access
- Must remain unchanged: Original deadline, current deadline, estimated time and performance calculations.

### 4. Manager accesses another manager’s private task details
- Attempt: Manager M1 tries to open a task assigned by Manager M2 in which M1 has no involvement.
- Message: Yes managers can see each managers work, tasks and every information
- Must remain private: Task links, execution links, comments, feedback, submission history and recorded working time.

### 5. Employee submits a task without an execution link
- Attempt: E clicks Submit without providing a valid execution link.
- Message: Can Submit without valid Link

### 6. Manager requests rework without feedback
- Attempt: M clicks Request Changes without explaining the required corrections.
- Message: “Please provide feedback before requesting changes.”
- Must remain unchanged: The task remains Waiting for Approval, the submission remains pending, and no rework notification is sent.

### 7. Employee manipulates recorded working time

- Attempt: E tries to manually reduce recorded working time to improve their efficiency. (This should not be possible)
- Must remain unchanged: Session timestamps, total working time, efficiency and historical records.

### 8. Duplicate task creation
- Attempt: M accidentally clicks Assign Task twice because of a slow internet connection.
- If the Task Name is similar then Message: “This task has already been assigned successfully.”
- Must remain unchanged: Only one task, one workload entry and one assignment notification per intended recipient should exist.

### 9. A completed task is modified without authorisation
- Attempt: E or M tries to reopen or change a completed task without Admin permission.(Not possible because completed tasks will be only read only)
- Message: “Only the GlaTask Admin can reopen or modify a completed task.”
- Must remain unchanged: Completion status, approval details, execution links, recorded effort and efficiency.

### 10. Previous work history disappears after reassignment
- Attempt: M reassigns a task from E1 to E2 after E1 has already worked for 60 minutes.
- Message: “Task reassigned successfully. Previous work history has been preserved.”
- Must remain unchanged: E1’s recorded 60 minutes, previous submissions, comments and activity history. E2’s individual working time starts at zero.

### 11. Rework resets the original estimated time
- Attempt: E receives a rework request after spending 120 minutes on a task estimated at 120 minutes.
- Message: “Changes requested. Additional working time will be recorded against the existing task.”
- Must remain unchanged: Original estimate, previous working sessions, submission history and reviewer feedback. Rework time must accumulate.

### 12. Employee accesses another employee’s performance
- Attempt: E1 tries to view E2’s actual working time, efficiency or individual performance statistics.
- Message: Can see everyones overall efficviency rather than a single task efficiency
- Must remain private: Actual working time, timer history, efficiency and individual performance metrics.

### 13. Manager assigns work to a deactivated employee
- Attempt: M tries to assign a new task to E after E has left the company. (This should not be possible logically, cant select a person in dropdown when the user is inactive)
- Message: Not Applicable
- Must remain unchanged: Existing task history, previous performance records and completed submissions. No new task should be created.

### 14. Employee receives an overdue penalty because of reviewer delay
- Attempt: E submits a task at 3:30 PM before the 4:00 PM deadline, but M approves it the following day.
- Expected display: “Submitted on time. Awaiting approval.”
- Must remain unchanged: E’s on-time submission record, actual working time and efficiency. Reviewer delay must not count against E.

### 15. A network failure causes loss of recorded work
- Attempt: E works for 45 minutes and accidentally closes the browser or loses internet connectivity.
- Expected display upon return: “You have an active work session. Resume viewing or pause the task.”
- Must remain unchanged: The saved session start time, previously recorded sessions and task progress. Refreshing or reopening the portal must never reset the timer.
```

</details>
