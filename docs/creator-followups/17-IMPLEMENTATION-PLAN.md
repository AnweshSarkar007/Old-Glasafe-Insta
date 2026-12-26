# 17 IMPLEMENTATION PLAN

> **Historical plan; current owner instructions supersede this document.** Implementation is already underway. Continue the local redesign against the current worktree and decision log; do not wait for another implementation request. Previously authorized Creator SQL must be applied and verified only against the main GLASAFE database. Do not run synthetic/disposable database rehearsals or branches. Do not deploy or perform browser checks; the owner will do those. Do not drop legacy backup tables without completed reconciliation and separate authorization. For current status use `00-INDEX.md`, `16-MIGRATION-AND-ROLLBACK.md`, `22-IMPLEMENTATION-PROGRESS.md`, and `24-DATA-TRANSFER-MAP.md`.

## Master prompt for the implementing model

> Read 00, 20 and 21 first. Treat owner answers and confirmed decisions as requirements. Use 02 to locate code and check current files for drift. Never infer consent from a proposed resolution. Complete independent tasks in order. For each task inspect current callers and existing tests, implement the complete change, verify its acceptance case, report affected files and evidence, and update the coverage row. Never fabricate passing results. Preserve unrelated work. No external messaging, deployment or push. Apply SQL only when authorized and only to main GLASAFE under the current owner direction; no synthetic database rehearsal. Stop and report if data integrity cannot be demonstrated.

## Execution protocol

Use one Express service and the existing inline page. Unless otherwise specified, UI names refer to frontend/influencer-followup.html, service names to backend/services/influencerCore.js, HTTP to backend/server.js, SQL to backend/sql/. Read 03 for historical baseline context and the current decisions/status before each ID. Every task depends on its data owners and authorization rules. The migration rehearsal steps in 08 and 16 are historical and prohibited by the current owner instruction; use main-only migration application/postflight where an authorized SQL change is needed. The order below is a work sequence, not a sequence of live releases.

For each slice apply 06 guards, 07 fields, 08 transaction boundaries, 09 route/payload/errors and 10 UI rules. Keep draft and committed state separate. Pair tests in 18 with matching existing suites in 02. If a slice fails, isolate its edits and keep prior data readable. Revert only its own unshipped changes. Use 16 for any rollout failure. Update corresponding docs and 21 with observed evidence.

### T01 — Scope

- Start at setWorkspaceTab. Resolve the applicable shared rules before affected behavior.
- Instagram only, including agencies, ambassadors and UGC. Replace fragmented operations with one workspace. Prioritize active work and unpaid items.
- Verify A01. Open one common Work List, see unfinished content and unpaid items independently.

### T03 — Access

- Start at authCore.js, frontend/users.html, backend/server.js guards. Resolve D1 before affected behavior.
- View and Edit only for employees. Show all records, prices and downloads. Admin full access subject to no self-approval. Flag inactive handlers until resolved.
- Verify A03. View sees another handler's prices. Direct write denied under D1. Inactive handler warning persists on open work.

### T04 — Identity

- Start at createCreatorProfile, updateCreatorProfile, backend/scripts/import-influencer-csv.js. Resolve D9, D13 before affected behavior.
- Stable ID, multiple accounts and preserved old handles. Prevent duplicates, support merge and pre-contact profiles. No profile edit ledger or metric history. Field rules in 07.
- Verify A04. Rename without changing previous work snapshot. Concurrent duplicate inserts produce one creator. Blank optional name sorts by handle.

### T08 — Brief

- Start at submitCreateWork, create_creator_work. Resolve D9, D13 before affected behavior.
- Manual name and brief before assignment. Optional deadline, independent multiple products and deliverables. No cloning, inherited terms or warning for concurrent works. Preserve per-creator numbering and archive cancellations.
- Verify A08. Save empty-assignment brief, assign later, cancel and retrieve history without renumbering other works.

### T02 — Accountability

- Start at createCreatorWork, normalizeProfile. Resolve D13 before affected behavior.
- Influencer Marketing and Founder. Social or Performance belongs to work. Separate finder, recorder and responsible handler. Handler follows up on delivery and unpaid work. Only the Founder confirms payment.
- Verify A02. One person has concurrent Social and Performance works under different handlers with original finder intact.

### T09 — Assignment

- Start at saveCreatorWorkAssignment, reassignCreatorWork. Resolve D1, D13 before affected behavior.
- Select handler independently. Record old and new IDs, actor and time. No reason, acknowledgement, alerts or implicit transfer of remarks. Retain credit.
- Verify A09. Switch handler without changing creator, past offer actors or follow-up ownership.

### T05 — Relationship

- Start at listCreatorProfiles, creatorWorkCurrentStatusKey. Resolve D14 before affected behavior.
- Derive Currently Working from any active assignment, Previously Worked from finished content with none active, otherwise Not Worked Yet. Rejection or cancellation alone never qualifies. Blacklist warns without blocking.
- Verify A05. Older active work wins. Only delivered unpaid work shows Previously Worked plus Payment pending.

### T19 — History

- Start at getCreatorWorkHistory, renderSplitCreatorWorkHistory, delete_influencer_with_followups. Resolve D7, D9 before affected behavior.
- Archive eligible terminal works only; keep creator profiles available. Preserve assignments, cancellations, rejections, work history, negotiation, rights, Founder decisions, documents and dossier. No administrator rewrite.
- Verify A19. Retrieve creator history and download original evidence; terminal-work archival follows T19. No payment file version browser or deleted follow-up content.

### T07 — Follow-ups

- Start at saveFollowup, loadSplitCreatorFollowups. Resolve D9, D14 before affected behavior.
- Work remarks and independent scheduled items in IST. Optional channel, contact and next date. Record authors, completion actor and original schedule. Edit, remove, reopen and reschedule. No attachment, required topic, price mutation, transfer or automatic closure.
- Verify A07. Reschedule A, complete B, reopen B. A retains original date. Price text changes no offer. No standalone tab.

### T11 — Approach

- Start at normalizeApproachQuote, updateCreatorApproach. Resolve D3, D8, D11, D14 before affected behavior.
- Optional concept, concept link and script link on work. After assignment capture date, multiple channels, evidence, itemized quantities and prices or package, barter and original rights. Lock submitted first quote. Allow rejection.
- Verify A11. Draft editable, submitted quote immutable even by direct API. Two deliverable types and package do not double count.

### T12 — Negotiation

- Start at saveNegotiation, normalizeCreatorWorkflowNegotiation. Resolve D2, D3, D4 before affected behavior.
- Fixed 30% and ₹15,000 rule subject to D2. Suggest first offer. Unlimited immutable party-attributed rounds, optional remarks, no round proof. Employee cannot exceed opening. Allow voluntary escalation. Require agreement on identical terms.
- Verify A12. Round 51 succeeds. A higher counter within opening allowed. Internal approval alone cannot unlock Execution.

### T13 — Founder requests

- Start at renderFounderDecisionQueue, listCreatorFounderDecisionQueue, decideCreatorWork. Apply confirmed D5. Resolve D1, D2, D4, D7, D12, D15 before affected behavior.
- Quotation, rights, final payment and defined exceptions. Every independent pending request across all works. Open directly at decision with full history and optional creator details. Withdraw quotation before revising. No expiry or turnaround report.
- Verify A13. Two works plus two rights requests remain individually visible. Decision removes exactly one. Losing actor sees winner, outcome and time.

### T14 — Counteroffers

- Start at submitCreatorWorkTeamResponse, respondToCreatorWorkOffer. Resolve D4 before affected behavior.
- Founder counter reopens negotiation. Preserve prior decisions in payment history. Handler records creator acceptance, refusal or further offer. Unlimited exchanges, no deadline. Show chronological actors.
- Verify A14. After counter, old acceptance remains visible but cannot unlock Execution. Confirm the exact new price.

### T15 — Execution

- Start at normalizeCreatorExecution, updateCreatorExecution. Resolve D3, D8, D14 before affected behavior.
- After agreement, one final contract upload, one dispatch, editable catalog prices and custom products, address, optional courier/AWB. Freeze prices on dispatch. No resends, tracking integration, RTO or dispatch-derived deadlines.
- Verify A15. Custom item plus edited catalog product recalculate. Later catalog changes have no effect. Replacement contract refused.

### T16 — Content

- Start at openCreatorWorkDetails and the work-scoped content APIs. D14 is resolved: no-product skips physical product dispatch, while quoted creator content remains independently deliverable.
- Execution minimum is contract, products and dispatch date. Independent delivery per video, feedback and revisions, multiple publication links and dates. Review happens outside. No media storage, internal approvals or performance analytics.
- Verify A16. Two of three delivered leaves content pending; the third completes content without a publication requirement. Payment may still reach zero before content completion under D6/A17 (owner clarified 2026-12-17).

### T17 — Payment

- Start at saveCreatorPaymentDraft, markCreatorPaymentDone in both layers. Apply D5 invoice/approval requirements; D6 supersedes D5's earlier no-pre-delivery payment wording and allows final settlement before content completion. Resolve D1, D7, D8, D11 before affected behavior.
- Payment drafts may be prepared early. Require saved Execution, invoice and Founder approval. D6 permits repeated partial and final payments before or after content delivery; only the Founder marks each authorized amount paid. Track outstanding balance and block completion while it is positive. No tax, proof, refund or separate AD Rights payment-event workflow.
- Verify A17. Allow multiple Founder-authorized payments before or after content delivery, including reaching zero before all content is delivered. Positive balance shows Partially Paid; zero shows Fully Paid. Reject handler Mark Paid. Block work completion while a balance remains. A retry cannot duplicate a payment.

### T18 — AD Rights

- Start at requestPaymentAdRightsApproval, prepareAdRightsInvoices, decideAdRightsApproval. Resolve D3, D7, D8, D10, D15 before affected behavior.
- Original included rights and later work-level purchases. Multiple overlapping positive whole-month entries with rate and execution link. All require approval. No withdrawal, edits to rejected entries, expiry or advertising tracking. No new work or reopening for renewals.
- Verify A18. Two renewals on completed work have independent decisions. Reject one permanently; approve the other with its own invoice set attached before approval. The rejected request cannot be reopened. Cancelled and rejected work are blocked.

### T22 — Documents

- Start at backend/server.js upload handlers at baseline lines 574, 667, 742, 799 and file routes 868–901. Resolve D1, D7, D8 before affected behavior.
- Multiple image/PDF files, preview, download, type, uploader and time. Preserve input on failed upload. Preserve archived files. Leave historical gaps unknown.
- Verify A22. Retry failed upload without duplicate binding. Existing file inaccessible remains unknown. Viewer and replacement rules follow D1/D8.

### T06 — Directory

- Start at renderSplitCreatorDashboard, openSplitCreatorWorkHistory. Resolve the applicable shared rules before affected behavior.
- Alphabetical rows with name, handle, city, relationship and total, active, finished and rejected counts. Search name, handle, phone. Filter category and final rate. No retained filters, prices, reminders or actions on row. All works inside profile.
- Verify A06. Click anywhere or press Enter to open profile, then one work. Filter across page boundaries. One Excel row per creator.

### T10 — Work list

- Start at renderCreatorWorkDirectory, openCreatorWorkDetails. Resolve D14 before affected behavior.
- Date created, title, team, status with age, handler and creator. Filter stage, handler, team, date, cost and creator. Highlight overdue. Only current work opens, creator links to directory detail. No bulk edits.
- Verify A10. Open #2 without #1 details. Update status and counts after save without reload.

### T21 — Remove notifications

- Start at setFounderApprovalNotification, refreshFounderApprovalNotification, getFounderApprovalCount. Resolve D12 before affected behavior.
- Remove Creator notification code. Retain actionable queues as work data. No reminders, escalation or GlaTask coupling.
- Verify A21. No Creator notification timer, badge fetch or event. Queue still opens correct pending requests.

### T23 — Usability

- Apply section 10 to every UI task from the first screen onward. Review the list, details and approval screens with realistic names, amounts, empty states, errors and long histories. Record the first-use walkthrough in A23 before claiming usability is verified.

- Start at setWorkspaceTab, patchCreatorWorkDirectory, invalidateCreatorWorkHistoryCache. Resolve D12 before affected behavior.
- Three primary tabs, shared landing, web-first, drafts and autosave, unsaved warning, immediate refresh. Avoid extra tabs, calendar and Kanban.
- Verify A23. Draft survives navigation, final action never autosaves, returning to list preserves context until user leaves.

### T20 — Reports

- Start at downloadCreatorWorksCsv, creator profile export, creatorFormsPrintFollowups. Resolve D6, D10, D11 before affected behavior.
- Employee closing ratio, savings, averages and deadline performance. Social versus Performance spending. Custom dates by invoice, exclude cancelled and rejected. Creator work PDF and directory Excel. No Founder/P&L integration or extra KPI dashboards.
- Verify A20. Date boundary in IST, zero quote, missing dates and two voices in a negotiation handled as in 14.

### T25 — Exceptions

- Start at backend/test/influencer*.test.js and scenario matrix. Resolve D9 before affected behavior.
- Use the scenario matrix in 15 to settle competing rules. Unassigning a creator preserves the old deal. Rejection on one campaign does not blacklist future assignments.
- Verify A25. Run all 21 examples, recording unresolved decisions separately from passing results.

### T24 — Migration

- Start at backend/sql/creator_v2/ proposed, SQL inventory in 02. Resolve D9, D15 before affected behavior.
- Keep every record, stale unknowns, active work and pending decisions. No historic repricing, no external history import, one release and no legacy UI. Investigate two price approvals and one rights approval reported missing.
- Verify A24. Source IDs reconcile, no invented approval or reopened payment. Three discrepancies each have an evidence outcome.
