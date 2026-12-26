## 2026-12-22 - Enable Additional AD Rights on legacy approved work
- What: Fixed a disabled AD Rights action on older work. In addition to a normalized accepted offer, a work is now eligible when its Founder decision is approved and Team response is accepted, which covers older accepted workflows without accepted_offer_id. The database applies the same check before creating a draft.
- Files: backend/sql/creator_v2/080_creator_additional_rights_for_legacy_accepted_work.sql, frontend/influencer-followup.html, backend/test/influencerFrontend.test.js, PROJECT_BRAIN.md, CLAUDE.md.
- Verification: Focused frontend regression test confirms an approved and accepted legacy work enables and submits the create request. Live postflight confirms migration 080 and the approval/acceptance guard. No work or payment records were changed; no deployment.
- Commit(s): None.

## 2026-12-21 - Include Influencer Marketing handlers in work assignment
- What: The Work List assignment dropdown only accepted Social and Performance designations, excluding active Anjali Dash and Utsav Agarwal accounts. Added Influencer Marketing to the frontend and service validator, and updated the database reassignment RPC in migration 079.
- Files: backend/sql/creator_v2/079_creator_marketing_work_assignees.sql, backend/services/influencerCore.js, frontend/influencer-followup.html, backend/test/influencerCore.test.js, backend/test/influencerFrontend.test.js, PROJECT_BRAIN.md, CLAUDE.md.
- Verification: Focused assignment tests passed; live postflight confirmed migration 079 and the new designation check. Anjali and Utsav are both active employees with the Influencer Marketing designation. No work assignments were changed; no deployment.
- Commit(s): None.

## 2026-12-21 - Allow all Creator Payment handlers to record approved installments
- What: Followed up on Anjali’s report. Her account is active and has Creator Edit and Payment access, but the work is assigned to Yashvi, so the current-assignee-only rule hid settlement. Broadened the action to any active employee with Creator Edit and Payment access; Founder approval remains required.
- Files: backend/sql/creator_v2/078_creator_payment_access_settlement.sql, frontend/influencer-followup.html, backend/test/influencerFrontend.test.js, backend/test/influencerApi.test.js, PROJECT_BRAIN.md, CLAUDE.md, docs/creator-followups/28-UPDATE-INDICATORS-PLAN.md.
- Verification: Two focused tests passed for API permission and a Payment-access employee recording settlement on work assigned to someone else. Live postflight confirmed migration 078 and the database permission and Founder-approval guards. No payment records changed; no deployment.
- Commit(s): None.

## 2026-12-21 - Let assigned Creator handlers record approved payments
- What: Changed “Mark installment paid” so the current assigned handler can record settlement after Founder approval when they have Creator Edit and Payment access. Founders retain access. The API gates on Creator permissions, and migration 077 enforces active employee identity plus the current work assignment in the database RPC.
- Files: backend/sql/creator_v2/077_creator_assigned_handler_payment_settlement.sql, backend/server.js, frontend/influencer-followup.html, backend/test/influencerApi.test.js, backend/test/influencerFrontend.test.js, PROJECT_BRAIN.md, CLAUDE.md, docs/creator-followups/28-UPDATE-INDICATORS-PLAN.md.
- Verification: Two focused API and frontend tests passed. Live postflight confirmed migration 077 is recorded and both the current-assignee guard and Founder-approval guard are installed. No payment records were changed; no deployment.
- Commit(s): None.

## 2026-12-21 - Implement Creator update indicators and preload assignment options
- What: Applied migrations 072-076 for recipient-scoped work update cues, corrected the Founder decision source trigger, covered accepted offers without duplicating Founder counter cues, and added the exact pending Founder count across price, AD Rights and payment. Work List acknowledges only the selected work's current-assignment notification IDs after successful detail rendering; assignment names and accounts load from a compact paged projection without a manual load-more control.
- Files: backend/sql/creator_v2/074_creator_work_payment_update_notifications.sql, backend/sql/creator_v2/075_creator_workflow_update_events.sql, backend/sql/creator_v2/076_creator_offer_acceptance_updates.sql, backend/services/influencerCore.js, backend/server.js, frontend/influencer-followup.html, docs/creator-followups/28-UPDATE-INDICATORS-PLAN.md, PROJECT_BRAIN.md.
- Verification: 5 focused frontend tests, focused count-service and admin-access tests, JavaScript syntax checks, and `git diff --check` passed. Live postflight verified all 10 intended triggers and `anon`/`authenticated` denial with `service_role` execution for both notification RPCs. No deployment or business-record mutation.
- Commit(s): None.

## 2026-12-21 - Plan Creator update indicators
- What: Documented separate semantics for per-work unread meaningful updates and the Founder Dashboard's count of pending actionable approvals. The plan reuses normalized decision and work-action boundaries plus assignment intervals, batches work-list cues, and clears handler cues only after a successful selected-work open.
- Files: docs/creator-followups/28-UPDATE-INDICATORS-PLAN.md, docs/creator-followups/00-INDEX.md, PROJECT_BRAIN.md, docs/WORKLOG.md.
- Verification: Reviewed current Creator work-list, approval-queue and decision flows; checked existing GlaTask tab-seen patterns and Creator assignment interval/audit tables. Planning only; no code or live database changes.
- Commit(s): None.

## 2026-12-21 - Apply Creator workflow database migrations
- What: Confirmed migration 069 was already recorded, applied 070 and then 071 to GLASAFE. The first Team offer avoids Founder review only when the opening Creator quote is at most INR 15,000, the Team offer is at most 30% of that quote, and the offer is below INR 15,000. Replaced four mojibake error labels with plain `Error:` text in Creator-facing pages.
- Files: backend/sql/creator_v2/070_first_team_offer_safe_zone.sql, backend/sql/creator_v2/071_first_quote_15k_gate.sql, frontend/cs-workspace.html, frontend/work.html, docs/creator-followups/11-CALCULATIONS.md, docs/creator-followups/20-DECISION-LOG.md, docs/creator-followups/27-WORKFLOW-RESOLUTION-PLAN.md, PROJECT_BRAIN.md, CLAUDE.md, docs/WORKLOG.md.
- Verification: Migration history lists 069 (`20261221100947`), 070 (`20261221115238`) and 071 (`20261221115709`). Read-only postflight confirmed the live quote cap, Team offer cap, 30% inclusive check and service-role-only execution; a read-only boundary matrix returned expected decisions for 10,000/2,500, 10,000/3,000, 10,000/3,001, 30,000/9,000 and 50,000/15,000. Frontend mojibake scan returned no matches; syntax and diff checks passed.
- Commit(s): None.

## 2026-12-21 - Investigate Creator saves, approval routing and delays
- What: Traced the network capture and reproduced missing and collapsed panels offline. Recorded the confirmed manual draft requirement and first Team price exception, with a proposed rollout and regression checks. Application and SQL behavior remain unchanged.
- Files: docs/creator-followups/27-WORKFLOW-RESOLUTION-PLAN.md, docs/creator-followups/20-DECISION-LOG.md, docs/creator-followups/00-INDEX.md, PROJECT_BRAIN.md, docs/WORKLOG.md.
- Verification: Mocked JSDOM probes with normal closed sections, a 130-profile assignment probe and offline validation of the 400 responses. Three of four focused Node tests passed. The existing assignment test at influencerFrontend.test.js:784 includes the Assign creator button in its text comparison. The separate probe successfully assigned a third-page creator. No live calls or deployment.
- Commit(s): None.

## 2026-12-21 - Stop repeated Approach autosave conflicts and defer Creator reads
- What: Approach autosave no longer schedules repeated stale-revision requests while a save is in flight, and it refreshes the current draft revision before one retry after a conflict. Creator List loads profile summaries page by page, while work creation avoids eager full-profile loading and an unnecessary Work List refresh.
- Files: frontend/influencer-followup.html, docs/creator-followups/26-READ-PERFORMANCE-PLAN.md, PROJECT_BRAIN.md, docs/WORKLOG.md.
- Verification: `node --check backend/services/influencerCore.js`, `node --check backend/server.js`, and `git diff --check` passed. Supabase logs confirmed repeated Approach `40001` stale-revision and `23514` immutable-submit errors. No database writes or deployment.
- Commit(s): None.
## 2026-12-21 - Remove redundant installment date input
- What: Removed the manual date field from the Add installment form and stopped storing/sending a user-entered handler date. The backend already records installment creation date in IST, while Founder marking paid records the actual payment timestamp automatically.
- Files: frontend/influencer-followup.html, backend/test/influencerFrontend.test.js, PROJECT_BRAIN.md, docs/WORKLOG.md.
- Verification: Focused installment autosave, historical-only, and partial-to-full settlement UI checks passed (3/3); `git diff --check` passed.
- Commit(s): None.

## 2026-12-21 - Clean up Founder payment approval controls
- What: Gave the payment approval table dedicated compact column sizing and wrapped invoice/decision controls with consistent gaps. Invoice buttons now use short numbered labels while exposing each filename in the title and accessible name; Approve and Reject have distinct emphasis.
- Files: frontend/influencer-followup.html, backend/test/influencerFrontend.test.js, docs/WORKLOG.md.
- Verification: Focused Founder dashboard/payment approval UI checks passed (2/2); `git diff --check` passed.
- Commit(s): None.

## 2026-12-21 - Fix Approach submit SQL ambiguity
- What: Traced the screenshot's PostgreSQL `42702` to the Approach submit RPC assigning `submitted_at` from a same-named PL/pgSQL variable. Renamed the local timestamp and qualified table-column references; applied migration `20261221100947` (`creator_approach_submit_ambiguity_fix`) to GLASAFE OPS.
- Files: backend/sql/creator_v2/038_creator_approach_negotiation_guard.sql, backend/sql/creator_v2/069_fix_approach_submit_ambiguity.sql, docs/WORKLOG.md.
- Verification: Confirmed the live function definition has no same-name timestamp assignment, ACL remains denied to `anon` and `authenticated` and granted to `service_role`, and the migration appears in the live migration list. Supabase health advisor reported no findings; existing unrelated security lint findings remain. `git diff --check` passed. No real work was submitted as a test.
- Commit(s): None.

## 2026-12-21 - Keep newly selected work visible in Work Details
- What: Work Details now refreshes cached profile history when it does not include the clicked work and reports a clear refresh error if the selected work is still absent. The selected work stays expanded while sibling work cards collapse to their title/status with an “Open this work” action.
- Files: frontend/influencer-followup.html, backend/test/influencerFrontend.test.js, docs/WORKLOG.md.
- Verification: Focused jsdom Work Details regressions passed (3/3), including stale cache refresh, collapsed sibling navigation and late response protection; `git diff --check` passed. No database changes or deployment.
- Commit(s): None.

## 2026-12-21 - Implement Creator loading optimizations
- What: Guarded Work Details against stale responses; made missing-deal payment reads safe; grouped Work List, approval, history and payment reads; removed hidden Work List profile loading and debounced text/cost filters. Founder approvals share one paged request across sections. Payment summary batches related reads and omits duplicate nested installments. Work History now uses a compact audit endpoint. User-provided localhost samples show `/audit` at 1.16 s/3.7 kB versus the old broad work endpoint at 5.22 s/72.2 kB, payment summary at 1.50 s versus 8.03 s earlier, and Work List at 1.41 s/136 kB versus 1.62 s/148 kB. These are uncontrolled DevTools comparisons.
- Files: backend/services/influencerCore.js, backend/server.js, backend/test/influencerCore.test.js, backend/test/influencerFrontend.test.js, frontend/influencer-followup.html, docs/creator-followups/26-READ-PERFORMANCE-PLAN.md, PROJECT_BRAIN.md, docs/WORKLOG.md.
- Verification: `node --check` for service/server; Creator core tests 81/81; focused checks cover payment summary, compact audit reads, no-deal balance, stale response, audit panel, Founder approvals, Work List and installment flow. The last full frontend run before the audit endpoint reported 16 failures tied to retired content-delivery and older UI/payload assumptions; see the performance plan. No live DB changes or deployment.
- Commit(s): None.

## 2026-12-21 - Investigate Creator loading delays
- What: Traced Work Details, Payments, Work List and Founder approvals. Recorded repeat requests, service read counts, a late response replacing the selected work and an error when no current deal exists. Proposed fixes and timing checks only.
- Files: docs/creator-followups/26-READ-PERFORMANCE-PLAN.md, docs/creator-followups/00-INDEX.md, docs/WORKLOG.md.
- Verification: Offline jsdom request and delayed-response probes, in-memory service read counts and repository SQL review. Chrome connection unavailable. No live timings, SQL, runtime changes or deployment.
- Commit(s): None.

## 2026-12-21 - Refine AD Rights approval work links
- What: Restyled the work detail action, execution link, and invoice control as a compact inline group, replacing the oversized default buttons and stacked links in the AD Rights approval table.
- Files: frontend/influencer-followup.html, docs/WORKLOG.md.
- Verification: Inline script parsing and git diff --check passed. No tests, browser checks, database changes or deployment were run.
- Commit(s): None.

## 2026-12-21 - Label AD Rights invoice upload
- What: Added a visible Upload AD Rights invoice heading and a short note above the file picker so handlers can tell which purchase the invoice belongs to.
- Files: frontend/influencer-followup.html, docs/WORKLOG.md.
- Verification: Inline script parsing and git diff --check passed. No tests, browser checks, database changes or deployment were run.
- Commit(s): None.

## 2026-12-21 - Keep installment entry visible
- What: The payment panel always displays the installment entry area for editable users, including an explicit unavailable state. Approved AD Rights remaining amounts are recalculated from active payable rows so a missing API summary field cannot hide the payment source.
- Files: frontend/influencer-followup.html, docs/WORKLOG.md.
- Verification: Inline script parsing and git diff --check passed. No tests, browser checks, database changes or deployment were run.
- Commit(s): None.

## 2026-12-21 - Remove redundant payment notices
- What: Removed the generic Founder approval reminder and stale legacy payment-status mismatch warnings from the Work Details payment panel to reduce vertical clutter.
- Files: frontend/influencer-followup.html, docs/WORKLOG.md.
- Verification: Inline script parsing and git diff --check passed. No tests, browser checks, database changes or deployment were run.
- Commit(s): None.

## 2026-12-21 - Include approved AD Rights in payment breakdown
- What: The payment summary and installment selector now identify post-work purchases by their Additional purchase kind, so approved purchases appear even when the API omits source metadata. Database RPCs continue to enforce payment eligibility.
- Files: frontend/influencer-followup.html, docs/WORKLOG.md.
- Verification: Inline script parsing and git diff --check passed. No tests, browser checks, database changes or deployment were run.
- Commit(s): None.

## 2026-12-21 - Clarify work and post-work AD Rights payments
- What: Replaced the cramped AD Rights history card with an expandable per-purchase agreed/paid/remaining breakdown. Work Details now uses one installment source selector for work or an approved post-work AD Rights purchase, keeps invoice and Founder approval handling on the selected payable, and shows compact paid history with date and payer name.
- Files: frontend/influencer-followup.html, backend/services/influencerCore.js, PROJECT_BRAIN.md, docs/WORKLOG.md.
- Verification: Inline script parsing, backend syntax check, and git diff --check passed. No tests, browser checks, database changes or deployment were run.
- Commit(s): None.

## 2026-12-21 - Add additional AD Rights to work payments
- What: AD Rights history now shows native purchase approval states and installment payment records. The Payments section lists each added purchase, includes Founder approved AD Rights in the combined agreed and paid totals, and lets handlers create its own installment there for Founder review.
- Files: frontend/influencer-followup.html, docs/WORKLOG.md.
- Verification: Inline script parsing and git diff --check passed. No tests, browser checks, database changes or deployment were run.
- Commit(s): None.

## 2026-12-21 - Simplify AD Rights approval rows
- What: Moved work details and the compact execution link into one Work cell, reduced the approval table width, and added clear spacing between Approve and Reject.
- Files: frontend/influencer-followup.html, docs/WORKLOG.md.
- Verification: Inline script parsing and git diff --check passed. No tests, browser checks, database changes or deployment were run.
- Commit(s): None.

## 2026-12-19 - Compact installment payments and use paid date
- What: Constrained the payment section to a compact width, removed the manually entered date from work and AD Rights installment forms, and use the system-recorded payment timestamp when an Admin marks an installment paid. Paid dates display as DD-MM-YYYY; Founder payment approvals show the request date instead.
- Files: backend/services/influencerCore.js, frontend/influencer-followup.html, docs/WORKLOG.md.
- Verification: Backend syntax, inline script parsing and git diff --check passed. No tests, browser checks, database changes or deployment were run.
- Commit(s): None.

## 2026-12-19 - Clarify Creator installment balances and statuses
- What: Payment summary now states the agreed work amount, paid amount, installments awaiting Founder approval or payment, drafts, and the amount that still needs an installment. Installment cards use plain status labels and no longer expose the internal creator/AD Rights allocation.
- Files: frontend/influencer-followup.html, docs/WORKLOG.md.
- Verification: Inline script parsing and git diff --check passed. No tests, browser checks, database changes or deployment were run.
- Commit(s): None.

## 2026-12-19 - Clarify payment handler and invoice upload fields
- What: Payment history now identifies the assigned handler beside the supplied payment date. Draft payable invoice controls have an explicit heading and explain that invoice files are required before Founder approval.
- Files: backend/services/influencerCore.js, frontend/influencer-followup.html, docs/WORKLOG.md.
- Verification: Backend syntax check, inline script parsing and git diff --check passed. No tests, browser checks, database changes or deployment were run.
- Commit(s): None.

## 2026-12-19 - Restrict AD Rights installments to new purchases
- What: Added a database guard and UI condition so payment installments can only be created for native Additional AD Rights purchases, never imported/original rights history.
- Files: backend/sql/creator_v2/068_creator_rights_installment_scope.sql, backend/services/influencerCore.js, frontend/influencer-followup.html, CLAUDE.md, PROJECT_BRAIN.md, docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md, docs/WORKLOG.md.
- Verification: Applied migration 068 to main GLASAFE OPS only (20261219132843). Postflight verifies the restriction is installed and the payable RPC remains service-role-only. Backend syntax, inline script parsing and git diff --check passed. No tests, browser checks or deployment were run.
- Commit(s): None.

## 2026-12-19 - Add installment payments for later AD Rights
- What: The original accepted work amount now has one installment amount field, with accepted-deal allocation applied internally. Approved additional AD Rights purchases can receive separate installment payables; each uses the existing invoice, Founder payment approval and payment-history flow, and is excluded from the original work balance. Paid AD Rights amounts remain included in Creator Spend.
- Files: backend/sql/creator_v2/067_creator_payables_for_additional_rights.sql, backend/services/influencerCore.js, frontend/influencer-followup.html, CLAUDE.md, PROJECT_BRAIN.md, docs/creator-followups/20-DECISION-LOG.md, docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md, docs/WORKLOG.md.
- Verification: Applied migration 067 to the main GLASAFE OPS database only (20261219132148). Postflight confirms the rights purchase link column, service-role-only create RPC grants, and a work balance view that excludes rights-purchase payables. Backend syntax, inline page-script parsing and git diff --check passed. No tests, browser checks or deployment were run.
- Commit(s): None.

## 2026-12-19 - Populate Creator Work Details quote cards
- What: Original Quote now uses the submitted Approach total, falling back to the opening Creator offer when no Approach quote is recorded. Negotiated Rate uses the accepted normalized offer total before legacy snapshot values.
- Files: backend/services/influencerCore.js, frontend/influencer-followup.html, PROJECT_BRAIN.md, docs/WORKLOG.md.
- Verification: Read-only main DB lookup confirmed the Test work has a round 1 Creator total of INR 70,000 and an accepted round 6 total of INR 33,000, while no Approach quote row was present. `node --check backend/services/influencerCore.js`, inline-script parsing and `git diff --check` passed. No tests, deployment or browser check were run.
- Commit(s): None.

## 2026-12-19 - Correct Creator stage indicators and add Execution video links
- What: Work History now derives Approach, Negotiation, Execution and Payment completion per normalized work; completed stages open view-only. Execution drafts accept up to 20 optional video links and show them after confirmation from the immutable snapshot. Applied Creator migration 066 to the main GLASAFE OPS database only.
- Files: frontend/influencer-followup.html, backend/services/influencerCore.js, backend/sql/creator_v2/066_creator_execution_video_links.sql, CLAUDE.md, PROJECT_BRAIN.md, docs/WORKLOG.md.
- Verification: Main DB postflight confirms the jsonb links column/default/check, new service-role-only RPC, removal of the old RPC signature, video links included in the confirmation snapshot, and zero invalid existing rows. `node --check backend/services/influencerCore.js`, parsing the page inline script with `vm.Script`, and `git diff --check` passed. No tests, deployment or browser check were run.
- Commit(s): None.

## 2026-12-19 - Remove the obsolete content-delivery gate from Execution
- What: Corrected Execution confirmation so it no longer requires Approach video rows or leaves work in the unused content-delivery stage. Applied Creator migration 065 to the main GLASAFE OPS database only; it preserves accepted/Founder approval and final contract requirements, snapshots execution details and marks confirmed work execution_complete.
- Files: backend/sql/creator_v2/065_creator_execution_independent_of_content_delivery.sql, CLAUDE.md, PROJECT_BRAIN.md, docs/WORKLOG.md.
- Verification: Main DB postflight confirms migration 065 is recorded, the obsolete trigger and trigger function are absent, the confirmation RPC has the updated definition, and execute privileges are limited to service_role. A separate contract-file guard security finding remains. Postflight found the latest Test work confirmed at 2026-12-19 18:26 IST with one final contract file and execution_complete status; no work-specific mutation was invoked by the agent. No deployment or browser check was performed.
- Commit(s): None.

## 2026-12-19 - Polish Additional AD Rights entry
- What: Redesigned the later AD Rights purchase area with a clear explanation, empty state, labeled responsive fields, and a compact submission action.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`.
- Verification: Backend and inline JavaScript syntax checks plus `git diff --check` passed. No browser checks, tests or database operations were run.
- Commit(s): None.

## 2026-12-19 - Fix multipart uploads through apiJson
- What: The shared API helper now lets the browser set multipart boundaries for FormData requests and turns unexpected HTML responses into a short readable error instead of displaying a server stack trace.
- Files: `frontend/js/premium-ux.js`, `docs/WORKLOG.md`.
- Verification: JavaScript syntax check and `git diff --check` passed. No browser checks, tests or database operations were run.
- Commit(s): None.

## 2026-12-19 - Use Approach total as Negotiation opening quote
- What: Approach shows its Creator Total as the opening Negotiation amount and blocks submission without a positive total. Offer history now exposes Approach status; UI and API block new offers until Approach is submitted and the Creator opening offer exists.
- Files: `frontend/influencer-followup.html`, `backend/services/influencerCore.js`, `docs/WORKLOG.md`.
- Verification: Backend and inline JavaScript syntax checks plus `git diff --check` passed. No tests, browser checks, database operations or deployment were run.
- Commit(s): None.

## 2026-12-19 - Allow closing Execution with unsaved changes
- What: Cancel now closes the work and discards unsaved local edits. OK attempts to save before closing; if saving fails, the dialog still closes and the last saved draft remains available.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`.
- Verification: Inline JavaScript syntax check and `git diff --check` passed. No browser checks or database operations were run.
- Commit(s): None.

## 2026-12-19 - Simplify Execution and remove content delivery UI
- What: Catalog product names now appear once; removed the retry and separate contract attach buttons by saving drafts and uploading contracts through their fields. Removed Content delivery UI and its status/export indicators; normalized payments remain available against accepted deal balance without a content-delivery prerequisite.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`.
- Verification: Inline JavaScript syntax check and `git diff --check` passed. No tests, browser checks, database operations or deployment were run.
- Commit(s): None.

## 2026-12-19 - Hide completed negotiation and style Execution form
- What: Negotiation entry controls are hidden after the offer is accepted. Reworked the editable Execution draft form into aligned fields, dispatch groups, product rows and action buttons.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`.
- Verification: Inline JavaScript syntax check and `git diff --check` passed. No tests, browser checks, database operations or deployment were run.
- Commit(s): None.

## 2026-12-19 - Use combined totals throughout Negotiation
- What: Negotiation offer entry, read-only values, Team counter-response, Founder counter-offer and offer history use Content amounts only. Later AD Rights are handled in the separate AD Rights section. Removed AD Rights fields and references from these negotiation flows; Approach remains the place for the creator quote breakdown.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`.
- Verification: Inline JavaScript syntax check and `git diff --check` passed. No tests, browser checks, database operations or deployment were run.
- Commit(s): None.
## 2026-12-19 - Use one total in Founder counter-offer
- What: Removed the separate AD Rights field from the Founder counter-offer dialog. The Founder enters a Content amount only; later AD Rights are handled in the separate AD Rights section.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`.
- Verification: Inline JavaScript syntax check and `git diff --check` passed. No tests, browser checks, database operations or deployment were run.
- Commit(s): None.
## 2026-12-19 - Move additional AD Rights actions into their section
- What: Removed the top-of-work `+` and `i` controls. Additional AD Rights purchases now has the entry fields, a clear history button, and saved purchase list. Terms can be prepared and retained in session storage while the work is awaiting approval; saving unlocks when an accepted offer exists, matching the server rule.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`.
- Verification: Inline JavaScript syntax check and `git diff --check` passed. No tests, browser checks, database operations or deployment were run.
- Commit(s): None.
## 2026-12-19 - Remove mislabeled payment history from work header
- What: Removed the �Payment history� disclosure from above workflow stages; it contained quotation rounds, not payments. Negotiation rounds remain in Negotiation, and actual installments remain in the Payments and outstanding balance section after Execution and content delivery.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`.
- Verification: Inline JavaScript syntax check and `git diff --check` passed. No tests, browser checks, database operations or deployment were run.
- Commit(s): None.
## 2026-12-19 - Simplify Approach quote and Founder totals
- What: Approach now labels quote rows Content 1, Content 2, etc., uses Content Price, and has one Add Content action. AD Rights are entered beside each Content item; the separate Add AD Rights action is removed. The Founder queue now shows only Creator Total and Our Total, both including any AD Rights.
- Files: `frontend/influencer-followup.html`, `backend/services/influencerCore.js`, `docs/WORKLOG.md`.
- Verification: Backend and inline JavaScript syntax checks plus `git diff --check` passed. No tests, browser checks, database operations or deployment were run.
- Commit(s): None.
## 2026-12-19 - Show both sides of Founder price breakdown
- What: The Founder price queue now compares Creator Content, Creator AD Rights and Creator Total against Our Content, Our AD Rights and Our Total. The API attaches the exact opening/current offer records to each request so the amounts are sourced from the correct party; legacy data without a split remains explicitly unitemized. The table uses the dashboard width with dedicated sizing for all ten columns.
- Files: `frontend/influencer-followup.html`, `backend/services/influencerCore.js`, `docs/WORKLOG.md`.
- Verification: `node --check backend/services/influencerCore.js`, inline page JavaScript syntax check and `git diff --check` passed. No tests, browser checks, database operations or deployment were run.
- Commit(s): None.
## 2026-12-19 - Compact Founder price approval table
- What: The Founder price queue no longer inherits the Work List's 1,600px minimum width or six-column sizing. Its eight columns use dedicated widths within a 1,450px desktop maximum, and decision actions can wrap.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`.
- Verification: Inline JavaScript syntax check and `git diff --check` passed. No browser checks, database operations or deployment were run.
- Commit(s): None.
## 2026-12-19 - Restore selected Creator workspace tab after refresh
- What: Creator List, Work List and Founder Decision Dashboard selection is stored per signed-in user in session storage and restored after authentication. Non-Founders fall back to Work List if a stale dashboard selection is present.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`.
- Verification: Inline JavaScript syntax check and `git diff --check` passed. No browser checks, database operations or deployment were run.
- Commit(s): None.
## 2026-12-19 - Break down Founder quotation amounts
- What: Founder price requests now show Creator Quotation, Our Content, Our AD Rights and Our Total as separate columns. AD Rights displays a dash when no charge is included; older requests without a recorded breakdown show �Not itemized� rather than an inferred content amount.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`.
- Verification: Inline JavaScript syntax check and `git diff --check` passed. No browser checks, database operations or deployment were run.
- Commit(s): None.
## 2026-12-19 - Replace native Founder counter-offer prompts
- What: Founder counter-offers now use a branded modal with work context, required content amount, optional AD Rights amount, and optional note instead of browser prompt dialogs.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`.
- Verification: Inline JavaScript syntax check and `git diff --check` passed. No browser checks, database operations or deployment were run.
- Commit(s): None.
## 2026-12-19 - Display normalized Founder request amounts
- What: Founder price requests now read opening and offered totals from normalized approval snapshots (`opening_total`, `total_amount`) as well as legacy field names. Truly absent historical amounts remain labeled as unrecorded.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`.
- Verification: Inline JavaScript syntax check and `git diff --check` passed. No browser checks, database operations or deployment were run.
- Commit(s): None.
## 2026-12-19 - Load Founder approval queue within API page limit
- What: The Founder approval queue now requests 50 records per page, matching the API maximum. The prior 100-row request returned �Invalid page size or offset� and hid pending requests.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`.
- Verification: Inline JavaScript syntax check and `git diff --check` passed. No browser checks, database operations or deployment were run.
- Commit(s): None.
## 2026-12-19 - Put newest creator works first
- What: The Work List now sorts by work creation time descending, so a newly created work appears at the top; workflow priority breaks ties for equal timestamps.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`.
- Verification: `git diff --check` passed. No tests, browser checks, database operations or deployment were run.
- Commit(s): None.
## 2026-12-19 - Make creator assignment visible on Work List
- What: Added an explicit Assign creator button beside Unassigned in the Creator column. The assignment form now opens in a full-width row under the work, rather than inside the far-right action cell where horizontal table layout could hide it. Newly created works still open this form automatically.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`.
- Verification: `git diff --check` passed. No tests, browser checks, database operations or deployment were run.
- Commit(s): None.

## 2026-12-19 - Open creator assignment after work creation
- What: Saving a new work now loads creator choices and automatically opens that work’s creator/account/team assignment controls in the Work List row. The work remains an unassigned brief until the explicit assignment is saved, after which its creator is immutable.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`.
- Verification: `git diff --check` passed. No tests, browser checks, database operations or deployment were run.
- Commit(s): None.

## 2026-12-19 - Show saved Negotiation values in View mode
- What: Read-only Negotiation fields now show the latest saved offer values instead of blank entry placeholders. A pending Team response also remains visible in View mode with saved values and its pending state; editing remains permission-gated.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`.
- Verification: `git diff --check` passed. No tests, browser checks, database operations or deployment were run.
- Commit(s): None.

## 2026-12-19 - Keep Negotiation fields visible while locked
- What: When a pending Founder decision, View-only permission or work status prevents negotiation edits, the section now retains a visibly empty, disabled Negotiation form with Offer from, Content amount, AD Rights amount and Note fields. The saved offer and approval history remain above it.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`.
- Verification: `git diff --check` passed. No tests, browser checks, database operations or deployment were run.
- Commit(s): None.

## 2026-12-19 - Show empty Creator stage fields in view mode
- What: When Execution is gated or has no saved draft, Work Details now shows its read-only fields with “Not recorded yet” values. Payment shows the empty installment amount/date/invoice fields in view mode when there are no installments or the ledger fails to load, without enabling edits.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`.
- Verification: `git diff --check` passed. No tests, browser checks, database operations or deployment were run.
- Commit(s): None.

## 2026-12-19 - Explain gated Creator stages and delivery history
- What: Execution now states when no draft exists and why editing waits for approval/acceptance. Payment distinguishes the no-accepted-deal state from recorded installments and offers a retry on load failure; the observed Payment API 500 remains unresolved without its server log. Content delivery now explains per-video dates, feedback/revisions and publication links, and says when historical video rows are absent.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`.
- Verification: `git diff --check` passed. No tests, browser checks, database operations or deployment were run.
- Commit(s): None.

## 2026-12-19 - Open Execution and Payment stage details
- What: Execution and Payment records now use open-by-default disclosures, consistent with Negotiation. Selecting any of these workflow stages explicitly expands its section before scrolling to the saved values and available view or edit controls.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`.
- Verification: `git diff --check` passed for the touched files. No tests, browser checks, database operations or deployment were run.
- Commit(s): None.

## 2026-12-19 - Simplify Negotiation price entry
- What: Removed the manual Package/Itemized selector from Negotiation. Handlers enter Content and optional AD Rights amounts separately; the UI derives the stored pricing mode from whether AD Rights have a positive amount.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`.
- Verification: `git diff --check` passed for the touched frontend and worklog. No tests, browser checks, database operations or deployment were run.
- Commit(s): None.

## 2026-12-19 - Clarify Creator Negotiation and Execution views
- What: Renamed the Work Details disclosure to Negotiation and gave negotiation forms and round history a responsive layout. Execution now renders saved drafts and contract links read-only when Founder approval or Edit permission prevents changes; stale `founder_decision` status alone no longer mislabels Negotiation as view-only.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`.
- Verification: `git diff --check -- frontend/influencer-followup.html` passed; confirmed the obsolete “Offer rounds” label is absent. No tests, browser checks, database operations or deployment were run.
- Commit(s): None.

## 2026-12-19 - Keep Creator workflow stages accessible
- What: View-only users can now open Work Details from Creator Work History; the button remains available and the underlying forms stay read-only according to their permissions. Selected-work stage tiles now show View or Edit based on stage permissions and status, and pending Founder Negotiation requests explicitly switch that tile to View while retaining accessible offer history.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`.
- Verification: `git diff --check -- frontend/influencer-followup.html` passed. No tests, browser checks, database operations or deployment were run.
- Commit(s): None.

## 2026-12-19 - Stop historical work from marking creators current
- What: Added an explicit historical marker for the owner-confirmed imported work baseline. Creator List summaries and stored profile statuses now remain `previously_worked` for sparse historical work, while active nonhistorical work still marks a creator current. A database trigger keeps stored statuses aligned as work changes.
- Files: `backend/services/influencerCore.js`, `backend/sql/creator_v2/064_creator_historical_work_relationship_status.sql`, `backend/test/influencerCore.test.js`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/creator-followups/24-DATA-TRANSFER-MAP.md`, `docs/WORKLOG.md`.
- Verification: Focused relationship regressions passed 2/2; service syntax check and `git diff --check` passed. Main GLASAFE migration 064 applied after a fresh custom-format backup (168,388,727 bytes; SHA-256 `45D72D39C5AACC7B80D06B36AD298C89534B1B0C799A370AC6F45D2C021A914D`). Read-only postflight confirmed 203 historical works, zero unmarked legacy-linked works, 147 previously worked profiles, zero currently working profiles, zero historical profiles marked current, and the refresh trigger installed. No work statuses or financial records changed; no deployment or browser checks.
- Commit(s): None.

## 2026-12-19 - Show legacy Founder approval blocking Negotiation
- What: The main database has seven pending price approvals tied to work-level legacy-import requests; these are real Founder decisions and must block further offers. The offer-history API now returns pending work-level approvals, and Work Details explains the block instead of exposing an offer form that the database would reject.
- Files: `backend/server.js`, `backend/services/influencerCore.js`, `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/API_ROUTES.md`, `docs/WORKLOG.md`.
- Verification: Focused offer-history and pending-request regressions passed 2/2; `node --check` passed for server/service; `git diff --check` passed. Main-only read audit found seven pending price requests with `target_kind=LEGACY_WORK` and `source_kind=legacy_import`; no approval decisions or offer submissions were made.
- Commit(s): None.

## 2026-12-19 - Unblock Negotiation when approval is stale
- What: The first Team offer was blocked by a stale `founder_decision = pending` status even when there was no pending Founder request. The Negotiation panel and `submit_creator_offer` now gate on an actual pending approval request; a submitted first Team offer still routes to the Founder as required.
- Files: `frontend/influencer-followup.html`, `backend/sql/creator_v2/063_creator_negotiation_pending_request_gate.sql`, `backend/test/influencerFrontend.test.js`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`.
- Verification: Focused Work Details offer regression passed. Main GLASAFE migration 063 applied after a fresh custom-format backup (168,388,442 bytes; SHA-256 `DB1B67E8123D89E9881221F5CE53231341F5190EB3F66DA7AD1D638FE752679D`). Read-only postflight confirms no stale status gate, actual pending-request gate remains, and migration is recorded. No deployment or browser checks.
- Commit(s): None.
## 2026-12-19 - Display work audit as plain history
- What: Replaced expandable dropdowns in Work history with static timeline entries. The entries remain backed by the stored audit events; legacy actor attribution is still shown where names were not recorded.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`.
- Verification: Focused Work Details regression passed 1/1 and `git diff --check` passed. No database, storage, deployment or browser changes.
- Commit(s): None.

## 2026-12-19 - Simplify Work Details history and remarks
- What: Removed raw JSON snapshots and database field names from the Work history timeline while keeping readable event notes and attribution. Reduced new work notes to a remark text box and Save remark button; removed the empty-state sentence beneath the form. Existing scheduled follow-up records remain readable and actionable.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`.
- Verification: Focused Work Details accessibility and remark regressions passed 2/2; `git diff --check` passed. No database, storage, deployment or browser changes.
- Commit(s): None.

## 2026-12-19 - Keep Founder approval in Negotiation
- What: Removed stage arrows from the Approach dialog. Added Creator migration 062: Approach opening quotes remain approval-free, while the first Team offer starts Negotiation and requires Founder approval even within the safe zone. Negotiation now tells the handler when the offer was sent for Founder approval.
- Files: `frontend/influencer-followup.html`, `backend/sql/creator_v2/062_creator_negotiation_founder_gate.sql`, `backend/test/influencerFrontend.test.js`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`.
- Verification: Main GLASAFE migration `20261219073157` applied successfully after a verified custom-format backup (168,385,687 bytes; SHA-256 `9676205CC1E4CE9CACFC98F6DC24F24FBEDDD363870A36F0DD3940D23EAE2837`). Read-only postflight confirms the first Team offer sets `negotiation_started`, requires Founder approval, and the RPC remains `SECURITY DEFINER` with empty `search_path`; migration 062 is recorded. Focused Approach regression passed 1/1. App remains local; no deployment or browser checks.
- Commit(s): None.

## 2026-12-19 - Clarify Creator stage blockers and remove mojibake
- What: Replaced 73 corrupted symbol sequences across the Creator page with readable punctuation and removed the empty decorative glyph. Stage tiles now say Open; Negotiation and Execution explain when Founder approval blocks progress. Old stored actor fallback wording is normalized for display.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`.
- Verification: Focused Approach work-scoped autosave and Work Details action/accessibility regressions passed 2/2; no mojibake markers remain in the Creator page; `git diff --check` passed. No database, storage, deployment or browser changes.
- Commit(s): None.

## 2026-12-19 - Make Work Details actions usable
- What: Made Approach, Negotiation, Execution and Payment tiles open their matching work form or section. Fixed the AD Rights add action so it focuses the work-scoped purchase form, and made AD Rights history available to view users. Removed the Work Details archive action and API/service path while retaining read-only historical archive metadata. Clarified missing actor names and spaced the Remarks & follow-ups form into a readable responsive layout.
- Files: `frontend/influencer-followup.html`, `backend/server.js`, `backend/services/influencerCore.js`, `backend/test/influencerFrontend.test.js`, `docs/API_ROUTES.md`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`.
- Verification: Focused Work Details accessibility/action regression passed 1/1; `node --check` passed for server and Creator service; `git diff --check` passed. No database, storage, deployment or browser changes. The screenshot's generic payment loading error could not be reproduced without the local server's corresponding request logs.
- Commit(s): None.

## 2026-12-19 - Open Work List actions from rows
- What: Made assigned work rows open Work Details when clicked and made unassigned rows open creator assignment. Added keyboard Enter/Space activation while keeping buttons and assignment controls independent.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`.
- Verification: Focused row details, unassigned assignment, and Work List workflow regressions passed 3/3; `git diff --check` passed. No database, storage, deployment or browser changes.
- Commit(s): None.

## 2026-12-19 - Remove Work List archived filter
- What: Removed the Work List Include archived filter and fixed its active queries to exclude archived works. Kept the From/To date filters and clarified archive confirmation copy.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`.
- Verification: Focused Work List filter/export regression passed 1/1; `git diff --check` passed. No database, storage, deployment or browser changes.
- Commit(s): None.

## 2026-12-19 - Space Work List form actions
- What: Added a consistent 10px gap between the Save Work and Cancel buttons in the unassigned-work form.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`.
- Verification: `git diff --check` passed. No database, storage, deployment or browser changes.
- Commit(s): None.

## 2026-12-19 - Clarify Creator List controls
- What: Removed creator profile archive controls and archive filtering because creator archiving is not part of the agreed workflow; existing archived profiles remain visible. Replaced the broken close glyph, clarified the negotiated-rate filter, and show Not provided for an empty city.
- Files: `frontend/influencer-followup.html`, `backend/server.js`, `backend/test/influencerFrontend.test.js`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/API_ROUTES.md`, `docs/creator-followups/01-BUSINESS-REQUIREMENTS.md`, `16-MIGRATION-AND-ROLLBACK.md`, `17-IMPLEMENTATION-PLAN.md`, `18-TEST-SCENARIOS.md`, `22-IMPLEMENTATION-PROGRESS.md`, `docs/WORKLOG.md`.
- Verification: `node --test test/influencerFrontend.test.js` passed 87, failed 0, skipped 6 (93 total). The suite checks readable empty-city text, the close glyph and no archive toggle. No database, storage, deployment or browser changes.
- Commit(s): None.

## 2026-12-19 - Compact and activate Creator List rows
- What: Reduced Creator List row height by keeping the history, archive and merge controls on one line. Removed the name-only edit button; clicking a row edits that creator, while view-only rows open history. Row actions remain independently clickable, and rows support keyboard activation.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`.
- Verification: `node --test test/influencerFrontend.test.js` passed 87, failed 0, skipped 6 (93 total); row-click edit path and view-only behavior are covered. No database, storage, deployment or browser changes.
- Commit(s): None.

## 2026-12-19 - Clean Creator Work List punctuation
- What: Removed mojibake separator characters across the Creator page, display work numbers with whitespace only, and removed redundant currency marks from the Work List amount-range labels. Cleaned affected placeholder and product-cost text, and added a DOM regression for the screenshot's work title and filter labels.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`.
- Verification: `node --test test/influencerFrontend.test.js` from `backend/` passed 87, failed 0, skipped 6 (93 total); focused Work List regression passed 1/1. No database, storage, deployment or browser changes.
- Commit(s): None.

## 2026-12-18 - Reconcile Creator progress evidence
- What: Corrected T14 to reflect that selected-work offer history is implemented and covered, while keeping live SQL concurrency and browser acceptance open. Standardized invoiced reporting labels to Creator Amount Invoiced, separate from paid Creator Spend.
- Files: `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/25-ACCEPTANCE-MATRIX.md`, `docs/creator-followups/16-MIGRATION-AND-ROLLBACK.md`, `docs/WORKLOG.md`.
- Verification: Compared T14/T20 notes against the current Work Details offer history regression and D11 reporting decision. No database or runtime changes.
- Commit(s): None.

## 2026-12-18 - Remove retired dashboard API paths
- What: Removed Team and Founder dashboard refresh/tab event wiring and their dashboard-only API loaders from the Creator page. The hidden backup markup and shared normalized actions remain; the retired controls can no longer trigger dashboard reads. Removed those endpoints from the frontend test mock and extended the old-hash regression to dispatch retired controls.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/25-ACCEPTANCE-MATRIX.md`, `docs/WORKLOG.md`.
- Verification: `node --test test/influencerFrontend.test.js` from `backend/` passed 87, failed 0, skipped 6 (93 total). No database, storage, deployment or browser changes.
- Commit(s): None.

## 2026-12-18 - Gate retired Creator dashboards
- What: Made stale Team/Founder dashboard hashes and clicks fail closed to the normalized Creator workspace. Retired loaders/renderers now return before legacy reads or DOM work; updated the T01 and acceptance notes with the remaining hidden-backup and owner-browser caveats.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/25-ACCEPTANCE-MATRIX.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`.
- Verification: `node --test test/influencerFrontend.test.js` from `backend/` passed 87, failed 0, skipped 6 (93 total). No database, storage, deployment or browser changes.
- Commit(s): None.

## 2026-12-18 - Keep Creator edit links on the normalized workflow
- What: Removed the hidden legacy Team Dashboard fetch from `?edit=<id>` startup. The compatibility deep link now opens the normalized profile directly; the legacy Team/Partnership block remains statically hidden and has no URL/hash route.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/WORKLOG.md`.
- Verification: `node --test --test-name-pattern="Creator edit deep links open the normalized profile without loading the hidden legacy dashboard" test/influencerFrontend.test.js` passed 1/1. The full Creator frontend suite before this change passed 89/95 (6 skipped); no DB, storage, deployment or browser changes.
- Commit(s): None.

## 2026-12-18 - Align AD Rights renewal acceptance with D7
- What: Updated A18 to require an independent preapproval invoice set for each renewal and clarified that approval freezes the set under migration 045. Marked migrations 032-034 as superseded in the A18/A19 acceptance evidence.
- Files: `docs/creator-followups/17-IMPLEMENTATION-PLAN.md`, `docs/creator-followups/18-TEST-SCENARIOS.md`, `docs/creator-followups/25-ACCEPTANCE-MATRIX.md`, `docs/WORKLOG.md`.
- Verification: Full Creator frontend suite passed 89, skipped 6, failed 0 (95 total); this includes the Creator Spend CSV output and totals regression. `git diff --check` passed. No database, storage, deployment or browser changes.
- Commit(s): None.

## 2026-12-18 - Add Creator History Creator Spend export
- What: Added an Export spend CSV action to Creator History. Each record exports paid work quotation, paid AD Rights and calculated Creator Spend, with product and delivery costs in separate columns; invoiced components are labeled separately. Added a totals row.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/25-ACCEPTANCE-MATRIX.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`.
- Verification: The targeted Creator History export regression passed 1/1 and checks per-work values, separate expense categories, and the spend formula. `git diff --check` passed for the edited files. No database, storage, deployment or browser changes.
- Commit(s): None.

## 2026-12-18 - Clarify Creator history boundary and T08 acceptance
- What: Recorded the owner's exact historical-data boundary in the transfer map and removed T08's unspecified brief-edit item from the acceptance gap. A different creator still requires a new work under D9. Corrected the merge audit wording and project-brain FK summary: the self-alias FK is fail-closed, not transferred.
- Files: `backend/test/creatorMergeFileContinuity.test.js`, `docs/creator-followups/24-DATA-TRANSFER-MAP.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/25-ACCEPTANCE-MATRIX.md`, `docs/creator-followups/16-MIGRATION-AND-ROLLBACK.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`.
- Verification: Reviewed the T08/A08 decision and current brief/assignment RPCs; database guards reject replacing an assigned creator, while first assignment is restricted to an unassigned work. The progress register now distinguishes the missing row-by-row account/team confirmation from a proven data defect. `node --test test/creatorMergeFileContinuity.test.js` passed 1/1; it covers stable work IDs and document/invoice association resolution without a database. No production code, database, storage, deployment or browser changes.
- Commit(s): None.

## 2026-12-18 - Verify Creator merge references
- What: Audited D16 merge behavior against the applied merge RPC and the main database catalog. Confirmed every active direct profile reference is transferred or deduplicated and all work-keyed financial/document records keep their identifiers; added focused SQL coverage.
- Files: `backend/test/creatorProfileMergeSql.test.js`, `docs/creator-followups/16-MIGRATION-AND-ROLLBACK.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`.
- Verification: Read-only GLASAFE catalog query found six FKs to `creator_profiles`; migration 056 handles all six. `node --test test/creatorProfileMergeSql.test.js` passed 7/7. No data changes, SQL writes, synthetic rehearsal, deployment or browser check.
- Commit(s): None.
## 2026-12-18 - Reconcile Creator History product costs
- What: Added a GLASAFE-only read audit that compared deduplicated Creator History service totals with the main metrics RPC. Fixed History to prefer normalized execution product costs when a linked work has an execution, matching RPC precedence and avoiding stale legacy snapshot costs.
- Files: `backend/services/influencerCore.js`, `backend/scripts/audit-creator-history-spend.js`, `backend/test/influencerCore.test.js`, `backend/test/creatorHistorySpendAudit.test.js`, `docs/creator-followups/16-MIGRATION-AND-ROLLBACK.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/25-ACCEPTANCE-MATRIX.md`, `PROJECT_BRAIN.md`, `CLAUDE.md`, `docs/WORKLOG.md`.
- Verification: Read-only main audit checked 147 handles / 203 deduplicated records. The first run found product cost overstated by INR 25,788.90; after the correction all six metrics (paid/invoiced Creator Spend, paid/invoiced AD Rights, product and delivery costs) matched with zero failures or duplicate conflicts. `node --test test/influencerCore.test.js test/creatorHistorySpendAudit.test.js` passed 81/81, and `node --test test/influencerFrontend.test.js` passed 89 with 6 skipped and no failures. No database write, synthetic rehearsal, deployment or browser check.
- Commit(s): None.
## 2026-12-18 - Archive Creator Storage for rollback readiness
- What: Added a guarded read-only Storage archiver and local verifier. Captured the main GLASAFE Creator object set to protected LocalAppData; retained source objects and database rows.
- Files: `backend/scripts/backup-creator-storage.js`, `backend/test/creatorStorageBackup.test.js`, `docs/creator-followups/16-MIGRATION-AND-ROLLBACK.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/25-ACCEPTANCE-MATRIX.md`, `PROJECT_BRAIN.md`, `CLAUDE.md`, `docs/WORKLOG.md`.
- Verification: 362 objects / 86,515,463 bytes downloaded with listed size checks; second main Storage inventory unchanged; local verifier checked 362/362 object sizes and SHA-256 with zero failures. Focused test passed 3/3. No SQL write, Storage mutation, synthetic rehearsal, deployment or browser check. Restore rehearsal remains open.
- Commit(s): None.
## 2026-12-18 - Route legacy Creator actions into normalized work details
- What: Changed legacy Creator List and Partnership decisions and profile-level Negotiation entry points to open the exact linked normalized work instead of attempting retired profile mutations. Legacy AD Rights invoice management now routes to Work Details. Replaced stale project-brain Creator rollout detail with current cutover pointers, labeled the API route inventory as historical, and marked obsolete manual spend, team, upload, deletion, and permission rollout notes as superseded. Clarified that the supplied Creator rows are historical and other records are realtime.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/creator-followups/02-CURRENT-BEHAVIOUR.md`, `22-IMPLEMENTATION-PROGRESS.md`, `25-ACCEPTANCE-MATRIX.md`, `docs/WORKLOG.md`.
- Verification: Full `node --test test/influencerFrontend.test.js` from `backend/` passed 88 tests, skipped 6 and failed 0. Regressions verify exact linked-work routing and no legacy quotation/negotiation PATCH. `git diff --check` passed. No database or storage changes, migration replay, deployment or browser check.
- Commit(s): None.
- Commit(s): None.

## 2026-12-18 - Preserve accepted history and verify Creator document aliases
- What: Confirmed the 71 incomplete accepted deals remain history/reporting-only with unknowns intact and no reconstruction, reconciliation or payables. Applied migrations 058-059 to the main GLASAFE database to alias exact-content duplicate historical files to canonical private copies with a read/insert-only alias ledger. Re-ran data/catalog postflight, classified the 33 legacy object references, audited merge references, captured a full main-database backup, and aligned current status documentation.
- Files: `backend/sql/creator_v2/058_creator_legacy_document_dedup_aliases.sql`, `backend/sql/creator_v2/059_creator_document_alias_read_insert_only.sql`, `backend/scripts/backup-creator-main-db.ps1`, `backend/scripts/copy-creator-legacy-documents.js`, `backend/scripts/creator-cutover-postflight.sql`, `backend/scripts/verify-creator-document-copies.js`, `backend/services/influencerCore.js`, `backend/test/copyCreatorLegacyDocuments.test.js`, `backend/test/verifyCreatorDocumentCopies.test.js`, `backend/test/creatorDocumentApi.test.js`, `backend/test/creatorProfileMergeSql.test.js`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/creator-followups/16-MIGRATION-AND-ROLLBACK.md`, `22-IMPLEMENTATION-PROGRESS.md`, `24-DATA-TRANSFER-MAP.md`, `25-ACCEPTANCE-MATRIX.md`, `docs/WORKLOG.md`.
- Verification: Main migration ledger confirms 058 (`20261218105151`) and 059 (`20261218105239`) applied. Read-only main postflight: 0 source issues, 0 typed-data issues, 73 accepted source rows, 0 transfer mismatches, 71 history-only, 2 eligible, 0 unverified ledger rows, 33 catalog dependencies. Read-only main-storage verification: 103 references, 103 verified, 31 aliases, 0 issues. Main ACL query confirms service_role cannot insert/update/delete either legacy table. Full PostgreSQL custom dump: 168,145,764 bytes, 1,520 archive entries, SHA-256 `CAACB7481057C5F510A11B8095F9ED5400B6320D9DF8FE085D8ED1B142891575`; `pg_restore --list` succeeded, temporary credential file removed, and backup ACL checked for user/SYSTEM only. Focused document plus merge SQL tests passed 15/15; legacy-write/reconciliation API checks passed 3/3; `git diff --check` passed. No source or target storage objects or business rows were changed by verification.
- Remaining: Legacy catalog/read dependencies, operational cutover evidence, browser acceptance and deployment remain open. Physical source-table retirement is not authorized or ready.
- Commit(s): None.

## 2026-12-18 - Reconcile accepted-deal history in cutover postflight
- What: Changed the retirement postflight so intentionally incomplete accepted deals are assessed for source-to-normalized history parity, not treated as unresolved business work. The check preserves and verifies values/statuses without reconciling or enabling payables.
- Files: `backend/scripts/creator-cutover-postflight.sql`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/24-DATA-TRANSFER-MAP.md`, `docs/creator-followups/25-ACCEPTANCE-MATRIX.md`, `docs/WORKLOG.md`.
- Verification: Ran the updated read-only section 23 query on the main GLASAFE database: 73 source rows, 0 missing normalized deals, 0 source/target mismatches, 71 history-only, two eligible, 0 unverified ledger copies, 33 legacy catalog dependencies; verdict remains `RETIREMENT_BLOCKED` for dependencies. No rows or schema changed. `git diff --check` passed.
- Commit(s): None.
## 2026-12-18 - Align AD Rights invoice freeze coverage
- What: Corrected the normalized API regression to expect conflict responses when invoice mutation is attempted after approval, and aligned active acceptance notes with D7: attach or replace before approval, Founder may delete before approval, and approval freezes the set. Legacy Creator invoice mutation routes are covered as HTTP 410 with no database or storage writes.
- Files: `backend/test/influencerApi.test.js`, `backend/test/influencerAdRightsCompatibilityApi.test.js`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/25-ACCEPTANCE-MATRIX.md`, `docs/WORKLOG.md`.
- Verification: Focused D7 API/UI/legacy-boundary run passed 4/4. `node --check backend/services/influencerCore.js`, `node --check backend/server.js`, and `git diff --check` passed. No live DB, deployment, browser or synthetic database check was run.
- Commit(s): None.
## 2026-12-18 - Preserve unresolved accepted deals as history
- What: Recorded the owner's decision that 71 incomplete accepted-deal records are stale historical data and must never be reconstructed or made payable. Added and applied migration 057 to the main GLASAFE database: it flags those 71 rows, disables the reconciliation RPC, updates balance visibility, and blocks payables tied to them. Removed the local reconciliation UI and retired the API path while keeping read access to existing history/evidence.
- Files: `backend/sql/creator_v2/057_creator_accepted_deals_historical_only.sql`, `backend/services/influencerCore.js`, `backend/server.js`, `frontend/influencer-followup.html`, `backend/test/creatorAcceptedDealReconciliation.test.js`, `backend/test/influencerApi.test.js`, `backend/test/influencerCore.test.js`, `backend/test/influencerFrontend.test.js`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/API_ROUTES.md`, `docs/creator-followups/00-INDEX.md`, `16-MIGRATION-AND-ROLLBACK.md`, `20-DECISION-LOG.md`, `22-IMPLEMENTATION-PROGRESS.md`, `23-LIVE-DISCOVERY-2026-12-16.md`, `24-DATA-TRANSFER-MAP.md`, `25-ACCEPTANCE-MATRIX.md`, `docs/WORKLOG.md`.
- Verification: Main database preflight was 73 legacy deals: 71 unresolved, two linked, zero reconciliations/payables. Migration `creator_accepted_deals_historical_only` applied as `20261218094854`. Postflight confirmed 71 marked historical-only, two eligible, zero balance mismatches, zero historical payables/reconciliations/handler-reconciled deals, service-role execution revoked for the reconciliation RPC, and the payable guard trigger installed. Focused Creator tests: 184 passed, 6 skipped, 0 failed. `node --check` and `git diff --check` passed. No synthetic DB, deployment, or browser verification was used.
- Commit(s): None.

## 2026-12-18 - Apply Creator legacy write guards and check D15 approvals
- What: Recorded main-database migrations 055 and 056, which move legacy offer-response and approval-decision writes to normalized Creator tables and make the legacy Creator source tables read-only. Updated the local app cutover status: mutating /api/influencers routes return HTTP 410; compatibility reads remain. The three actual D15 requests were exercised inside transactions and rolled back, leaving all three pending and unchanged.
- Files: backend/sql/creator_v2/055_creator_compatibility_approval_writes.sql, backend/sql/creator_v2/056_creator_source_write_guards.sql, backend/server.js, backend/test/influencerApi.test.js, CLAUDE.md, PROJECT_BRAIN.md, docs/API_ROUTES.md, docs/creator-followups/00-INDEX.md, docs/creator-followups/16-MIGRATION-AND-ROLLBACK.md, docs/creator-followups/20-DECISION-LOG.md, docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md, docs/creator-followups/23-LIVE-DISCOVERY-2026-12-16.md, docs/creator-followups/25-ACCEPTANCE-MATRIX.md, docs/WORKLOG.md.
- Verification: Main migration registry records 055 as 20261218090722 and 056 as 20261218091603 (parent-verified). Parent-verified rollback-only checks used the three actual D15 requests; no decision was committed. Focused API regression covers rejection before source/storage writes. No migration action, database read/write, synthetic rehearsal, deployment, browser check or test was run by this documentation pass. The local app is not deployed; legacy reads and operational cutover audit remain open.
- Commit(s): None.

## 2026-12-18 - Reconcile Creator cutover documentation
- What: Marked the alias-only merge design as superseded by D16/migration 047, aligned current merge and legacy AD Rights invoice rows with applied code and mocked coverage, corrected D11 spend recognition, and marked the old synthetic rehearsal instructions/results as historical under the current stop instruction.
- Files: `docs/creator-followups/08-DATABASE-ARCHITECTURE.md`, `docs/creator-followups/16-MIGRATION-AND-ROLLBACK.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/25-ACCEPTANCE-MATRIX.md`, `docs/WORKLOG.md`.
- Verification: Read-only review of current migration SQL, service/API routes, focused tests and cutover addenda; `git diff --check -- docs/WORKLOG.md` passed. No tests, database rehearsal, live database access, deployment or browser check was run.
- Commit(s): None.

## 2026-12-18 - Disable legacy Approach writes
- What: Changed the legacy creator-ID Approach mutation to HTTP 410 with a Work List redirect message, removed its direct `influencers` update service method, and revoked execution on the legacy table-writing RPC. Work-scoped Approach remains available through normalized draft/submit RPCs.
- Files: `backend/server.js`, `backend/services/influencerCore.js`, `backend/sql/creator_v2/054_disable_legacy_approach_rpc.sql`, `backend/test/influencerApi.test.js`, `backend/test/influencerCore.test.js`, `docs/API_ROUTES.md`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/creator-followups/00-INDEX.md`, `16-MIGRATION-AND-ROLLBACK.md`, `22-IMPLEMENTATION-PROGRESS.md`, `25-ACCEPTANCE-MATRIX.md`, `docs/WORKLOG.md`.
- Verification: Main migration history records `disable_legacy_approach_rpc` as `20261218084706`. Read-only catalog check confirmed the old RPC is not executable by `service_role`, `anon`, or `authenticated`, while `submit_creator_work_approach_normalized` remains service-role-only and contains no legacy table update. `node --test backend/test/influencerApi.test.js backend/test/influencerCore.test.js` passed 95/95; syntax checks and `git diff --check` passed. No creator/work data was changed; no synthetic database, deployment, or browser check was used.
- Commit(s): None.

## 2026-12-18 - Remove legacy writes from paid settlement and CSV commit
- What: Added and applied migration 053 so normalized payable settlement updates only normalized Creator records while retaining its Admin authorization and accounting rules. Disabled the legacy CSV importer's `--commit` mode before file or database access; dry-run mapping remains available.
- Files: `backend/sql/creator_v2/053_creator_paid_settlement_no_legacy_mirror.sql`, `backend/scripts/import-influencer-csv.js`, `backend/test/importInfluencerCsv.test.js`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/creator-followups/00-INDEX.md`, `16-MIGRATION-AND-ROLLBACK.md`, `22-IMPLEMENTATION-PROGRESS.md`, `25-ACCEPTANCE-MATRIX.md`, `docs/WORKLOG.md`.
- Verification: Main migration history recorded `creator_paid_settlement_no_legacy_mirror` as `20261218083951`. Read-only catalog inspection confirmed the installed paid-settlement function contains no legacy table reference, keeps the fixed empty search path and Admin check, permits execution only by `service_role`, and preserves the existing function signature. `node --test backend/test/importInfluencerCsv.test.js` passed 4/4; `node --check backend/scripts/import-influencer-csv.js` passed. No payment or other business record was changed; no synthetic database, deployment, or browser check was used.
- Commit(s): None.

## 2026-12-18 - Redirect legacy work creation RPCs
- What: Added migration 052 to keep the legacy work-create and assignment RPC signatures while routing both to normalized write functions. Applied it to the main GLASAFE OPS database and verified installed definitions, function grants, search paths and migration history. This removes two legacy write paths; Creator cutover remains incomplete.
- Files: `backend/sql/creator_v2/052_creator_work_write_compatibility_redirect.sql`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/creator-followups/00-INDEX.md`, `16-MIGRATION-AND-ROLLBACK.md`, `22-IMPLEMENTATION-PROGRESS.md`, `25-ACCEPTANCE-MATRIX.md`, `docs/WORKLOG.md`.
- Verification: Main Supabase project reported `ACTIVE_HEALTHY`. Read-only catalog query confirmed `create_creator_work` and `assign_creator_to_work` call their normalized counterparts, have empty search paths, remain executable by `service_role`, and are not executable by `anon` or `authenticated`. The earlier main migration list ended at 051; this migration was applied successfully. No business work was created or assigned; no synthetic database, deployment, browser check or application test was run.
- Commit(s): None.

## 2026-12-18 - Apply Creator migrations 047-051 to main
- What: Stopped the synthetic PostgreSQL rehearsal instance and applied Creator migrations 047-051 to the main GLASAFE OPS database, following the user's instruction to use the main database only. Updated the current migration and cutover notes. New writes must use normalized tables; legacy compatibility writers remain a blocker to read-only backup status and cutover.
- Files: `backend/sql/creator_v2/047_creator_profile_merge_reassign.sql`, `048_creator_spend_modern_product_costs.sql`, `049_creator_rights_legacy_invoice_freeze.sql`, `050_creator_normalized_username_uniqueness.sql`, `051_creator_accepted_deal_handler_reconciliation.sql`, `docs/creator-followups/16-MIGRATION-AND-ROLLBACK.md`, `22-IMPLEMENTATION-PROGRESS.md`, `25-ACCEPTANCE-MATRIX.md`, `PROJECT_BRAIN.md`, `CLAUDE.md`, `docs/WORKLOG.md`.
- Verification: Supabase migration history recorded versions `20261218081216` through `20261218081340`. Main-only postflight confirmed merge/normalizer/reconciliation RPCs, service-role-only reconciliation access, both normalized handle indexes, invoice guard trigger, and unchanged totals of 147 profiles, 147 accounts, 203 works, 73 accepted deals, 0 payables, 5 rights purchases and 1 rights invoice. Two deals remain payment-ready and 71 unresolved/held; legacy `influencers` and `influencer_followups` remain. No deployment or browser check was performed.
- Remaining: Redirect/block all remaining legacy writers before cutover; complete runtime/dependency and recovery gates. No synthetic rehearsal will be run further.
- Commit(s): None.

## 2026-12-18 - Gla Task owner questionnaire
- What: Added an offline questionnaire with 57 decisions, resumable HTML drafts and plain-text model instructions for validation and local corrections.
- Files: `docs/GLATASK_QUESTIONNAIRE.html`, `PROJECT_BRAIN.md`, `CLAUDE.md`, `docs/WORKLOG.md`.
- Verification: Node simulated DOM checked unique IDs, open decisions, export and draft round-trip including special characters. Browser downloads and live workflows untested.
- Commit(s): None.

## 2026-12-18 - Creator spend, invoice freeze, and merge cutover work
- What: Applied local Creator Spend and AD Rights invoice behavior changes, corrected the legacy-import approval guard with a pending migration, exposed matching-handle merge to authenticated roles, and updated current implementation notes. Migration 047 remains an unverified draft; legacy dependencies and accepted-deal reconciliation still block cutover.
- Files: `backend/services/influencerCore.js`, `backend/server.js`, `backend/sql/creator_v2/046_creator_spend_ad_rights_metrics.sql`, `backend/sql/creator_v2/047_creator_profile_merge_reassign.sql`, `backend/sql/creator_v2/048_creator_spend_modern_product_costs.sql`, `backend/sql/creator_v2/049_creator_rights_legacy_invoice_freeze.sql`, `backend/sql/creator_v2/050_creator_normalized_username_uniqueness.sql`, `frontend/influencer-followup.html`, `backend/test/creatorRightsArchiveGuard.test.js`, `backend/test/influencerFrontend.test.js`, `docs/creator-followups/16-MIGRATION-AND-ROLLBACK.md`, `22-IMPLEMENTATION-PROGRESS.md`, `25-ACCEPTANCE-MATRIX.md`, `CLAUDE.md`, `PROJECT_BRAIN.md`.
- Verification: Focused invoice/API/core tests passed, and two focused merge UI tests passed (2/2). Migrations 045/046 were previously applied to GLASAFE; 047-050 were not applied. Broader frontend test run had unrelated existing failures; no deployment or browser checks were done.
- Commit(s): None.

## 2026-12-18 - Correct Creator List finished-work counts
- What: Finished now counts only content-complete, fully paid work. Rejected and cancelled work are excluded from Finished; rejected work remains visible in its own count.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/WORKLOG.md`.
- Verification: Focused `node --test --test-name-pattern="Creator List finished count requires delivered and fully paid work" test/influencerFrontend.test.js` passed 1/1.
- Commit(s): None.

## 2026-12-18 - Refresh T07 legacy caller inventory
- What: Corrected the T07 task register after the profile-level follow-up form and its write handlers were removed. The remaining profile-level compatibility endpoints return HTTP 410, while the page has no profile follow-up GET/POST/PATCH callers; legacy stage/payment dependencies remain separately recorded.
- Files: `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/WORKLOG.md`.
- Verification: Targeted static search of `frontend/influencer-followup.html` found no retired follow-up handlers or profile follow-up request paths; the only related matches were quotation-status requests. No tests or live writes were run.
- Commit(s): None.

## 2026-12-18 - Record D14 hold release authority and refresh D15 status
- What: Recorded the owner clarification that the currently assigned handler may release a Creator work hold. A fresh read-only lookup confirmed the three D15 requests remain pending at revision 1 with no decision recorded: the Pujah and Rekha price requests target legacy works, and Swastik's AD Rights request targets rights entry `b8dbfbd4-da77-4371-b76a-57d921746af0`.
- Files: `docs/creator-followups/20-DECISION-LOG.md`, `docs/WORKLOG.md`.
- Verification: Matched the hold rule to applied migration 042 and existing service/UI/rollback-only coverage. D15 lookup was read-only; no approval decision, database write, migration, or deployment was performed. The live approval-to-work update and pending-queue removal remain unverified.
- Commit(s): None.

## 2026-12-18 - Recheck Creator live cutover gates
- What: Read-only GLASAFE postflight reconfirmed 203/203 influencer source snapshots and 1/1 follow-up snapshot with zero mismatch/unresolved targets; required payment history 156/156, AD Rights 5/5, and document copies 103/103 remain reconciled. Accepted deals remain 2 linked, 52 offer-total mismatches, 2 payment/status conflicts, 1 missing allocation and 16 missing accepted terms. A record-level check reconfirmed 46/52 mismatch cases have Founder-approved amount evidence, but none identifies the exact historical offer round/party/timing, so no offer/deal was synthesized. Legacy catalog dependencies remain 2 foreign keys, 9 triggers, 15 routines; applied Creator migrations remain through the 043 sequence.
- Files: `backend/scripts/creator-cutover-postflight.sql`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/WORKLOG.md`.
- Verification: Five SELECT-only Supabase queries against GLASAFE. No schema, data, storage or deployment changes.
- Commit(s): None.

## 2026-12-18 - Route legacy follow-up history through Creator profiles
- What: Added the normalized profile ID to legacy Creator List projections and redirected Creator History and Forms preview follow-up reads to the profile snapshot API. Missing profile mappings now fail visibly in print preview. Removed the retired profile-level follow-up form and dead profile/team/Founder write handlers; the old team negotiation table no longer exposes response actions.
- Files: `backend/services/influencerCore.js`, `frontend/influencer-followup.html`, `backend/test/influencerCore.test.js`, `backend/test/influencerFrontend.test.js`.
- Verification: Full `node --test backend/test/influencerFrontend.test.js` passed (87 tests: 81 passed, 0 failed, 6 skipped); `node --test backend/test/influencerCore.test.js backend/test/influencerApi.test.js` passed 90/90; `git diff --check` passed; static search found no legacy profile follow-up GET/POST/PATCH callers in the page. No live database or deployment changes.
- Commit(s): None.

## 2026-12-18 - Refresh frontend acceptance counts
- What: Updated T25/A25 with the complete `influencerFrontend.test.js` run: 86 tests, 80 passed, 0 failed, 6 skipped, about 31.8 seconds. This run includes Creator Forms D11 handler-entered-date and paid-undelivered cache regressions.
- Limits: No authenticated browser workflow was run; this is local frontend test evidence only.

### Concurrent duplicate-delivery follow-up - 2026-12-18
- What: Added the synthetic two-session same-unit delivery race: both sessions submitted `DELIVERED`; the loser waited for the work-row lock and returned SQLSTATE 23514 (`Initial delivery is already recorded`), leaving one event and `content_complete` content/work status. The same disposable clone passed final payment/delivery races under both lock orders.
- Verification: Exact clone dropped, baseline verified, PostgreSQL stopped. Synthetic-only; no live changes.

## 2026-12-18 - Record live legacy dependency inventory
- What: Added the read-only live catalog inventory: 2 foreign keys, 9 triggers (2 follow-up / 7 influencer), 15 routines, and 5 `creator_legacy_*` reconciliation views, total 31.
- Verification: Read-only query only; no schema or data changes. Dependencies remain installed; no source-table drop is authorized. Full routine signatures are in the catalog, and reconciliation views are not declared safe to drop before data gates pass.

## 2026-12-18 - Rehearse final payment and delivery concurrency
- What: Recorded synthetic two-session races between final payment and final one-video delivery for two fictional no-product works, covering both work-row lock orders. In each case the losing session waited and both transactions committed; postflight found one delivery event and one payment, zero balance, `fully_paid` and `content_complete` per work.
- Verification: Runner dropped only the exact disposable clone; the 73-deal baseline and zero payable/payment counts were verified, then PostgreSQL stopped. Synthetic-only evidence; no live changes.
- Limits: This does not establish live parity or other workflow/concurrency acceptance.

## 2026-12-18 - Verify current Creator document references
- What: Read-only verifier generated 2026-12-18 04:12 UTC matched 103 current references against 103 ledger entries and source/target objects; 103/103 size and SHA-256 matches, `issue_count=0`. Unknown and unreferenced source objects remain preserved.
- Files: `docs/creator-followups/23-LIVE-DISCOVERY-2026-12-16.md`, `docs/WORKLOG.md`.
- Verification: No storage or database changes occurred. This covers current referenced copies only; it does not establish recovery, file-retention completeness, or cutover readiness.
- Commit(s): None.

## 2026-12-18 - Refresh live Creator parity and D15 status
- What: Recorded the live migration registry through 043 and read-only parity counts: 0 source issues, 0 typed-data issues, 71 unresolved accepted deals, 0 unverified copies, and 31 legacy dependencies. Recorded D15 request statuses and that no decisions were made. The separate document verifier matched 103/103 current references, ledger entries, and source/target objects with 103/103 size and SHA-256 matches and `issue_count=0`; unknown and unreferenced files remain preserved.
- Files: `docs/creator-followups/23-LIVE-DISCOVERY-2026-12-16.md`, `docs/WORKLOG.md`.
- Verification: Read-only refresh and verifier only; no writes or decisions. Reference verification covers current copies only and does not establish recovery or cutover readiness.
- Commit(s): None.

## 2026-12-18 - Keep paid undelivered creator work active
- What: Aligned the local Creator List cache refresh with normalized relationship closure rules. A legacy payment-complete work remains active until content is confirmed complete; rejected/cancelled work still closes.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/WORKLOG.md`.
- Verification: `node --test --test-name-pattern="creator relationship cache keeps paid work active" backend/test/influencerFrontend.test.js` passed (1/1). No database or browser validation performed.
- Commit(s): None.

## 2026-12-18 - Rehearse concurrent Admin payment settlement
- What: Added rollback-isolated synthetic setup and runner for two Admin sessions racing `mark_creator_payable_paid` against one approved itemized-deal payable in a disposable PostgreSQL clone. Updated the twelve frontend HTML cache-bust references to load `premium-ux.js?v=20261218` after the shared JSON API error object gained a code field.
- Files: `.tmp/creator-v2-synthetic-rehearsal/d5-payment-race-*.sql`, `.tmp/creator-v2-synthetic-rehearsal/run-d5-payment-race.ps1`, `frontend/*.html`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/25-ACCEPTANCE-MATRIX.md`, `PROJECT_BRAIN.md`, `CLAUDE.md`, `docs/WORKLOG.md`.
- Verification: Two-session synthetic race passed: winner committed one payment row and marked the payable paid; loser waited on the payable row lock and received SQLSTATE 23514. Postflight found exactly one paid event, 2,000 outstanding, partially_paid settlement status and unchanged work status. Dropped only the generated clone, verified the retained baseline still had 73 accepted deals and unchanged payable/payment counts, and stopped PostgreSQL. Cache search found no old `v=20261207` reference and exactly twelve HTML pages now use `v=20261218`.
- Commit(s): None.
## 2026-12-18 - Verify T15 catalog provenance and complete frontend rerun
- What: Verified the T15 product provenance/freshness guard. Product source is stored in the existing JSONB snapshot; missing legacy provenance blocks confirmation until the handler chooses Catalog or Custom. Changed catalog prices return a coded conflict, refresh and save in the UI, then require another explicit confirmation. No SQL migration was needed.
- Verification: `node --test backend/test/creatorExecutionCatalogGuard.test.js` passed 4/4; coded API conflict test passed 1/1; T15 DOM provenance/stale-price, autosave and no-product tests passed 3/3; combined `influencerCore.test.js` and `influencerApi.test.js` passed 89/89. Final full `node --test backend/test/influencerFrontend.test.js` run after replacing stale legacy UI assertions reported 85 tests: 79 passed, 0 failed, 6 skipped. Four representative negative-surface checks keep the hidden legacy dialogs out of the active Work List; no asynchronous teardown warning occurred. `git diff --check` passed.
- Remaining: No authenticated browser or live DB acceptance. T15 freshness is checked by the service before the existing confirmation RPC; no live catalog/write race was exercised.
- Files: `backend/services/influencerCore.js`, `backend/server.js`, `frontend/influencer-followup.html`, `frontend/js/premium-ux.js`, `backend/test/creatorExecutionCatalogGuard.test.js`, `backend/test/influencerApi.test.js`, `backend/test/influencerFrontend.test.js`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/25-ACCEPTANCE-MATRIX.md`, `PROJECT_BRAIN.md`, `CLAUDE.md`, `docs/WORKLOG.md`.
- Commit(s): None.

## 2026-12-18 - Guard Execution against stale catalog prices
- What: Stored `source: catalog|custom` in each product JSON snapshot. Confirmation now reloads draft and catalog state, blocks legacy ambiguity until a handler chooses a source, and rejects changed or removed catalog items with a coded 409. Work Details refreshes and saves changed prices, then requires a second explicit confirmation; same-name custom lines keep their entered price.
- Files: `backend/services/influencerCore.js`, `backend/server.js`, `frontend/influencer-followup.html`, `frontend/js/premium-ux.js`, `backend/test/creatorExecutionCatalogGuard.test.js`, `backend/test/influencerApi.test.js`, `backend/test/influencerFrontend.test.js`, `docs/creator-followups/09-API-CONTRACTS.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/25-ACCEPTANCE-MATRIX.md`, `PROJECT_BRAIN.md`, `CLAUDE.md`, `docs/WORKLOG.md`.
- Verification: Focused service tests 4/4; API conflict test 1/1; T15 autosave/no-product/provenance DOM tests 3/3; adjacent `influencerCore.test.js` plus `influencerApi.test.js` 89/89; syntax checks and `git diff --check` passed. Inspection confirmed migration 010 stores product JSON unchanged and has no exact-key constraint, so no SQL migration or database action was required.
- Commit(s): None.

## 2026-12-18 - Record archive blocker rehearsal and catalog freshness boundary
- What: Updated A19/T19 with the rollback-only synthetic archive rehearsal: active work and rejected work with an unreconciled accepted deal both reached their expected blockers; no successful archive was exercised. Clarified that Execution selection copies the fetched catalog price, while a form left open through a catalog change can still save a stale price.
- Files: `.tmp/creator-v2-synthetic-rehearsal/archive-work-eligibility.sql`, `docs/creator-followups/09-API-CONTRACTS.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/25-ACCEPTANCE-MATRIX.md`, `PROJECT_BRAIN.md`, `CLAUDE.md`, `docs/WORKLOG.md`.
- Verification: The PostgreSQL 17.11 synthetic transaction passed both expected archive blocker assertions and ended in `ROLLBACK`; `pg_ctl stop` reported `server stopped`. No source, migration or live database changes were made. Documentation changes were checked with `git diff --check`.
- Commit(s): None.

## 2026-12-18 - Refresh Creator acceptance evidence after directory test rewrite
- What: Updated T25 and A25 with the latest full frontend run (71 passed, 25 legacy-surface failures, 6 skipped) and the six rewritten normalized Creator List tests. Confirmed T15 records the immutable submitted-price snapshot while clearly stating the RPC does not validate catalog freshness; clarified that a test-only post-save catalog price change left the saved snapshot intact.
- Files: `docs/creator-followups/09-API-CONTRACTS.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/25-ACCEPTANCE-MATRIX.md`, `PROJECT_BRAIN.md`, `CLAUDE.md`, `docs/WORKLOG.md`.
- Verification: Cross-checked the recorded complete `influencerFrontend.test.js` run and T15 transaction note from this turn. Scoped `git diff --check` passed; no tests, source code, migration or database were changed for this documentation update.
- Commit(s): None.

## 2026-12-18 - Rehearse Creator migrations on synthetic PostgreSQL baseline
- What: Built a fresh loopback PostgreSQL 17.11 cluster from the ordered pre-v2 Creator baseline and replayed migrations 000ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¦ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã¢â‚¬Å“043 plus corrective 012a/014a. The fixture used 73 clearly fictional accepted works to exercise migration 023's existing 73/57/4 assertions without weakening them. The migrations committed through 043; local postflight confirmed 73 synthetic profiles, works and deals (57 known totals, 16 unknown, 4 itemized), plus expected 042/043 objects and hold RPC ACLs.
- Limits: This validates migration execution against synthetic inputs only, not real GLASAFE data parity or transaction/concurrency acceptance. The server was stopped and the cluster, fixture and logs are retained under `.tmp/creator-v2-synthetic-rehearsal`. Live Supabase migration/table listing returned permission errors during this turn; no live SQL was run.
- Files: `docs/creator-followups/25-ACCEPTANCE-MATRIX.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md` (local fixture and logs retained under `.tmp/creator-v2-synthetic-rehearsal`).
- Verification: All listed SQL migration files completed in order in PostgreSQL 17.11. Read-only synthetic postflight passed. A separate transactional SQL exercise approved one synthetic legacy PRICE request and one synthetic AD_RIGHTS request, verifying target/status/decision/revision/pending-queue effects. Another rollback-only transaction verified native AD Rights approval without an invoice, one postapproval multi-file batch, lock creation, rejected postapproval inserts/edits/deletes, and preapproval Founder deletion/replacement. A third rollback-only transaction verified D13 archive/merge handle release and reuse with duplicate-owner rejection, plus D14 assigned-handler hold/release audit actor and unchanged lifecycle status. All three transactions rolled back; query files remain under `.tmp/creator-v2-synthetic-rehearsal/`. No production migration, data change, deployment or table retirement occurred.
- Commit(s): None.

## 2026-12-18 - Preserve content subtotal in Creator spend reports
- What: Creator History uses the itemized video sum when available, otherwise the separately stored `video_total` content subtotal even when AD Rights are present. It omits only ambiguous quotation fallbacks when a separate rights amount exists. D14 clarification confirms the assigned handler may release a hold; current hold implementation matches.
- What remains: Authenticated browser workflow acceptance, restorable database and private Storage recovery, complete workflow transaction/concurrency validation, and current live data reconciliation. See the newer synthetic PostgreSQL replay entry above for migration execution evidence and its limits.
- Files: `backend/services/influencerCore.js`, `backend/test/influencerCore.test.js`, `docs/creator-followups/09-API-CONTRACTS.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/25-ACCEPTANCE-MATRIX.md`, `PROJECT_BRAIN.md`, `CLAUDE.md`, `docs/WORKLOG.md`.
- Verification: Focused Creator spend report regression passed. No live DB, browser, backup, or source-retirement action was performed.
- Commit(s): None.

## 2026-12-18 - Correct visible Creator workspace symbols
- What: Corrected garbled currency, em-dash, ellipsis and separator text in the active normalized profile directory, Add Creator, Work List, Work Details and Founder queue views. Added a deterministic Work List loading gate and a focused regression for visible symbols, loading announcements and loaded status counts.
- Verification: Visible symbol/loading, Work List landing and Work Details history tests passed 3/3; `node --check backend/test/influencerFrontend.test.js` and scoped `git diff --check` passed. Legacy hidden views were left unchanged; the full frontend file was not rerun.
- Remaining: Authenticated browser, keyboard and complete accessibility walkthrough remain open.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/25-ACCEPTANCE-MATRIX.md`, `docs/WORKLOG.md`.
- Commit(s): None.

## 2026-12-18 - Verify D15 request-scoped approval contracts
- What: Extended local decision-contract coverage to assert pending approval requests are locked and updated by their exact request ID, legacy price approval reaches the request's linked work, legacy AD Rights approval changes only the addressed entry and matching rights record, and queue hydration maps rights purchases through each request's target ID.
- Files: `backend/test/creatorApprovalDecisionSql.test.js`, `backend/test/influencerApi.test.js` (existing request-scoped regression), `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/WORKLOG.md`.
- Verification: `creatorApprovalDecisionSql.test.js` passed 4/4; existing price decision API regression passed 1/1 and confirms the unrelated request remains pending. This is SQL-source/service-contract plus mocked API evidence; no live D15 decision or database transaction was executed.
- Commit(s): None.

## 2026-12-18 - Verify immutable creator assignment contract
- What: Added focused SQL-contract coverage for D9: an unassigned work brief accepts its first creator/account assignment, while an already assigned work cannot change creators or Instagram accounts. Existing UI flow coverage continues to verify the handler creates a new work to select another creator.
- Files: `backend/test/creatorWorkOwnershipSql.test.js`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/WORKLOG.md`.
- Verification: New SQL contract tests and the focused UI assignment-flow test passed 3/3. This is source-contract/UI evidence; database transaction and concurrency behavior remain open.
- Commit(s): None.

## 2026-12-17 - Route Creator List Approach by exact work ID
- What: Enriched each Creator List campaign row with its exact `creator_works.id` mapping via `legacy_influencer_id`, and overlaid Approach completion from the normalized record. Creator List Approach now uses the work-scoped API for linked rows and disables the action when no exact mapping exists; Negotiation, Execution and Payment routing is unchanged.
- Files: `backend/services/influencerCore.js`, `frontend/influencer-followup.html`, `backend/test/influencerCore.test.js`, `backend/test/influencerFrontend.test.js`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/24-DATA-TRANSFER-MAP.md`, `docs/creator-followups/25-ACCEPTANCE-MATRIX.md`, `docs/WORKLOG.md`.
- Verification: Core suite passed 62/62; Creator List API test passed 1/1; mapped and missing-mapping frontend tests passed 2/2. Read-only GLASAFE reconciliation found 203/203 unique linked works with no missing source/Approach rows or completion, total, quote payload, channel, file, date or detail mismatches. No SQL or business data changed; end-to-end submission remains open.
- Commit(s): None.
## 2026-12-17 - Preserve Approach submitter in work history
- What: Applied corrective migration 036 (`20261217173144`) to set the transaction-local creator actor before the normalized Approach submit updates `creator_works`, so the generic work-change event records the authenticated submitter. Added a repeatable read-only postflight query for migrations 035-036 function definitions and grants.
- Files: `backend/sql/creator_v2/036_creator_approach_event_actor.sql`, `backend/scripts/creator-cutover-postflight.sql`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/24-DATA-TRANSFER-MAP.md`, `docs/WORKLOG.md`.
- Verification: Migration apply succeeded. Live postflight confirms the function is `SECURITY DEFINER`, execute is service-role-only, the definition has no `influencers` reference, and it sets `app.creator_actor_id`. No live work was submitted; actor attribution for a resulting event remains transaction-test acceptance.
- Commit(s): None.

## 2026-12-17 - Route Approach drafts and submission through normalized RPCs
- What: Added and applied migration 035 (`20261217172747`) with service-role-only work-scoped draft and submission RPCs that accept assigned legacy-linked and native works while preserving revision checks, actor validation, immutable submitted rows, exact opening-offer reuse and atomic work status updates. Updated the service to use these RPCs for every work-scoped Approach save/submit; the separate creator-ID compatibility route remains.
- Files: `backend/sql/creator_v2/035_creator_approach_normalized_writes.sql`, `backend/services/influencerCore.js`, `backend/test/influencerCore.test.js`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/24-DATA-TRANSFER-MAP.md`, `docs/WORKLOG.md`.
- Verification: Core service suite passed 62/62; focused API upload and frontend autosave cases passed 1/1 each. Live postflight verified both function signatures, service-role-only grants, and no `influencers` reference in either definition. No live Approach business workflow was executed; authenticated browser and PostgreSQL transaction/concurrency acceptance remain open.
- Commit(s): None.

## 2026-12-17 - Cut Founder quote projection over to source snapshots
- What: Moved `listCreatorFounderDecisionQueue` from direct `influencers` reads to latest snapshots keyed only by linked work IDs. Preserved its existing quote projection, nested/numeric JSON values and ordering; missing/deleted source rows remain `quote: null`. Added opt-in tombstone filtering to the shared snapshot helper without changing default behavior, plus service and static no-base-read tests.
- Files: `backend/services/influencerCore.js`, `backend/test/influencerCore.test.js`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/24-DATA-TRANSFER-MAP.md`, `docs/WORKLOG.md`.
- Verification: Core, Creator API and AD Rights queue suites passed 82/82. `node --check` and scoped `git diff --check` passed. No SQL or live data changed; the endpoint is compatibility code with no current frontend caller, and table retirement gates remain open.
- Commit(s): None.

## 2026-12-17 - Cut exact Creator lookups over to snapshots
- What: Moved the existing username lookup and legacy AD Rights approval listing to the latest snapshot view. Username lookup preserves exact normalized source-row matching and newest `created_at`; approval listing skips tombstones, preserves JSON entry order, and uses the shared offset-aware microsecond timestamp comparator. No creator-account or alias lookup was introduced.
- Files: `backend/services/influencerCore.js`, `backend/test/influencerCore.test.js`, `backend/test/influencerApi.test.js`, `backend/test/influencerAdRightsQueue.test.js`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/24-DATA-TRANSFER-MAP.md`, `docs/creator-followups/25-ACCEPTANCE-MATRIX.md`, `docs/WORKLOG.md`.
- Verification: Core suite passed 59/59; Creator API suite passed 19/19; approval-queue suite passed 2/2. `node --check` and scoped `git diff --check` passed. No SQL or live data changed; D13 handle-reuse policy remains unresolved.
- Commit(s): None.

## 2026-12-17 - Read legacy AD Rights approvals from snapshots
- What: Moved the legacy `listAdRightsApprovals` projection to the latest snapshot view. It skips tombstones, preserves per-creator approval-array order, and sorts creators by source `created_at` at microsecond precision with stable ties.
- Files: `backend/services/influencerCore.js`, `backend/test/influencerAdRightsQueue.test.js`, `docs/creator-followups/24-DATA-TRANSFER-MAP.md`, `docs/creator-followups/25-ACCEPTANCE-MATRIX.md`, `PROJECT_BRAIN.md`, `CLAUDE.md`, `docs/WORKLOG.md`.
- Verification: Focused queue tests passed 2/2, covering tombstones, pending status, flattened response fields, timestamp offsets/sub-millisecond order, and no base-table read. `node --check` and scoped `git diff --check` passed. No SQL or live data changed.
- Commit(s): None.

## 2026-12-17 - Read Creator detail from snapshots
- What: Changed the ID-keyed Creator detail read to load its full legacy row from the latest versioned snapshot view, restore the response ID from the source key, preserve assignee-name enrichment, and return 404 for missing/deleted source rows. Added route coverage for row-shaped responses and View Access denial.
- Files: `backend/services/influencerCore.js`, `backend/test/influencerCore.test.js`, `backend/test/influencerApi.test.js`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/24-DATA-TRANSFER-MAP.md`, `docs/creator-followups/25-ACCEPTANCE-MATRIX.md`, `docs/WORKLOG.md`.
- Verification: Core service suite passed 56/56; Creator API suite passed 18/18; focused snapshot tests cover full row/enrichment, representative numeric fields, tombstone/missing behavior, and absence of a direct base-table query. The checked-in lineage SQL builds `source_row` with `to_jsonb(i)`; no SQL or live data changed, and no live PostgREST parity query was run.
- Commit(s): None.

## 2026-12-17 - Cut Creator List payment history over to snapshots
- What: Moved Creator List payment-history enrichment to the latest source snapshot view, preserving username-wide versus exact-row status and tombstone filtering. Updated legacy AD Rights handling to freeze an attached approved invoice in service/UI and compare approval JSON in the save CAS; refreshed fixtures for approve-first upload and verified-copy reads.
- Files: `backend/services/influencerCore.js`, `backend/test/influencerCore.test.js`, `backend/test/influencerAdRights.test.js`, `frontend/influencer-followup.html`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/24-DATA-TRANSFER-MAP.md`, `docs/creator-followups/25-ACCEPTANCE-MATRIX.md`, `PROJECT_BRAIN.md`, `CLAUDE.md`, `docs/WORKLOG.md`.
- Verification: Creator List snapshot tests 2/2 pass; AD Rights service/UI state and CAS regressions 8/8 pass; `node --check backend/services/influencerCore.js` and scoped `git diff --check` pass. No SQL or live data changed. Legacy JSON has no Founder invoice-delete endpoint; preapproval whole-set deletion remains native-only.
- Commit(s): None.

## 2026-12-17 - Move legacy document path reads to source snapshots
- What: Moved payment invoice/contract, Execution contract, Approach communication, and AD Rights invoice path lookups from the `influencers` base table to `creator_legacy_latest_source_snapshot`; verified copy-ledger resolution and 404 behavior remain intact.
- Files: `backend/services/influencerCore.js`, `backend/test/influencerCore.test.js`, `docs/creator-followups/09-API-CONTRACTS.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/25-ACCEPTANCE-MATRIX.md`, `PROJECT_BRAIN.md`, `CLAUDE.md`, `docs/WORKLOG.md`.
- Verification: Three focused tests passed for all four helper paths, deleted/missing snapshots and static no-base-query coverage. `node --check` and scoped `git diff --check` passed. No SQL or business data changed; authenticated browser reads remain open.
- Commit(s): None.

## 2026-12-17 - Move Creator History reads to versioned snapshots
- What: Replaced both direct `influencers` reads in `getCreatorHistory` with `creator_legacy_latest_source_snapshot` lookups by exact username and linked legacy work IDs. The reader projects its prior fields, preserves unlinked legacy records, skips tombstones, and orders timestamps by parsed instant across ISO offsets.
- Files: `backend/services/influencerCore.js`, `backend/test/influencerCore.test.js`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/24-DATA-TRANSFER-MAP.md`, `docs/creator-followups/25-ACCEPTANCE-MATRIX.md`, `PROJECT_BRAIN.md`, `CLAUDE.md`, `docs/WORKLOG.md`.
- Verification: Focused history/spend tests passed 7/7; `node --check` and scoped `git diff --check` passed. No SQL or business data changed. Native-only work remains outside this legacy financial history response; remaining legacy readers/writers still block table retirement.
- Commit(s): None.

## 2026-12-17 - Preserve post-approval rights invoice attachment before archive
- What: Added migration 034 and a row trigger preventing first-time work archive while an approved native AD Rights purchase has no active invoice set. The purchase row is locked during the check to serialize against migration 033 invoice upload; historical imported rights rows are excluded.
- Files: backend/sql/creator_v2/034_creator_archive_requires_approved_rights_invoice.sql, backend/test/creatorRightsArchiveGuard.test.js, docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md, docs/creator-followups/24-DATA-TRANSFER-MAP.md, docs/creator-followups/25-ACCEPTANCE-MATRIX.md, PROJECT_BRAIN.md, CLAUDE.md, docs/WORKLOG.md.
- Verification: Focused API/SQL regression passed 2/2. Migration 034 was applied; read-only catalog verification found one ledger entry, one trigger and one function, with direct EXECUTE revoked. No business rows changed. Static Supabase schema-specialist review confirmed matching purchase-row locks in archive and invoice upload with no lock cycle in the current paths; the existing migration 007 trigger also blocks new rights purchases on archived work. PostgreSQL trigger/concurrency rehearsal and browser acceptance remain open.
- Commit(s): None.

## 2026-12-17 - Rerun focused creator acceptance groups
- What: Reran the core/offline copier, Work List and workflow DOM groups, rights API, document API, print, payment mismatch, and execution upload checks after the latest test additions.
- Files: `backend/test/influencerCore.test.js`, `backend/test/copyCreatorLegacyDocuments.test.js`, `backend/test/influencerFrontend.test.js`, `backend/test/influencerApi.test.js`, `backend/test/creatorDocumentApi.test.js`, `backend/test/creatorModernDocumentApi.test.js`.
- Verification: core plus copier 47/47; selected Work List/workflow UI 9/9; rights API 2/2; document APIs 4/4; settlement/mismatch UI 2/2; Creator Forms print 1/1; work-scoped upload API 1/1. Focused mocked checks only; full browser and SQL transaction runs remain open.
- Commit(s): None.

## 2026-12-17 - Rerun Creator cutover postflight after migration 033
- What: Reran all 14 SELECT-only checks on GLASAFE after applying migration 033; source/target reconciliation and catalog dependency counts were unchanged. A read-only detail review found all 52 offer-component totals align to source video plus AD Rights amounts, but explicit accepted prices differ; 16 have payment/invoice evidence and 12 paid statuses, so no acceptance/deal facts were rewritten.
- Files: `backend/scripts/creator-cutover-postflight.sql`, `backend/sql/creator_v2/022_creator_accepted_offer_reconciliation.sql`, `backend/sql/creator_v2/023_creator_accepted_deals.sql`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/24-DATA-TRANSFER-MAP.md`, `docs/creator-followups/25-ACCEPTANCE-MATRIX.md`, `docs/WORKLOG.md`.
- Verification: 14/14 SELECT-only checks completed; 203/203 influencers and 1/1 follow-up snapshots match; 156/156 required payment histories, 5/5 rights rows, 73 accepted deals, 103/103 document copies; 2 FKs, 9 triggers, 15 routines and 5 views remain. No source/business records changed.
- Commit(s): None.

## 2026-12-17 - Audit combined quotation thresholds
- What: Reviewed Creator offer SQL for D3 whole-budget rules: bundled AD Rights are included in opening and proposed totals, `numeric(12,2)` arithmetic is exact, and later negotiation rounds route separately. No code change was indicated.
- Files: `backend/sql/creator_v2/004_creator_commercial_records.sql`, `backend/sql/creator_v2/018_creator_native_work_writes.sql`, `docs/creator-followups/25-ACCEPTANCE-MATRIX.md`, `docs/WORKLOG.md`.
- Verification: Static SQL review only; no PostgreSQL rehearsal for no-rights, bundled-rights, boundary, or later-round transactions.
- Commit(s): None.

## 2026-12-17 - Verify execution contract upload gates
- What: Strengthened the work-scoped contract upload API regression to deny View-only users before storage writes and to accept two contract files in one private-bucket submission.
- Files: `backend/test/influencerApi.test.js`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/25-ACCEPTANCE-MATRIX.md`, `docs/WORKLOG.md`.
- Verification: `node --test --test-name-pattern="work-scoped Approach and Execution uploads" test/influencerApi.test.js` passed (1/1). PostgreSQL contract immutability trigger and browser upload/download remain unverified.
- Commit(s): None.

## 2026-12-17 - Verify payment status mismatch warning
- What: Added a Work Details DOM regression for a stored settlement status that disagrees with the installment ledger, and corrected the mock so stored state is not silently overwritten by ledger-derived state.
- Files: `backend/test/influencerFrontend.test.js`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/25-ACCEPTANCE-MATRIX.md`, `docs/WORKLOG.md`.
- Verification: `node --test --test-name-pattern="payment status disagrees with the installment ledger|content pending while installments" test/influencerFrontend.test.js` passed (2/2). SQL completion trigger and concurrency remain unverified.
- Commit(s): None.

## 2026-12-17 - Reconcile D4 approval rules in project brain
- What: Updated durable project context to distinguish the safe-zone first response from later negotiated responses, which always require Founder review. Recorded optional rejection reasons/counter notes and SQL source-review evidence in the acceptance matrix.
- Files: `PROJECT_BRAIN.md`, `docs/creator-followups/25-ACCEPTANCE-MATRIX.md`, `docs/WORKLOG.md`.
- Verification: Static review with the architecture agent; no DB transaction or browser workflow was run.
- Commit(s): None.

## 2026-12-17 - Verify Creator Forms print exclusions
- What: Extended the Creator Forms preview/print regression with distinctive product, delivery, and AD Rights invoice amounts and metadata; confirmed they are omitted while product identity and quoted AD Rights rate/total remain.
- Files: `backend/test/influencerFrontend.test.js`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/25-ACCEPTANCE-MATRIX.md`, `docs/WORKLOG.md`.
- Verification: `node --test --test-name-pattern="Creator List previews only the selected creator's forms in workflow order" test/influencerFrontend.test.js` passed (1/1). DOM print boundary only; report SQL/runtime parity remains source-reviewed.
- Commit(s): None.

## 2026-12-17 - Verify archived work document reads
- What: Added an API regression confirming View users retain signed Execution contract access after soft archive and that the read path performs no storage upload or removal.
- Files: `backend/test/creatorModernDocumentApi.test.js`, `docs/creator-followups/25-ACCEPTANCE-MATRIX.md`, `docs/WORKLOG.md`.
- Verification: `node --test test/creatorDocumentApi.test.js test/creatorModernDocumentApi.test.js` passed (4/4). Mocked archive RPC and storage only; SQL transaction and live retention remain open.
- Commit(s): None.

## 2026-12-17 - Verify Work List first-use accessibility
- What: Added a DOM regression for first-use Work List accessible names and tab/panel relationships, status live region, visible filters/actions, and Refresh issuing a new directory request.
- Files: `backend/test/influencerFrontend.test.js`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/25-ACCEPTANCE-MATRIX.md`, `docs/WORKLOG.md`.
- Verification: Targeted frontend selection passed 9/9. This is jsdom coverage; authenticated browser, screen-reader, focus, responsive and contrast checks remain open.
- Commit(s): None.

## 2026-12-17 - Extend offline document copier validation
- What: Added reference-validation tests for path traversal rejection, the 20 MB private-bucket limit, and safe leading-slash normalization; existing copier behavior already enforced these rules.
- Files: `backend/test/copyCreatorLegacyDocuments.test.js`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/25-ACCEPTANCE-MATRIX.md`, `docs/WORKLOG.md`.
- Verification: `node --test test/copyCreatorLegacyDocuments.test.js` passed (2/2). Offline only; no Supabase or storage access.
- Commit(s): None.

## 2026-12-17 - Audit work-scoped follow-up transitions
- What: Reviewed T07 route gates, authenticated actor propagation, work-scoped RPC arguments, and migration 012 transition guards. Existing tests cover View-only denial, scope mismatch and transition payloads; no concrete local gap was found.
- Files: `backend/server.js`, `backend/services/influencerCore.js`, `backend/sql/creator_v2/012_creator_work_followups.sql`, `backend/test/influencerApi.test.js`, `backend/test/influencerCore.test.js`.
- Verification: Static source and focused-test inventory only; no database or browser transition was executed. DB transaction and authenticated browser evidence remain open.
- Commit(s): None.

## 2026-12-17 - Freeze native AD Rights invoice sets
- What: Applied migration 033 to GLASAFE. A native purchase can be approved before invoices; then one batch (with multiple files) may be attached. The set is frozen after that batch; before approval Founder can delete the entire active set so the handler can replace it.
- Files: `backend/sql/creator_v2/033_creator_rights_invoice_set_freeze.sql`, `backend/test/influencerApi.test.js`, `backend/test/influencerFrontend.test.js`, `frontend/influencer-followup.html`, `docs/creator-followups/20-DECISION-LOG.md`, `docs/creator-followups/09-API-CONTRACTS.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/25-ACCEPTANCE-MATRIX.md`, `PROJECT_BRAIN.md`, `CLAUDE.md`.
- Verification: Core plus offline copier 46/46; selected UI 8/8; selected rights API 2/2; document API 3/3. Read-only GLASAFE verification found migration `20261217154708`, both statement triggers, and the existing active invoice set marked locked. No live invoice or approval record was changed. PostgreSQL concurrency rehearsal and authenticated browser acceptance remain open.
- Commit(s): None.

## 2026-12-17 - Verify Founder queue without notification counts
- What: Strengthened the Founder Decision Dashboard DOM/API regression to assert the retired count/notification endpoints and badge are absent while two modern pending approval rows still render through the direct queue.
- Files: `backend/test/influencerFrontend.test.js`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/25-ACCEPTANCE-MATRIX.md`, `docs/WORKLOG.md`.
- Verification: `node --test --test-name-pattern="Founder Decision Dashboard remains directly accessible without a notification badge" test/influencerFrontend.test.js` passed (1/1). Mocked queue and server-source assertion only; live queue and browser acceptance remain open.
- Commit(s): None.

## 2026-12-17 - Rerun Creator cutover postflight
- What: Reran the 14 SELECT-only reconciliation and catalog checks against GLASAFE and confirmed migration history through 032.
- Files: `backend/scripts/creator-cutover-postflight.sql`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/24-DATA-TRANSFER-MAP.md`, `docs/WORKLOG.md`.
- Verification: 203/203 influencer and 1/1 follow-up snapshots match; all 156 required payment histories and 5/5 rights entries reconcile; all 73 accepted deals are transferred but 71 remain classified unresolved; 103/103 document copies remain verified; follow-up target tables are empty; catalog still has 2 legacy foreign keys, 9 triggers, 15 routines and 5 dependent views. No business/source rows or schema were changed. Legacy tables remain necessary.
- Commit(s): None.

## 2026-12-17 - Add offline Creator document-copy regression
- What: Added an injectable database seam to the legacy document-copy script and moved environment loading/client creation behind its CLI entry point. Added an offline fake-storage test for source preservation, verified retries, and corrupt-target fail-closed behavior.
- Files: `backend/scripts/copy-creator-legacy-documents.js`, `backend/test/copyCreatorLegacyDocuments.test.js`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/25-ACCEPTANCE-MATRIX.md`, `docs/WORKLOG.md`.
- Verification: `node --test test/copyCreatorLegacyDocuments.test.js` passed (1/1). No Supabase or live storage was accessed.
- Commit(s): None.

## 2026-12-17 - Verify Work List first-use defaults
- What: Added a mocked DOM acceptance for default Work List selection, neutral pending/active counts, and absence of an exception queue.
- Files: `backend/test/influencerFrontend.test.js`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/25-ACCEPTANCE-MATRIX.md`, `docs/WORKLOG.md`.
- Verification: `node --test --test-name-pattern="Work List opens by default with neutral pending counts and no exception queue" test/influencerFrontend.test.js` passed (1/1). Browser walkthrough and first-use study remain open.
- Commit(s): None.

## 2026-12-17 - Verify payable invoice replacement controls
- What: Added a mocked Work Details regression for the D7 payable invoice lifecycle: Founder deletes the pre-approval invoice, handler attaches a replacement, and approval removes both upload and delete controls.
- Files: `backend/test/influencerFrontend.test.js`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/25-ACCEPTANCE-MATRIX.md`, `docs/WORKLOG.md`.
- Verification: Targeted D7 and D17 invoice UI regressions passed (2/2). This is mocked DOM evidence; route authorization, storage cleanup, database trigger transactions and complete invoice set immutability remain open.
- Commit(s): None.

## 2026-12-17 - Exclude product and delivery costs from Work List export
- What: Filtered known legacy financial/payment/AD Rights fields, raw legacy profile snapshots, and the nested `execution_products` cost array out of dynamic Work List CSV columns while preserving the accepted creator total and ordinary details. Extended the export regression with direct and nested legacy financial values.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/25-ACCEPTANCE-MATRIX.md`, `docs/WORKLOG.md`.
- Verification: `node --test --test-name-pattern="Work List filters load all pages and export only matching detailed works" test/influencerFrontend.test.js` passed (1/1). The test asserts payment/right/cost keys and values, including nested product unit price, are absent while accepted creator total and normal profile/work details remain. Metrics and other reports remain partially source-reviewed; the filter is a known-key deny set.
- Commit(s): None.

## 2026-12-17 - Continue Creator redesign acceptance work
- What: Audited D17 decision execution through the installed approval wrapper and its legacy-named delegate, confirmed the applied 032 body removes the invoice prerequisite, and extended T08/T25 brief-first evidence. Corrected stale T16/T24/A05 documentation and expanded the SELECT-only cutover routine inventory to include qualified function/procedure signatures.
- Files: `backend/scripts/creator-cutover-postflight.sql`, `backend/test/influencerFrontend.test.js`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/24-DATA-TRANSFER-MAP.md`, `docs/creator-followups/25-ACCEPTANCE-MATRIX.md`, `PROJECT_BRAIN.md`, `CLAUDE.md`, `docs/WORKLOG.md`.
- Verification: `influencerCore.test.js` passed 44/44; selected AD Rights API tests 2/2; modern document API tests 3/3; unassigned brief DOM test 1/1. Live read-only Supabase inspection confirmed the active six-argument wrapper delegates to the updated legacy function, whose native rights branch has no invoice-table prerequisite. The refreshed read-only catalog query returned 15 legacy-referencing public routine signatures and five regular views (no materialized views); scoped `git diff --check` passed. No business record was changed; old tables remain required.
- Commit(s): None.

## 2026-12-17 - Make Creator cutover routine inventory identifiable
- What: Updated the SELECT-only cutover postflight routine inventory to report schema, routine name, function/procedure kind, and identity arguments, including procedures.
- Why: Retirement review must distinguish overloaded routine signatures and include every routine kind before deciding which legacy dependencies remain.
- Verification: Static inspection confirms the script remains SELECT-only. `git diff --check` passed for the script and this worklog. No live database was accessed.
- Files: `backend/scripts/creator-cutover-postflight.sql`, `docs/WORKLOG.md`.
- Commit(s): None.

## 2026-12-17 - Remove arbitrary Creator negotiation round cap
- What: Removed the 50-record validation ceiling from legacy Creator negotiation rounds and added a mocked service regression that persists round 51 and a subsequent round while preserving earlier round order and actor attribution.
- Why: Acceptance scenario A12 requires later negotiation rounds without an arbitrary application limit.
- Verification: `node --test --test-name-pattern="preserves earlier rounds and persists round 51" test/influencerCore.test.js` passed (1/1). No database or live system was accessed.
- Files: `backend/services/influencerCore.js`, `backend/test/influencerCore.test.js`, `docs/WORKLOG.md`.
- Commit(s): None.

## 2026-12-17 - Keep paid legacy content work active
- What: Updated Creator relationship summaries to load the per-work content status and keep legacy payment-complete works active while delivery is pending or unknown. Added regression coverage for unknown, pending and complete content states on a fully paid legacy work.
- Why: D6 permits full settlement before delivery; a legacy `payment_complete` status must not imply that unverified content has been completed.
- Verification: Focused `influencerCore.test.js` cases for paid legacy projection, Creator relationship summary, and A16 two-of-three delivery/early settlement passed (3/3). `node --check services/influencerCore.js` passed. No live database was accessed; transaction behavior remains unverified.
- Files: `backend/services/influencerCore.js`, `backend/test/influencerCore.test.js`, `docs/WORKLOG.md`.
- Commit(s): None.

## 2026-12-17 - Add Creator acceptance evidence matrix
- What: Added `docs/creator-followups/25-ACCEPTANCE-MATRIX.md` mapping A01ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¦ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â¦ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦ÃƒÂ¢Ã¢â€šÂ¬Ã…â€œA25 and D1ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¦ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â¦ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦ÃƒÂ¢Ã¢â€šÂ¬Ã…â€œD17 to current named tests, migration/postflight evidence, and remaining gates. Marked mock/UI checks separately from database proof and retained unresolved acceptance blockers.
- Why: Make T25 reviewable without overstating the maturity of migrations, mocked tests, or live workflow acceptance.
- Verification: Read-only cross-check against `18-TEST-SCENARIOS.md`, `19-ACCEPTANCE-CRITERIA.md`, `20-DECISION-LOG.md`, `21-COVERAGE-MATRIX.md`, `22-IMPLEMENTATION-PROGRESS.md`, `24-DATA-TRANSFER-MAP.md`, and current test inventory. Matrix refreshed against the latest reported focused T07, T17, T18, T22 (2/2 document API suites) and T23 (accessible control names 1/1) results; those tests were run separately, not by this documentation task. No live systems were accessed.
- Files: `docs/creator-followups/25-ACCEPTANCE-MATRIX.md`, `docs/WORKLOG.md`.
- Commit(s): None.

## 2026-12-17 - Allow native AD Rights approval before invoice
- What: Recorded D17 and updated the native rights workflow to submit and approve before invoice upload, then attach invoice files after approval while keeping attached files immutable. Applied migration 032 and updated Work Details so draft submission no longer requires an invoice and approved purchases retain the upload control.
- Why: The owner confirmed the A18/D7 timing rule: approval may happen first, followed by invoice attachment; approved files cannot be edited or deleted.
- Verification: Supabase records `20261217143826 creator_rights_approval_before_invoice`. Read-only catalog checks confirm the existing six-argument service-role decision wrapper remains installed, native submission and approval no longer require an invoice, and the invoice guard permits approved inserts. Combined targeted T07/T17/T18/T23 API+DOM regression run passes 5/5, covering View denial/work scope/error mapping, installments while content remains pending, invoice-free approval and post-approval upload, hidden delete control, and accessible active Work Details controls. Added a T07 API regression for View denial, work/authenticated-actor scope and stale/invalid transition mapping (1/1), plus a T23 DOM check that active Work Details controls have accessible names (1/1). Found and fixed the native AD Rights invoice bucket mismatch: new work-scoped files now upload to `creator-private-documents`, and the API test uploads then reads/signs that exact inserted row. Added modern document route coverage for Approach, Execution, payable and AD Rights invoice reads plus Execution orphan-upload cleanup; both document API suites pass (2/2). A read-only copier audit found source preservation and safe verified-target retries; corrupt target/ledger recovery is manual and future private-bucket source references could be recopied redundantly. A post-migration read-only query reconfirmed Pujah, Rekha and Swastik requests remain pending at revision 1 with zero decision events. T16 review found and fixed a relationship-status gap: paid legacy work with delivery-history-unknown or pending content now remains active until the normalized content view reports completion; `influencerCore.test.js` passes 44/44. No live business approval or authenticated browser walkthrough was performed.
- Files: `backend/sql/creator_v2/032_creator_rights_approval_before_invoice.sql`, `backend/server.js`, `frontend/influencer-followup.html`, `backend/test/influencerApi.test.js`, `backend/test/influencerFrontend.test.js`, `backend/test/creatorModernDocumentApi.test.js`, `backend/services/influencerCore.js`, `backend/test/influencerCore.test.js`, `docs/creator-followups/20-DECISION-LOG.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/24-DATA-TRANSFER-MAP.md`, `PROJECT_BRAIN.md`, `CLAUDE.md`, `docs/WORKLOG.md`.
- Commit(s): None.

## 2026-12-17 - Verify brief-first Creator assignment
- What: Added a Work List DOM acceptance for saving an unassigned brief and assigning its creator, account, and team only once. After assignment, the work remains linked to the original creator and does not expose a replacement control.
- Why: Verify the D9/T08 path preserves creator ownership while allowing a brief to exist before creator selection.
- Verification: `node --test --test-name-pattern="Work List saves a brief before creator assignment" test/influencerFrontend.test.js` passed (1/1). This is a mock/DOM check; database and authenticated browser acceptance remain open.
- Files: `backend/test/influencerFrontend.test.js`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/WORKLOG.md`.
- Commit(s): None.

## 2026-12-17 - Audit unresolved Creator accepted deals
- What: Added a SELECT-only detail report for accepted-deal exceptions, including versioned source snapshots/hashes, round evidence, offer/deal terms, and every legacy payment-history version. Ran it read-only against GLASAFE; no source or target rows changed.
- Why: The 52 accepted-total mismatches, two payment/status conflicts, and one offer missing creator allocation must be reviewed individually before any deal correction or old-table retirement.
- Verification: The report returned 55 rows: 52 `accepted_total_does_not_match_offer_total`, two `legacy_payment_or_status_conflict`, and one `offer_missing_creator_allocation`. Existing unresolved deal classifications remain unchanged; no migration or data repair was applied.
- Files: `backend/scripts/creator-accepted-deal-exception-audit.sql`, `docs/creator-followups/24-DATA-TRANSFER-MAP.md`, `docs/WORKLOG.md`.
- Commit(s): None.

## 2026-12-17 - Harden Creator work reassignment intervals
- What: Applied migration 031, updating `reassign_creator_work` to capture assignment timestamps after locking the work and to validate the active actor plus Social/Performance assignee inside the transaction. Added focused service coverage for stable status age and overdue classification.
- Why: A reassignment transaction could start before another transaction but acquire the work lock afterward; `now()` would then predate the current assignment interval and fail the period constraint. Transaction-time validation also closes the gap between route-level assignee checks and the database write.
- Verification: Supabase migration history records `20261217141912 creator_assignment_interval_lock_time`. Read-only verification confirms the installed RPC uses empty `search_path`, grants execute only to `service_role`, validates designation, and places `clock_timestamp()` after the `FOR UPDATE` lock. `node --test --test-name-pattern="handler reassignment keeps the work scope|handler reassignment rejects inactive|creator work directory preserves status age" test/influencerCore.test.js` passed (3/3). Full database concurrency rehearsal remains unavailable without an isolated DB; no source rows changed.
- Files: `backend/sql/creator_v2/031_creator_assignment_interval_lock_time.sql`, `backend/test/influencerCore.test.js`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/24-DATA-TRANSFER-MAP.md`, `PROJECT_BRAIN.md`, `CLAUDE.md`, `docs/WORKLOG.md`.
- Commit(s): None.

## 2026-12-17 - Apply Creator approval and offer response fixes
- What: Reviewed and applied migration 029 for normalized offer responses on native works and migration 030 for atomic Founder approval of eligible legacy team counters. The 030 bridge records a new typed offer and accepted deal, preserves Founder attribution, requires live evidence of zero AD Rights, and synchronizes the legacy accepted round. Added Creator merge, Founder queue, no-product execution, AD Rights invoice access, and Creator spend exclusion regressions. Kept all pending D15 records unchanged and recorded the unresolved A18/D7 native AD Rights invoice-timing conflict.
- Why: The installed price-approval RPC accepted legacy team counters without linking an offer, causing accepted-deal capture to roll back the whole decision. Native offer response also previously required a legacy influencer row. The clarified owner rules require no-product work to skip dispatch and D11 Creator spend to exclude rights/product/delivery costs.
- Verification: Supabase migration history records `20261217135327 creator_native_offer_response` and `20261217140003 creator_legacy_counter_acceptance`. Read-only catalog checks confirm service-role-only RPC access, internal trigger/helper permissions, and ordered bridge-before-deal triggers. Pujah ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â¦ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¹10,000 and Rekha ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â¦ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¹45,000 remain pending with original work state, one opening offer each, and no accepted deals. The Swastik ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â¦ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¹7,000 AD Rights request remains pending with zero decision events. SELECT-only postflight reconfirmed 203/203 influencer and 1/1 follow-up snapshots, 407 source-history rows, 156/156 required payment-history matches, 5/5 rights mappings, 73 accepted deals, 103/103 verified documents, 2 old-table foreign keys, 9 old-table triggers, 15 routines referencing old tables, and 5 views. Focused Creator merge, Founder queue DOM, no-product DOM, native offer-response API, AD Rights invoice access, and Creator spend tests passed (1/1, 1/1, 1/1, 2/2, 1/1, 1/1); test files passed `node --check`. `git diff --check` reports only pre-existing trailing whitespace in `backend/services/shadowfaxImport.js`; no live approval or deployment was performed.
- Files: `backend/sql/creator_v2/029_creator_native_offer_response.sql`, `backend/sql/creator_v2/030_creator_legacy_counter_acceptance.sql`, `backend/services/influencerCore.js`, `backend/test/influencerApi.test.js`, `backend/test/influencerFrontend.test.js`, `backend/test/influencerCore.test.js`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/24-DATA-TRANSFER-MAP.md`, `docs/WORKLOG.md`.
- Commit(s): None.

## 2026-12-17 - Verify per-video delivery in Work Details
- What: Added a focused Work Details DOM/API regression for three independent video units. It records confirmed dates against each selected work and unit, verifies 1/3 and 2/3 remain content-pending, and verifies the third delivery completes content without a publication URL.
- Why: Prove the visible per-video workflow follows A16 and keeps content completion independent from publication and settlement.
- Verification: `node --test --test-name-pattern="Work Details records dated delivery per video" test/influencerFrontend.test.js` passed (1/1). The mocked UI/API harness does not verify live transaction or concurrency behavior.
- Files: `backend/test/influencerFrontend.test.js`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/WORKLOG.md`.
- Commit(s): None.

## 2026-12-17 - Verify request-scoped Founder queue decisions
- What: Added mocked API acceptance showing an Admin decision is bound to one approval-request ID and authenticated actor, the response becomes terminal, only that request leaves the pending queue, and an unrelated request remains.
- Why: Exercise the D15 queue-removal behavior without making decisions on live approval records.
- Verification: `node --test --test-name-pattern="Founder price decision is request-scoped" test/influencerApi.test.js` passed (1/1). The endpoint response does not include a work projection, so this test does not prove the linked work row was updated; the installed RPC body still needs read-only verification.
- Files: `backend/test/influencerApi.test.js`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/WORKLOG.md`.
- Commit(s): None.

## 2026-12-17 - Verify modern AD Rights independence and Work List landing
- What: Added focused API coverage for two independent additional-rights purchases on one work with separate Founder outcomes, and a DOM regression confirming the retired Founder hash cannot displace the Work List landing or trigger legacy queue requests. Updated the T18/T23/T25 progress notes.
- Why: Validate separate rights decisions and the D12 shared Work List landing in the modern workflow.
- Verification: `node --test --test-name-pattern="AD Rights purchases on one work|only an Admin can mark installments" test/influencerApi.test.js` passed (2/2); `node --test --test-name-pattern="partnership-dashboard|active panels" test/influencerFrontend.test.js` passed (2/2). Both use mocks/DOM harnesses; live RPC transactions and authenticated browser behavior remain unverified.
- Files: `backend/test/influencerApi.test.js`, `backend/test/influencerFrontend.test.js`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/WORKLOG.md`.
- Commit(s): None.

## 2026-12-17 - Verify early final Creator settlement
- What: Extended the focused payable API acceptance to interleave Founder approvals and two installments, including the final payment while content remains pending. Confirmed View-only/non-Admin settlement is denied and the API does not gate settlement on content status.
- Why: Cover the clarified D6/A17 rule allowing multiple partial payments before or after delivery, including final settlement before all videos are delivered.
- Verification: `node --test --test-name-pattern="only an Admin can mark installments paid" test/influencerApi.test.js` passed (1/1). This exercises mocked route/service contracts, not the database balance transaction or concurrency.
- Files: `backend/test/influencerApi.test.js`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/WORKLOG.md`.
- Commit(s): None.

## 2026-12-17 - Repeat Creator cutover postflight
- What: Added a SELECT-only cutover postflight script and ran each of its 14 checks individually against GLASAFE. The script reconciles source snapshots and mappings, payment and rights history, accepted deals, follow-ups, private document copies, and remaining legacy catalog dependencies.
- Why: Make the cutover evidence repeatable while retaining the old tables until data, workflow, recovery, deployment, and observation gates pass.
- Verification: 203/203 influencer rows and 1/1 follow-up row map with zero snapshot mismatches; all 156 required payment snapshots and 5/5 rights entries reconcile; 73 accepted-deal rows retain explicit exceptions (52 total/offer mismatches, 2 payment/status conflicts, 2 linked, 16 missing terms, 1 missing creator allocation); the profile-only follow-up reconciles; work-follow-up tables remain empty; 103/103 document copies remain verified. Catalog still has two old-table foreign keys, nine triggers, 13 routines and five views. Queries were read-only; no migration or production data was changed.
- Files: `backend/scripts/creator-cutover-postflight.sql`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/24-DATA-TRANSFER-MAP.md`, `docs/WORKLOG.md`.
- Commit(s): None.

## 2026-12-17 - Verify private Creator document downloads
- What: Added a focused API regression for Creator Execution contract downloads. It verifies View-only access, rejection before database/storage reads when access is absent, fail-closed behavior for missing legacy copy mappings, and signed URLs limited to the verified private bucket and target path.
- Why: Exercise the permission and private-copy boundaries that protect Creator evidence during the staged cutover.
- Verification: `node --test test/creatorDocumentApi.test.js` passed (1/1). Other Creator file GET routes and the migration copy script still lack focused route-level tests; no live storage was accessed.
- Files: `backend/test/creatorDocumentApi.test.js`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/WORKLOG.md`.
- Commit(s): None.

## 2026-12-17 - Verify Work List follow-up transitions
- What: Added a focused Work List DOM acceptance scenario for work-scoped follow-up remarks and scheduled items, covering create, edit, reschedule, complete, reopen, soft-remove, actor display, history refresh, and retained removed rows. Updated the T07/T25 progress register with the verified scope.
- Why: Confirm the visible workflow carries the work ID through every transition and refreshes its history after writes.
- Verification: `node --test --test-name-pattern="Work List follow-ups support" test/influencerFrontend.test.js` passed (1/1). This is a mocked DOM/API harness; live database transitions and authenticated browser behavior remain unverified.
- Files: `backend/test/influencerFrontend.test.js`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/WORKLOG.md`.
- Commit(s): None.

## 2026-12-17 - Cover Creator content and settlement independence
- What: Added a focused service regression for the D6/A16 boundary: two of three videos remains content-pending; Founder settlement may bring the balance to zero before final delivery; the third dated delivery completes content without requiring a publication link.
- Why: Verify the explicitly confirmed rule that settlement and content delivery progress independently.
- Verification: `node --test --test-name-pattern="per-video content progress" test/influencerCore.test.js` passed (1/1); full `test/influencerCore.test.js` passes 41/41. The test uses mocked views and RPC responses, so it does not verify live SQL transaction behavior or database concurrency.
- Files: `backend/test/influencerCore.test.js`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/WORKLOG.md`.
- Commit(s): None.

## 2026-12-17 - Verify Creator redesign test slices and fix profile save
- What: Removed stale test fixtures that asserted pre-normalization service contracts, and updated visible Creator List/Work List fixtures to match the current routes. Fixed profile save rendering so it no longer calls the removed `createWorkCreator` control after a successful normalized save. Kept the remaining legacy workflow test failures visible for follow-up instead of changing those workflows to satisfy old fixtures.
- Why: Catch and fix a real post-save UI exception while distinguishing normalized workflow coverage from old UI contract drift.
- Verification: `influencerCore.test.js` passes 40/40; `influencerApi.test.js` passes 11/11; focused frontend edit/save/history/detail checks pass 5/5. Full `influencerFrontend.test.js`: 40 pass, 35 fail, 6 skipped; remaining failures target prior Creator List/Founder/Negotiation/Execution/Payment/AD Rights assumptions. Browser acceptance could not run because the connected browser host was unavailable. `node --check` and scoped `git diff --check` pass apart from the pre-existing extra blank line at EOF in `influencerCore.test.js`.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerCore.test.js`, `backend/test/influencerFrontend.test.js`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/WORKLOG.md`.
- Commit(s): None.

## 2026-12-17 - Keep normalized Creator edits on normalized APIs
- What: Updated the visible Creator List edit action to fetch normalized profiles without falling back to legacy influencer records. Normalized profile edits also skip the old Instagram lookup; hidden legacy list callers retain their compatibility path.
- Why: Avoid silently editing a legacy row when a normalized profile request fails during the staged cutover.
- Verification: Static call-site review confirms only the normalized Creator List opts into profile-only lookup; hidden legacy list actions and legacy deep links retain their existing behavior. `node --check backend/server.js` and `node --check backend/services/influencerCore.js` passed. The T07 transition regression passed (1/1), covering create/edit/reschedule/complete/reopen/remove RPC scope and payloads. Normalized profile edit regressions passed (2/2), covering successful edits and a 404 that does not fall back to legacy GET or username lookup.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerCore.test.js`, `backend/test/influencerFrontend.test.js`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/WORKLOG.md`.
- Commit(s): None.

## 2026-12-17 - Fail closed on unmapped Creator documents
- What: Changed Creator document resolution so new private-bucket paths remain readable directly, while legacy-source paths require a verified ledger row targeting `creator-private-documents`. Missing, unverified, or non-private mappings now return 404 instead of falling back to the source bucket. Added regressions for missing and verified copy-ledger rows and updated T22.
- Why: Prevent a missing copy mapping from silently serving a file from the legacy public bucket.
- Verification: `node --test --test-name-pattern='legacy Creator document reads|work-scoped Approach and Execution file lookups' test/influencerCore.test.js` (3 passed). The first run exposed an outdated expected object shape for private-bucket files; the assertion now includes the returned `storage_path`. No SQL or live storage changes were made.
- Files: `backend/services/influencerCore.js`, `backend/test/influencerCore.test.js`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/WORKLOG.md`.

## 2026-12-17 - Remove legacy Creator startup requests
- What: Removed modern Creator page startup calls to the legacy team-negotiation and Founder-metrics availability endpoints. The retired negotiation endpoint returned HTTP 410; the metrics endpoint queried legacy creator data. Removed the old `#partnership-dashboard` startup branch so the Work List remains the landing page, including for old hash URLs. Updated T24 to record the runtime cleanup and outstanding dependencies.
- Why: Stop the modern workspace from loading data for a hidden legacy dashboard and keep startup behavior aligned with D12.
- Verification: Static search confirms neither legacy endpoint is requested at startup. A read-only GLASAFE function-definition check confirmed migration 028 already clears `delivery_history_unknown` when the dated delivery event is recorded; no migration change or database write was needed. No tests were run.
- Files: `frontend/influencer-followup.html`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/WORKLOG.md`.

## 2026-12-17 - Reconcile Creator retirement gate
- What: Consolidated a read-only GLASAFE audit across source lineage, follow-up history, payment history, rights, accepted deals, content status, document copies and database dependencies. Confirmed 203/203 source creator rows and 1/1 follow-up have mapped snapshot/history records with no payload mismatches; all 156 required payment-history rows reconcile; all five rights records match; all 73 accepted-deal rows have work links; and all 103 document copies are verified. Recorded the catalog blockers: two legacy foreign keys, nine triggers on the old tables, 13 routines containing old-table references, and four dependent reconciliation views. Updated the transfer map and progress register; corrected the applied migration count to 028.
- Why: Make the staged table retirement decision depend on explicit live parity and dependency evidence, while retaining old tables until the remaining gates pass.
- Verification: Read-only Supabase SQL against GLASAFE project `srilfkxmkbpjkyryunvm`. No database rows, schema or storage objects were changed; no migration was built or applied and no test suite was run.
- Files: `docs/creator-followups/24-DATA-TRANSFER-MAP.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `PROJECT_BRAIN.md`, `CLAUDE.md`, `docs/WORKLOG.md`.

## 2026-12-17 - Retire profile-scoped Creator follow-up APIs
- What: Changed legacy Creator creation, profile follow-up read/write, follow-up summary, Founder price and team-response endpoints to return HTTP 410 with work-scoped guidance. Removed their service-role client methods so application code no longer reads or writes `influencer_followups` directly; profile history uses the versioned source-snapshot view, and new follow-ups/offer responses use work IDs. Kept both source tables and lineage triggers intact.
- Why: Move the operational workflow off profile-level rows while preserving every historical source version for reconciliation and rollback.
- Verification: `node --test test/influencerApi.test.js` (11 passed); targeted Creator core checks for snapshot history and work-follow-up transitions (2 passed); syntax checks passed. Read-only GLASAFE snapshot: one profile-only source follow-up, zero pending legacy Founder-counter responses, eight pending independent approval requests and one pending rights purchase. No live writes, SQL apply, deployment or source-table deletion occurred.
- Files: `backend/server.js`, `backend/services/influencerCore.js`, `backend/test/influencerApi.test.js`, `backend/test/influencerCore.test.js`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/API_ROUTES.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/24-DATA-TRANSFER-MAP.md`, `docs/WORKLOG.md`.
## 2026-12-17 - Verify the work follow-up transfer gate
- What: Confirmed migration 012 and corrective 012a are in GLASAFE. Read-only live postflight found no work-scoped follow-up items/events or orphan events; the single legacy follow-up remains profile-only in immutable history. Both work-follow-up RPCs execute only for `service_role`. Updated the cutover map and T07 status to distinguish data parity from unrun workflow acceptance.
- Why: An empty normalized target plus preserved profile history proves no work row was omitted, but does not prove create/edit/reschedule/complete/reopen/remove behavior.
- Verification: `supabase_list_migrations` confirms `20261217085438`/`20261217085522` and latest Creator migration `20261217114223`. Read-only SQL counted target items/events, event audits/orphans and RPC grants. No live rows were inserted or changed; no SQL migration was built or applied in this slice.
- Files: `CLAUDE.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/24-DATA-TRANSFER-MAP.md`, `docs/WORKLOG.md`.
## 2026-12-17 - Link settlement to accepted Creator deals
- What: Added and applied migrations 024-025. Work and payable records now have accepted-deal IDs; a database trigger captures native acceptance terms from the exact accepted offer round; payment reservation/settlement balances use the accepted-deal row and only expose an outstanding balance for known, itemized, reconciled terms. Updated completion/archive guards and service projections so unresolved terms do not appear as zero balances.
- Why: Accepted commercial terms are independent of negotiation rounds, and an accepted round pointer alone cannot safely represent historical totals, allocation uncertainty or settlement readiness.
- Verification: GLASAFE migration versions `20261217112002` and `20261217112729` are present. Postflight: 73 current accepted-deal rows, two work pointers settlement-ready, 71 unresolved/blocked, 0 cross-work links, 0 payables/payments, 0 payable rows without deal IDs; ready accepted total/outstanding both INR 24,000. `create_creator_payable` and `mark_creator_payable_paid` execute only for `service_role`; `anon`/`authenticated` are denied. The balance view keeps numeric(12,2) precision. The first 025 apply rolled back on a view typmod mismatch; corrected casts and the successful retry applied atomically. `node --check backend/services/influencerCore.js` and scoped `git diff --check` pass; no app tests or browser workflow were run.
- Files: `backend/sql/creator_v2/024_creator_accepted_deal_links.sql`, `backend/sql/creator_v2/025_creator_accepted_deal_payments.sql`, `backend/services/influencerCore.js`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/creator-followups/21-COVERAGE-MATRIX.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/24-DATA-TRANSFER-MAP.md`, `docs/WORKLOG.md`.

## 2026-12-17 - Reconcile accepted-deal transfer postflight
- What: Re-ran read-only transfer checks after migration 023. Confirmed all 73 accepted-deal rows match the source hash, accepted total and work mapping; verified the previously recorded unknown allocations and settlement conflicts remain explicit. Cross-checked source snapshot, payment-history and rights reconciliation views.
- Why: Establish which transferred records are safe for settlement and which remain blocked before changing the payment schema or considering retirement.
- Verification: 57 known accepted totals (4 itemized, 53 unallocated), 16 unknown totals; statuses are 52 offer-total mismatches, 2 payment/status conflicts, 2 linked, 1 missing creator allocation, and 16 missing terms. Known accepted-total sum is INR 427,800, not a creator-spend total. Source snapshot parity: 203/203 influencers and 1/1 follow-up, zero hash/payload mismatch. Payment-history and rights reconciliation returned no exception rows. Live payable/payment tables contain zero rows. No application tests were run.
- Files: `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/creator-followups/21-COVERAGE-MATRIX.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/24-DATA-TRANSFER-MAP.md`, `docs/WORKLOG.md`.

## 2026-12-17 - Separate accepted Creator deals from offer rounds
- What: Added and applied migration 023 with immutable `creator_accepted_deals` rows separate from offer history. Backfilled all 73 explicit legacy acceptances with exact source version/hash, preserving 57 known totals, four evidenced itemized splits, 53 unallocated totals and 16 unknown totals. Updated Work List/Work Details service projections to read accepted deals, and changed the payment details path to use versioned legacy payment history and suppress an outstanding balance until accepted terms and settlement are reconciled. Added user-facing guidance for missing totals, unknown allocations and conflicting payment evidence.
- Why: Legacy accepted totals frequently differ from the old opening offer row, so treating the offer round as the accepted deal loses terms or invents a split. Immutable accepted-deal records preserve the accepted amount independently and keep unresolved settlement out of live balance math.
- Verification: Supabase recorded `20261217105358 creator_accepted_deals`. Postflight confirmed 73 rows; 57 known amounts; four itemized and 53 unallocated totals; 16 unknown totals; zero source-hash, target-work or accepted-total mismatches; and RLS access restricted to `service_role`. Migration 022's two safe links retain balances of ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â¦ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¹20,000 and ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â¦ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦Ãƒâ€šÃ‚Â¡ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¹4,000. `node --check backend/services/influencerCore.js` and scoped `git diff --check` passed. No application tests or browser workflow were run. Native acceptance/payment RPCs still require conversion to accepted-deal IDs; code is local and not deployed.
- Files: `backend/sql/creator_v2/023_creator_accepted_deals.sql`, `backend/services/influencerCore.js`, `frontend/influencer-followup.html`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/creator-followups/16-MIGRATION-AND-ROLLBACK.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/WORKLOG.md`.

# 2026-12-17 - Align Creator content and payment guidance with D6

- What: Corrected the frontend spec so incomplete video delivery does not imply a payment lock; content progress and settlement balance are independent. Marked applied Creator migrations 004, 005 and 011 accurately in their SQL headers and the implementation register. Added a supersession note to the historical interview draft.
- Files: `docs/creator-followups/10-FRONTEND-SPECIFICATION.md`, `docs/creator-followups/20-DECISION-LOG.md`, `docs/creator-followups/21-COVERAGE-MATRIX.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/23-LIVE-DISCOVERY-2026-12-16.md`, `docs/creator-followups/DISCOVERY-001-210.md`, `backend/sql/creator_v2/004_creator_commercial_records.sql`, `backend/sql/creator_v2/005_creator_partial_payments.sql`, `backend/sql/creator_v2/011_creator_content_delivery.sql`, `docs/WORKLOG.md`
- Verification: The current GLASAFE migration inventory lists versions `20261217085220`, `20261217085255` and `20261217085422` for those migrations. No application tests or browser workflow were run; implementation acceptance is still open.
- Commit(s): None.

# 2026-12-17 - Read legacy Creator follow-up history from transfer snapshots

- What: Changed the Creator profile follow-up history service to read the latest versioned `creator_legacy_latest_source_snapshot` records, including profile-only rows and work-linked rows, rather than querying `influencer_followups`. Current deleted snapshots remain hidden, and historical follow-ups are not assigned to a work when the source had no work owner.
- Files: `backend/services/influencerCore.js`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/WORKLOG.md`
- Verification: A read-only GLASAFE service-role read exercised the exact JSON owner filter and `listCreatorProfileFollowups`; it returned the one existing profile-owned record (1/1, no pagination remainder). `node --check backend/services/influencerCore.js` and scoped `git diff --check` passed. No app tests were run. Legacy profile-level follow-up create/delete routes remain and prevent table retirement.
- Commit(s): None.

# 2026-12-17 - Audit Creator retirement dependencies

- What: Completed a read-only live catalog check and local source audit after transferring exact-reference Creator documents to private storage. Confirmed the `creator_works_legacy_influencer_id_fkey`, legacy follow-up profile FK, eight triggers across the two source tables, and extensive remaining `influencers` / `influencer_followups` service calls. Recorded that the migration is additive and source-preserving; table retirement is still blocked.
- Files: `docs/creator-followups/08-DATABASE-ARCHITECTURE.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/23-LIVE-DISCOVERY-2026-12-16.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: JavaScript syntax checks passed for `backend/server.js`, `backend/services/influencerCore.js`, and `backend/scripts/copy-creator-legacy-documents.js`. Scoped `git diff --check` passed. Live catalog query found the named FK/trigger dependencies. No app tests or browser workflow run; local code is not deployed. No table, row, source object or original storage path was deleted.
- Commit(s): None.

# 2026-12-17 - Copy referenced Creator documents into private storage

- What: Applied migrations 020 and 021 for a service-role-only immutable document-copy ledger, then ran the GLASAFE-only copy script. It copied only exact file paths referenced by work Approach, Execution contracts, rights invoices and legacy payment history into `creator-private-documents`; source objects and database references remain unchanged. Updated local document read services/routes to resolve source bucket/path through the ledger. Added signed-read verification mode.
- Files: `backend/sql/creator_v2/020_creator_document_copy_ledger.sql`, `backend/sql/creator_v2/021_creator_document_copy_ledger_immutable.sql`, `backend/scripts/copy-creator-legacy-documents.js`, `backend/services/influencerCore.js`, `backend/server.js`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/creator-followups/16-MIGRATION-AND-ROLLBACK.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/24-DATA-TRANSFER-MAP.md`, `docs/WORKLOG.md`
- Verification: Supabase history records `20261217095613 creator_document_copy_ledger` and `20261217100505 creator_document_copy_ledger_immutable`. The copy run completed 103/103 with 25,266,868 bytes and zero failures. Live postflight found zero missing source or target objects, zero source/target size mismatches, and 103 valid SHA-256 ledger entries. Signed-read link generation succeeded for all 103. Server, service and script syntax checks passed; scoped `git diff --check` passed. No application tests or browser walkthrough were run. Local route changes are not deployed; source objects and references remain unchanged.
- Commit(s): None.

# 2026-12-17 - Reconcile legacy AD Rights invoice file

- What: A bucket-aware storage audit found one imported AD Rights invoice path stored in `creator-ad-rights-invoices`, with an existing 843,454-byte object but no row in the normalized rights invoice-file table. Added and applied migration 019 to insert the exact source bucket/path/name/type/size, mark uploader attribution unknown, and allow only that source-matched import exception for approved historical purchases. Native file uploads still require a known uploader before approval and approved file sets remain immutable.
- Files: `backend/sql/creator_v2/019_creator_legacy_rights_invoice_references.sql`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/creator-followups/16-MIGRATION-AND-ROLLBACK.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/24-DATA-TRANSFER-MAP.md`, `docs/WORKLOG.md`
- Verification: Supabase migration history records `20261217095102 creator_legacy_rights_invoice_references`. Live postflight confirms the invoice row links to its exact source purchase and extant object, remains excluded from reports, and carries `uploaded_by=NULL` with `actor_attribution='unknown_legacy'`. A bucket-aware inventory matched all 103 referenced objects: 64 Approach, 24 Execution, 14 payment and 1 AD Rights invoice. File bytes have not been copied to the private bucket or hash-verified; 84 unreferenced Creator-prefixed objects remain untouched.
- Commit(s): None.

# 2026-12-17 - Start native Creator work-write cutover

- What: Added and applied Creator migration 018 with service-role-only RPCs for creating a creator-bound work, assigning a creator to an unassigned brief, and submitting an Approach on a native work without touching `influencers` or `influencer_followups`. Updated the local service to use the native create/assign RPCs and route Approach submission to the legacy-compatible or native RPC based on the work's legacy link. Existing linked work keeps its compatibility projection while the old workflows remain active.
- Files: `backend/sql/creator_v2/018_creator_native_work_writes.sql`, `backend/services/influencerCore.js`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/creator-followups/16-MIGRATION-AND-ROLLBACK.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/WORKLOG.md`
- Verification: Supabase applied migration `20261217094036 creator_native_work_writes`. Live catalog check found all three RPCs, `service_role` execute granted and `authenticated` denied; none references either old Creator table. `node --check backend/services/influencerCore.js` and `git diff --check` passed. No application tests or workflow writes were run. Changes have not been pushed or deployed.
- Commit(s): None.

## 2026-12-17 - Cut over modern Work List and detail reads
- What: Added and applied migration 017 for a service-role-only, security-invoker view of each source's latest versioned snapshot. The modern normalized profile/work list and selected-work detail/history paths now use this view instead of querying `influencers`; workflow/settlement status comes from `creator_works`, and offer history comes from `creator_offers` plus approval requests. The original `work_data` remains a baseline/fallback and detailed export source.
- Files: `backend/sql/creator_v2/017_creator_legacy_snapshot_access.sql`, `backend/services/influencerCore.js`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/24-DATA-TRANSFER-MAP.md`, `docs/WORKLOG.md`
- Verification: Supabase migration history records `20261217092354 creator_legacy_snapshot_access`. Static inspection confirmed the normalized profile/work list and detail/history service paths no longer query the legacy base table; `node --check backend/services/influencerCore.js` and focused `git diff --check` passed. Read-only GLASAFE checks found exact current JSON and SHA-256 parity for all 203 influencer snapshots, denied `anon`/`authenticated` and allowed `service_role` view access, 211 offers, no invalid accepted-offer links or orphan offer requests, and no fully paid work in a nonterminal status. Other profile and legacy writer dependencies remain and block retirement.
- Commit(s): None.

## 2026-12-17 - Capture full legacy Creator source rows
- What: Added and applied additive source-history/lineage migrations 000 and 000a before the Creator v2 domain migrations. They snapshot complete `influencers` and `influencer_followups` JSON rows with SHA-256 hashes, keep the exact existing influencer-to-work UUID mapping current for both work-first and source-first creation, and install triggers to append future updates and deletes. Extended the prepared payment and follow-up migrations with domain lineage/reconciliation paths; those migrations remain unapplied.
- Files: `backend/sql/creator_v2/000_creator_legacy_lineage.sql`, `backend/sql/creator_v2/000a_creator_legacy_lineage_sync.sql`, `backend/sql/creator_v2/005_creator_partial_payments.sql`, `backend/sql/creator_v2/012_creator_work_followups.sql`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/creator-followups/00-INDEX.md`, `docs/creator-followups/16-MIGRATION-AND-ROLLBACK.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/24-DATA-TRANSFER-MAP.md`, `docs/creator-followups/23-LIVE-DISCOVERY-2026-12-16.md`, `docs/WORKLOG.md`
- Verification: Supabase migration history records `20261217083429 creator_legacy_lineage` and `20261217083937 creator_legacy_lineage_sync`. Live reconciliation reports 203/203 influencer rows with matching snapshots and mapped work targets, plus 1/1 follow-up snapshots; no current payload mismatches. The profile-only follow-up has no work mapping and remains unresolved until migration 012. Both snapshot triggers and the work-lineage trigger are enabled. No old table was deleted.
- Commit(s): None.

## 2026-12-17 - Audit prepared migrations for legacy data gaps
- What: Compared the live source fields with prepared Creator migrations. Found that 005 has no typed import of legacy payment/invoice facts and 012 has no import for legacy follow-ups. The sole live follow-up is profile-only, so assigning it to a work would invent ownership. Migration 010 retains only selected execution fields; product/delivery/advance/balance cost facts and the old payment-contract path need a historical target. Recorded these as hard blockers before live copy.
- Files: `backend/sql/creator_v2/005_creator_partial_payments.sql` (review only), `backend/sql/creator_v2/010_creator_execution_dispatch.sql` (review only), `backend/sql/creator_v2/012_creator_work_followups.sql` (review only), `docs/creator-followups/24-DATA-TRANSFER-MAP.md`, `docs/WORKLOG.md`
- Verification: Read-only live queries confirmed one profile-only pending follow-up with quoted price and next date; 14 ordinary invoice paths, 5 legacy payment timestamps, 3 rows each with rights approval/invoice JSON. SQL inspection confirmed 005 and 012 contain no matching legacy backfill inserts. No live business data was changed.
- Commit(s): None.

## 2026-12-17 - Map the live Creator data transfer
- What: Queried aggregate production counts for profile, work, follow-up, Approach, Execution, invoice, paid, and rights records. Added a source-to-target mapping with preserved IDs, field families, unknown-value handling, file lineage, idempotency, and explicit retirement gates. The audit confirms the legacy `influencers` table remains operationally required by prepared SQL and service code; source-table deletion must wait until those paths are replaced.
- Files: `docs/creator-followups/23-LIVE-DISCOVERY-2026-12-16.md`, `docs/creator-followups/24-DATA-TRANSFER-MAP.md`, `docs/creator-followups/00-INDEX.md`, `docs/creator-followups/08-DATABASE-ARCHITECTURE.md`, `docs/creator-followups/16-MIGRATION-AND-ROLLBACK.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Read-only aggregate query confirmed 147 profiles, 203 works and linked legacy rows, 1 follow-up, 64 completed Approach rows, 24 Execution evidence rows, 14 ordinary invoice rows, 5 legacy paid timestamps, and 3 each of nonempty rights approval/invoice JSON. The query does not prove structured backfill; migrations 001-014 remain unapplied.
- Commit(s): None.

## 2026-12-17 - Set the live migration and retirement strategy
- What: Recorded the owner's preference to migrate in place without a paid branch, and changed the plan to additive expand/copy/reconcile/switch/retire. The source tables stay intact through reconciliation and new-app acceptance; deletion becomes a separate gated migration. Auditing prepared SQL and service code found ongoing `influencers` dependencies, so the current Creator v2 set is transitional and cannot yet support retiring that source table.
- Files: `docs/creator-followups/08-DATABASE-ARCHITECTURE.md`, `docs/creator-followups/16-MIGRATION-AND-ROLLBACK.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Confirmed `influencers` references in migrations 003-010 and legacy bridges in 004/005; confirmed service reads/writes still use the legacy table. Supabase live inventory still shows Creator v2 migrations 001-014 unapplied. No source data or old table was changed.
- Commit(s): None.

## 2026-12-17 - Align legacy API permission fixture with View/Edit
- What: Re-ran Creator API tests after the broader Creator test run. The failing permission test still toggled the retired `instagram_creator_access` flag while the implementation now checks `instagram_creator_edit_access`; updated the fixture to model a View-only user and reset the new flag after the test. D1 Admin bypass and non-Admin View-only denial are now exercised by the same route test.
- Files: `backend/test/influencerApi.test.js`, `docs/WORKLOG.md`
- Verification: `node --test test/influencerApi.test.js` passed (12/12). The service test file still has 13 failures in mock/query expectations and legacy assertions; those have not yet been reconciled against D9, D11 and the work-scoped schema.
- Commit(s): None.

## 2026-12-17 - Revoke direct access to Creator trigger handlers
- What: Read-only Supabase security findings identified two public `SECURITY DEFINER` Creator history trigger functions with direct `anon` and `authenticated` execution. Added and applied migration 016 to revoke those direct privileges while leaving their `creator_works` and `influencers` triggers attached. Refreshed Creator migration progress and project instructions. The larger Creator v2 schema remains pending migration rehearsal and coordinated cutover.
- Files: `backend/sql/creator_v2/016_creator_trigger_function_acl.sql`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/WORKLOG.md`
- Verification: Live read confirmed both functions remain SECURITY DEFINER, each still has one attached trigger, and neither `anon` nor `authenticated` can execute them directly. Supabase migration history records `20261217075748 creator_trigger_function_acl`. Focused Creator regression selection passed (14/14); broader legacy Creator test files report 57 failures from old expectations/mocks and need review before full compatibility claims.
- Commit(s): None.

## 2026-12-17 - Keep content and payment status independent
- What: Fixed a D6/A16 conflict where legacy `payment_done_at` projected a modern content-pending work as payment complete. Creator work status now preserves Content pending/complete; the Work List and CSV show accepted-work settlement status alongside content progress, calculate unpaid counts and payment filters from settlement state, and keep content-pending rows active after final payment. Creator relationship counts now close a work only when content and settlement are both complete. Added focused service and DOM regressions.
- Files: `backend/services/influencerCore.js`, `backend/test/influencerCore.test.js`, `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/creator-followups/21-COVERAGE-MATRIX.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: The focused Creator service/API/UI selection passed (9/9), including content/payment projection, Founder-only settlement, private upload routing, Work List filtering/export, and tab keyboard navigation. Database-backed two-of-three delivery and settlement remain unverified because Creator v2 migrations 001-014 are unapplied; no live workflow was changed.
- Commit(s): None.

## 2026-12-17 - Improve Creator workspace tab semantics
- What: Added explicit accessible names from the Creator List, Work List and Founder tabs to their controlled panels. Added a focused DOM regression for selected/visible panel agreement and left/right arrow-key activation. T23 remains in progress pending real-browser, broader keyboard/accessibility, and refresh/context acceptance.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/creator-followups/21-COVERAGE-MATRIX.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Focused workspace-tab DOM test passed; frontend test file syntax check passed. No real-browser walkthrough or full accessibility audit.
- Commit(s): None.

## 2026-12-17 - Add and apply private Creator document storage
- What: Added and applied standalone migration 015 to create the private 20 MiB creator-private-documents bucket, then verified its live settings and migration-history entry. New work-scoped Approach, Execution-contract and payable-invoice uploads now use that bucket. Bucket metadata follows Approach file JSON and Execution contract rows so signed reads can keep working for both private files and historical GlasafeOPS paths. The shared public bucket was not changed; no existing objects were copied.
- Files: `backend/sql/creator_v2/015_creator_private_documents_bucket.sql`, `backend/sql/creator_v2/010_creator_execution_dispatch.sql`, `backend/server.js`, `backend/services/influencerCore.js`, `backend/test/influencerApi.test.js`, `backend/test/influencerCore.test.js`, `docs/creator-followups/08-DATABASE-ARCHITECTURE.md`, `docs/creator-followups/21-COVERAGE-MATRIX.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/23-LIVE-DISCOVERY-2026-12-16.md`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Supabase migration application returned success; read-only query confirmed public=false, 20 MiB and the allowed MIME list; migration list records creator_private_documents_bucket. Three focused API/service tests passed; JavaScript syntax checks passed. No historical object copy or browser walkthrough was run.
- Commit(s): None.

## 2026-12-17 - Align modern Creator write routes to Edit access
- What: Replaced legacy stage-specific guards with unified Creator Edit guards on work-scoped Approach, offer/response, Execution and content mutations. Legacy `/api/influencers` compatibility routes retain their prior guards. Added API coverage for Edit delivery writes and View-only denial.
- Files: `backend/server.js`, `backend/test/influencerApi.test.js`, `docs/creator-followups/21-COVERAGE-MATRIX.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/API_ROUTES.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Route test passed (1/1); server and API test files pass `node --check`. No database/browser test.
- Commit(s): None.

## 2026-12-17 - Cover T09 handler reassignment service contracts
- What: Added focused service regressions confirming work-scoped reassignment passes the authenticated actor to the atomic RPC and rejects non-Social/Performance assignees before writing. Updated T09/T25 coverage evidence.
- Files: `backend/test/influencerCore.test.js`, `docs/creator-followups/21-COVERAGE-MATRIX.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/WORKLOG.md`
- Verification: Four focused T09/T16 tests passed; `node --check test/influencerCore.test.js` passed. No database or browser workflow was run.
- Commit(s): None.

## 2026-12-17 - Cover T16 content event service contracts
- What: Added focused service regressions for content event validation/RPC arguments and publication URL/date validation plus duplicate-event conflict mapping. Updated T16 coverage notes to distinguish service checks from SQL and browser acceptance.
- Files: `backend/test/influencerCore.test.js`, `docs/creator-followups/21-COVERAGE-MATRIX.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/WORKLOG.md`
- Verification: Two focused Node tests passed; `node --check test/influencerCore.test.js` passed. No database or browser workflow was run.
- Commit(s): None.

## 2026-12-17 - Preserve unfinished installment entry drafts
- What: Creator and AD Rights installment amount/date inputs now autosave in sessionStorage keyed by authenticated user and work, restore when the work is reopened and clear only after the explicit Add installment action succeeds. Fixed validation order so a missing handler date does not leave the Add button disabled.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/creator-followups/21-COVERAGE-MATRIX.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Eleven focused A10/A17/T07/T23 and compatibility regressions passed; `node --check backend/test/influencerFrontend.test.js` passed. No database or browser walkthrough was run.
- Commit(s): None.

## 2026-12-17 - Autosave work-scoped Approach drafts
- What: Work-scoped Approach fields now autosave after 700 ms idle through the revisioned draft endpoint. Autosave does not submit the opening quote or upload newly selected evidence; closing with unsaved fields prompts and saves. Fixed the close-button listener passing its click event as the force-close flag, which bypassed the new guard.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/creator-followups/21-COVERAGE-MATRIX.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Ten focused A10/A17/T07/T23 and compatibility regressions passed; `node --check backend/test/influencerFrontend.test.js` passed. Database and browser workflows were not run.
- Commit(s): None.

## 2026-12-17 - Autosave selected-work Execution drafts
- What: Work-scoped Execution form edits now autosave through the existing server draft endpoint after 700 ms idle, show saving/saved/retry feedback, restore when the work is reopened, and ask before closing when edits remain unsaved. Execution confirmation and contract uploads remain explicit. Other forms and broad accessibility/browser acceptance remain open under T23.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/creator-followups/21-COVERAGE-MATRIX.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Seven focused A10/A17/T07/T23 regressions passed; `node --check backend/test/influencerFrontend.test.js` passed. No database or browser walkthrough was run.
- Commit(s): None.

## 2026-12-17 - Add work-scoped follow-up transition coverage
- What: Added focused service regression coverage confirming follow-up create, reschedule, complete, reopen and remove calls retain the work and recorder IDs; reschedule sends only the new date, leaving original-date preservation to the prepared RPC. Added API coverage proving follow-up creation is Edit-gated and carries the authenticated recorder. T07 remains in progress because the migration is unapplied and database/browser behavior has not been exercised.
- Files: `backend/test/influencerCore.test.js`, `backend/test/influencerApi.test.js`, `docs/creator-followups/21-COVERAGE-MATRIX.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/WORKLOG.md`
- Verification: Six focused A10, A17 and T07 tests passed with Node's test runner. No SQL, live database, or browser workflow was run.
- Commit(s): None.

## 2026-12-17 - Cover A17 payment authorization at the API boundary
- What: Added focused unit coverage showing the payment service delegates settlement to the atomic RPC without checking content delivery, plus an API regression proving a non-Admin is denied and an Admin reaches the RPC. Together with the A10 tests, 4 focused tests pass. These checks do not execute the database settlement transaction.
- Files: `backend/test/influencerCore.test.js`, `backend/test/influencerApi.test.js`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/WORKLOG.md`
- Verification: `node --test --test-name-pattern="creator work directory projects accepted combined offer totals|Work List filters accepted creator cost and labels unknown historical status age|payable settlement service delegates settlement to the atomic RPC without a content gate|only an Admin can mark a modern payable paid" test/influencerCore.test.js test/influencerFrontend.test.js test/influencerApi.test.js` (4 passed). No SQL execution, DB concurrency test, browser walkthrough or live write.
- Commit(s): None.

## 2026-12-17 - Recheck Creator v2 live schema state
- What: Read-only Supabase inspection confirmed the configured GLASAFE database still has the base creator profile/work tables, while creator_v2 tables for accounts, offers, work follow-ups and content units plus the deadline/status-age columns are absent. This is consistent with migrations 001-014 remaining unapplied.
- Files: `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/WORKLOG.md`
- Verification: Read-only catalog queries against PostgreSQL 17.6. No database writes, object operations, tests, or deployment.
- Commit(s): None.

## 2026-12-17 - Add Work List status age and accepted-cost filters
- What: Added migration 014 with system-managed status age that changes on status-relevant transitions and remains unchanged on unrelated edits. Historical unknown ages stay null. Work List displays status age, exports it, and filters on accepted combined creator offer cost; products and delivery are excluded. Removed a stale click binding for an approval button absent from the page, which had prevented the DOM harness from initializing. Clarified D6/A17 payment timing in status and calculation docs.
- Files: `backend/sql/creator_v2/014_creator_work_status_age.sql`, `backend/services/influencerCore.js`, `frontend/influencer-followup.html`, `backend/test/influencerCore.test.js`, `backend/test/influencerFrontend.test.js`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/creator-followups/01-BUSINESS-REQUIREMENTS.md`, `docs/creator-followups/04-WORKFLOW-MAPS.md`, `docs/creator-followups/05-STATUS-TRANSITIONS.md`, `docs/creator-followups/06-PERMISSIONS.md`, `docs/creator-followups/07-DATA-DICTIONARY.md`, `docs/creator-followups/08-DATABASE-ARCHITECTURE.md`, `docs/creator-followups/09-API-CONTRACTS.md`, `docs/creator-followups/10-FRONTEND-SPECIFICATION.md`, `docs/creator-followups/11-CALCULATIONS.md`, `docs/creator-followups/15-EDGE-CASES.md`, `docs/creator-followups/16-MIGRATION-AND-ROLLBACK.md`, `docs/creator-followups/17-IMPLEMENTATION-PLAN.md`, `docs/creator-followups/18-TEST-SCENARIOS.md`, `docs/creator-followups/20-DECISION-LOG.md`, `docs/creator-followups/21-COVERAGE-MATRIX.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/WORKLOG.md`
- Verification: Focused A10 service and frontend DOM tests passed (2/2); backend syntax and frontend inline-script parse passed. No SQL rehearsal, real-browser walkthrough, live SQL, deployment or push. Migration 014 is unapplied.
- Commit(s): None.

## 2026-12-17 - Add brief deadlines and overdue filtering
- What: Added optional date-only deadlines to unassigned briefs through migration 013 and a new RPC, exposed deadlines on Work List rows/CSV, and added IST-date-based overdue highlighting/filtering for nonterminal, nonarchived work. Included the deadline in session autosave.
- Files: `backend/sql/creator_v2/013_creator_work_deadline.sql`, `backend/services/influencerCore.js`, `frontend/influencer-followup.html`, `docs/API_ROUTES.md`, `docs/creator-followups/16-MIGRATION-AND-ROLLBACK.md`, `docs/creator-followups/21-COVERAGE-MATRIX.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/WORKLOG.md`
- Verification: Backend syntax and frontend inline-script parse only. No tests, SQL rehearsal, browser walkthrough or live SQL.
- Commit(s): None.

## 2026-12-17 - Validate uploaded Creator document contents
- What: Added server-side byte-signature validation for Approach evidence and invoices; extension-only checks no longer decide content type for those paths. Limited Approach evidence selection to multiple image/PDF files, aligned with D8, while retaining 20 MB limits. Failed uploads still preserve the form input and server cleanup behavior.
- Files: `backend/server.js`, `frontend/influencer-followup.html`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/WORKLOG.md`
- Verification: `node --check backend/server.js` and frontend inline-script parse. No tests or browser walkthrough.
- Commit(s): None.

## 2026-12-17 - Preserve unassigned work brief drafts
- What: Added user-scoped sessionStorage autosave and restore for the unassigned Work List brief, a live draft status message, and a beforeunload warning while the brief is unsaved. Successful save and explicit cancel clear the local draft. T23 remains in progress pending full browser/accessibility and workflow acceptance.
- Files: `frontend/influencer-followup.html`, `docs/creator-followups/21-COVERAGE-MATRIX.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/WORKLOG.md`
- Verification: Frontend inline-script syntax parse only. No browser walkthrough or tests.
- Commit(s): None.

## 2026-12-17 - Resolve A16 and D6 payment timing
- What: The owner confirmed that final payment may bring the balance to zero before all content is delivered. Updated acceptance scenarios and decision notes so D6/A17 supersede A16's older payment-block wording; content status remains pending until all required videos are delivered.
- Files: `docs/creator-followups/17-IMPLEMENTATION-PLAN.md`, `docs/creator-followups/18-TEST-SCENARIOS.md`, `docs/creator-followups/19-ACCEPTANCE-CRITERIA.md`, `docs/creator-followups/20-DECISION-LOG.md`, `docs/creator-followups/21-COVERAGE-MATRIX.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/WORKLOG.md`
- Verification: Compared the owner's D6 answer with A16/A17 wording and current partial-payment design. No code or database change was needed for this clarified behavior.
- Commit(s): None.

## 2026-12-17 - Reconcile Creator storage references
- What: Read-only aggregate joins matched legacy file references to storage: 64 Approach files, 24 Execution contracts, 14 Payment invoices and 1 AD Rights invoice each resolve to the expected bucket. Found 84 Creator-prefixed storage objects without an exact reference in checked Creator rows, including 2 Payment Contract objects. No object names/content or policies were read; nothing was deleted. The 181-object inventory baseline changed to 182 objects in GlasafeOPS plus 5 rights invoices at this read.
- Files: `docs/creator-followups/23-LIVE-DISCOVERY-2026-12-16.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/WORKLOG.md`
- Verification: Read-only Supabase SQL aggregate queries. No live writes, tests, or storage policy inspection.
- Commit(s): None.

## 2026-12-17 - Audit creator document paths and access
- What: Reviewed the existing Approach, Execution contract, payable invoice, and AD Rights invoice upload/read/delete paths against D1, D7, D8. Source shows View-gated signed reads, Edit-gated uploads, Founder-only pre-approval invoice deletion, multi-file support, 20 MB caps, and cleanup of unattached uploads after persistence errors. The live inventory still has 181 objects in the public GlasafeOPS bucket; object names, creator path mappings and storage policies were not inspected, so T22 remains in progress pending reconciliation and walkthrough.
- Files: `backend/server.js`, `backend/services/influencerCore.js`, `backend/sql/creator_v2/004_creator_commercial_records.sql`, `backend/sql/creator_v2/005_creator_partial_payments.sql`, `backend/sql/creator_v2/010_creator_execution_dispatch.sql`, `docs/creator-followups/12-ATTACHMENTS.md`, `docs/creator-followups/21-COVERAGE-MATRIX.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/WORKLOG.md`
- Verification: Read-only source review. No storage contents/policies read, no tests, browser walkthrough, SQL, deployment or push.
- Commit(s): None.

## 2026-12-17 - Add work-scoped follow-ups
- What: Added work-scoped remarks and scheduled follow-ups with optional contact/channel, retained original dates on reschedule, append-only actor event history, completion/reopen, and soft removal. Added Work Details controls and View/Edit-gated APIs. Prepared migration 012; it remains unapplied for coordinated cutover.
- Files: `backend/sql/creator_v2/012_creator_work_followups.sql`, `backend/services/influencerCore.js`, `backend/server.js`, `frontend/influencer-followup.html`, `docs/API_ROUTES.md`, `docs/creator-followups/08-DATABASE-ARCHITECTURE.md`, `docs/creator-followups/09-API-CONTRACTS.md`, `docs/creator-followups/21-COVERAGE-MATRIX.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/WORKLOG.md`
- Verification: Focused T07 service/API regressions passed; updated the API test fixture to toggle modern Edit access. Backend syntax checks passed. No SQL parse/rehearsal, browser walkthrough, live SQL, deployment or push.
- Commit(s): None.

## 2026-12-17 - Separate creator accountability from work ownership
- What: Added finder and authenticated recorder fields to creator profiles, made finder read-only after profile creation, stopped modern profile writes from persisting a default handler/team, and derived team labels from each creator's work history. Updated creator export/print output and the task/data dictionaries. T02 remains in progress pending acceptance and migration rehearsal.
- Files: `backend/services/influencerCore.js`, `backend/server.js`, `backend/sql/creator_v2/001_creator_identity_accounts.sql`, `frontend/influencer-followup.html`, `docs/creator-followups/07-DATA-DICTIONARY.md`, `docs/creator-followups/21-COVERAGE-MATRIX.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/WORKLOG.md`
- Verification: `node --check` for backend service/routes and JavaScript parsing for the frontend inline script. No tests, browser walkthrough, SQL rehearsal, live SQL, deployment or push.
- Commit(s): None.

## 2026-12-17 - Preserve content status actor and reconcile live queues
- What: Updated Execution and content status migrations to attribute work-history transitions to the acting employee. Added content states to the Work List filter, refreshes the list after delivery changes, and requires feedback text in the UI. Rechecked the configured GLASAFE database before migration planning: creator records reconcile at 147 profiles, 203 works and 203 linked legacy rows; seven Founder price requests and one AD Rights request are pending. The live database migration history still does not include creator_v2 migrations.
- Files: `backend/sql/creator_v2/010_creator_execution_dispatch.sql`, `backend/sql/creator_v2/011_creator_content_delivery.sql`, `frontend/influencer-followup.html`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/creator-followups/23-LIVE-DISCOVERY-2026-12-16.md`, `docs/WORKLOG.md`
- Verification: `node --check` for backend service/routes and parsing of the page's inline script. Read-only Supabase queries for project health, applied migration history, schema shape and live queue counts. No SQL was applied. The owner has explicitly authorized SQL application; the current app/database cutover and migration rehearsal still need to be made safe before live apply.
- Commit(s): None.

## 2026-12-17 - Add per-video delivery and revision history
- What: Added migration 011 to seed content units from submitted Approach video rows, record append-only delivery/feedback/revision history and multiple publication links/dates, and derive pending/complete status. Added authenticated content APIs and Work Details controls. No-product work skips physical dispatch but retains quoted content delivery.
- Files: `backend/sql/creator_v2/011_creator_content_delivery.sql`, `backend/services/influencerCore.js`, `backend/server.js`, `frontend/influencer-followup.html`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/API_ROUTES.md`, `docs/creator-followups/07-DATA-DICTIONARY.md`, `docs/creator-followups/08-DATABASE-ARCHITECTURE.md`, `docs/creator-followups/09-API-CONTRACTS.md`, `docs/creator-followups/16-MIGRATION-AND-ROLLBACK.md`, `docs/creator-followups/17-IMPLEMENTATION-PLAN.md`, `docs/creator-followups/21-COVERAGE-MATRIX.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/WORKLOG.md`
- Verification: Static source/schema review and syntax checks only. No tests, SQL parse/rehearsal, browser, live SQL, deployment or push. Migration 011 remains unapplied.
- Commit(s): None.

## 2026-12-17 - Prepare work-scoped Execution confirmation
- What: Added migration 010 for revisioned Execution drafts, legacy snapshot backfill, multi-file final contracts, product price/quantity snapshots, no-product dispatch omission, and immutable one-time confirmation. Added authenticated View/Edit API and service methods for read, draft save, contract upload/preview and confirmation. Confirmation checks accepted Founder-approved terms and advances the work to Execution.
- Files: `backend/sql/creator_v2/010_creator_execution_dispatch.sql`, `backend/services/influencerCore.js`, `backend/server.js`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/creator-followups/07-DATA-DICTIONARY.md`, `docs/creator-followups/08-DATABASE-ARCHITECTURE.md`, `docs/creator-followups/09-API-CONTRACTS.md`, `docs/creator-followups/16-MIGRATION-AND-ROLLBACK.md`, `docs/creator-followups/21-COVERAGE-MATRIX.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/WORKLOG.md`
- Verification: Static source/schema review and syntax checks only. No tests, SQL parse/rehearsal, browser, live SQL, deployment or push. Work Details UI is locally integrated but not browser-walked; migration 010 is unapplied.
- Commit(s): None.

## 2026-12-16 - Show offer recorder and time in work history
- What: Resolved native offer recorder IDs to employee names and displayed each offer's recorded timestamp in IST in the selected-work history. Missing roster matches remain visibly attributed as former or unknown employees.
- Files: `backend/services/influencerCore.js`, `frontend/influencer-followup.html`, `docs/creator-followups/21-COVERAGE-MATRIX.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/API_ROUTES.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Backend syntax and inline-script parsing plus diff review. No tests, browser walkthrough, SQL rehearsal, live SQL, deployment or push; migration 004 remains unapplied.
- Commit(s): None.

## 2026-12-16 - Add work-scoped Approach drafts and submission
- What: Added prepared migration 009 for submitted/draft legacy Approach backfill, revisioned work-scoped drafts, optional evidence metadata, and atomic opening-offer submission with immutable Approach fields and legacy read projection. Imported opening offers are reused only when their combined total matches. Added work-ID read/save/submit/file-preview APIs and routed work-detail Approach forms to the native workflow. Opening quote totals now use exact paise arithmetic.
- Files: `backend/sql/creator_v2/009_creator_work_approach.sql`, `backend/services/influencerCore.js`, `backend/server.js`, `frontend/influencer-followup.html`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/creator-followups/08-DATABASE-ARCHITECTURE.md`, `docs/creator-followups/09-API-CONTRACTS.md`, `docs/creator-followups/16-MIGRATION-AND-ROLLBACK.md`, `docs/creator-followups/21-COVERAGE-MATRIX.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/WORKLOG.md`
- Verification: Static syntax/inline-script and diff checks only. No tests, SQL parse/rehearsal, browser walkthrough or live SQL; migration 009 remains manual and unapplied. Legacy creator-list entry remains on its compatibility route.
- Commit(s): None.

## 2026-12-16 - Reconcile D15 approval records and transition safety
- What: Re-read the three live approval records and histories. Confirmed the supplied AD Rights execution link, identified that the two latest team-counter timestamps are newer than their history rows, and verified the legacy latest-work queue hides three other pending price works. Inspected current legacy and prepared request-scoped decision paths. Documented the unapplied-migration boundary and legacy split-write risk.
- Files: `docs/creator-followups/23-LIVE-DISCOVERY-2026-12-16.md`, `docs/creator-followups/20-DECISION-LOG.md`, `docs/creator-followups/21-COVERAGE-MATRIX.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/API_ROUTES.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Read-only GLASAFE SQL queries and static source review. No approval decisions or other live writes; no tests run. Migration 004 remains unapplied, so post-approval DB effects and queue removal are not dynamically verified.
- Commit(s): None.

## 2026-12-16 - Make Approach evidence optional and support multiple channels
- What: Removed the opening-evidence requirement, made Approach communication uploads optional, and changed Approach channel entry to support multiple selections. Added migration 008 to preserve all channels while keeping the first channel in the legacy field; its trigger prevents edits to submitted Approach/quote fields. Rewrote the decision table to show owner answers and the remaining open details.
- Files: `backend/services/influencerCore.js`, `backend/server.js`, `backend/sql/creator_v2/008_creator_approach_channels.sql`, `frontend/influencer-followup.html`, `docs/creator-followups/08-DATABASE-ARCHITECTURE.md`, `docs/creator-followups/09-API-CONTRACTS.md`, `docs/creator-followups/12-ATTACHMENTS.md`, `docs/creator-followups/16-MIGRATION-AND-ROLLBACK.md`, `docs/creator-followups/20-DECISION-LOG.md`, `docs/creator-followups/21-COVERAGE-MATRIX.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `PROJECT_BRAIN.md`, `CLAUDE.md`, `docs/WORKLOG.md`
- Verification: Backend syntax and inline-script parsing plus static route/schema review. No tests, database rehearsal, live SQL, or deployment; migration 008 is prepared but unapplied.
- Commit(s): None.

## 2026-12-16 - Enforce creator opening budget in offers
- What: Tightened native offer submission so a TEAM offer requires the creator opening quote and cannot exceed its combined content-plus-rights total. Existing first-offer 30%/INR 15,000 checks and Founder review after negotiation remain based on combined totals.
- Files: `backend/sql/creator_v2/004_creator_commercial_records.sql`, `docs/creator-followups/08-DATABASE-ARCHITECTURE.md`, `docs/creator-followups/21-COVERAGE-MATRIX.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/WORKLOG.md`
- Verification: Reviewed the SQL function, caller contract, and D2-D4 rules statically. No SQL parser, database rehearsal, or tests were run; migration 004 remains unapplied.
- Commit(s): None.

## 2026-12-16 - Align invoice correction and work-team filtering
- What: Recorded D7 as answered: the Founder may delete an invoice before approval without a reason, the handler can attach a replacement, and the approved set cannot change. Removed the UI's fabricated deletion note. Added work-level team filtering to Work List and clarified its remaining T10 gaps.
- Files: `frontend/influencer-followup.html`, `docs/creator-followups/20-DECISION-LOG.md`, `docs/creator-followups/21-COVERAGE-MATRIX.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/API_ROUTES.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Backend syntax checks, inline-script parsing, static route/service/SQL guard review, and targeted diff check passed. No tests or database rehearsal were run; prepared SQL is unapplied.
- Commit(s): None.



## 2026-12-16 - Complete Creator directory counts and export rows
- What: Added phone-number search to the Creator List, exposed total/active/finished/rejected work counts, and changed its CSV to one row per creator with work counts instead of repeated per-work rows.
- Files: `frontend/influencer-followup.html`, `docs/creator-followups/21-COVERAGE-MATRIX.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/WORKLOG.md`
- Verification: Static source and inline-script syntax review only; no tests or browser walkthrough were run. Finished count currently uses fully paid work status pending the content-delivery model in T16.
- Commit(s): None.

## 2026-12-16 - Lock invoice files after work archival
- What: Extended the prepared Creator archive migration so payable and AD Rights invoice-file rows cannot be inserted, edited, or removed once their linked work is archived. The Creator history dialog now displays the archive actor, time, and optional reason for archived profiles.
- Files: `backend/sql/creator_v2/007_creator_archive_and_work_history.sql`, `frontend/influencer-followup.html`, `docs/creator-followups/21-COVERAGE-MATRIX.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/WORKLOG.md`
- Verification: Static SQL/source review only. Migration remains unapplied; no database rehearsal or tests were run.
- Commit(s): None.

- What: Added an unassigned brief path and one-time creator/account/team assignment. Creator assignment becomes immutable at the database layer, work numbering is reserved when a creator is first assigned, legacy campaign compatibility is created transactionally at that point, and recorder IDs are stored for brief creation and creator assignment. Work List now creates briefs first, exposes creator/account/team assignment controls, and displays the selected account and work team.
- Files: `backend/sql/creator_v2/003_creator_work_briefs.sql`, `backend/services/influencerCore.js`, `backend/server.js`, `frontend/influencer-followup.html`, `docs/API_ROUTES.md`, `docs/creator-followups/08-DATABASE-ARCHITECTURE.md`, `docs/creator-followups/16-MIGRATION-AND-ROLLBACK.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `PROJECT_BRAIN.md`, `CLAUDE.md`, `docs/WORKLOG.md`
- Verification: Static review only. No tests, browser walkthrough, SQL apply, live data change, deployment, or push.
- Commit(s): None.

## 2026-12-16 - Add canonical duplicate creator merge
- What: Recorded D16 and implemented a transactional, Edit-gated merge that fills missing canonical profile details, unions categories, and marks the source profile as a historical alias with actor/time. Canonical account and history projections group aliases while preserving every existing work's original creator profile ID.
- Files: `backend/sql/creator_v2/002_creator_profile_merge.sql`, `backend/services/influencerCore.js`, `backend/server.js`, `frontend/influencer-followup.html`, `docs/API_ROUTES.md`, `docs/creator-followups/00-INDEX.md`, `docs/creator-followups/08-DATABASE-ARCHITECTURE.md`, `docs/creator-followups/16-MIGRATION-AND-ROLLBACK.md`, `docs/creator-followups/20-DECISION-LOG.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `PROJECT_BRAIN.md`, `CLAUDE.md`
- Verification: Static review only. No tests, browser walkthrough, SQL apply, live data change, deployment, or push.
- Commit(s): None.

## 2026-12-16 - Verify creator View/Edit permissions
- What: Confirmed that employee management exposes View/Edit, legacy stage guards derive from Edit, Founder decisions and Mark Paid use the Admin/Founder boundary, and document reads remain on View routes. Added acceptance coverage for the visible inactive-handler state and aligned the permission decision table with D1's Admin-self handling rule.
- Files: `backend/test/influencerFrontend.test.js`, `docs/creator-followups/06-PERMISSIONS.md`, `docs/creator-followups/21-COVERAGE-MATRIX.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/WORKLOG.md`
- Verification: `node --test test/influencerApi.test.js test/usersFrontend.test.js` (9/9) and `node --test --test-name-pattern="Work List keeps an inactive handler visible" test/influencerFrontend.test.js` (1/1) passed. Route guard review confirmed View reads, Edit writes, Admin Founder decisions and payment. Document download was not separately exercised.
- Commit(s): None.

## 2026-12-16 - Make Work List the Creator workspace landing
- What: Set Work List as the default landing for Admin and employees, avoid waiting for the creator directory before showing it, sort pending decisions before active and payment-pending work, and show separate neutral counts for those states.
- Files: `frontend/influencer-followup.html`, `docs/creator-followups/21-COVERAGE-MATRIX.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/WORKLOG.md`
- Verification: Reviewed the changed initialization and rendering flow against D12 and A01. No browser walkthrough or test run was performed; content completion and outstanding payment balance are not yet independently represented in the current data model.
- Rollout: Local code only; no database changes, deployment, or push.

## 2026-12-16 - Treat rejected-only creator histories as never worked
- What: Updated both paginated and fallback creator-profile projections so rejected/cancelled-only work histories display as Never worked. The dashboard summary now respects that projection instead of treating any work row as a prior completed relationship.
- Files: `backend/services/influencerCore.js`, `frontend/influencer-followup.html`, `docs/creator-followups/21-COVERAGE-MATRIX.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/WORKLOG.md`
- Verification: Reviewed both creator-profile query paths and the dashboard summary against D14. No tests or browser walkthrough were run; complete relationship derivation still depends on T16's delivery records.
- Rollout: Local code only; no database changes, deployment, or push.

## 2026-12-16 - Add creator multi-account identity foundation
- What: Added an additive account table with normalized-handle uniqueness and primary-handle history, plus profile APIs/UI for multiple Instagram accounts and optional split-profile names. Existing work/profile IDs remain unchanged; the SQL is prepared only and has not been applied.
- Files: `backend/sql/creator_v2/001_creator_identity_accounts.sql`, `backend/services/influencerCore.js`, `backend/server.js`, `backend/test/influencerCore.test.js`, `backend/test/influencerFrontend.test.js`, `frontend/influencer-followup.html`, `docs/API_ROUTES.md`, `docs/creator-followups/21-COVERAGE-MATRIX.md`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `PROJECT_BRAIN.md`, `CLAUDE.md`
- Verification: Focused core identity tests (3/3), Creator page/profile tests (3/3), Creator API tests (8/8), `node --check server.js`, and `node --check services/influencerCore.js` passed. Frontend tests emitted existing AD Rights queue mock warnings; all selected tests passed. No live SQL, live record changes, push or deployment.
- Commit(s): None.

## 2026-12-16 - Search records for missing Creator approvals
- What: Searched the repository planning package, worklog, backend, SQL and frontend for identifiers or evidence tied to the two reported price approvals and one rights request. No IDs were found; whether the records exist in live or external systems remains unknown.
- Files: `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/WORKLOG.md`
- Verification: Repository text search only. No live database or external-system access.
- Commit(s): None.

## 2026-12-16 - Trace Creator permission model
- What: Inspected Creator permission fields in the authentication projection and employee-management UI. Recorded that the current stage-specific flags require coordinated migration to the proposed View/Edit/Founder model across those surfaces and route guards.
- Files: `backend/services/authCore.js`, `frontend/users.html`, `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/WORKLOG.md`
- Verification: Static source inspection only. No tests, runtime, live database access, deployment or push.
- Commit(s): None.

## 2026-12-16 - Recheck Creator route inventory
- What: Compared the planned Creator API route/middleware inventory with current `backend/server.js` declarations and corrected the progress register's claim that listed line references had drifted. The inventory currently matches statically; runtime and deployed behavior remain unverified.
- Files: `docs/creator-followups/22-IMPLEMENTATION-PROGRESS.md`, `docs/WORKLOG.md`
- Verification: Static route declaration comparison and `git diff --check` for the progress register. No application tests, runtime, live database access, deployment or push.
- Commit(s): None.

## 2026-12-16 - Make Founder rejection reason optional
- What: Updated the Founder negotiation rejection handler to accept a missing reason while preserving supplied reasons. Confirmed the existing AD Rights invoice validation already locks approved terms and prevents replacing or removing saved invoice metadata.
- Files: `backend/services/influencerCore.js`, `backend/test/influencerCore.test.js`, `docs/WORKLOG.md`
- Verification: Focused Node test for rejection with and without reason passed. `git diff --check` found a pre-existing trailing-whitespace issue in unrelated `backend/services/shadowfaxImport.js` and no reported issue in the focused code changes.
- Commit(s): None.

## 2026-12-16 - Unify Creator View/Edit permissions
- What: Changed Creator stage guards to use the unified Edit permission, made Admins full Creator editors, restricted Mark Paid to Admin/Founder access, and reduced the employee editor/table to View and Edit while synchronizing legacy stage columns from Edit.
- Files: `backend/services/authCore.js`, `backend/server.js`, `frontend/users.html`, `backend/test/influencerApi.test.js`, `backend/test/usersFrontend.test.js`, `docs/WORKLOG.md`
- Verification: `node --test backend/test/usersFrontend.test.js backend/test/influencerApi.test.js` passed (9 tests). Live employee rows were not migrated; persisted legacy flags remain for compatibility, while runtime stage access is derived from Edit.
- Commit(s): None.

## 2026-12-16 - Define Creator workspace usability goals
- What: Added visual guidance, plain-language examples and a proposed first-use walkthrough to the planning package.
- Files: `docs/creator-followups/`
- Verification: Planning only. No UI built or tested.
- Commit(s): None.

## 2026-12-16 - Confirm Creator payment rules
- What: Require all content delivered before payment and reserve Mark Paid for the Founder after authorization.
- Files: `docs/creator-followups/`
- Verification: Reviewed payment flow, permissions, API and acceptance scenarios. Planning only.
- Commit(s): None.

## 2026-12-16 - Plan Creator Follow-ups redesign
- What: Consolidated owner answers 1 through 210 into Creator requirements, workflow, migration, implementation, and acceptance documentation. Recorded the current state and remaining open decisions.
- Files: `docs/creator-followups/`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Static source inspection only. No live schema or workflow verification. Three reported approval discrepancies remain unresolved.
- Commit(s): None.

## 2026-12-15 - Fix Negotiation quotation round loading
- What: Excluded approval-decision audit entries without quotation numbers from editable Negotiation rounds, deduplicated and ordered numbered rounds, and corrected ordinal labels. No production database changes.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: Focused Negotiation UI tests passed, including Simar-style history with quotation rounds 2 and 3 plus a decision-only row; `git diff --check` passed.
- Commit(s): Pending

## 2026-12-14 - Restore Influencer Follow-ups attachment saves
- What: Reproduced the undefined attachment helper left by Chat removal on the deployed revision. Restored Creator-owned uploads for Approach, Execution, Payment and AD Rights, added stage-specific failure messages and protected files after uncertain writes. Added a short deployed revision header to the health check. The separately created work already existed with an unsaved Approach. No production data or storage settings were changed.
- Files: `backend/server.js`, `backend/services/influencerCore.js`, `backend/test/influencerAdRightsApi.test.js`, `backend/test/influencerApi.test.js`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/API_ROUTES.md`
- Verification: Local Express with mocked Storage and Postgres reproduced the original 500. After repair, 19 focused checks passed, including PNG upload and reload under both permitted roles, Negotiation and Execution edits. Four Creator test files had 39 passes and 8 pre-existing failures in payment status, decision and AD Rights expectations. Node syntax, local health revision and diff checks passed. Read-only production checks confirmed the affected work and bucket configuration. The shared bucket needs a separate access review.
- Commit(s): This fix, authorized for deployment to main

## 2026-12-14 - Sync local main with origin/main
- What: Fetched and fast-forwarded local `main` from `14a6977` to `89bfc0c`, then reapplied the existing uncommitted Shopify, SQL, and documentation work. Resolved conflicts in `PROJECT_BRAIN.md` and this worklog, retaining upstream Chat-removal notes and the still-relevant local notes. Updated the branch workflow to match the project's single-`main` policy.
- Files: `CLAUDE.md`, `PROJECT_BRAIN.md`, `backend/shopify/orders/orderSync.js`, `backend/sql/`, `docs/ABC_RETENTION_WINDOW_ROLLOUT.md`, `docs/PRODUCT_MAPPING.md`, `docs/WORKLOG.md`
- Verification: `git diff --check` and `node --check backend/shopify/orders/orderSync.js` passed; no tests, live SQL, deployment, or push.
- Commit(s): none

## 2026-12-12 - Batch Creator follow-up summaries
- What: Replaced one per-creator latest-follow-up request in the partnership dashboard with a single authenticated batch request for the visible creator page. The backend selects only the fields needed for the table and pages large result sets safely. Current GLASAFE data is 141 creator profiles, 192 works, and one follow-up, so history volume is not the cause of slowness.
- Files: `backend/server.js`, `backend/services/influencerCore.js`, `frontend/influencer-followup.html`, `docs/API_ROUTES.md`, `CLAUDE.md`, `PROJECT_BRAIN.md`
- Verification: Read-only Supabase counts, project status, health issues, and logs; the project is `ACTIVE_HEALTHY` with no health findings, though logs show repeated timeout-manager kills and statement timeouts in other queries. `git diff --check` and Node syntax checks passed. No tests run.
- Commit(s): This performance-fix commit (pushed to `origin/main`)

## 2026-12-12 - Complete global Chat removal rollout
- What: Deployed commit `2675880` directly to `origin/main` and applied the Chat teardown SQL to GLASAFE. Removed the five Chat tables and five RPC overloads; GlaTask and the shared creator-contract storage bucket remain.
- Files: `backend/sql/remove_chat_feature.sql`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Render returned 200 for `/login.html`, 404 for removed `/js/chat.js`, and an authentication redirect for `/glatask.html`. Supabase reported `ACTIVE_HEALTHY`; all five Chat tables had zero rows before teardown. Afterward no Chat-named public relations/functions or `chat-attachments/` objects remained; `gla_tasks` and `GlasafeOPS` remained.
- Commit(s): `2675880` Remove global chat feature

## 2026-12-14 - Confirm post-rollout Shopify trigger timeout count
- What: Rechecked live Postgres logs from the ABC trigger migration timestamp onward. No statement-timeout events were found in the available interval.
- Files: `docs/WORKLOG.md`
- Verification: Read-only Supabase log aggregate returned 0 timeout events.
- Commit(s): Not committed

## 2026-12-14 - Document Shopify failed-batch recovery command
- What: Added the failed-batch recovery script and its required manual SQL migration to the project file map and operator command guide.
- Files: `CLAUDE.md`, `docs/WORKLOG.md`
- Verification: Confirmed command path, migration prerequisite, 20-record limit, and downstream refresh behavior match the current script.
- Commit(s): Not committed

## 2026-12-14 - Verify failed-batch recovery after expiry handling
- What: Ran the updated recovery script against GLASAFE OPS after adding expired-payload clearing and stale-claim reclaim behavior.
- Files: `backend/scripts/retry-shopify-failed-batches.js`, `docs/WORKLOG.md`
- Verification: Script completed successfully with 0 resolved and 0 failed records; the table had no pending or stale records to exercise. `node --check` and `git diff --check` passed.
- Commit(s): Not committed

## 2026-12-14 - Clear expired Shopify retry payloads
- What: Recovery now clears stored Shopify row payloads after their 30-day expiry while retaining a small status record. Invalid empty payload records are cleared as they are marked expired.
- Files: `backend/scripts/retry-shopify-failed-batches.js`, `docs/WORKLOG.md`
- Verification: Reviewed expiry filters and status updates; no expired payloads existed to exercise cleanup. No tests run.
- Commit(s): Not committed

## 2026-12-14 - Apply Shopify failed-batch recovery storage
- What: Applied the service-role-only `shopify_sync_failed_batches` table with 30-day expiry and attempt tracking. The recovery script found no pending or stale records and exited successfully.
- Files: `backend/sql/shopify_sync_failed_batches.sql`, `backend/scripts/retry-shopify-failed-batches.js`, `docs/WORKLOG.md`
- Verification: Supabase confirmed RLS enabled, service-role SELECT/INSERT allowed, and authenticated SELECT denied. Recovery script completed with 0 resolved and 0 failed records. No recovery payload was available to exercise the replay path.
- Commit(s): Not committed

## 2026-12-14 - Review Shopify and ABC index usage
- What: Inspected live indexes and `pg_stat_user_indexes` for the Shopify, ABC leads, and ABC retention cache tables. The new ABC phone expression index showed 796,582 scans; the candidate Shopify created-at and synced-at indexes had zero scans in the observed statistics.
- Files: `docs/WORKLOG.md`
- Verification: Read-only Supabase catalog and usage-stat queries. Statistics may reset and zero scans do not prove an index is redundant, so no indexes were changed.
- Commit(s): Not committed

## 2026-12-14 - Refresh downstream orders during Shopify batch recovery
- What: Extended failed Shopify batch recovery to run `updateMasterOrders` for recovered order IDs and retain the failure record when report-fact refresh fails.
- Files: `backend/scripts/retry-shopify-failed-batches.js`, `docs/WORKLOG.md`
- Verification: Reviewed the retry sequence so a batch is marked resolved only after Shopify upsert and downstream processing succeed. Migration remains unapplied; no tests run.
- Commit(s): Not committed

## 2026-12-14 - Add independent Shopify batch recovery
- What: Added an operator-run recovery script that claims pending failed-batch records, replays their stored Shopify rows, and marks each record resolved or pending again. Added attempt tracking to the prepared failure-table migration.
- Files: `backend/scripts/retry-shopify-failed-batches.js`, `backend/sql/shopify_sync_failed_batches.sql`, `docs/WORKLOG.md`
- Verification: Reviewed the recovery state transitions and conditional claim update. The SQL migration is not applied, so the script cannot run yet. No tests run.
- Commit(s): Not committed

## 2026-12-14 - Persist exhausted Shopify upsert batches
- What: Added a prepared service-role-only table for failed Shopify row payloads with a 30-day expiry. Terminal upsert failures now attempt to persist their chunk for later recovery without writing row contents to logs.
- Files: `backend/shopify/orders/orderSync.js`, `backend/sql/shopify_sync_failed_batches.sql`, `docs/WORKLOG.md`
- Verification: Reviewed the focused source and SQL changes. The migration is prepared but not applied, and no retry consumer exists yet. No tests run.
- Commit(s): Not committed

## 2026-12-14 - Verify optimized Shopify backfill
- What: Ran a one-day Shopify order backfill after the ABC trigger/index rollout. The sync processed all fetched orders through `updateMasterOrders` and refreshed report facts successfully.
- Files: `docs/ABC_RETENTION_WINDOW_ROLLOUT.md`, `docs/WORKLOG.md`
- Verification: 659 orders and 1,533 Shopify rows across nine batches; `updateMasterOrders` succeeded for 659 orders with eight changed orders and no report refresh failure. Post-run Supabase logs contained no matching trigger timeout entries. The sandbox initially blocked network access; the same command completed with approved network access.
- Commit(s): Not committed

## 2026-12-14 - Skip unchanged Shopify ABC matching
- What: Audited the ABC retention cache against current Shopify rows, finding 9,461 matching leads and zero missing cache entries. Updated the Shopify trigger to skip unchanged creation-date/contact updates and applied the function change to GLASAFE OPS.
- Files: `backend/sql/optimize_abc_retention_shopify_trigger.sql`, `docs/ABC_RETENTION_WINDOW_ROLLOUT.md`, `docs/WORKLOG.md`
- Verification: Read-only Supabase query found zero missing cached matches and zero ABC leads missing `lead_created_at`; read back the live trigger function after application. No backfill run yet.
- Commit(s): Not committed

## 2026-12-14 - Optimize Shopify ABC retention trigger
- What: Applied the prepared index-backed ABC retention trigger to GLASAFE OPS. Postflight confirmed the phone expression index and function definition; a focused post-migration log query found no matching trigger timeout entries after application.
- Files: `backend/sql/optimize_abc_retention_shopify_trigger.sql`, `docs/ABC_RETENTION_WINDOW_ROLLOUT.md`, `docs/WORKLOG.md`
- Verification: Supabase project reported `ACTIVE_HEALTHY`; verified the index and function with read-only SQL and reviewed logs from the migration timestamp. No Shopify backfill run yet.
- Commit(s): Not committed

## 2026-12-14 - Adapt Shopify Supabase chunk size
- What: Shopify order uploads now lower the outer chunk size after an exhausted timeout and cautiously grow it again after successful chunks, within configured limits. Per-chunk duration and size remain logged.
- Files: `backend/shopify/orders/orderSync.js`, `docs/WORKLOG.md`
- Verification: Reviewed the adaptive retry flow and confirmed successful chunks advance by the actual row count. No tests run.
- Commit(s): Not committed

## 2026-12-14 - Add Shopify chunk timing and retry backoff
- What: Logged elapsed time and row count for each successful Supabase Shopify upsert chunk. Repeated statement-timeout retries now use capped exponential delays.
- Files: `backend/shopify/orders/orderSync.js`, `docs/WORKLOG.md`
- Verification: Reviewed the focused diff and confirmed retry timing is bounded at 30 seconds. No tests run.
- Commit(s): Not committed

## 2026-12-12 - Check database outage and restrict GlaTask media uploads
- What: Supabase logs show Postgres repeatedly failing recovery because it could not write a WAL temp file (`No space left on device`), followed by read-only errors from background workers; this does not implicate GlaTask RPCs. Identified active Shopify customer (12-hour) and Uniware (10-minute) cron jobs; Uniware's HTTP responses were 404 at 05:30 and 05:40 UTC. Removed image/video MIME types from the private GlaTask attachment bucket while retaining document and text formats.
- Files: `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Read-only Supabase project, cron, job-run, log, and Storage checks; bucket update returned the retained allowlist and confirmed it remains private with a 20 MB limit; bucket object listing was empty. No tests, deployment, or push.
- Commit(s): Not committed

## 2026-12-12 - Remove the global Chat feature
- What: Removed the global Chat widget, API routes, message services, and chat realtime handlers while preserving GlaTask Socket.IO notifications and the creator team directory. Prepared the manual Chat-schema teardown; a read-only Storage check found no objects under `chat-attachments/`.
- Files: `backend/server.js`, `backend/services/socket.js`, `backend/sql/remove_chat_feature.sql`, `frontend/`, `backend/founder-ui/index.html`, `README.md`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/API_ROUTES.md`, `docs/architecture.svg`, `docs/architecture.png`
- Verification: Manual source/dependency review; read-only Supabase check showed 0 rows in all five Chat tables and no objects under `chat-attachments/`. Project status is `ACTIVE_HEALTHY` and the latest health check returned no issues. `git diff --check` and Gitleaks passed. The local commit hook remains blocked by repository-wide jscpd (6.4% vs 5% limit), two Knip unused-type findings, and OSV dependency advisories. No live SQL, Storage deletions, deployment, or push.
- Commit(s): Not committed; local branch `abhra/remove-chat-feature`

## 2026-12-08 - Diagnose Shopify order sync timeouts
- What: Read-only Supabase log review of the Dec 3 Shopify order sync found statement-timeout cancellations in the per-row `capture_abc_retention_matches_from_shopify` trigger while matching each order against ABC leads. Some batched upserts returned 500, but recursive chunk retries later returned 201 and `update_master_orders` returned 200 at 04:21 UTC; available evidence indicates the run recovered and completed, though Render completion logs or an exact row-count reconciliation would be needed to prove the five-day window was fully covered. Prepared an index-backed trigger replacement that retains the existing 30-hour matching rules.
- Files: `backend/sql/abc_retention_match_cache.sql`, `backend/sql/optimize_abc_retention_shopify_trigger.sql`, `docs/ABC_RETENTION_WINDOW_ROLLOUT.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Aggregated Supabase edge/Postgres logs for 2026-12-03; reviewed live ABC lead indexes and confirmed 96,003 leads with no raw-date-only rows. `git diff --check` passed. No tests or live writes; SQL is prepared but not applied.
- Commit(s): none

## 2026-12-09 - Keep the initial My Tasks cue visible
- What: Stopped treating the default My Tasks view on page load as an explicit tab visit. Unseen assignment cues now remain red until the user selects My Tasks.
- Files: `frontend/glatask.html`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Focused GlaTask tests (24 passed; 3 PGlite cases skipped) and backend syntax checks passed after the adjustment; `git diff --check` passed. The local authenticated browser window was minimized and could not be visually inspected; the unauthenticated local HTTP request redirected to Login.
- Commit(s): Not committed

## 2026-12-09 - Highlight GlaTask tabs for unseen events
- What: Added account-synced unseen cues for task assignment/reassignment in My Tasks and submissions in To Approve. Opening a tab marks only its event types seen through a service-role RPC, independently of notification-panel read state.
- Files: `frontend/glatask.html`, `backend/server.js`, `backend/services/glaTaskCore.js`, `backend/sql/create_gla_tasks.sql`, `backend/sql/migrations/20261207_gla_task_workflow.sql`, `backend/sql/gla_task_write_rpc.sql`, GlaTask tests and rollout docs
- Verification: Focused GlaTask tests passed (24 passed, 3 isolated PostgreSQL cases skipped because PGlite is unavailable); `node --check` passed for the service and server; `git diff --check` passed. Updated SQL must be manually applied before deployment; no live database changes, deployment, or push.
- Commit(s): Not committed

## 2026-12-09 - Reduce GlaTask initial load work
- What: Initial page render now waits for context and My Tasks only; notifications load in the background and workload/approvals load on first visit to their sections. Previously loaded views still refresh after writes/realtime updates. Context reuses the active people result for recipients, approval reads run in parallel, and workload sessions are grouped once per task/worker instead of repeatedly rescanning the full list.
- Files: `frontend/glatask.html`, `backend/services/glaTaskCore.js`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Focused GlaTask tests passed (22 passed, 3 PGlite cases skipped because `GLATASK_PGLITE_PATH` is unset); inline scripts parsed; `node --check backend/services/glaTaskCore.js` and `git diff --check` passed. Computer-use native pipe was unavailable, so no browser load timing was captured. No SQL/schema changes, live DB writes, deployment, or push.
- Commit(s): not committed

## 2026-12-09 - Auto-complete employee self-assigned tasks
- What: Removed the employee self-assignment approver requirement. Such tasks now have no approver and complete immediately when the employee submits the execution link; manager-assigned and manager/admin approval flows remain unchanged. Added clear UI copy and a distinct audit event.
- Files: `frontend/glatask.html`, `backend/sql/gla_task_write_rpc.sql`, `PROJECT_BRAIN.md`, `docs/GLATASK_ROLLOUT.md`, `docs/WORKLOG.md`
- Verification: GlaTask inline scripts parsed and `git diff --check` passed. Tests were not run. The RPC update requires manual Supabase application; no live database change, deployment, or push.
- Commit(s): not committed

## 2026-12-09 - Add GlaTask due-today notifications and date window
- What: Limited the GlaTask notification list to the latest five IST calendar dates and added an assignee-only due-today reminder variant that names the task giver. Existing 24-hour and overdue reminders remain; old notifications are hidden from the list without deleting rows.
- Files: `backend/services/glaTaskCore.js`, `backend/sql/gla_task_write_rpc.sql`, `frontend/glatask.html`, `backend/test/glaTaskCore.test.js`, `backend/test/glaTaskSqlIsolated.test.js`, `docs/GLATASK_ROLLOUT.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Focused GlaTask tests passed (22 passed, 3 PostgreSQL/PGlite cases skipped because `GLATASK_PGLITE_PATH` is unset); GlaTask inline scripts parsed; `git diff --check` passed. The RPC SQL is prepared but has not been applied to Supabase; no live database change, deployment, or push.
- Commit(s): not committed

## 2026-12-09 - Make GlaTask notifications a floating popover
- What: Changed the Notifications panel from an in-flow section to a compact, button-anchored popover so it overlays the page without shifting task content. Added outside-click and Escape dismissal, focus restoration on Escape, and closing when a notification opens its task; Mark as Read leaves the panel open.
- Files: `frontend/glatask.html`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: GlaTask inline scripts parsed; `git diff --check` passed. No live data changes, deployment, or push.
- Commit(s): not committed

## 2026-12-09 - Add GlaTask task efficiency metric
- What: Added an Efficiency column to Team Workload for GlaTask managers and Anshul. The API computes completed-task efficiency from the original proposed minutes and recorded timer sessions, and only returns it when the viewer is authorized to see task timing.
- Files: `backend/services/glaTaskCore.js`, `backend/test/glaTaskCore.test.js`, `frontend/glatask.html`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Focused GlaTask core tests: 21 passed; `node --check backend/services/glaTaskCore.js`; GlaTask inline script parsed; `git diff --check` passed. No live SQL, deployment, or push.
- Commit(s): not committed

## 2026-12-09 - Recheck Abhishek GlaTask account
- What: Confirmed Abhishek Bania's active employee account, NON_ADMIN global role, GlaTask MANAGER/E-Commerce role, and five active memberships in Supabase. The current prepared seed already matches the account and links; made the mapping's account details explicit.
- Files: `docs/GLATASK_WORKBOOK_MAPPING.md`, `docs/WORKLOG.md`
- Verification: Read-only Supabase REST lookup of the account and manager memberships; `git diff --check` passed. No live writes, tests, deployment, or push.
- Commit(s): not committed

## 2026-12-09 - Reconcile GlaTask roster with live memberships
- What: Read-only Supabase checks found the configured project already has all six GlaTask tables, four manager roles, and 31 active workbook memberships. Refreshed the workbook mapping, prepared seed, rollout notes, project brain, and architecture guide; Pragna and Utsav still lack accounts, and the VIDEO EDITOR row is a placeholder.
- Files: `backend/sql/gla_task_workbook_membership_seed.sql`, `docs/GLATASK_WORKBOOK_MAPPING.md`, `docs/GLATASK_ROLLOUT.md`, `PROJECT_BRAIN.md`, `CLAUDE.md`, `docs/WORKLOG.md`
- Verification: Read-only Supabase REST lookups for all active manager memberships, matched account names/roles, missing Pragna/Utsav accounts, and availability of all six GlaTask tables; `git diff --check` passed. No live writes, tests, deployment, or push.
- Commit(s): not committed

## 2026-12-08 - Add manager-only live GlaTask timers
- What: Reused persisted GlaTask time sessions to show a live `HH:MM:SS` counter per active worker in Team Workload and task details. Timing data is server-redacted to the original task-giving manager and ADMIN users; assignees, approvers, and other managers retain controls without seeing elapsed time.
- Files: `backend/services/glaTaskCore.js`, `backend/test/glaTaskCore.test.js`, `frontend/glatask.html`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: `node --check backend/services/glaTaskCore.js`; focused GlaTask core tests 16 passed; GlaTask inline script parsed; `git diff --check` passed. No live SQL, deployment, or push.
- Rollout: No schema or SQL change required; existing manually applied GlaTask session tables/RPCs are reused.

## 2026-12-08 - Keep GlaTask assignee chevron fixed on hover
- What: Prevented shared button hover/active transforms from moving the Assign Task chevron downward. The control now stays centered and opens the names dropdown only when clicked.
- Files: `frontend/glatask.html`, `docs/WORKLOG.md`
- Verification: GlaTask inline script parsed successfully; `git diff --check` passed.

## 2026-12-08 - Hide non-self-assignment approver summary
- What: Removed the automatic “Approver: …” helper text from normal Add Task assignments. The approver summary is now visible only for employee self-assignment, where an approver must be selected.
- Files: `frontend/glatask.html`, `docs/WORKLOG.md`
- Verification: GlaTask inline script parsed successfully; `git diff --check` passed.

## 2026-12-08 - Tighten GlaTask assignee chevron control
- What: Constrained the assignee chevron button to a 30px transparent overlay inside the Search people field so it no longer renders as a separate oversized panel.
- Files: `frontend/glatask.html`, `docs/WORKLOG.md`
- Verification: GlaTask inline script parsed successfully; `git diff --check` passed.

## 2026-12-08 - Refine GlaTask assignee field styling
- What: Matched the Assign Task people picker to the requested compact white rounded field with a subtle border and black SVG down-chevron aligned inside the right edge. Search and dropdown behavior remain unchanged.
- Files: `frontend/glatask.html`, `docs/WORKLOG.md`
- Verification: GlaTask inline script parsed successfully; `git diff --check` passed. No live database, server, deployment, or push performed.

## 2026-12-08 - Isolate GlaTask assignee dropdown scrolling
- What: Moved the Assign Task people menu outside the horizontally scrolling assignment table so only the dropdown scrolls vertically. Added an in-field chevron toggle, viewport-aware positioning, and preserved search, keyboard navigation, selection, and click-outside behavior.
- Files: `frontend/glatask.html`, `docs/WORKLOG.md`
- Verification: GlaTask inline script parsed successfully; `git diff --check` passed. No live database, server, deployment, or push performed.

## 2026-12-08 - Combine Assigned to search and dropdown
- What: Replaced the separate recipient search field and select with one searchable Assigned to picker. Typing filters only people eligible for the selected category; selecting a suggestion stores the employee ID used for assignment. Added keyboard navigation and mapped validation focus to the visible input.
- Files: `frontend/glatask.html`, `docs/WORKLOG.md`
- Verification: Reviewed the picker markup, category eligibility filtering, selection, self-assignment and submission paths; no automated tests run.

## 2026-12-08 - Respect hidden Assign Task context fields
- What: Fixed the Assign Task form CSS so category and approver labels marked hidden stay hidden instead of being redisplayed by the form label grid rule. Manager category now shows only its fixed text, and fixed approvers no longer reveal a select.
- Files: `frontend/glatask.html`, `docs/WORKLOG.md`
- Verification: Compared the screenshot behavior with the CSS cascade; no automated tests run.

## 2026-12-08 - Fix fixed category and approver display
- What: Replaced the one-category manager's disabled category select with static category text. Removed approver selection for Admin assignment; tasks now display the current Admin as fixed approver. The manager remains the fixed approver for team assignments; manager self-assigned work continues to route to Anshul for review.
- Files: `frontend/glatask.html`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Reviewed the form state and payload against the existing assignment RPC defaults; no automated tests run.

## 2026-12-08 - Standardize GlaTask Anshul display name
- What: Replaced the abbreviated GlaTask display alias with “Anshul Choukhany” in fresh schema setup, the legacy migration, the protected admin configuration rule, and workbook documentation. The existing approver display override already uses the full name. Apply the updated admin RPC SQL and audited role update manually in Supabase to change the live display alias.
- Files: `backend/sql/create_gla_tasks.sql`, `backend/sql/migrations/20261207_gla_task_workflow.sql`, `backend/sql/gla_task_admin_config_rpc.sql`, `backend/test/glaTaskSqlIsolated.test.js`, `docs/GLATASK_WORKBOOK_MAPPING.md`, `docs/WORKLOG.md`
- Verification: Searched for the abbreviated alias; no repository occurrences remain. No automated tests run.

## 2026-12-08 - Correct Soumyadip Kar roster name
- What: Updated the roster to use the user-confirmed employee name Soumyadip Kar under Subhadeep, Abhishek, Trishita and Shweta. Marked his account and membership links as pending the user's employee_users entry.
- Files: `docs/GLATASK_WORKBOOK_MAPPING.md`, `docs/WORKLOG.md`
- Verification: Searched the repository; the four roster references use Soumyadip Kar.

## 2026-12-08 - Scope Team Tasks people by category
- What: Changed the Team Tasks Person dropdown to show only employees with an active membership in the selected task category. The task-giver filter remains global. A read-only Supabase audit confirmed all requested links for currently existing accounts; remaining roster names do not yet have employee accounts.
- Files: `backend/services/glaTaskCore.js`, `frontend/glatask.html`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Reviewed the membership-based category projection and category-change refresh path; no automated tests run.

## 2026-12-07 - Use full Anshul name for GlaTask approver
- What: Displayed “Anshul Choukhany” for the protected GlaTask administrator wherever he is shown as an approver, including approver selection and task details. Other task identity labels continue using their configured display names.
- Verification: Reviewed the approver projection and display paths; no automated tests run.
- Files: `backend/services/glaTaskCore.js`, `docs/WORKLOG.md`

## 2026-12-07 - Surface GlaTask after login
- What: Kept the GlaTask navigation link visible for authenticated users, including non-admins with Instagram creator access. Exempted GlaTask from the Instagram-only redirect in page authentication so the link can open. Changed the login and protected-page fallback destination to GlaTask so users without another portal permission can still reach the task portal. Bumped the shared frontend script cache key so browsers fetch the corrected navigation logic.
- Verification: Reviewed route authorization and navigation behavior; no automated tests run.
- Files: `backend/server.js`, `frontend/js/premium-ux.js`, `docs/WORKLOG.md`

## 2026-12-07 - Close GlaTask acceptance gaps
- What: Stopped server timing when the assignee first chooses Submit for approval, before the Execution Link form opens, and added a distinct submission-prepared audit event. Made the legacy migration safe to rerun, exposed cancellation requests to assignees, and tightened self-assignment so employee categories come only from active incoming links while managers can also use protected categories. Added field-level assignment errors and worker-specific workload effort so prior sessions stay attributed to the people who performed them. Applied the goal-confirmed Shweta/Sweta Operations mapping for seven verified employee accounts; three Design recipients and other missing or ambiguous mappings remain unresolved.
- Files: `backend/sql/gla_task_write_rpc.sql`, `backend/sql/gla_task_admin_config_rpc.sql`, `backend/sql/migrations/20261207_gla_task_workflow.sql`, `backend/sql/gla_task_workbook_membership_seed.sql`, `backend/server.js`, `backend/services/glaTaskCore.js`, `backend/test/glaTaskCore.test.js`, `backend/test/glaTaskSqlIsolated.test.js`, `frontend/glatask.html`, `docs/GLATASK_WORKBOOK_MAPPING.md`, `docs/GLATASK_ROLLOUT.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: 14 focused GlaTask service tests passed; 3 isolated PostgreSQL tests passed for fresh schema + 16 prepared workbook links, migration rerun/data preservation, and workflow acceptance; Node syntax checks passed for server, service, isolated tests and page script; `git diff --check` passed. Headless Chrome rendered My Tasks, Assign Task, Team Tasks, Team Workload and To Approve; checked that Submit stops timing before opening the Execution Link form and that field errors appear beside their inputs. Restarted the local service on PID 20540 and confirmed HTTP 200. No live SQL was applied. Twenty workbook relationships remain unresolved and are listed in the mapping review.
- Commit(s): ba0c018 Implement GlaTask workflow and notifications

## 2026-12-07 - Add durable GlaTask notifications and reminder deduplication
- What: Added per-recipient in-app notifications with read state and unique keys, atomic notification creation for task assignment, review, rework, approval, planning changes, reassignment, cancellation and discussion. Added an idempotent database reminder sweep for upcoming and overdue tasks (excluding work waiting for approval), a 15-minute single-service schedule, notification API/UI, and per-user read filtering. A focused audit also found and corrected the submission RPC insert mapping so the execution URL, retry UUID, submitter and timestamp land in the right columns.
- Files: `backend/sql/create_gla_tasks.sql`, `backend/sql/migrations/20261207_gla_task_workflow.sql`, `backend/sql/gla_task_write_rpc.sql`, `backend/services/glaTaskCore.js`, `backend/server.js`, `backend/test/glaTaskCore.test.js`, `frontend/glatask.html`, `docs/GLATASK_ROLLOUT.md`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Thirteen focused GlaTask tests passed; `node --check` passed for the backend files and extracted page script; `git diff --check` passed. Live Supabase SQL remains unapplied. Docker is installed but its local engine is unavailable, and browser access host is unavailable, so PostgreSQL execution and visual browser QA remain unverified.
- Commit(s): none

## 2026-12-07 - Implement GlaTask workflow and multi-manager relationships
- What: Replaced the session-only GlaTask prototype with the authenticated task workflow, protected role/category configuration, a many-to-many manager membership table, atomic server-side workflow writes, persisted work sessions/submissions/events, shared Team Tasks and workload views, approvals, and an Assign Task form. A person may have membership rows under multiple managers, while each task retains exactly one giver, assignee, category and approver. Prepared fresh-install SQL, a separate legacy migration, a reviewed workbook mapping/seed, and manual rollout/recovery instructions. No SQL was applied and no deployment was made.
- Files: `frontend/glatask.html`, `backend/server.js`, `backend/services/glaTaskCore.js`, `backend/sql/create_gla_tasks.sql`, `backend/sql/migrations/20261207_gla_task_workflow.sql`, GlaTask RPC/seed SQL, `backend/test/glaTaskCore.test.js`, `docs/GLATASK_WORKBOOK_MAPPING.md`, `docs/GLATASK_ROLLOUT.md`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Five focused GlaTask core tests passed; `node --check` passed for the server and GlaTask service; `git diff --check` found only a trailing blank line in the fresh-install SQL. SQL execution was unavailable and live SQL was not applied. Read-only schema inspection found the configured project has no GlaTask tables or role column. Workbook reconciliation identified seven manager/person rows with unique matches under Subhadeep and Trishita and two explicit Technology links; 27 rows remain unresolved or await a manager identity match.
- Commit(s): none

## 2026-12-07 - Correct GlaTask schema recommendation after workbook review
- What: The earlier prototype entry below recommended a single manager_id on the employee row. Workbook relationships and the product requirement show employees may recur under multiple managers, so that recommendation is superseded: keep employee identity in `employee_users`, put manager/employee/category membership in `gla_task_manager_memberships`, and keep each work allocation in `gla_tasks`.
- Files: `docs/WORKLOG.md`, GlaTask schema and workbook review artifacts
- Verification: Confirmed workbook contains repeated employee relationships and schema has a unique manager/employee/team membership key; no database writes.
- Commit(s): none

## 2026-12-07 - Build GlaTask frontend workflow prototype
- What: Updated My Task columns and added a + Add Task self-assignment form with automatic date/time and task giver, plus task name, link, deadline, time needed, and category. Start runs an invisible client-side timer; Done stops it and asks for an Execution Link. Added a collapsible + Add Task form under Assign Task with an Assigned to dropdown placeholder, and a Team Tasks view filtered by E-Commerce, Performance, Socials, Operations, and Technology with date/time, task giver, name, link, and deadline columns. New task/execution data is held in page memory and is lost on refresh. Schema review found one `gla_tasks` table linked to existing `employee_users` is sufficient; category can be a constrained column. The repository has no manager-to-employee mapping, so a `manager_id` self-reference on `employee_users` would support one-manager-per-employee without another table. Existing APIs expose only the signed-in user's tasks, so all-user Team Tasks and manager-scoped assignee options need backend support before they can use organization-wide data.
- Files: frontend/glatask.html, CLAUDE.md, PROJECT_BRAIN.md, docs/WORKLOG.md
- Verification: GlaTask inline-script syntax check and `git diff --check` passed. No tests or live database actions run.
- Commit(s): none

## 2026-12-05 - Fix Creator Details navigation and Founder renegotiation handoff
- What: The Approach back arrow now opens a read-only Creator Details dialog with a clickable Instagram username and follower count. Founder counter-offers now update the linked legacy negotiation state, reopen completed Negotiation forms for editing, and prefill the Founder offer as the current negotiated rate while preserving quotation-round history.
- Files: frontend/influencer-followup.html, backend/services/influencerCore.js, PROJECT_BRAIN.md, docs/WORKLOG.md
- Verification: `node --check backend/services/influencerCore.js`, the page inline-script syntax check, and `git diff --check` passed. No tests or live database actions were run.
- Commit(s): none

# Glasafe Ops Worklog

## 2026-12-05 - Add separate GlaTask My Task page
- What: Added an authenticated GlaTask navigation destination and read-only My Task page with IST dates, due-date tabs, and the requested task columns. Added a separate service-role-backed read API and manual `gla_tasks` schema; no live database changes were made.
- Files: frontend navigation pages, frontend/glatask.html, backend/server.js, backend/sql/create_gla_tasks.sql, CLAUDE.md, PROJECT_BRAIN.md, docs/WORKLOG.md
- Verification: `node --check backend/server.js`, inline page-script syntax check, navigation coverage check across 11 portal pages, and `git diff --check` passed. SQL was not applied.
- Commit(s): none

## 2026-12-04 - Separate saved payment details from payment completion
- What: Saving an invoice now leaves the work in Payment pending, and only the explicit Mark payment done action marks Payment complete. Creator payment filters and history totals now use `payment_done_at`; invoice controls say Invoice saved to avoid implying a transfer occurred.
- Files: `frontend/influencer-followup.html`, `backend/services/influencerCore.js`, `backend/sql/creator_payment_status_semantics.sql`, creator/work SQL sources, `CLAUDE.md`, `PROJECT_BRAIN.md`
- Verification: `node --check backend/services/influencerCore.js`; reviewed payment status references and migration ordering. No tests or live database changes.
- Commit(s): pending

## 2026-11-30 - Audit creator filter data sources
- What: Audited Creator List, Creator Profiles/Dashboard, Work List, and history filters against their API/table paths and live data. Confirmed the Work List joins `creator_works`, `creator_profiles`, and linked `influencers`; legacy Creator List filters `influencers` only; Creator Profiles/Dashboard summary filters use `creator_profiles` plus `creator_works` and rely on synced work snapshots. The live database has 128 profiles, 170 works, and 170 linked legacy campaigns with no unlinked works or status/rate snapshot mismatches, but relationship status is stale across 101 profiles and all 170 legacy rows; seven unique creators also have profile-versus-legacy category differences, and one has a name difference affecting search semantics.
- Files: `docs/WORKLOG.md`
- Verification: Read-only Supabase consistency and API checks; creator core tests (30 pass); focused creator/work filter frontend tests (13 pass). No database writes.
- Commit(s): pending

## 2026-11-30 - Include later paid works in Work List filters
- What: Work List status filtering now loads remaining work pages in parallel batches and treats a saved payment invoice as `payment_complete` even if a stored status is stale. This ensures Malavikaa's paid 04 Nov work remains visible while newer unpaid work is excluded.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Read-only Supabase/API checks found Malavikaa's paid work at offset 100 with `payment_complete`; `node --test --test-name-pattern="Work List filters load all pages" backend/test/influencerFrontend.test.js` passed. No database writes.
- Commit(s): pending

## 2026-11-30 - Speed up creator history filters
- What: Creator directory pages after the first now load in batches of four requests, reducing the wait before all campaign records are available for filtering. The existing filter behavior was verified: All/current-status views retain the creator's full work history, while stage filters and their history dialog retain only matching campaigns.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: `git diff --check`; `node --test backend/test/influencerFrontend.test.js` (61 passed, 3 unrelated pre-existing failures, 6 skipped). No database writes.
- Commit(s): pending

## 2026-11-30 - Filter creator history by matching campaign stage
- What: Creator List workflow filters now evaluate each campaign before deduplicating an Instagram creator. The current-status/all-stages view keeps the creator's full history, while Approach, Negotiation, Execution, and Payment complete select the matching campaign and limit its history dialog to that campaign. Payment completion is also exposed per legacy campaign so an aggregate paid-history flag cannot make a newer unpaid campaign match.
- Files: `backend/services/influencerCore.js`, `frontend/influencer-followup.html`, `backend/test/influencerCore.test.js`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: Core tests (30 pass); targeted Creator List workflow/history tests (3 pass). No database writes.
- Commit(s): pending

## 2026-11-30 - Include paid campaign history in creator filter
- What: The influencer list now marks a creator as payment-complete when any campaign for that Instagram username has both a saved execution contract and payment invoice, even if the newest campaign is unpaid. This keeps the top Payment complete workflow filter aligned with campaign history.
- Files: `backend/services/influencerCore.js`, `frontend/influencer-followup.html`, `backend/test/influencerCore.test.js`, `backend/test/influencerApi.test.js`, `docs/WORKLOG.md`
- Verification: Core tests (30 pass), influencer API tests (7 pass), and a live read-only check returned `payment_history_complete: true` for Malavikaa. No database writes.
- Commit(s): pending

## 2026-11-30 - Fix Work List Payment complete status
- What: Work List status derivation now reads the linked legacy payment invoice and reports a work as `payment_complete` after Payment is saved, even when the stored `creator_works.work_status` remains `execution_complete`.
- Files: `backend/services/influencerCore.js`, `backend/test/influencerCore.test.js`, `docs/WORKLOG.md`
- Verification: `node --test test/influencerCore.test.js` (29 pass). The full influencer frontend suite ran but had 2 unrelated AD Rights invoice test failures; the Work List filter test itself passed.
- Commit(s): pending

## 2026-11-28 - Show Execution Link in AD Rights approval queue
- What: Replaced the Instagram column with an Execution link column in the Founder AD Rights queue. The API returns influencers.execution_link; the dashboard renders valid HTTP(S) URLs as safe links and shows a placeholder when missing.
- Files: backend/services/influencerCore.js, frontend/influencer-followup.html, CLAUDE.md, docs/WORKLOG.md
- Verification: Backend syntax, inline script syntax, and diff checks passed.
- Commit(s): pending in working tree

## 2026-11-28 - Preserve AD Rights locks when enabling Payment form
- What: Fixed the permission-toggle helper that cleared disabled on every input after row rendering. It now preserves pending, approved, and saved-invoice locks while enabling editable fields elsewhere.
- Files: frontend/influencer-followup.html, docs/WORKLOG.md
- Verification: Inline script syntax and diff checks passed.
- Commit(s): pending in working tree

## 2026-11-28 - Lock AD Rights rates while Founder review is pending
- What: Submitting an AD Rights approval request now locks rate and months while pending. The server rejects edits or removal of pending rows. Saved-invoice rows remain immutable.
- Files: frontend/influencer-followup.html, backend/services/influencerCore.js, CLAUDE.md, docs/WORKLOG.md
- Verification: Backend syntax, inline script syntax, and diff checks passed.
- Commit(s): pending in working tree

## 2026-11-28 - Lock AD Rights rows with existing invoices
- What: The 5000 rate and 1 month row had invoice metadata but no approval record because the new column does not backfill existing rows. Saved-invoice rows now restore and lock rate/months, cannot be removed, and require Founder approval for replacement uploads; the backend enforces the same values.
- Files: frontend/influencer-followup.html, backend/services/influencerCore.js, CLAUDE.md, docs/WORKLOG.md
- Verification: Backend syntax, inline script syntax, and diff checks passed.
- Commit(s): pending in working tree

## 2026-11-28 - Diagnose Founder AD Rights queue failure
- What: A read-only Supabase check confirmed the queue error was caused by the missing influencers.payment_ad_rights_approval column (42703). The additive migration was prepared locally; it was later applied manually by the user.
- Files: docs/WORKLOG.md
- Verification: Read-only Supabase REST schema query; no database writes.
- Commit(s): pending in working tree

## 2026-11-28 - Restore local portal login connectivity
- What: The local Node server lacked outbound network access, causing Supabase login fetches to fail with EACCES. Restarted the app with network access on port 5001; an invalid-account diagnostic reached Supabase and returned 401.
- Files: docs/WORKLOG.md
- Verification: GET /health and read-only diagnostic POST /api/login.
- Commit(s): pending in working tree

## 2026-11-28 - Match approvals to legacy AD Rights rows
- What: Founder approvals now associate with a saved AD Rights row by its unique rate/month pair if a legacy row ID differs from the approval ID. Server validation covers the same association.
- Files: frontend/influencer-followup.html, backend/services/influencerCore.js, docs/WORKLOG.md
- Verification: Backend syntax, inline script syntax, and diff checks passed.
- Commit(s): pending in working tree

## 2026-11-28 - Refine AD Rights approval row layout
- What: Separated amount, approval, invoice, and removal areas so approval controls do not crowd the total. Added creator ID guidance and clarified retained invoice status.
- Files: frontend/influencer-followup.html, docs/WORKLOG.md
- Verification: Inline script syntax and diff checks passed.
- Commit(s): pending in working tree

## 2026-11-28 - Add per-row Founder approval for AD Rights invoices
- What: Added per-row approval requests, a Founder review queue, invoice gating, server validation of approved values, and an additive manual Supabase migration.
- Files: backend/services/influencerCore.js, backend/server.js, backend/sql/creator_ad_rights_approval.sql, frontend/influencer-followup.html, CLAUDE.md, docs/WORKLOG.md
- Verification: Backend syntax, inline script syntax, and diff checks passed. SQL was not applied by the agent.
- Commit(s): pending in working tree

## 2026-11-28 - Sort Creator List alphabetically
- What: Creator profiles are sorted by displayed name ascending after filtering and before pagination, with a stable ID tie-break.
- Files: frontend/influencer-followup.html, docs/WORKLOG.md
- Verification: Not run.
- Commit(s): pending in working tree

## 2026-11-28 - Fix Creator List pagination and name search
- What: Creator list pagination uses deterministic ordering, and search waits for all profile pages before filtering. Added regression coverage for a name beyond the first page.
- Files: backend/services/influencerCore.js, frontend/influencer-followup.html, backend/test/influencerFrontend.test.js, docs/WORKLOG.md
- Verification: Earlier focused tests passed: 63 passed, 6 skipped; syntax and diff checks passed.
- Commit(s): pending in working tree

## 2026-11-28 - Diagnose intermittent Creator List visibility
- What: Traced visibility to partial/background pagination or stale page data, with non-deterministic ordering as a secondary risk.
- Files: frontend/influencer-followup.html, backend/services/influencerCore.js, backend/sql/creator_profiles_and_works.sql, docs/WORKLOG.md
- Verification: Read-only source inspection; no live database query or deployment.
- Commit(s): pending in working tree

## 2026-11-28 - Make Approach concept fields optional
- What: Made Concept of Idea, Concept Link, and Script Link optional while retaining validation for supplied values.
- Files: frontend/influencer-followup.html, backend/services/influencerCore.js, backend/test/influencerCore.test.js, docs/WORKLOG.md
- Verification: Earlier focused tests passed: 28 core tests and 62 frontend tests; syntax checks passed.
- Commit(s): pending in working tree

# Glasafe Ops Worklog

## 2026-12-07 - Fix Instagram nav icon on GlaTask
- What: Replaced the plain-text Instagram navigation link on GlaTask with the shared Instagram SVG icon, matching the other workspace pages.
- Files: frontend/glatask.html, docs/WORKLOG.md
- Verification: Confirmed the GlaTask nav now uses the icon markup and `git diff --check` passed. No tests or live database actions run.
- Commit(s): none

## 2026-12-01 - Break out November products by fulfillment state
- What: Read-only product-unit breakdown for November orders by current fulfillment state, using the live product map and bundle component quantities. Dispatched-not-delivered includes In Transit, OFD, NDR, and RTO/RTO In Transit. Pending dispatch includes blank, READY_TO_SHIP, READY_FOR_PICKUP, and non-delivered FULFILLED states. States are current as of the query, not a historical snapshot at November month-end.
- Verification: 2,633 mapped component units across 818 orders are dispatched but not delivered; 739 units across 178 orders are pending dispatch. One raw CANCELLED-status order (2 product units) was excluded. Query was read-only; no tests run.
- Commit(s): pending; not pushed

## 2026-12-01 - Map 550 ml bottle bundles to components
- What: Added the three delivered two-bottle bundle SKUs to `product_map_items` as component mappings: blue+green, grey+green, and two grey bottles. Applied the mapping SQL and refreshed the November Founder Products cache. Other unmapped replacement parts, carry bags, and gift boxes remain untouched per user direction.
- Files: `backend/sql/map_550ml_bottle_bundle_skus.sql`, `docs/PRODUCT_MAPPING.md`, `docs/WORKLOG.md`
- Verification: Confirmed the literal `GLS-CG-201*2` remains intact as the parsed SKU with set quantity 1. Live postflight found exactly one row per component mapping; November's 3 blue+green, 2 grey+green, and 1 double-grey sets contribute 6, 4, and 2 bottle components. Refreshed all affected cached months: August 27,150 units, September 23,651, October 22,295, and November 15,459. Existing component names, categories, and per-bottle prices were reused. No tests run.
- Commit(s): pending; not pushed

## 2026-12-01 - Normalize blank 550 ml bottle SKUs
- What: Confirmed all 545 delivered `NO SKU` line rows (602 units) in the Aug 1–Dec 1 window are 550 ml Soothing Slate or Mellow Mist bottles. The three component mappings already exist. Shopify sync now writes the inferred `GLS-CG-201/202/203` code from known parenthesized color titles when the variant SKU is blank; added and applied an idempotent SQL backfill for existing Shopify line rows without changing raw Shopify payloads.
- Files: `backend/shopify/orders/orderSync.js`, `backend/sql/backfill_shopify_blank_550ml_bottle_skus.sql`, `docs/PRODUCT_MAPPING.md`, `docs/WORKLOG.md`
- Verification: Read-only live audit grouped 311 Soothing Slate units across 270 lines (257 orders) to `GLS-CG-201`, and 291 Mellow Mist units across 275 lines (264 orders); each resolved to an existing `bottles` mapping. The backfill normalized 712 historical line rows (804 units): 360 rows / 427 units to `GLS-CG-201` and 352 rows / 377 units to `GLS-CG-203`. Postflight returned zero `NO SKU` lines or units for the delivered Aug 1–Dec 1 query window, and all 545 variant-title rows now resolve to the intended mapped codes. No Tranquil Teal rows required backfill. `node --check` and `git diff --check` passed; no tests run.
- Commit(s): pending; not pushed

## 2026-12-01 - Reduce Founder Products cold-query time
- What: Supabase logs showed three statement-timeout cancellations on `get_founder_products_dashboard` while rebuilding November. The uncached products query now uses a correlated Shopify lookup with a planner fence so PostgreSQL uses the existing composite order-key/date index instead of scanning the selected month's Shopify rows first. Applied the focused function replacement to GLASAFE Supabase; no index or table changes.
- Files: `backend/sql/founder_dashboard_products.sql`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Before change, the November query plan took 14.9 s and the Shopify date-range index scan took 10.8 s (14,926 rows). The correlated/index plan took 1.33 s in a warm-buffer comparison. SKU/category arrays matched the prior live November cache exactly (44 SKUs, 6 categories). After apply, a direct uncached invocation completed in 3.47 s and again matched both cached arrays. The November cache now contains 15,447 units and was built at 2026-12-01 06:54 UTC. No Render deployment was needed.
- Commit(s): pending; not pushed

## 2026-12-01 - Reconcile November Shopify and Founder Products units
- What: Read-only reconciliation confirmed the November Shopify portal's approximately 19k gross line-item units are not comparable to Founder Products' delivered-only, bundle-expanded component count. The non-cancelled Shopify rows total 18,981 raw units: 15,488 on currently delivered orders, 3,218 on non-delivered non-RTO orders, and 275 on RTO orders. Founder Products reports 15,447 mapped component units from the delivered orders.
- Finding: Of the 15,488 delivered raw units, 123 units across 94 line rows have no product-map match: tiffin replacement lids (76), a 750 ml replacement cap (19), carry bags/gift boxes (22), and six two-bottle bundle orders (12 physical bottles). Existing mapped multi-component SKUs expand delivered units by a net 82, producing 15,447 after excluding the 123 unmapped raw line units. The 3,493 non-delivered/RTO units account for the bulk of the gross-vs-delivered difference; replacement parts, packaging, and bundle reporting still need intentional product-category treatment.
- Files: `docs/WORKLOG.md`
- Verification: Read-only comparison of the November cache, Shopify line-item rows, `report_order_facts`, and live `product_map_items`; no database or application changes made and no tests run.
- Commit(s): pending; not pushed

## 2026-11-26 - Normalize Shadowfax delivery, NDR, and return statuses
- What: Shadowfax resolution now prioritizes return states, emits numbered `NDR n` for delivery exceptions with positive attempt counts, resolves the observed raw statuses, and marks a combination mapped when its outcome is known. Added and ran a dry-run-first backfill to remap stored Shadowfax rows and refresh their master-order workflows.
- Files: `backend/services/courierStatus.js`, `backend/services/shadowfaxImport.js`, `backend/scripts/remap-shadowfax-statuses.js`, `backend/test/courierStatus.test.js`, `backend/test/shadowfaxImport.test.js`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Focused Shadowfax/courier tests passed (9 tests); `node --check`, `--help`, and the dry-run preview passed. Applied 124 source-row remaps; 73 master rows changed, journey logs completed, and report facts refreshed for 124 order IDs without errors. Read-only post-check found 1,545 mapped Shadowfax rows and zero rows with `status_is_mapped = false`: 22 NDR 1, 10 NDR 2, 27 RTO In Transit, and 12 RTO. A latest-row join found 17 Shadowfax order IDs without a matching `master_orders` row. App code is not deployed yet.
- Commit(s): pending

## 2026-11-17 - Add React Founder Dashboard migration and protected rollout
- What: Added the TypeScript/Vite React Founder Dashboard under `backend/founder-ui/` with TanStack Query, shared dashboard controls/charts/tables, all seven sections, controlled Monthly Inputs, Incentive Engine assignments/settings, hash navigation, explicit refresh behavior, and server-derived reporting values. The generated build is served from `/founder-ui/assets/` while the entry remains behind founder authentication.
- Rollout: `FOUNDER_DASHBOARD_UI=legacy` keeps the current HTML page, `preview` enables React with `?ui=react`, and `react` makes React the default; `?ui=legacy` is always the rollback path. The legacy `frontend/founder-dashboard.html` remains intact.
- Incentive fix: Removed unrelated order-log variables from the settings-save handler so a successful upsert returns success; React actions use one mutation handler each and invalidate dashboard queries after successful writes.
- Files: `backend/founder-ui/`, `backend/package.json`, `backend/package-lock.json`, `backend/server.js`, `backend/test/founderReact.test.js`, `docs/WORKLOG.md`
- Verification: `npm run founder:typecheck`, `npm run founder:build`, `npm run founder:test`, `node --test test/founderReact.test.js`, full `npm test` (202 pass, 7 optional skips), and `npm run test:browser -- --workers=1` (3 pass). No database changes, deployment, or push.
- Commit(s): pending

## 2026-11-13 - Restore Users table horizontal scrolling
- What: Restored `#usersPanel` as the actual horizontally scrollable table container after the Users-page visual redesign introduced an inner wrapper. The existing scrollbar, left/right controls, scroll position preservation, and loading behavior now target the same element again.
- Files: `frontend/users.html`, `docs/WORKLOG.md`
- Verification: Users-page contract test passed; backend syntax check and `git diff --check` passed.
- Commit(s): pending

## 2026-11-13 - Modernize Users administration page
- What: Redesigned `users.html` as a modern administration screen with a dashboard hero, employee summary cards, grouped permission sections, responsive table presentation, and improved dialogs. Preserved the existing employee CRUD, password reset, activation, pagination, horizontal scrolling, permission dependencies, IDs, API routes, and payload behavior.
- Files: `frontend/users.html`, `backend/test/usersFrontend.test.js`, `docs/WORKLOG.md`
- Verification: Users-page contract test passed; inline Users script parsed; backend syntax checks and `git diff --check` passed. No API, database, or shared-page changes.
- Commit(s): pending

## 2026-11-13 - Unify Instagram creator follow-up history
- What: Updated the Instagram creator profile history API to merge profile-level follow-ups with follow-ups attached to linked legacy campaign records, deduplicating migrated rows before pagination. Hardened Creator List pagination against concurrent partial/full loads and exposed a visible error state when background profile loading fails.
- Files: `backend/services/influencerCore.js`, `backend/test/influencerCore.test.js`, `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Profile follow-up merge regression passed; focused follow-up frontend tests passed; inline portal script parsed with `vm.Script`; backend syntax checks and `git diff --check` passed. No live database changes, server start, deployment, or push.
- Commit(s): pending

## 2026-11-11 - Document every current page and application architecture
- What: Replaced the creator-focused README with a source-reviewed guide to all 11 pages, frontend/backend workflows, permissions, claims, report and incentive formulas, creator stages/concurrency, chat/tasks, ingestion, database contracts, configuration and deployment. Added a complete 164-declaration HTTP route inventory, editable architecture SVG, rendered PNG and local Windows renderer. Recorded current metric-label semantics and existing Incentive Engine issues without changing application behavior.
- Files: `README.md`, `docs/API_ROUTES.md`, `docs/architecture.svg`, `docs/architecture.png`, `docs/render-architecture.ps1`, `docs/WORKLOG.md`
- Verification: Local page/route inventory and documentation-link checks, SVG/XML/image rendering and visual inspection, renderer syntax check, and `git diff --check`. No app server, full suite, live integration or database changes. Reviewed project-brain maintenance needs; this task's current app-wide reference is the README, while historical notes remain dated context.

## 2026-11-06 - Keep Creator workspace saves visible without reload
- What: Creator profile saves now update the in-memory Creator List and Dashboard immediately from the saved response. Work creation inserts the returned work into the Work List and updates the cached creator work summary before scheduling background refreshes. Approach, Negotiation, Execution, and Payment saves patch the linked work stage and refresh the Work List without clearing its current rows.
- Files: `frontend/influencer-followup.html`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: `git diff --check` passed. No tests, server, database, or external services were run.
- Commit(s): pending

## 2026-11-06 - Use the displayed Creator Quotation limit for quotation rounds
- What: Quotation-round button enablement and acceptance now use the same limit shown in the main Negotiation form, with the Creator Quotation as fallback. The disabled Accept tooltip includes the actual limit, avoiding a stale or mismatched hidden round limit.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Frontend inline JavaScript syntax and `git diff --check` passed. No server or database changes were made.
- Commit(s): pending

## 2026-11-06 - Allow Instagram as an Approach contact channel
- What: Production logs showed Approach saves for the dummy creator were rejected by the `influencers_approached_via_check` constraint because it allowed Whatsapp, Call, and Email but not Instagram. Added a repeatable schema update and applied it to GLASAFE Supabase to align the constraint with the existing form and API.
- Files: `backend/sql/creator_approach_instagram_channel.sql`, `docs/WORKLOG.md`
- Verification: Confirmed the live constraint includes Instagram and a read-only SQL predicate returns true. The failed update left the row unchanged; no app server was run.

- Commit(s): pending

## 2026-11-06 - Attribute below-limit Negotiation acceptance to the team member
- What: Work List substatus now identifies the employee who accepted a deal within the team limit instead of displaying the shared database `approved` flag as Founder approval. The negotiation API saves the accepting employee and timestamp to the existing work response attribution fields, with the assigned employee name as a fallback for older team-accepted records.
- Files: `backend/server.js`, `backend/services/influencerCore.js`, `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: `node --check` passed for `backend/server.js` and `backend/services/influencerCore.js`; the inline page script passed `node --check`; `git diff --check` passed. No live database changes or server were run.
- Commit(s): pending

## 2026-11-06 - Prevent Founder requests from rejected work
- What: Traced the latest live approval attempt to a work already rejected earlier. Its legacy `quotation_status` remained `declined`, so the database trigger correctly kept the linked work rejected even though the negotiation API had accepted another request. Negotiation now opens read-only for rejected work, and the API returns a conflict instead of reporting a misleading save.
- Files: `backend/services/influencerCore.js`, `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Live read-only Supabase inspection confirmed the rejected state and enabled trigger. Targeted checks passed for a ₹2,000 acceptance under a ₹2,700 limit, an above-limit Founder request, and the rejected-work 409 guard; backend and inline page-script syntax checks plus `git diff --check` passed. No database changes or server were run.
- Commit(s): pending

## 2026-11-06 - Restore Negotiation decision actions
- What: Negotiation actions now validate only the active Our Quotation / Final Deal field instead of the entire form. Unused or hidden rejection and quotation-round fields can no longer prevent Accept, Renegotiate, or Founder approval actions from running; the rejection reason remains enforced by its own submit handler.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Backend and inline page-script syntax checks plus `git diff --check` passed; no server or workflow tests were run.
- Commit(s): pending

## 2026-11-06 - Add reasoned rejection to Negotiation and restrict work assignees
- What: Replaced the duplicate Cancel action with a Negotiation Reject flow that requires a reason, records the rejection through the existing legacy-to-work status trigger, and shows the reason in work details. Work List assignee choices now match the active Social/Performance filter, with backend enforcement on reassignment.
- Files: `frontend/influencer-followup.html`, `backend/server.js`, `backend/services/influencerCore.js`, `CLAUDE.md`, `docs/WORKLOG.md`
- Verification: `node --check backend/services/influencerCore.js` and `git diff --check` passed; no app server, database, or workflow tests were run.
- Commit(s): pending

## 2026-11-06 - Limit Work List assignee filter to Social and Performance
- What: The Work List assignee filter now offers only active employees whose User Management designation is Social or Performance. It no longer adds assignees inferred from work rows; the All assignees option continues to include every work.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: `git diff --check` passed; no application tests or server were run.
- Commit(s): pending

## 2026-11-06 - Show original and negotiated rates together in work details
- What: Creator List and Work List detail cards now show Original Quote and Negotiated Rate side by side with the same value size and aligned labels. The original amount is read from the work summary or linked legacy creator record, while quotation rounds remain in the expandable negotiation history.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Inline page-script syntax check and `git diff --check` passed. No server or workflow tests were run.
- Commit(s): pending

## 2026-11-06 - Align creator work history details
- What: Work List details now show the selected creator's full work history and consistent work/active/payment totals, while retaining the selected work's richer details. Added Instagram as an Approach contact channel in the form and server validation.
- Files: `frontend/influencer-followup.html`, `backend/services/influencerCore.js`, `docs/WORKLOG.md`
- Verification: Not run (not requested).
- Commit(s): pending

## 2026-11-06 - Improve creator quotation and negotiation layouts
- What: Replaced the dense Creator Quotation table with labeled video and AD Rights line cards, add-item controls, and aligned total cards. Negotiation now presents the creator quote and 30% limit in equal summary cards, with the offered/final amount below; quotation history uses a wider, aligned action area and responsive sizing.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Inline page-script syntax check and `git diff --check` passed. Portal screenshot inspection was unavailable because the computer-use browser host was unavailable; no server was started.
- Commit(s): pending

## 2026-11-06 - Fix creator work assignees and quotation-round acceptance
- What: Founder Approval now displays the assignee saved on that work, independent of the creator profile handler. Quotation-round acceptance now derives the 30% limit from the Creator Quotation and synchronizes the live price input before enabling or processing Accept, so subsequent rounds follow the same threshold as the first.
- Files: `backend/services/influencerCore.js`, `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: `node --check backend/services/influencerCore.js`, inline page-script syntax check, and `git diff --check` passed. No server or workflow tests were run.
- Commit(s): pending

## 2026-11-05 - Correct creator quotation approval flow
- What: Approach now records the Creator Quotation without queuing Founder review. Negotiation labels identify the Creator Quotation, 30% Our Quotation Limit, and Our Quotation / Final Deal; the team may accept at or below the limit only below ₹15,000, while prices at/above ₹15,000 or above the limit require explicit Founder approval. Updated the compatibility trigger so only explicit negotiation requests enter Founder review and cleared stale initial-quote requests.
- Schema: Applied `creator_negotiation_founder_request_only.sql` to the configured GLASAFE Supabase project; pre-apply inspection found two stale pending initial quotes. Post-apply verification confirmed zero pending initial quotes and zero pending Founder requests.
- Files: `backend/services/influencerCore.js`, `backend/sql/creator_founder_decision_workflow.sql`, `backend/sql/creator_negotiation_founder_request_only.sql`, `frontend/influencer-followup.html`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: `node --check backend/services/influencerCore.js`, `git diff --check`, Supabase schema inspection, and post-apply read-only verification passed. No workflow tests were run.
- Commit(s): pending in working tree


## 2026-11-05 - Make creator work assignments independent and auditable
- What: New works copy the Creator Handled By value into a work-level assignee. Work List now supports changing that assignee without changing the creator profile, and work details plus CSV exports show assignment periods and who made each change.
- Schema: Applied `creator_work_assignment_history` and `creator_work_assignment_indexes` to GLASAFE Supabase. Backfilled 170 current works with their creator handler and an initial assignment history row; verified all 170 works have one active history period, the two RPCs exist, and history is RLS-enabled with no authenticated read grant.
- Files: `backend/server.js`, `backend/services/influencerCore.js`, `backend/sql/creator_work_assignment_history.sql`, `backend/sql/creator_work_assignment_indexes.sql`, `frontend/influencer-followup.html`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Commit(s): 79b47d5 Track creator work ownership independently
- Verification: Supabase read-only verification confirmed 170 works, 170 history rows, 170 active periods, no work missing a current period, expected indexes, and correct history-table access. Backend and frontend inline script syntax parsed; `git diff --check` passed. No app server or workflow test was run.
## 2026-11-05 - Restore work visibility and stage actions
- What: The Work List now falls back to the existing profile/work APIs when the running backend has not yet registered the global work-directory route; newly saved works are inserted immediately if a refresh cannot return them. Work details now show explicit Open form/Review/Locked actions for Approach, Negotiation, Execution, and Payment, and refresh after decision or stage saves so the next eligible form unlocks without reopening the deal.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Inline page script parsed successfully; `git diff --check` passed. No server or tests were run.
- Commit(s): pending in working tree

## 2026-11-05 - Rename creator tabs and simplify current status dashboard
- What: Renamed Create Work to Work List and Creator Dashboard to Dashboard. Dashboard now shows Creator, Team, and Current Status; active works show the latest active stage underneath, while creators with no active work show Previously worked and their latest work status (including Payment complete). Status filters follow the displayed main/substatus values.
- Files: `frontend/influencer-followup.html`, `backend/services/influencerCore.js`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: `node --check services/influencerCore.js`; inline page script parsed successfully; `git diff --check` passed. No server was started.
- Commit(s): pending in working tree

## 2026-11-05 - Remove duplicate preview from creator profile editing
- What: Editing a saved creator now hides the preview card because the same profile values are already in the editable form. Updated the dialog description and kept the draft preview behavior for Add Creator.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Inline page script parsed successfully; `git diff --check` passed. No server was started.
- Commit(s): pending in working tree

## 2026-11-05 - Collapse Add Work form by default
- What: The Create Work destination now opens on the Work List; the form appears only after clicking Add Work. Added Save Work and Cancel controls, and close the form after saving or switching away.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Inline page script parsed successfully; `git diff --check` passed. No server was started.
- Commit(s): pending in working tree

## 2026-11-05 - Add a date-sorted work directory to Create Work
- What: Added an Add Work action followed by a newest-first paginated work list. Opening a work loads its linked campaign record in the existing deal-history dialog, including negotiation rounds, rate, founder decision, and workflow stages. Added lightweight list and individual detail APIs; legacy campaign details are fetched only when a work is opened. Follow-up screenshot review also set explicit work-table column widths and replaced raw HTML from an outdated running API with a clear restart/deploy message.
- Files: `backend/server.js`, `backend/services/influencerCore.js`, `frontend/influencer-followup.html`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: `node --check server.js`; `node --check services/influencerCore.js`; inline page script parsed successfully; `git diff --check` passed. No server or tests were run.
- Commit(s): pending in working tree

## 2026-11-05 - Speed up Creator Dashboard loading
- What: Added a lightweight creator-profile summary response that avoids loading full legacy campaign rows for every dashboard record. Creator profile pages now load concurrently after the first page, work history loads only when opened, and the dashboard renders 50 rows at a time with Load more and filter-reset pagination.
- Files: `backend/services/influencerCore.js`, `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: `node --check services/influencerCore.js`; inline page script parsed successfully; `git diff --check` passed. No server was started.
- Commit(s): pending in working tree

## 2026-11-05 - Show founder approvals on Creator Dashboard
- What: Added an Admin-only pending price-approval alert to Creator Dashboard with a direct action that opens the Founder Approval queue. The existing Create Work badge remains the persistent count indicator; non-Admin users do not see the dashboard alert, and the server-side Admin check remains authoritative for access.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Inline page script syntax check and `git diff --check` passed.
- Commit(s): pending in working tree

## 2026-11-05 - Add creator profile and work workspace
- What: Added the three primary creator destinations: profile-only Add Creator, Create Work with a creator, work name, and optional brief, and a one-row-per-profile Creator Dashboard with search/team/relationship/latest-status filters, profile details, follow-up history, work history, and active-work counts. Added profile/work APIs, an additive migration that maps every existing influencer row to a work and follow-up to a profile, a transactional work-creation RPC, founder decision audit fields, and a trigger to mirror compatibility workflow writes into the linked work record.
- Files: `backend/sql/creator_profiles_and_works.sql`, `backend/services/influencerCore.js`, `backend/server.js`, `frontend/influencer-followup.html`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: `node --check server.js`; `node --check services/influencerCore.js`; inline page script parsed successfully; `git diff --check`. No tests or live database operations were run. The manual Supabase migration is required before deploying/using the new creator workspace.
- Commit(s): pending in working tree

## 2026-11-05 - Separate creator relationship from latest campaign status
- What: Replaced per-stage Creator List columns with Relationship and Latest work status. Relationship is stored independently from the intake question about whether the creator previously worked with us; existing campaign rows are backfilled to Previously worked, and new profiles default to that value. Applied the additive migration to GLASAFE Supabase after user approval; a read-only query verified all 167 rows are `previously_worked`.
- Files: `backend/services/influencerCore.js`, `backend/sql/add_creator_relationship_status.sql`, `frontend/influencer-followup.html`, `backend/test/influencerCore.test.js`, `backend/test/influencerFrontend.test.js`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: `node --test test/influencerCore.test.js test/influencerFrontend.test.js` (82 passed, 0 failed, 5 skipped); `node --check services/influencerCore.js`; `git diff --check`. Live schema verified with `relationship_status` counts (167 previously_worked, 0 currently_working).
- Commit(s): pending in working tree

## 2026-11-05 - Align creator workflow columns and smooth creator search
- What: Centered the Approach, Negotiation, Execution, Payment, and Actions columns within the creator list table while keeping creator names left-aligned for readable identity scanning. Search keeps the current table visible during a fresh result load, and dropdown filters now apply immediately to the already-loaded rows without triggering a network reload.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: `node --test test/influencerFrontend.test.js` (59 passed, 5 skipped); `git diff --check`.
- Commit(s): pending in working tree

## 2026-11-05 - Include negotiated rates in creator history totals
- What: Creator history Total paid now includes each campaign's accepted/negotiated rate even when no payment invoice has been uploaded, with recorded payment AD Rights added when applicable. Updated the history explanation and added regression coverage for Krishna's eight campaigns (₹64,000 total).
- Files: `backend/services/influencerCore.js`, `backend/test/influencerCore.test.js`, `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: `node --test test/influencerCore.test.js` (22 passed); `git diff --check`.
- Commit(s): pending in working tree

## 2026-11-04 - Deduplicate Creator List and refine workflow indicators
- What: The Creator List now loads all creator profile pages, groups case-insensitive Instagram usernames into one row using the newest matching profile, and paginates/counts/exports unique creators. Replaced oversized CSS check/cross marks with compact accessible SVG status icons while preserving stage permissions and history actions.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: `node --test test/influencerFrontend.test.js` (59 passed, 0 failed, 5 skipped); `git diff --check`.
- Commit(s): pending in working tree

## 2026-11-04 - Add NDR/OFD/RTO courier filter
- What: Added an All Couriers / Delhivery / Shadowfax / Shiprocket selector to the NDR/OFD/RTO workspace. The selection filters paginated results and CSV exports, works through the fallback query path, and clears with Reset. Updated the live Supabase RPC.
- Files: `frontend/work.html`, `backend/server.js`, `backend/services/workspaceOrderFilters.js`, `backend/sql/get_workspace_orders_paginated.sql`, `backend/test/workspaceOrderFilters.test.js`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: 7 focused workspace filter tests passed; backend syntax and `git diff --check` passed. Live RPC returned only the selected courier in each filtered page (54,093 Delhivery, 153 Shadowfax, 34,087 Shiprocket; 95,407 for All Couriers). The authenticated Render workspace showed the new selector; selecting Delhivery showed Delhivery-only cards, and restoring All Couriers showed mixed courier rows.
- Commit(s): b419922 Add courier filter to NDR workspace

## 2026-11-04 - Add Shadowfax daily shipment import
- What: Added the Shadowfax daily CSV upload and AWB-keyed delta upsert, initial status mapping with unmapped-status review, Delhivery > Shadowfax > Shiprocket precedence, journey attempts, RTO courier choice, and Shadowfax shipping charges in Founder P&L. Applied the Shadowfax schema, founder cost column, courier RPC updates, and service-role-only courier RPC grants to the GLASAFE Supabase project.
- Files: `frontend/index.html`, `frontend/work.html`, `frontend/founder-dashboard.html`, `backend/server.js`, `backend/scripts/sync.js`, `backend/services/shadowfaxImport.js`, `backend/services/courierStatus.js`, `backend/services/founderMetrics.js`, `backend/services/syncService.js`, `backend/sql/`, `backend/test/`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: 22 focused tests passed before the Founder P&L addition. After that addition, JavaScript syntax checks and `git diff --check` passed. Supabase checks confirmed the new tables/column and service-role-only function grants.
- Commit(s): f0e3dd4 Add Shadowfax courier support

## 2026-11-04 - Search the visible Creator List
- What: Added a search box and magnifying-glass submit button to the main Creator List, supporting Enter, partial names/usernames, and Instagram profile URLs. Search loads all pages, respects filters/export, distinguishes unique creators from campaign records, and restores pagination when cleared.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Focused jsdom checks cover partial/case-insensitive search, handles, shared profile URLs, matches beyond page one, repeated campaigns, no matches, clearing, filters, CSV export, and pagination. No live database writes or backend changes.
- Commit(s): pending in working tree

## 2026-11-04 - Show imported campaign rates and execution dates in history
- What: Extended creator history responses with negotiated rates and execution dates, and added original quotation, video rate, negotiated rate, and execution-date columns to the repeat-campaign popup. No Supabase schema or data changes were needed.
- Files: `backend/services/influencerCore.js`, `frontend/influencer-followup.html`, `backend/test/influencerCore.test.js`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: Read-only Supabase audit confirmed Krishna has 8 records with saved quotation, video rate, negotiated rate, and execution dates. Focused creator tests passed: 79 passed, 0 failed, 5 skipped. Live service check returned all 8 execution dates.
- Commit(s): pending in working tree

## 2026-11-04 - Import legacy creator campaigns
- What: Added a guarded one-time CSV importer and loaded the approved legacy creator CSV into the existing Supabase `influencers` table. The importer preserves repeated Instagram usernames as separate campaign rows, converts product text when unambiguous, leaves confirmed missing workflow/payment fields blank, and refuses to run against a non-empty creator table.
- Files: `backend/scripts/import-influencer-csv.js`, `docs/WORKLOG.md`
- Verification: Dry-run validated 165 rows, 123 unique usernames, and 42 repeat rows. Live import inserted and verified 165 rows; final Supabase check confirmed 123 unique usernames, 27 repeat groups, 0 assignment mismatches, 36 blank execution-product arrays, 25 blank execution dates, and 0 payment invoice rows. No tables or SQL schema were changed; 2 ambiguous product lines were left blank for review and `active_domain` was skipped because the live table does not expose that column.
- Commit(s): pending in working tree

## 2026-11-03 - Split Instagram Creator view and edit permissions
- What: Added separate Creator View Access and Creator Edit Access handling across employee auth, User Management, Creator page controls, and creator API routes. Existing `instagram_creator_access` remains a compatibility fallback; SQL is being applied manually by the user and was not executed by the agent.
- Files: `backend/services/authCore.js`, `backend/server.js`, `frontend/influencer-followup.html`, `frontend/users.html`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: focused API/frontend/navigation tests passed (69 passed, 5 skipped); syntax checks and `git diff --check` passed. SQL was not executed by the agent.
## 2026-11-03 - Map engineering improvement plan
- What: Added a codebase system map and phased improvement plan for Supabase Postgres, backend engineering, API contract testing, and 100–200-user k6 testing. Added paired reusable backend, Schemathesis, and k6 specialist roles and expanded the Postgres role.
- Files: `docs/ENGINEERING_REVIEW.md`, `AGENTS.md`, `PROJECT_BRAIN.md`, `.agents/agents/`, `.claude/agents/`, `docs/WORKLOG.md`
- Verification: Source inventory found 11 HTML pages, 16 backend services, 68 `.sql` files, 23 test files, and 146 Express route registrations in a 7,579-line `backend/server.js`; no tracked OpenAPI, Schemathesis, k6, or CI workflow files were found. Read-only GLASAFE advisor and metadata checks found `public.chat_messages` RLS disabled with anon/authenticated SELECT/INSERT/UPDATE/DELETE grants. `refresh_report_order_facts` is SECURITY DEFINER, has default-NULL arguments and no fixed search_path, and is executable by anon/authenticated; its checked-in function body truncates/rebuilds the full facts table when all args are NULL. Static review also confirmed no accepted-status guard in the Approach update and found up to 50/51 memory-buffered uploads capped at 20 MB each. Other advisor items: 21 mutable-search-path function warnings; 7 unindexed foreign keys; 1 duplicate-index warning; 92 unused-index notices. No live changes, API fuzzing, load test, or application tests run.
- Commit(s): pending in working tree

## 2026-11-03 - Move creator history to Name popup control
- What: Replaced the inline History pill with a small downward-triangle button beside the creator name. Clicking it opens the existing history popup with the same summary cards and full campaign table; the Instagram username remains a plain identifier.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Creator frontend tests passed (57 passed, 5 skipped); `git diff --check` pending.
- Commit(s): pending in working tree

## 2026-11-03 - Make explicit Creator Edit=false authoritative
- What: Fixed the rollout compatibility fallback so an explicit new Edit Access value of false is not overridden by the legacy `instagram_creator_access` flag. View-only users now remain read-only after the new SQL columns are present.
- Files: `backend/services/authCore.js`, `backend/server.js`, `frontend/influencer-followup.html`, `frontend/users.html`, `frontend/js/premium-ux.js`, `backend/test/influencerApi.test.js`, `docs/WORKLOG.md`
- Verification: focused API/frontend/navigation tests passed (69 passed, 5 skipped); syntax checks and `git diff --check` passed.
- Commit(s): pending in working tree

## 2026-11-02 - Hide Instagram navigation from unauthorized users
- What: Instagram navigation and page access now use the same rule: ADMIN users or employees with Instagram Creator Access can see and open the Instagram workspace; other users do not see the icon and are redirected if they request the page directly.
- Files: `backend/server.js`, `frontend/js/premium-ux.js`, `backend/test/influencerFrontend.test.js`, `backend/test/premiumUxNavigation.test.js`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: focused navigation/auth tests passed (56 passed, 0 failed, 5 skipped); full `npm test` passed with 172 tests passing, 0 failing, and 7 skipped; syntax checks and `git diff --check` passed.
- Commit(s): pending in working tree

## 2026-11-02 - Keep the shared Glasafe logo visible
- What: Scoped the Upload navigation permission selector to `.app-nav__links`, preventing it from hiding the shared Glasafe logo link, which intentionally also points to `/index.html`.
- Files: `frontend/js/premium-ux.js`, `backend/test/premiumUxNavigation.test.js`, `docs/WORKLOG.md`
- Verification: logo/navigation regression test passed; full `npm test` passed with 173 tests passing, 0 failing, and 7 skipped; syntax and diff checks passed.
- Commit(s): pending in working tree

## 2026-11-02 - Make Instagram Creator Access exclusive for non-admins
- What: Non-admin users with Instagram Creator Access now see only the Instagram Creator tab and are server-redirected away from all other protected pages, while ADMIN users retain all pages and existing permissions.
- Files: `backend/server.js`, `frontend/js/premium-ux.js`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: `node --check` passed for server and shared UX code; `npm test` passed with 168 tests passing, 0 failing, and 7 skipped.
- Commit(s): pending in working tree

## 2026-11-02 - Restore Users table horizontal scrolling
- What: Removed the narrow-screen card transformation from the Users page so its wide permissions table remains inside the horizontal scroll container at every viewport width.
- Files: `frontend/users.html`, `docs/WORKLOG.md`
- Verification: Served `/users.html` returned HTTP 200, scroll CSS was present, and `git diff --check` passed.
- Commit(s): pending in working tree

## 2026-11-02 - Configure Lefthook security checks
- What: Added Lefthook as a backend development dependency, configured repository-root pre-commit checks for Gitleaks, Knip, jscpd, and OSV-Scanner, and installed the Git pre-commit hook.
- Files: `lefthook.yml`, `backend/package.json`, `backend/package-lock.json`, `.git/hooks/pre-commit`, `docs/WORKLOG.md`
- Verification: `npm test` passed with 168 tests passing, 0 failing, and 7 skipped; Lefthook 2.2.2 config dump verified.
- Commit(s): pending in working tree

## 2026-10-31 - Calculate Execution Product Cost from product map prices
- What: Product options now return `db_price`; the Execution product picker calculates Product Cost as the sum of price × quantity and feeds the existing Total Cost to Company calculation. Product Cost is read-only in the form.
- Files: `backend/services/influencerCore.js`, `frontend/influencer-followup.html`, `backend/test/influencerCore.test.js`, `README.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Focused product/core and creator frontend tests pending final run; no live SQL or database writes performed.
- Commit(s): pending in working tree

## 2026-10-31 - Refine Payment AD Rights layout
- What: Reworked Payment AD Rights rows into balanced cards with aligned Rate, Months, Total, Invoice, and Remove controls, clearer total emphasis, improved file-name spacing, and a two-column mobile layout.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Creator frontend suite: 52 passed, 0 failed, 5 skipped; Node syntax checks and `git diff --check` passed.
- Commit(s): pending in working tree

## 2026-10-31 - Show Accept for eligible Negotiated Rates
- What: The primary Negotiation action now displays `Accept` when the rate is below both the Highest Closing Rate and ₹15,000. Rates at or below the closing rate but meeting the amount threshold display `Send to Founder`; exact closing-rate and founder-required paths remain available.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: Creator frontend/core/workflow suite: 72 passed, 0 failed, 6 skipped; Node syntax checks and `git diff --check` passed.
- Commit(s): pending in working tree

## 2026-10-31 - Allow direct team acceptance below both negotiation thresholds
- What: Negotiated rates below both the 30% Highest Closing Rate and ₹15,000 now persist as `team_accepted`, complete Negotiation, and unlock Execution without Founder Approval. Founder review remains required when either threshold is met or exceeded.
- Files: `backend/services/influencerCore.js`, `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `README.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Creator frontend/core/workflow suite: 72 passed, 0 failed, 6 skipped; Node syntax checks and `git diff --check` passed.
- Commit(s): pending in working tree

## 2026-10-31 - Show pending quotation actions as Accept
- What: Changed pending Negotiation quotation-round buttons to display `Accept`; they display `Accepted` only for rounds already persisted with accepted status. Existing persistence and Founder Approval gating remain unchanged.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: Focused creator frontend/core/workflow suite: 72 passed, 0 failed, 6 skipped; Node syntax checks and `git diff --check` passed.
- Commit(s): pending in working tree

## 2026-10-31 - Make Founder Approval regression tests order-independent
- What: Updated the two Founder Approval AD Rights/First Quote tests to locate rendered rows by creator name instead of assuming fixture insertion order. Production Founder Approval code was unchanged.
- Files: `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: Influencer frontend suite: 52 passed, 0 failed, 5 skipped; `git diff --check` passed.
- Commit(s): pending in working tree

## 2026-10-31 - Enforce optional Execution Tracking Link at runtime
- What: Added an explicit frontend runtime guard for Tracking Link and regression coverage confirming blank Tracking Link normalizes to `NULL` in Execution saves.
- Verification: Focused execution core/frontend tests passed (2/2); server syntax and `git diff --check` passed.
- Note: The repository and backend already had the optional rule; an existing browser/server process may need a hard refresh or restart to load it.

## 2026-10-31 - Compact Founder Approval action columns
- What: Reduced Founder Approval table spacing and column widths, tightened action buttons, and made the Founder Action column sticky so Accept/Reject stays visible instead of leaving the panel when Creator/Instagram content is long.
- Verification: Focused Founder Approval tests passed (3/3); syntax and `git diff --check` passed.

## 2026-10-31 - Keep Founder Approval info tooltips in the viewport
- What: Added viewport-aware fixed positioning for Founder Approval `i` tooltips. They now choose above/below placement, stay within horizontal and vertical viewport bounds, scroll internally when needed, and work for hover and keyboard focus without table overflow clipping.
- Verification: Focused Founder Approval tooltip/hydration tests passed (2/2); syntax and `git diff --check` passed.

## 2026-10-31 - Fix Founder Approval quote values and tooltip clipping
- What: Founder Approval now derives First Quote, Video cost, AD Rights cost, and 30% Limit from saved Approach totals/rows, hydrates the full creator record when the list row is incomplete, and allows the information tooltip to render outside the panel without clipping.
- Verification: Focused Founder Approval tests passed (3/3), including incomplete-list hydration and original quote fallback values; syntax/diff checks passed.

## 2026-10-31 - Move creator preview above profile form
- What: Renamed Creator List/card Edit actions to View, changed the dialog title to View Creator, moved the creator preview above the profile form, populated it automatically for saved creators, and kept the editable profile section below with live unsaved-change preview updates.
- Verification: Focused creator frontend tests passed (2/2); server syntax and `git diff --check` passed.

## 2026-10-31 - Add custom creator category and rename metrics heading
- What: Added a Custom Content Categories option with the same conditional text input and edit/reload behavior as Content Language. Renamed the Add Creator section heading from Instagram performance to Instagram Metrics.
- Verification: Focused creator-form frontend tests passed (2/2); server syntax and `git diff --check` passed.

## 2026-10-31 - Make Execution and Payment dates optional
- What: Made Execution Tracking Link and Execution Date optional, and allowed Payment Date of Contract and Date of Payment (Unpaid) to save as null for later editing. Updated frontend required flags, backend normalization, Payment completion logic, tests, and workflow documentation.
- Verification: Focused execution/payment core and frontend tests passed (5/5); server syntax and `git diff --check` passed.
- Rollout: No SQL or live database change was required.

## 2026-10-31 - Fix creator forms PDF page clipping
- What: Updated the generated print preview to use the full A4 width, allow workflow sections to split across pages, wrap long field/table content, and delay printing until layout has settled. This prevents only part of the report from appearing in the PDF.
- Verification: Focused Creator Forms preview tests passed (2/2); `git diff --check` passed.

## 2026-10-31 - Use supported follow-up preview page size
- What: Changed Creator Forms preview follow-up pagination from `limit=100` to the API-supported `limit=50`, resolving the `Invalid page size or offset` error.
- Verification: Focused Creator Forms preview tests passed (2/2); `git diff --check` passed.

## 2026-10-31 - Fix blank creator forms preview window
- What: Removed detached popup features from the Creator Forms preview and added explicit same-origin document replacement for loading, report, and error states. This ensures async report content is written into the opened window instead of leaving it blank.
- Verification: Focused Creator Forms preview tests passed (2/2); `git diff --check` passed.
- Rollout: No backend, SQL, live database, deployment, or push was performed.

## 2026-10-31 - Add creator forms print preview
- What: Added Download Forms beside Edit in Creator List Actions. The selected creator opens a browser print preview containing profile information, Approach quote rows/totals and communication files, Negotiation rounds, Execution, Payment including separate Payment AD Rights, and all paginated follow-up history. Incomplete workflow stages remain visible as Not completed, values are escaped, and print controls are hidden in print output.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `README.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Focused Creator List/Forms tests passed (4/4), including selected-creator isolation, report ordering, XSS-safe rendering, workflow values, incomplete stages, follow-up pagination, and print controls.
- Rollout: No backend route, SQL, live database, deployment, or push was performed.
- Commit(s): pending in working tree
## 2026-10-31 - Add focused AD Rights and First Quote regression checks
- What: Added focused checks for live calculation, save/reopen, editing, clearing, repeated saves, invalid/incomplete and overflow values, existing blank records, concurrent complete writes, and multi-row First Quote tooltip totals with keyboard focus.
- Files: `backend/test/influencerCore.test.js`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: Focused core AD Rights checks: 2 passed. Focused frontend AD Rights/Founder Approval checks: 4 passed; legacy tests for the removed multi-column schema remain skipped.
- Commit(s): pending in working tree

## 2026-10-31 - Add Founder Approval First Quote breakdown
- What: Added an accessible `i` tooltip beside First Quote in Founder Approval showing original Approach Video and AD Rights costs, with saved-total precedence, quote-row fallback, zero preservation, and `Not recorded` handling. Payment AD Rights remains separate.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Four focused Founder Approval frontend tests pass, including hover/focus structure and fallback behavior.
- Rollout: No SQL or backend change required.

## 2026-10-31 - Fix local Payment AD Rights persistence runtime
- What: Added server/frontend persistence confirmation so the Payment dialog cannot silently close when AD Rights was omitted, and restarted the stale local Node process that had been running pre-change code since 2026-10-30.
- Verification: Supabase aggregate showed no prior non-null AD Rights saves; core and focused Payment tests pass; localhost port 5000 now runs the latest server as PID 20616 and serves the login page successfully.
- Rollout: Local runtime updated only; no live creator row, SQL object, deployment, or push was changed.

## 2026-10-31 - Restore Payment AD Rights on dialog reopen
- What: Fixed Payment reopening to refresh the creator row from the authenticated creator endpoint before restoring the saved AD Rights string, while retaining the cached form for immediate display.
- Verification: Confirmed the live creator-list RPC exposes `payment_ad_rights`; focused Payment frontend tests pass after the read-back fix.
- Rollout: No creator data was modified.

## 2026-10-31 - Verify Payment AD Rights column rollout
- What: Confirmed the connected Supabase project exposes `public.influencers.payment_ad_rights` as nullable `text`; the existing Payment frontend/API path is wired to read and write it.
- Verification: Read-only `information_schema.columns` query returned the expected column; no creator rows or schema objects were modified.
- Rollout: The SQL is applied in the connected database. Deployment still requires the normal human-approved push process.

## 2026-10-31 - Add single-column Payment AD Rights rate
- What: Added optional Payment AD Rights Rate and Number of Months inputs with immediate read-only total calculation. The server validates and stores one canonical text value such as `100*12=1200` through the existing Payment save route, and rehydrates the pair when Payment is reopened.
- Files: `frontend/influencer-followup.html`, `backend/server.js`, `backend/services/influencerCore.js`, `backend/test/influencerCore.test.js`, `backend/test/influencerFrontend.test.js`, `backend/sql/add_creator_payment_ad_rights.sql.tmp`, `README.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Core Payment normalization/save tests and focused frontend Payment tests pass; syntax and diff checks pass.
- Rollout: Apply the manual SQL artifact in Supabase before saving the new field. No live SQL, deployment, or push was performed.
- Commit(s): pending in working tree

## 2026-10-31 - Roll back unapplied Payment AD Rights plan
- What: Removed the unapplied Payment AD Rights calculator, readiness endpoint, schema artifact, cost integration, and Founder Approval First Quote breakdown. Existing creator workflow and Payment/Execution behavior were preserved.
- Files: `frontend/influencer-followup.html`, `backend/server.js`, `backend/services/influencerCore.js`, `README.md`, `PROJECT_BRAIN.md`
- Verification: Production files contain no remaining references to the rolled-back feature; focused influencer tests pass with only the obsolete plan-specific test cases skipped.
- Rollout: No SQL was applied and no deployment or push was performed.
- Commit(s): pending in working tree

## 2026-10-30 - Require communication evidence for Approach
- What: Made the Approach communication upload mandatory in the form and the protected API. Saving an Approach without at least one screenshot or supporting file now shows a clear validation error.
- Files: `frontend/influencer-followup.html`, `backend/server.js`, `backend/services/influencerCore.js`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Reviewed the browser and API validation paths; no tests were run.
- Commit(s): pending in working tree

## 2026-10-30 - Verify creator rejection SQL rollout
- What: Read-only checked the configured Supabase `public.influencers` schema after the user reported applying the rejection migration. Confirmed all rejection/status columns, the rejection-source check constraint, rejecting-employee foreign key, and rejected-filter index exist.
- Files: `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Direct Postgres metadata queries using the system certificate store; no rows or schema objects were changed.
- Rollout: Rejection schema is present in the configured Supabase project.
- Commit(s): pending in working tree

## 2026-10-30 - Add team and workflow filters to Creator List
- What: Added Social/Marketing and completed Approach/Negotiation/Execution/Payment filters to the Creator List. They combine with existing status filters and search across all creator pages.
- Files: `frontend/influencer-followup.html`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Reviewed filter matching and paginated loading paths; no tests were run.
- Rollout: None.
- Commit(s): pending in working tree

## 2026-10-30 - Show saved rejection reasons on hover
- What: Rejected Creator List statuses now expose their saved reason in a hover tooltip and keyboard focus label. Creator List and partnership-table rejections prompt for a reason and persist it with rejection audit details.
- Files: `backend/server.js`, `backend/services/influencerCore.js`, `frontend/influencer-followup.html`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Reviewed the UI and persistence paths; no tests were run. The rejection audit migration was not applied to Supabase.
- Rollout: Apply `backend/sql/add_creator_rejection_details.sql.tmp` manually before using rejection actions.
- Commit(s): pending in working tree

## 2026-10-30 - Show rejected creators in the Creator List filter
- What: Restored the Rejected filter and kept rejected creators visible in the main Creator List at the bottom. Rejected rows now use a light-red background and display Rejected status with the saved reason available as a tooltip.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Focused Creator List/filter tests: 2 passed; Node syntax checks; `git diff --check`.
- Commit(s): pending in working tree

## 2026-10-30 - Route Founder Approval rejections into Rejected creators
- What: Founder Approval Reject now requires a reason and persists the creator as declined with founder rejection audit details. The Creator List refreshes immediately so the creator appears under Rejected rather than returning to Negotiation.
- Files: `backend/server.js`, `backend/services/influencerCore.js`, `frontend/influencer-followup.html`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Reviewed the changed route/service/UI flow and migration dependency; no tests were run. The rejection audit migration was not applied to Supabase.
- Rollout: Apply `backend/sql/add_creator_rejection_details.sql.tmp` manually in Supabase before using Founder Approval rejection with this code.
- Commit(s): pending in working tree

## 2026-10-30 - Prepare rejection audit fields migration
- What: Prepared a manual Supabase migration adding rejection reason, timestamp, rejecting employee, rejection source, and a partial declined-status index. The existing `quotation_status` remains the accepted/declined filter field.
- Files: `backend/sql/add_creator_rejection_details.sql.tmp`, `docs/WORKLOG.md`
- Verification: Reviewed against the existing `public.influencers` schema. SQL was not executed and no live data was changed.
- Commit(s): pending in working tree

## 2026-10-30 - Add Creator Decision Status gate to Creator List
- What: Added a Decision Status column between Saved At and Approach. New creators show Accept/Reject actions; accepting enables Approach, while rejected creators are removed from the Creator List. Existing creators with a saved Approach remain usable for backward compatibility. The frontend reuses the existing persisted `quotation_status` endpoint; backend enforcement remains a follow-up.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: Focused Creator List/decision/Approach frontend tests: 5 passed; Node syntax checks; `git diff --check`.
- Commit(s): pending in working tree

## 2026-10-30 - Prefill Payment Terms from Execution advance
- What: Payment Terms now starts with a system-generated `<advance percentage>% Advance Given` line based on Execution advance divided by the accepted creator quotation. Users can append the remaining payment terms in the same editable textbox, and saved terms are preserved.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: Focused Payment and editable Execution frontend tests: 2 passed; Node syntax checks; `git diff --check`.
- Commit(s): pending in working tree

## 2026-10-30 - Allow Execution and Payment details to be completed later
- What: Product Reached Date, Execution Link, and Delivery Cost are optional when saving Execution. Saved Execution and Payment forms remain editable, and existing contract/invoice files are reused when no replacement is uploaded. Payment Terms is optional and can be filled later.
- Files: `frontend/influencer-followup.html`, `backend/server.js`, `backend/services/influencerCore.js`, `backend/test/influencerFrontend.test.js`, `backend/test/influencerCore.test.js`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Focused influencer frontend, core, and API tests; Node syntax checks; `git diff --check`. No live database writes or deployment actions.
- Commit(s): pending in working tree

## 2026-10-30 - Add multi-file communication uploads to Approach
- What: Added one drag-and-drop/file-picker area after Approach date and Approached Via. Staff can stage multiple screenshots or supported communication documents, remove staged files before saving, and reopen saved files as creator-scoped signed links. The backend uploads up to 50 files (20 MB each) to the existing private creator bucket and stores metadata on the creator row; the additive JSONB migration remains manual and unapplied.
- Files: `frontend/influencer-followup.html`, `backend/server.js`, `backend/services/influencerCore.js`, `backend/sql/add_creator_approach_communication_files.sql.tmp`, `backend/test/influencerFrontend.test.js`, `backend/test/influencerCore.test.js`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: `node --check server.js`; `node --check services/influencerCore.js`; influencer frontend tests: 27 passed; influencer core tests: 15 passed; influencer API tests: 7 passed; `git diff --check`. No live database or deployment actions.
- Commit(s): pending in working tree

## 2026-10-30 - Link Payment contract to Execution contract
- What: Removed the second Signed Contract upload from Payment. Payment now displays and reuses the contract saved in the single canonical `execution_contract_path` column, and only the invoice is uploaded during Payment save. Existing Payment contract preview requests resolve that same Execution document.
- Files: `frontend/influencer-followup.html`, `backend/server.js`, `backend/services/influencerCore.js`, `backend/test/influencerFrontend.test.js`, `backend/test/influencerCore.test.js`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: `node --check server.js`; `node --check services/influencerCore.js`; influencer frontend tests: 27 passed; influencer core tests: 16 passed; influencer API tests: 7 passed; `git diff --check`. No live database writes or deployment actions.
- Commit(s): pending in working tree

## 2026-10-30 - Show Ad Rights status in Founder Approval
- What: Added an Ad Rights column beside First Quote in Founder Approval and Accepted Deals. The status reads the saved Supabase `ad_rights_total` from each creator and displays Yes for a positive total or No otherwise, with a first-quote fallback when the total is null.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Influencer frontend tests: 28 passed; `node --check server.js`; `node --check services/influencerCore.js`; `git diff --check`. No database writes or SQL changes were needed because the existing creator listing already returns the saved Approach quote totals.
- Commit(s): pending in working tree

## 2026-10-30 - Keep Founder Approval history popover below its row
- What: Fixed the negotiation-history popover shown from Founder Approval. It previously opened upward and covered the top/header information; it now opens below the history indicator so the Founder Approval content remains visible.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Influencer frontend tests: 28 passed; `node --check server.js`; `node --check services/influencerCore.js`; `git diff --check`.
- Commit(s): pending in working tree

## 2026-10-30 - Keep Founder Approval visible for creator-access staff
- What: Users with explicit Instagram Creator Access can use the creator workflows and Accepted Deals view. Founder Approval remains visible to them but is disabled with a Founder-only explanation; the existing Admin-only backend count, confirmation, rejection, and founder dashboard protections remain unchanged.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Focused frontend access tests pass 3/3; influencer API tests pass 7/7; `node --check server.js`; `node --check services/influencerCore.js`; no live database or deployment actions.
- Commit(s): pending in working tree

## 2026-10-30 - Verify and repair creator workflow documentation and gating
- What: Reviewed the current creator workflow implementation and documentation, corrected README claims that still described Payment as frontend-only, fixed Payment-stage gating so it cannot open before Execution is saved, and fixed Execution document-preview completion checks to use the correct selected creator state. Updated stale creator tests to the current 30%-of-creator-cost and IST date semantics.
- Files: `frontend/influencer-followup.html`, `README.md`, `backend/test/influencerCore.test.js`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: Full backend suite: 130 passed, 0 failed, 2 skipped; creator-focused suite: 40 passed, 0 failed; `node --check server.js`; `node --check services/influencerCore.js`; `git diff --check`. No live database or deployment actions.
- Commit(s): pending in working tree

## 2026-10-30 - Verify Influencer tab test health
- What: Ran the influencer frontend and API/core/schema/workflow tests plus backend syntax checks. API/auth/core coverage is healthy; the remaining failures are frontend harness drift around the recent workflow/payment refactor, with one shared stale assertion still expecting company-total-cost minus advance instead of accepted-creator-quote minus advance.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `backend/test/influencerCore.test.js`, `docs/WORKLOG.md`
- Verification: Frontend suite: 20 passed, 6 failed; API/core/schema/workflow suite: 20 passed, 1 failed, 2 skipped; `node --check server.js`; `node --check services/influencerCore.js`. No live database or deployment actions.
- Commit(s): pending in working tree

## 2026-10-30 - Fix User Management table layout
- What: Reworked the User Management table so its 19 permission/account columns keep readable widths instead of collapsing into vertically stacked header letters. Desktop users can scroll the table horizontally, while the existing responsive card layout remains active on smaller screens; workspace/report access values now render as compact chips.
- Files: `frontend/users.html`, `docs/WORKLOG.md`
- Verification: `users.html` inline script syntax check, `node --test test/sessionGuard.test.js`, and `git diff --check`.
- Commit(s): pending in working tree

## 2026-10-30 - Make Creator List global
- What: Changed Creator List to load creators across Social and Marketing, starting with the 10 most recently saved records ordered by Supabase `created_at desc, id desc`. Additional records are loaded one page at a time with the bottom Next page button, rather than reusing whichever team/all scope was last loaded by another panel.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: Focused global Creator List and workflow-filter tests pass; `git diff --check` passes.
- Commit(s): pending in working tree

## 2026-10-30 - Add Founder Approval request badge
- What: Added an Admin-only Founder Approval notification badge. Pending Founder decision requests make the button glow red and display their live count; the count refreshes after a request is created, accepted, or rejected.
- Files: `backend/server.js`, `backend/services/influencerCore.js`, `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Focused Founder Approval badge test passes; backend syntax checks and `git diff --check` pass.
- Commit(s): pending in working tree

## 2026-10-30 - Rename Founder approval queue
- What: Renamed the Admin-only Ongoing Deal approval queue to Founder Approval, matching its actual purpose: accepting or rejecting pending negotiated-rate requests. Its existing data, access control, and actions are unchanged.
- Files: `frontend/influencer-followup.html`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: `git diff --check` passes.
- Commit(s): pending in working tree

## 2026-10-30 - Add secure creator contract and Payment document previews
- What: Replaced the misleading saved file-picker state with clickable preview cards for the Execution contract plus Payment Contract and Invoice. Image uploads load as thumbnails; other formats show a document card. Opening a card obtains a short-lived, creator-scoped signed Supabase Storage URL through the authenticated backend.
- Files: `backend/server.js`, `backend/services/influencerCore.js`, `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Focused Payment frontend test passes; backend syntax checks and `git diff --check` pass.
- Commit(s): pending in working tree

## 2026-10-30 - Load previously saved creators during Add Creator
- What: Added an authenticated Instagram-username lookup for Add Creator. If the username from the profile URL already exists in Supabase, the form automatically loads the saved details, switches to Edit Creator, and prevents creating a duplicate. Existing follow-ups remain attached to the saved creator; new follow-ups should be added from the Creator List.
- Files: `backend/server.js`, `backend/services/influencerCore.js`, `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: The focused saved-creator lookup frontend test passes; backend syntax checks and `git diff --check` pass. One older creator-save test retains an unrelated date-input expectation mismatch.
- Commit(s): pending in working tree

## 2026-10-30 - Connect Creator Payment tab to Supabase
- What: Connected the Payment tab to protected `PATCH /api/influencers/:id/payment`. The form uploads the signed contract and invoice to the existing private Storage bucket and saves the three requested text/date values on the existing `influencers` row. Contract, contract date, payment terms, unpaid-payment date, and invoice are required in the UI; saved records reopen read-only and workflow completion is rebuilt from Supabase values.
- Files: `backend/server.js`, `backend/services/influencerCore.js`, `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Node syntax checks and `git diff --check` pass; focused frontend Payment test added/run after completion. SQL was not executed by the agent; the user applied the nullable columns in Supabase.
- Commit(s): pending in working tree

## 2026-10-30 - Add creator workflow filter
- What: Added a visible Creator List workflow filter with an actionable view that hides creators with recorded payments, ongoing deals, or rejected quotation decisions. Ongoing means Approach is complete while Negotiation or Execution remains incomplete; Payment status does not change that classification. The filter also supports viewing each individual status and loads remaining creator pages before applying filtered results.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: Focused `Creator List can hide paid` frontend test passes; `git diff --check` passes. The broader influencer frontend file still has four unrelated pre-existing failures.
- Commit(s): pending in working tree

## 2026-10-29 - Prioritize Creator Follow-ups first paint
- What: Changed Creator Follow-ups startup so the first creator page and count load before metrics, negotiation, chat-directory, and follow-up hydration requests. Secondary data now loads in the background, and follow-up priming waits until the relevant list/dashboard is opened.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: `git diff --check` passes; local service remains available at `http://localhost:5000`.
- Commit(s): pending in working tree

## 2026-10-29 - Restrict Creator Follow-ups to Instagram Creator Access
- What: Applied `instagramCreatorAccess` to the Creator Follow-ups page route and its static fallback, so only users granted that access can enter and use the portal. Existing Admin and creator workflow permissions remain enforced inside the page.
- Files: `backend/server.js`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: Node syntax check and `git diff --check` pass.
- Commit(s): pending in working tree

## 2026-10-29 - Move creator navigation outside the hero card
- What: Moved Add Creator, Creator List, Ongoing Deal, Accepted Deals, and Declined below the Instagram partnerships card while keeping them in one horizontal row.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: `git diff --check` passes.
- Commit(s): pending in working tree

## 2026-10-29 - Reduce workflow arrow and status-circle sizes
- What: Reduced the workflow navigation arrows and Creator List cross circles by 10% while preserving their positions and interactions.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: `git diff --check` passes.
- Commit(s): pending in working tree

## 2026-10-29 - Replace Payments with Accepted Deals
- What: Replaced the disabled Payments button with an Admin-only Accepted Deals panel. It reuses the Ongoing Deals table structure, filters Founder-accepted deals, and displays Accepted status while preserving the same rate, stage, history, and creator details.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: `git diff --check` passes.
- Commit(s): pending in working tree

## 2026-10-29 - Add Admin accept and reject actions to Ongoing Deals
- What: Added Admin-only Accept and Reject actions in Ongoing Deals. Accept approves the displayed rate and unlocks Execution; Reject clears the pending approval and returns the creator to Negotiation. Above-limit requests sent to Anshul Sir follow the same review actions.
- Files: `frontend/influencer-followup.html`, `backend/services/influencerCore.js`, `backend/server.js`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Node syntax checks and `git diff --check` pass.
- Commit(s): pending in working tree

## 2026-10-29 - Restrict and clarify Ongoing Deals
- What: Limited Ongoing Deals access to Admin users, moved Accepted Rate before Accepted Stage, and colored the shown rate green at or below the 30% limit or red above it.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: `git diff --check` passes.
- Commit(s): pending in working tree

## 2026-10-29 - Add Send to Anshul Sir to quotation round actions
- What: Added Send to Anshul Sir beside Accepted and Re-Negotiate in the Negotiation quotation-round Action column. It activates for quotations above the Highest Closing Rate and sends the request to Ongoing Deals for review.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: `git diff --check` passes.
- Commit(s): pending in working tree

## 2026-10-29 - Show Execution Remaining as Payment Unpaid Balance
- What: Payment now fills Unpaid Balance directly from the saved Execution `execution_remaining` value and keeps it read-only. The duplicate calculated Unpaid Balance field was removed.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: `git diff --check` passes.
- Commit(s): pending in working tree

## 2026-10-29 - Record the Execution save date for paid advances
- What: When Execution has a saved Advance value, Payment now fills Date of Advance from the persisted Execution save timestamp and keeps that date read-only. This uses the existing `execution_advance` and `execution_saved_at` fields.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: `git diff --check` passes.
- Commit(s): pending in working tree

## 2026-10-29 - Reuse Execution advance in Payment
- What: Payment now displays Amount Paid (Advance) from the creator's saved Execution `execution_advance` value and keeps the field read-only, so both stages use the same existing Supabase column.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: `git diff --check` passes.
- Commit(s): pending in working tree

## 2026-10-29 - Extend the workflow through Payment and surface Anshul requests
- What: Made Payment Terms an editable text field, added Payment to the dialog arrow sequence after saved Execution, and added requests sent to Anshul Sir to Ongoing Deals for Founder review.
- Files: `frontend/influencer-followup.html`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: `git diff --check` passes.
- Commit(s): pending in working tree

## 2026-10-29 - Align company-cost fields in a symmetric grid
- What: Made Total Cost to Company use the same label and input structure as Product Cost, Creator Cost, and Delivery Cost, creating a balanced two-by-two layout.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: `git diff --check` passes.
- Commit(s): pending in working tree

## 2026-10-29 - Label company cost and restrict creator advance
- What: Renamed the Execution total to Total Cost to Company. Advance and Remaining now clearly apply to the accepted creator quotation, with Remaining calculated as Creator Cost minus Advance and Advance required to be lower than Creator Cost.
- Files: `frontend/influencer-followup.html`, `backend/services/influencerCore.js`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: `git diff --check` passes.
- Commit(s): pending in working tree

## 2026-10-29 - Base creator payment amounts on accepted quotation
- What: Kept Company Total Cost as product + accepted creator quote + delivery, while Execution Advance and Remaining now use only the accepted quotation. Added the accepted quotation and an automatically calculated unpaid balance to the frontend-only Payment form.
- Files: `frontend/influencer-followup.html`, `backend/services/influencerCore.js`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: `git diff --check` pending.
- Commit(s): pending in working tree

## 2026-10-29 - Add frontend Payment stage after Execution
- What: Added a Payment dialog with contract and invoice uploads, contract and payment dates, advance and unpaid amounts, and an Advance + Unpaid terms display. The Creator List Payment stage opens after Execution and saves entered values in page memory only; no backend connection was added.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: `git diff --check` passes.
- Commit(s): pending in working tree

## 2026-10-29 - Make workflow close control a contained square
- What: Kept the × readable while reducing only the close-button box to a small square and reserving right-side header space to prevent clipping.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Focused workflow frontend test passes; `git diff --check` passes.
- Commit(s): pending in working tree

## 2026-10-29 - Reduce workflow dialog close-button footprint
- What: Reduced the top-right close-button area to 24px and matched the workflow header column so the × remains fully visible without crowding the dialog edge.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Focused workflow frontend test passes; `git diff --check` passes.
- Commit(s): pending in working tree

## 2026-10-29 - Prevent horizontal overflow in workflow forms
- What: Contained the Approach, Negotiation, and Execution dialogs within the viewport and removed horizontal scrolling from their quote and negotiation tables. Long controls can wrap within their cells instead.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Creator workflow panel test passes; `git diff --check` passes. An unrelated existing negotiation test still reports its stage-navigation assertion failure.
- Commit(s): pending in working tree

## 2026-10-29 - Further slim workflow arrows
- What: Reduced the workflow arrow visual thickness by another 25% while preserving the arrow button size, position, and behavior.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Focused workflow frontend test passes; `git diff --check` passes.
- Commit(s): pending in working tree

## 2026-10-29 - Slim workflow arrows
- What: Reduced the workflow arrow visual thickness by 25% while preserving the arrow button size, position, and behavior.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Focused workflow frontend test passes; `git diff --check` passes.
- Commit(s): pending in working tree

## 2026-10-29 - Make Creator List and Ongoing Deal mutually exclusive
- What: Opening Creator List now closes Ongoing Deal, while opening Ongoing Deal continues to close Creator List, so only one panel can be open at a time.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: Focused Creator List frontend test passes; `git diff --check` passes.
- Commit(s): pending in working tree

## 2026-10-29 - Match workflow arrows to reference shape
- What: Replaced the small boxed workflow controls with large solid black SVG left/right arrows matching the supplied reference image. They remain at the top and retain the same disabled opacity and stage-gated behavior.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Focused workflow navigation tests and `git diff --check` pass.
- Commit(s): pending in working tree

## 2026-10-29 - Match Creator List table header sizing
- What: Updated Creator List table headers to use the Founder Dashboard table-header typography: 11px, 800 weight, and matching letter spacing.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Focused Creator List frontend test and `git diff --check` pass.
- Commit(s): pending in working tree

## 2026-10-29 - Match shared portal typography
- What: Updated Creator Follow-ups to use the same `Segoe UI`, `Inter`, Arial fallback stack and 13px base sizing used by the Report and Founder Dashboard visual system.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Focused creator frontend tests and `git diff --check` pass.
- Commit(s): pending in working tree

## 2026-10-29 - Align workflow dialog top offsets
- What: Set Approach, Negotiation, and Execution dialogs to open from the same 2 cm top offset with a shared viewport-aware maximum height, keeping the form start aligned across stage switches.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Focused workflow frontend tests and `git diff --check` pass.
- Commit(s): pending in working tree

## 2026-10-29 - Fix stable workflow arrow positions
- What: Kept workflow arrows in a fixed top header grid beside each stage dialog so their screen positions stay consistent when switching between Approach, Negotiation, and Execution while leaving the form content unobstructed.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Focused workflow navigation tests and `git diff --check` pass.
- Commit(s): pending in working tree

## 2026-10-29 - Restore Supabase connectivity for login
- What: Diagnosed the local login 500 as the Node process being unable to reach Supabase (`fetch failed`, `EACCES`) while loading `employee_users`. Restarted the Express service with network access enabled.
- Files: `docs/WORKLOG.md`
- Verification: `/health` returns 200 and a deliberately invalid login now returns 401 instead of 500. No live data was changed.
- Commit(s): pending in working tree

## 2026-10-29 - Add workflow arrow navigation
- What: Added left/right arrows beside the Approach, Negotiation, and Execution dialogs. Right navigation advances only after the current stage is complete; left navigation returns to the previous available stage. Arrows remain visible but are faded and disabled when navigation is unavailable.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: Focused workflow navigation tests and `git diff --check` pass. No live data changed.
- Commit(s): pending in working tree

## 2026-10-29 - Derive Execution Creator Cost from accepted quotation
- What: Made the Founder-approved `accepted_quotation_price` the only source of Execution Creator Cost. The frontend no longer reads or submits `execution_creator_cost`; the backend derives it for total/remaining calculations and no longer writes that duplicate column. The SQL artifact no longer adds or constrains the unused duplicate column, while any already-applied column remains untouched.
- Files: `frontend/influencer-followup.html`, `backend/server.js`, `backend/services/influencerCore.js`, `backend/sql/add_creator_execution_columns.sql.tmp`, `backend/test/influencerCore.test.js`, `backend/test/influencerFrontend.test.js`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Focused Execution normalization/save/read-only frontend tests and `git diff --check` pass. No live database mutation was performed.
- Commit(s): pending in working tree

## 2026-10-29 - Arrange Creator Follow-ups actions horizontally
- What: Changed Add Creator, Creator List, Ongoing Deal, Payments, and Declined from a vertical stack into equal-width buttons spanning the Creator Follow-ups card. Small screens use a balanced two-column layout, and Creator List active-state behavior is preserved.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Focused creator-directory frontend test and `git diff --check` pass.
- Commit(s): pending in working tree

## 2026-10-29 - Polish Negotiation decision actions
- What: Restyled the Negotiation decision controls with a green in-range action, amber above-limit action, stronger spacing, rounded surfaces, hover feedback, disabled states, and mobile stacking. Workflow behavior and labels remain unchanged.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Focused Negotiation frontend tests and `git diff --check` pass.
- Commit(s): pending in working tree

## 2026-10-29 - Refine quotation-round statuses
- What: Renegotiated quotation rounds now display “Re-Negotiated.” Accepted rounds show a green Accepted button directly, without a duplicate status badge below it.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: Focused Negotiation frontend tests and `git diff --check` pass.
- Commit(s): pending in working tree

## 2026-10-29 - Align Negotiation rate fields
- What: Placed First Quote, Highest Closing Rate, and Negotiated Rate in one three-column row in the Negotiation form. The row remains responsive and stacks on small screens.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: Focused Negotiation frontend tests and `git diff --check` pass.
- Commit(s): pending in working tree

## 2026-10-29 - Reopen completed Approach and Negotiation read-only
- What: Completed Approach records now reopen with their saved fields, quote rows, totals, and save timestamp visible but all inputs, add-row controls, and save actions disabled. Founder-confirmed Negotiation records now reopen with the negotiated rate and full quotation-round history visible but locked, including quotation actions; cancel/close navigation remains available. New or still-pending stages remain editable.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: Creator frontend workflow tests pass for the completed-stage read-only behavior; the full focused frontend file has one unrelated pre-existing date assertion failure in the Add Creator save test. No live data or Supabase schema was changed.
- Commit(s): pending in working tree

## 2026-10-29 - Build frontend Payments execution form
- What: Replaced the lightweight Payments view with a frontend-only form for negotiation close date, signed contract upload (`.jpg`, `.jpeg`, `.png`, `.pdf`, `.docx`), multi-select Products to Dispatch with temporary local product adding, Tracking Link, DD/MM/YY execution/product-reached dates, Execution Link, Advance/Remaining terms, and Product/Creator/Delivery/Total Cost calculation. The hero Payments button opens the form; drafts are held in page memory only until Supabase is connected.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: Payments form opening, product selection, automatic Total Cost and Remaining calculations pass; focused frontend test and `git diff --check` pass. No backend or Supabase change was made.
- Commit(s): pending in working tree

## 2026-10-29 - Format Ongoing Deal negotiation history
- What: Reworked the Accepted Rate `i` hover card into a compact stacked history matching the provided reference: Initial Negotiated Rate, each quotation on its own aligned row, formatted amounts, and explicit `Re-Negotiated`/`Accepted` statuses. No backend or Supabase change was required.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: Focused Ongoing Deal negotiation-history test passes and `git diff --check` passes.
- Commit(s): pending in working tree

## 2026-10-29 - Add Ongoing Deal negotiation history tooltip
- What: Added a small `i` button beside Accepted Rate in Ongoing Deals. Hovering or focusing it shows the Initial Negotiated Rate followed by each quotation round and its Pending, Re-Negotiate, or Accepted status. No backend or Supabase change was required.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: Focused Negotiation/Ongoing Deal test passes, including the displayed history text; `git diff --check` passes.
- Commit(s): pending in working tree

## 2026-10-29 - Move Founder approvals to Ongoing Deal
- What: Made the hero `Ongoing Deal` button open the Founder approval queue. It lists every creator awaiting confirmation with Instagram/team/handler, First Quote, 30% limit, accepted stage and rate, request time, and status; admins receive `Accept Deal`, while other users see the waiting state. The confirmation action was removed from Founders Dashboard Status(Creators), making Ongoing Deal the single approval location. In-range `OK to Proceed` rates now also wait for Founder acceptance (stored as accepted stage 1), exactly like accepted Second/Fourth/later quotation rounds. Execution stays locked until the protected founder-confirmation route succeeds; Payment stays locked. No schema change or live creator write was made.
- Files: `backend/services/influencerCore.js`, `backend/test/influencerCore.test.js`, `backend/test/influencerFrontend.test.js`, `frontend/influencer-followup.html`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Focused backend/frontend tests pass for in-range and later-round approval requests, Ongoing Deal detail rendering, admin acceptance, and post-confirmation Execution access; syntax checks pass.
- Commit(s): pending in working tree

## 2026-10-28 - Require Founder confirmation before Execution
- What: Changed quotation-round Accept into a pending Founder approval instead of completing Negotiation or unlocking Payment. The accepted round and amount are persisted as `awaiting_founder_confirmation`; Founders Dashboard Status(Creators) shows the amount and an admin-only `Confirm Execution` action. A protected founder-confirmation route revalidates the accepted amount against 30% of the saved First Quote, records `founder_confirmed`, completes Negotiation, and unlocks Execution. Payment remains locked. No new table or column is required, and no live SQL or creator write was performed during verification.
- Files: `backend/server.js`, `backend/services/influencerCore.js`, `backend/test/influencerCore.test.js`, `backend/test/influencerFrontend.test.js`, `frontend/influencer-followup.html`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Focused backend and frontend tests pass for pending approval, admin confirmation, ceiling enforcement, pre-confirmation lock, post-confirmation Execution access, and saved-state reload; server syntax and `git diff --check` pass.
- Commit(s): pending in working tree

## 2026-10-28 - Connect creator workflow Negotiation persistence
- What: Added protected `PATCH /api/influencers/:id/negotiation`, server-side validation against 30% of the saved Approach quotation, JSONB round validation, and persistence for Negotiated Rate, decisions, next actions, accepted quotation, completion state, timestamp, and Payment availability. The frontend now saves OK to Proceed, Send Request to Anshul Sir, Re-Negotiate, and Accepted actions and hydrates the Negotiation history and Payment access from Supabase-backed creator rows after reload. No SQL was executed and no creator record was written during verification; the user reports manually adding the prepared columns.
- Files: `backend/server.js`, `backend/services/influencerCore.js`, `backend/test/influencerCore.test.js`, `backend/test/influencerFrontend.test.js`, `frontend/influencer-followup.html`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Core Negotiation validation/persistence test, full inline quotation flow test, and saved-column reload test pass; `node --check` passes for the service and server; the restarted local service listens on port 5000 and the new route returns the expected authenticated 401 without a session; `git diff --check` passes.
- Commit(s): pending in working tree

## 2026-10-28 - Prepare creator workflow Negotiation columns
- What: Added a manually applied `.tmp` migration that extends the existing `public.influencers` table with Negotiated Rate, decision/next-action, JSONB quotation rounds, accepted quotation, completion timestamp/state, and Payment availability fields. The migration creates no new table and includes guarded constraints plus a postflight column query. No SQL was executed against Supabase.
- Files: `backend/sql/add_creator_workflow_negotiation_columns.sql.tmp`, `docs/WORKLOG.md`
- Verification: Migration reviewed against the current frontend state shape and existing creator schema conventions; `git diff --check` passes. Live rollout remains manual.
- Commit(s): pending in working tree

## 2026-10-28 - Remove quotation-round rejection action
- What: Removed the Rejected button and its warning path from Negotiation quotation rounds. Each round now offers only Accepted or Re-Negotiate, with Re-Negotiate adding the next quotation row inside the same long Negotiation form. No backend, Supabase, or live-system change was made.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: Focused Negotiation interaction test passes through the Second-to-Third quotation and acceptance flow; `git diff --check` passes.
- Commit(s): pending in working tree

## 2026-10-28 - Repair Creator List clicks and inline negotiation history
- What: Removed stale quotation-dialog listener registration that stopped the page script before its main click handlers were attached. Moved the quotation-round history out of Add Creator and into the existing Negotiation form, after its rate fields and complete decision/escalation controls. Renegotiate now extends the same scrolling dialog downward without closing or opening a second dialog. Existing quotation history is restored in the same long form when Negotiation is reopened. No backend, Supabase, or live-system change was made.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: The served page returns HTTP 200; focused interaction tests pass for Creator List open/close and the full inline Second/Third quotation flow through acceptance and Payments; `git diff --check` passes.
- Commit(s): pending in working tree

## 2026-10-28 - Add repeatable negotiation quotations
- What: Added the `PICS/04.png` quotation-round flow. Renegotiate opens a Second Quotation table; Re-Negotiate adds Third, Fourth, and later quotation rows; Rejected shows the higher-rate prompt and can continue to the next quotation. Accepted is enabled only when the quotation is less than or equal to 30% of the First Quote. Accepted quotations make the creator's Payments stage available and open a lightweight Payments view. The quotation-round state remains frontend-only; no Supabase schema or live database change was made.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: Focused Negotiation test passes, including Second-to-Third quotation, ceiling enforcement, Rejected/Renegotiate, Accepted, and Payments view paths.
- Commit(s): pending in working tree

## 2026-10-28 - Add higher-rate negotiation actions
- What: Made the higher-than-closing-rate action open two follow-up choices: `Send Request to Anshul Sir` and `Renegotiate`. Renegotiate returns focus to the rate field; sending the request records the escalation in the active frontend workflow state. No Supabase schema or live database change was made.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: Negotiation frontend test passes, including escalation and renegotiation paths.
- Commit(s): pending in working tree

## 2026-10-28 - Add Negotiation rate decision form
- What: Added the Negotiation workflow dialog. It reads the saved Approach First Quote, calculates Highest Closing Rate as 30% of that quote, and enables `OK to Proceed` only when Negotiated Rate is lower or `Negotiated rate higher than closing Rate` only when it is higher. Equal rates leave both actions disabled. The decision is currently held in the active page session; no Supabase schema or live database change was made.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: Full frontend suite passes 16/17 including the new Negotiation test. The remaining failure is the existing unrelated jsdom `contacted_at` date-input assertion; `node --check server.js` and `git diff --check` pass.
- Commit(s): pending in working tree

## 2026-10-28 - Restore local login connectivity
- What: Diagnosed the local "Login failed due to a server error" response. The route and environment variables were present, but the restricted local Node process could not connect to Supabase and logged `fetch failed` with `EACCES` while loading `employee_users`. Restarted the existing backend on port 5000 with network access enabled.
- Files: `docs/WORKLOG.md`
- Verification: A read-only diagnostic login now reaches Supabase and returns the expected `401 Invalid email or password`; the corrected backend is listening on `http://localhost:5000`.
- Commit(s): pending in working tree

## 2026-10-28 - Remove Approach quoted price
- What: Removed Quoted Price from the Approach form and persistence payload. The First Quote calculation and read-only Quotation remain the only quote total shown for Approach. The pending `.tmp` migration no longer adds the unused Approach quoted-price column; any already-created legacy column is left untouched.
- Files: `frontend/influencer-followup.html`, `backend/services/influencerCore.js`, `backend/test/influencerCore.test.js`, `backend/test/influencerFrontend.test.js`, `backend/sql/add_approach_fields.sql.tmp`, `docs/WORKLOG.md`
- Verification: Focused frontend and backend tests pending final check.
- Commit(s): pending in working tree

## 2026-10-28 - Connect Approach persistence
- What: Added the authenticated `PATCH /api/influencers/:id/approach` flow. The backend validates Approach fields, normalizes Whatsapp/Call/Email, calculates Video Total, AD Rights Total, and Quotation, then updates the existing creator row in Supabase. The frontend now waits for the API response before marking Approach complete and reloads saved values from Supabase-backed creator data.
- Files: `backend/services/influencerCore.js`, `backend/server.js`, `backend/test/influencerCore.test.js`, `backend/test/influencerFrontend.test.js`, `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Backend core tests pass 10/10; focused frontend Approach persistence test passes; `node --check server.js` passes; `git diff --check` passes. The full frontend suite remains 15/16 because of the existing unrelated jsdom `contacted_at` date-input assertion.
- Commit(s): pending in working tree

## 2026-10-28 - Prepare Approach schema migration
- What: Saved a manually-applied `.tmp` migration for Approach form fields, First Quote JSON data, quote totals, and Quotation on the existing `public.influencers` table. No SQL was executed against Supabase.
- Files: `backend/sql/add_approach_fields.sql.tmp`, `docs/WORKLOG.md`
- Verification: Migration file reviewed; live Supabase was not modified.
- Commit(s): pending in working tree

## 2026-10-28 - Add Approach form UI
- What: Connected the Approach status control in Creator List to a form for Concept of Idea, Concept Link, Script Link, Quoted Price, optional Remarks, required Approach date, required Approached Via selection (Whatsapp, Call, or Email), and a repeatable First Quote table. Video 1 cost is required; more video rows and Ad Rights records can be added optionally. The two overall fields, Video Total and AD Rights Total, appear inside the same quote table footer under their related columns, with a read-only numeric Quotation field below them equal to their sum.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: Focused creator directory/Approach interaction test passes; `git diff --check` passes. The full frontend suite remains 15/16 because of the existing unrelated jsdom `contacted_at` date-input assertion.
- Commit(s): pending in working tree

## 2026-10-28 - Add creator workflow status controls
- What: Added red circled cross controls under Approach, Negotiation, Execution, and Payment for every creator. The stage order is represented in the UI: Approach is available first, and later stages remain disabled until all prior stages are complete; no workflow data is persisted yet.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: Creator List interaction test passes; `git diff --check` passes.
- Commit(s): pending in working tree

## 2026-10-28 - Add delete action to creator editor
- What: Added a permission-aware Delete Creator button to the bottom of the Edit Creator dialog. It reuses the existing confirmation and delete API flow, removes the row from the visible Creator List, and closes/resets the dialog after successful deletion.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Focused Add Creator dialog test passes; `git diff --check` passes.
- Commit(s): pending in working tree

## 2026-10-28 - Add clean Creator List panel
- What: Wired the visible Creator List button to a clean summary panel showing Name (linked to the Instagram profile), Instagram Username, Handled By, Saved At, empty Approach/Negotiation/Execution/Payment workflow columns, and a permission-aware Edit action. The existing hidden creator workspace remains mounted, with current team pagination and edit dialog logic reused for the new panel.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: Focused creator frontend tests pass 15/16; the remaining failure is the existing unrelated `contacted_at` date-input assertion. `git diff --check` pending final check.
- Commit(s): pending in working tree

## 2026-10-28 - Prepare manager contact persistence
- What: Verified the live Supabase project has `creator_team` and both team RPCs, so Social/Marketing values are ready to persist as uppercase values. Added manager contact/email normalization, base-schema columns, and a separate manually-applied migration that updates the create RPC; no live SQL was executed.
- Files: `backend/services/influencerCore.js`, `backend/sql/create_influencer_tables.sql`, `backend/sql/add_creator_manager_contacts.sql.tmp`, `backend/test/influencerCore.test.js`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Read-only live schema/RPC check confirmed `creator_team` and team RPC support; manager columns/RPC mappings are absent. Focused frontend tests pass 15/16 with the existing unrelated `contacted_at` assertion; backend service tests not run. `git diff --check` pending final check.
- Commit(s): pending in working tree

## 2026-10-28 - Simplify creator profile form
- What: Reordered Creator Handled By before Creator Name, added required Contact No and Email plus optional Manager Contact No and Manager Email, and hid Highest Reel Views, Audience Location, and the complete First conversation / follow-up section while retaining their existing DOM and handlers for compatibility.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: Focused creator frontend tests pass 15/16; the remaining failure is the existing unrelated `contacted_at` date-input assertion. `git diff --check` passes.
- Commit(s): pending in working tree

## 2026-10-28 - Add required creator profile fields
- What: Updated the Add Creator dialog with required Creator Handled By selection, Instagram profile URL and username, Social/Marketing team buttons, category and language dropdowns, custom-language entry, and required Previously Worked selection. Existing save/API logic remains in place; no Supabase or SQL changes were made.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: Focused creator frontend tests pass 15/16; the remaining failure is the existing unrelated `contacted_at` date-input assertion. `git diff --check` passes.
- Commit(s): pending in working tree

## 2026-10-28 - Build compact creator partnership hero navigation
- What: Wrapped the existing creator workspace beneath the hero card in a visually hidden legacy container, then expanded the hero to the available page width and added a compact right-side vertical navigation stack for Creator List, Add Creator, Ongoing Deal, Payments, and Declined. Creator List keeps the existing directory toggle, and Add Creator opens the existing protected creator form; all other markup, IDs, forms, event handlers, and data/API logic remain mounted for reuse.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: `git diff --check`; focused creator frontend tests pass 15/16, with the existing unrelated `contacted_at` assertion still failing. Static checks confirm the full-width rule, compact hero rule, vertical action layout, and all four labels.
- Commit(s): pending in working tree

## 2026-10-27 - Simplify the Add Creator form
- What: Removed the separate Instagram username input from the Add Creator form; the username is derived from the required Instagram profile link so existing API/database behavior remains compatible. Renamed the assignment field to `Creator Handled By` and clarified its helper text.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: `git diff --check` passed; focused frontend tests pass 15/16, with the existing unrelated `contacted_at` assertion still failing.
- Commit(s): pending in working tree

## 2026-10-27 - Fit creator tables to the available desktop width
- What: Removed the desktop table minimum widths that caused Founder and Team tables to occupy a narrow oversized canvas and require horizontal scrolling. Added balanced per-view percentage columns and compact action/editor sizing; small screens keep a controlled scroll fallback.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: `git diff --check`, Node syntax check, and the new table behavior remain covered; 15/16 focused frontend tests pass, with the existing unrelated `contacted_at` assertion still failing.
- Commit(s): pending in working tree

## 2026-10-27 - Refresh creator portal UI with shadcn-inspired styling
- What: Restyled only `influencer-followup.html` with a neutral shadcn-inspired visual system: aligned card surfaces, segmented workspace tabs, quieter borders/shadows, consistent control sizes, cleaner table tabs/headers, compact creator toolbars, and responsive dialog/table treatment. No workflow or API behavior changed.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: `git diff --check`, Node syntax check, and 15/16 focused frontend tests pass; the single failure is the existing unrelated `contacted_at` assertion.
- Rollout: Refresh the Creator Follow-ups page after deploying the existing Express service. No Supabase SQL changes are required.
- Commit(s): pending in working tree

## 2026-10-27 - Add Team to all Founder creator tables
- What: Added the saved creator team (`SOCIAL` or `MARKETING`) as a `Team` column in the Founder Dashboard's Accepted, Negotiate (Pending), and Status(Creators) tables. Adjusted Founder-only table widths to accommodate the additional column without changing Team Dashboard tables.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: Added header coverage for all three Founder tables; the new table checks pass. `git diff --check` and Node syntax checks pass. The focused suite still has one unrelated existing `contacted_at` assertion failure.
- Commit(s): pending in working tree

## 2026-10-27 - Restrict Instagram Founders Dashboard to Admins
- What: Restricted the Instagram follow-up Founders Dashboard UI and its creator metrics/quotation APIs to `ADMIN` users. Non-admins remain able to use the Team Dashboard but cannot open the founder tab or call its protected endpoints.
- Files: `frontend/influencer-followup.html`, `backend/server.js`, `backend/test/influencerFrontend.test.js`, `backend/test/influencerApi.test.js`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Added frontend and API access-control tests; both new access-control checks pass. `git diff --check` and Node syntax checks pass. The focused suite still has one unrelated existing `contacted_at` assertion failure.
- Commit(s): pending in working tree

## 2026-10-27 - Keep creator detail open until an outside click
- What: Clicking the same creator’s `i` button no longer collapses its follow-up and price-history details. Clicking elsewhere in the table or outside the table closes the open detail; selecting another creator switches the single open detail to that creator.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: Updated Founder detail interaction test passes; `git diff --check` and Node syntax checks pass. The focused suite still has one unrelated existing `contacted_at` assertion failure.
- Commit(s): pending in working tree

## 2026-10-27 - Keep creator price history in one column
- What: Changed the compact creator price-history section to a single vertical column so entries remain easier to scan in sequence.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: `git diff --check` passed.
- Commit(s): pending in working tree

## 2026-10-27 - Compact expanded creator details
- What: Reduced vertical spacing in the creator status table without removing information. Follow-up fields now fit into a compact five-column row, price-history entries use two desktop columns, and mobile screens retain the stacked layout for readability.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: `git diff --check` and Node syntax checks pass; existing focused frontend behavior remains covered by the creator dashboard tests.
- Commit(s): pending in working tree

## 2026-10-27 - Move Team Dashboard creator toggle to hero card
- What: Removed the duplicate Social/Marketing section-header creator buttons and placed one shared `Creators` toggle in the top-left of the Instagram partnerships hero card. It remains available in both Team Dashboard tabs, controls the same directory, and hides when the Founder Dashboard workspace is active.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: Creator-button placement and Team Dashboard switching tests pass; `git diff --check` and Node syntax checks pass. The focused suite still has one unrelated existing `contacted_at` assertion failure.
- Commit(s): pending in working tree

## 2026-10-27 - Share the partnership table across Social and Marketing
- What: Replaced the separate Social negotiation table and Marketing accepted-only table with one shared Team Dashboard table. Both team tabs now expose Accepted, Negotiate (Pending), and Status(Creators), while the active team filter controls which creator rows appear.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: New shared-table test and the focused frontend suite pass for the changed behavior; the suite still has one unrelated existing `contacted_at` assertion failure. `git diff --check` and Node syntax checks pass.
- Rollout: Deploy/restart the existing Express service after review. No Supabase SQL changes are required.
- Commit(s): pending in working tree

## 2026-10-27 - Simplify creator follow-up expansion
- What: Reworked the Founder creator detail expansion into a calmer follow-up-only panel. It now shows all follow-up records and price history while hiding unrelated creator fields such as City and Decision updated.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: Focused Founder creator frontend test and `git diff --check` passed.
- Commit(s): pending in working tree

## 2026-10-27 - Resize creator history icon
- What: Reduced the price-history `i` control to approximately 35% of its prior size and enforced equal dimensions with a fixed square aspect ratio so the black icon remains circular.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Backend syntax check and `git diff --check` passed.
- Commit(s): pending in working tree

## 2026-10-27 - Match creator history icon reference
- What: Restyled the Founder Dashboard price-history control to match `PICS/66.png`: a black circular button with a white italic serif `i`.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Focused Founder creator frontend test and `git diff --check` passed.
- Commit(s): pending in working tree

## 2026-10-27 - Compact Founder creator status view
- What: Renamed the Founder Dashboard creator-list tab to `Status(Creators)`, reduced the three partnership metric cards to a more compact footprint, and added an accessible `i` control beside each creator name that expands the available Creator/Founder/final price history inline.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: Backend syntax check and focused frontend suite passed for the new behavior; 13 tests passed and one unrelated existing `contacted_at` assertion failed.
- Rollout: Deploy/restart the existing Express service and refresh the Founder Dashboard. No Supabase SQL changes are required.
- Commit(s): pending in working tree

## 2026-10-27 - Scope creators to Social and Marketing team tabs
- What: Added a persisted `creator_team` (`social` or `marketing`) to creator profiles. The shared Add Creator form assigns new profiles to the active Team Dashboard tab; Social and Marketing reload filtered creator lists, while the Founders Dashboard requests all creators. Existing profiles are prepared to default to Social.
- Files: `frontend/influencer-followup.html`, `backend/services/influencerCore.js`, `backend/sql/create_influencer_tables.sql`, `backend/sql/add_creator_team.sql.tmp`, `backend/test/influencerCore.test.js`, `PROJECT_BRAIN.md`, `CLAUDE.md`, `docs/WORKLOG.md`
- Verification: `node --check server.js`, `node --check services/influencerCore.js`, focused core/frontend tests: 20 passed and one unrelated existing `contacted_at` assertion failed. No live SQL or deployment actions.
- Rollout: Apply `backend/sql/add_creator_team.sql.tmp` manually in Supabase with explicit authorization. Existing creators will be classified as Social by the backfill.
- Commit(s): pending in working tree
## 2026-10-27 - Share creator management across Team Dashboard tabs
- What: Made the existing creator directory and Add Creator workflow available from both Social Team Dashboard and Marketing Team Dashboard. The same search, profile view, follow-up history, edit, delete, and persistence path is reused.
- Files: `frontend/influencer-followup.html`, `PROJECT_BRAIN.md`, `CLAUDE.md`, `docs/WORKLOG.md`
- Verification: `node --check server.js`, `node --check services/influencerCore.js`, focused core/frontend tests: 19 passed and one unrelated existing `contacted_at` assertion failed. No live database changes.
- Commit(s): pending in working tree
## 2026-10-27 - Split Team Dashboard into Social and Marketing tabs
- What: Added Social Team Dashboard and Marketing Team Dashboard tabs. Social retains creator profiles, follow-ups, founder offers, and Creators List; Marketing shows accepted creators with the later-fill campaign fields.
- Files: `frontend/influencer-followup.html`, `PROJECT_BRAIN.md`, `CLAUDE.md`, `docs/WORKLOG.md`
- Verification: `node --check server.js`, `node --check services/influencerCore.js`, focused core/frontend tests: 19 passed and one unrelated existing `contacted_at` assertion failed. No live database changes.
- Commit(s): pending in working tree

## 2026-10-27 - Add shared accepted creator details
- What: Founder and Team acceptance now share the persisted quotation status so creators appear in both Accepted tabs. Team Accepted provides later-fill inputs for Active Ad Link, Domain, Language, and Active Time; Founder Accepted displays those saved values.
- Files: `frontend/influencer-followup.html`, `backend/server.js`, `backend/services/influencerCore.js`, `backend/sql/create_influencer_tables.sql`, `backend/sql/add_creator_accepted_details.sql.tmp`, `backend/test/influencerCore.test.js`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: `node --check server.js`, `node --check services/influencerCore.js`, focused core/frontend tests: 19 passed and one unrelated existing `contacted_at` assertion failed. No live SQL or deployment actions.
- Rollout: Apply `backend/sql/add_creator_accepted_details.sql.tmp` manually in Supabase with explicit authorization before saving the later-fill fields.
- Commit(s): pending in working tree

## 2026-10-27 - Limit creator contact hover preview
- What: Scoped the contact information preview to the Contact button itself so it disappears as soon as the pointer leaves that button; the click-open contact dropdown remains separate.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Targeted CSS/source check and `git diff --check`; no live database changes.
- Commit(s): pending in working tree

## 2026-10-27 - Add creator contact actions
- What: Creators List Actions now contains Delete and Contact. Contact shows phone/email on hover and opens a small dropdown with clickable phone and email links; Instagram remains a hyperlink in its own column.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Focused creator frontend tests executed; 12 passed and the same unrelated existing `contacted_at` assertion failed. No live database changes.
- Commit(s): pending in working tree

## 2026-10-27 - Link Instagram usernames in creator lists
- What: Made the Instagram value in both dashboard Creators List tables the clickable profile link, removed duplicate Instagram action buttons, and gave all five list columns equal 20% widths.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Focused creator frontend tests executed; 12 passed and the same unrelated existing `contacted_at` assertion failed. `git diff --check` passed; no live database changes.
- Commit(s): pending in working tree

## 2026-10-27 - Simplify creator list columns
- What: Updated the Founders Dashboard and Team Dashboard Creators List tables to show only No., Creator, Instagram, Decision, and Actions. Team list rows now expose profile/edit/delete actions instead of a placeholder.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Focused `node --test test/influencerFrontend.test.js` passed 12 tests; one unrelated existing creator-save assertion failed because `contacted_at` was `null` instead of the test's expected timestamp. No live database changes.
- Commit(s): pending in working tree

## 2026-10-27 - Audit frontend backend dependencies
- What: Audited all frontend pages and shared scripts against Express route registrations. All pages are backend-dependent; found the repeat-customer history loader using the wrong path/identifier contract.
- Files: `frontend/abc-workspace.html`, `frontend/js/premium-ux.js`, `frontend/js/chat.js`, `backend/server.js`, `docs/WORKLOG.md`
- Verification: Targeted `rg` route/call inventory and source comparison; no live database or deployment actions.
- Commit(s): pending in working tree

## 2026-10-27 - Match Team accepted and pending negotiation views
- What: Team Dashboard Accepted and Negotiate (Pending) tabs now derive their rows and counts from the same creator quotation statuses used by Founders Dashboard. Pending rows retain team response controls only when a founder offer exists.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: Inline frontend JavaScript compilation, focused Team Dashboard UI test, browser verification of matching tabs/counts, and `git diff --check` passed.
- Rollout: No database changes were applied.
- Commit(s): pending in working tree

## 2026-10-27 - Add three data views to Team Dashboard founder offers
- What: Added Accepted, Negotiate (Pending), and Creators List tabs to the Team Dashboard founder-offer area. The views reuse Founders Dashboard table information; the pending negotiation view keeps team accept/decline/counter-offer controls and only allows Quoted Price editing.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Inline frontend JavaScript compilation, focused Team Dashboard UI test, browser verification of all three tabs, and `git diff --check` passed.
- Rollout: No database changes were applied.
- Commit(s): pending in working tree

## 2026-10-27 - Show Team negotiation table before backend rollout
- What: Kept the Team Dashboard negotiation table visible as a frontend preview even when Supabase negotiation-history storage is not yet enabled. The table now explains the rollout state and remains empty until live data is available.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Inline frontend JavaScript compilation, focused Team Dashboard UI test, and `git diff --check` passed.
- Rollout: No database changes were applied.
- Commit(s): pending in working tree

## 2026-10-27 - Match Team negotiation table to Founders Dashboard
- What: Updated the Team Dashboard founder-offer table to use the same No., Creator, Instagram, Topic, Next Follow-Up, Quoted Price, Price from Founder, and Accept/Reject columns as Founders Dashboard. Only Quoted Price is editable; the founder offer is displayed read-only.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Inline frontend JavaScript compilation, focused Team Dashboard UI test, backend creator/API tests, and `git diff --check` passed.
- Rollout: No database changes; the existing negotiation-history SQL remains unapplied and requires separate manual Supabase authorization.
- Commit(s): pending in working tree

## 2026-10-27 - Add team negotiation workflow and price history
- What: Added a Team Dashboard founder-offer table where Creator Access staff can accept the founder price, decline the creator, or submit a creator counter-offer back to Founders Dashboard. Founder and creator amounts append to JSONB price history; final accepted amount/time are stored separately and rendered in follow-up history.
- Files: `frontend/influencer-followup.html`, `backend/server.js`, `backend/services/influencerCore.js`, `backend/sql/add_creator_negotiation_history.sql.tmp`, `backend/sql/create_influencer_tables.sql`, `backend/test/influencerFrontend.test.js`, `backend/test/influencerCore.test.js`, `PROJECT_BRAIN.md`, `CLAUDE.md`, `docs/WORKLOG.md`
- Verification: Backend syntax checks, inline frontend JavaScript compilation, focused Team Dashboard UI test, creator core/API test suite, and `git diff --check` passed.
- Rollout: The new SQL remains unapplied; manual Supabase authorization is required.
- Commit(s): pending in working tree

## 2026-10-27 - Add a right-side Creators tab to Team Dashboard
- What: Collapsed the Team Dashboard creator directory behind a compact right-aligned Creators tab. It opens and closes the existing creator search, cards, and actions without changing their data flow; direct edit links open it automatically.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Focused Team Dashboard directory test and inline frontend JavaScript compilation passed.
- Commit(s): pending in working tree

## 2026-10-27 - Show quoted prices as whole rupees
- What: Removed decimal places from quoted-price display in the Team Dashboard history, creator preview, and Founders Dashboard tables. Stored numeric values are unchanged; display rounds to the nearest rupee.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: Focused frontend follow-up history test and inline frontend JavaScript compilation passed.
- Commit(s): pending in working tree

## 2026-10-27 - Compact creator follow-up history cards
- What: Reworked each Team Dashboard follow-up entry into a compact two-column summary, with tighter spacing and the delete action aligned beside the details. The layout becomes a single column on small screens.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: Focused frontend follow-up history test and inline frontend JavaScript compilation passed.
- Commit(s): pending in working tree

## 2026-10-27 - Compact Team Dashboard creator actions
- What: Tightened the creator-card action controls into a compact grouped toolbar, reduced button height and spacing, shortened the history and follow-up labels, and made the toolbar fit cleanly across small screens.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: Focused frontend follow-up history test and inline frontend JavaScript compilation passed.
- Commit(s): pending in working tree

## 2026-10-27 - Rename Creator Information to Team Dashboard
- What: Renamed the visible Creator Information workspace tab, accessible panel label, and related founder empty-state wording to Team Dashboard. Existing behavior remains unchanged.
- Files: `frontend/influencer-followup.html`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Inline frontend JavaScript compilation and `git diff --check` passed.
- Commit(s): pending in working tree

## 2026-10-27 - Rename the creator founder workspace
- What: Renamed the visible creator workspace tab and its accessible label from Partnership Dashboard to Founders Dashboard. The existing internal route and behavior are unchanged.
- Files: `frontend/influencer-followup.html`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Inline frontend JavaScript compilation and `git diff --check` passed.
- Commit(s): pending in working tree

## 2026-10-27 - Allow creator follow-up history to close
- What: Turned the Creator Information follow-up action into an accessible View/Hide toggle so an expanded creator history can be collapsed again.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: Focused frontend follow-up history test and inline frontend JavaScript compilation passed.
- Commit(s): pending in working tree

## 2026-10-27 - Search saved creators
- What: Added a debounced Creator Information search field that matches creator names and Instagram usernames without case sensitivity. A search loads remaining creator pages before filtering, displays a matching count, and gives a clear no-results state.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Inline frontend JavaScript compilation, the focused `node --test --test-name-pattern="Creator Information searches" test/influencerFrontend.test.js` check (passing), and `git diff --check` passed.
- Commit(s): pending in working tree

## 2026-10-27 - Synchronize negotiated next follow-up dates in history
- What: After a counter-offer saves in Negotiate, the open Creator Information history panel now reloads that creator's follow-ups. The same follow-up entry that supplied the quotation immediately shows its updated Next Follow-up date.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Inline frontend JavaScript compilation and `git diff --check` passed.
- Commit(s): pending in working tree

## 2026-10-27 - Delete individual creator follow-ups
- What: Added a confirmed Delete follow-up action to every saved follow-up in Creator Information. The protected endpoint checks Creator Access and deletes by both creator and follow-up ID, then refreshes the visible history and partnership cache.
- Files: `frontend/influencer-followup.html`, `backend/server.js`, `backend/services/influencerCore.js`, `backend/test/influencerApi.test.js`, `backend/test/influencerCore.test.js`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Backend and inline frontend JavaScript syntax checks, `node --test test/influencerCore.test.js test/influencerApi.test.js` (12 passing), and `git diff --check` passed.
- Commit(s): pending in working tree

## 2026-10-27 - Save the next follow-up with a founder counter-offer
- What: Made the Negotiate table's Next Follow-Up value editable. A founder must choose the next follow-up date when saving a Price from Founder counter-offer; the protected API updates both fields on the same follow-up record.
- Files: `frontend/influencer-followup.html`, `backend/services/influencerCore.js`, `backend/test/influencerCore.test.js`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: `node --check backend/services/influencerCore.js`, inline frontend JavaScript compilation, `node --test test/influencerCore.test.js` (5 passing), and `git diff --check` passed.
- Commit(s): pending in working tree

## 2026-10-26 - Define numeric founder price column
- What: Added `influencer_followups.founder_price` to the canonical fresh-install schema as a non-negative `numeric(12,2)` field. The existing additive migration already creates the same column for the current installation.
- Files: `backend/sql/create_influencer_tables.sql`, `backend/sql/add_founder_price_to_followups.sql.tmp`, `docs/WORKLOG.md`
- Verification: `git diff --check` passed. No live SQL or deployment changes were made.
- Commit(s): pending in working tree

## 2026-10-26 - Simplify Instagram creator actions
- What: Removed Details and Edit from the Partnership Dashboard Creators List actions. The table now shows only Instagram and Delete; Creator Information cards retain profile editing.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Inline JavaScript syntax check and `git diff --check` passed.
- Commit(s): pending in working tree

## 2026-10-26 - Add founder price to negotiations
- What: Added a founder-only Price from Founder editor to the Negotiate tab. The value is saved per follow-up through a protected API route and prepared as an additive `influencer_followups.founder_price` migration. The SQL remains unapplied because Supabase changes require separate explicit authorization.
- Files: `frontend/influencer-followup.html`, `backend/server.js`, `backend/services/influencerCore.js`, `backend/sql/add_founder_price_to_followups.sql.tmp`, `docs/WORKLOG.md`
- Verification: Backend and inline frontend JavaScript syntax checks plus `git diff --check` passed. No live SQL or deployment changes were made.
- Commit(s): pending in working tree

## 2026-10-26 - Highlight pending negotiation count
- What: Made the Negotiate (Pending) count badge red with white text, a stronger glow, and a subtle pulse when pending creators exist. Reduced-motion users receive the same red emphasis without animation.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Inline JavaScript syntax check and `git diff --check` passed.
- Commit(s): pending in working tree

## 2026-10-26 - Route creators with follow-ups to negotiation
- What: Creators with saved follow-up history now appear in the Negotiate (Pending) tab unless they already have an explicit Accepted or Declined decision. Saving a new follow-up switches directly to that tab; existing follow-ups are included after the dashboard loads their history.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Inline JavaScript syntax check and `git diff --check` passed. No backend, database, or deployment changes were made.
- Commit(s): pending in working tree

## 2026-10-26 - Remove engagement rate from creator contract
- What: Removed Engagement Rate from the Creator Information form, edit flow, saved profile payload, creator-card details, backend normalization, creator-table SQL, and isolated schema test. Prepared a separate drop-column migration for the existing Supabase installation.
- Files: `frontend/influencer-followup.html`, `backend/services/influencerCore.js`, `backend/sql/create_influencer_tables.sql`, `backend/test/influencerFrontend.test.js`, `backend/test/influencerTables.test.js`, `backend/sql/remove_engagement_rate_from_influencers.sql.tmp`, `docs/WORKLOG.md`
- Verification: Backend and inline frontend JavaScript syntax checks plus `git diff --check` passed. No database or deployment changes were made.
- Commit(s): pending in working tree

## 2026-10-26 - Remove creator storage notice
- What: Removed the creator storage informational notice from the Creator Information page; save and error handling remain unchanged.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Inline JavaScript syntax check and `git diff --check` passed.
- Commit(s): pending in working tree

## 2026-10-26 - Add creator card editing and compact layout
- What: Added an Edit button to Creator Information cards for users with Instagram Creator Access. Reduced card spacing and changed the visible creator details to a three-column compact grid so more cards fit on screen.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Inline JavaScript syntax check and `git diff --check` passed. No backend, database, or deployment changes were made.
- Commit(s): pending in working tree

## 2026-10-26 - Organize partnership tables
- What: Improved Partnership Dashboard table organization with serial numbers, per-tab column sizing, fixed action spacing, clearer row alignment, and responsive horizontal scrolling for narrow screens. Accepted, Negotiate, and Creators List now use matching structured layouts.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Inline JavaScript syntax check and `git diff --check` passed. No backend, database, or deployment changes were made.
- Commit(s): pending in working tree

## 2026-10-26 - Reorder creator workspace tabs
- What: Swapped the top-level tab positions so Partnership Dashboard is on the left and Creator Information is on the right, while Creator Information remains the default view.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Inline JavaScript syntax check and `git diff --check` passed.
- Commit(s): pending in working tree

## 2026-10-26 - Prevent creator tab layout shift
- What: Reserved vertical scrollbar space on the Creator Follow-ups page so switching between Creator Information and Partnership Dashboard no longer shifts the centered hero content horizontally.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Inline JavaScript syntax check and `git diff --check` passed.
- Commit(s): pending in working tree

## 2026-10-26 - Label creator cards plainly
- What: Changed the creator card serial label from “S. No.” to “Creator” while keeping the same newest-first numbering.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Inline JavaScript syntax check and `git diff --check` passed.
- Commit(s): pending in working tree

## 2026-10-26 - Number creators newest-first
- What: Added a serial number to each Creator Information card. Serial numbers follow the existing newest-first creator API ordering, so the last saved creator appears at the top as S. No. 1; loaded additional pages continue the numbering.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Inline JavaScript syntax check and `git diff --check` passed. No database or deployment changes were made.
- Commit(s): pending in working tree

## 2026-10-26 - Collapse secondary creator details
- What: Kept Phone, Email ID, Categories, Previously Worked, and Assigned Member visible on Creator Information cards. Moved city, language, performance metrics, and partnership totals into a collapsed accessible “More creator details” dropdown.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Inline JavaScript syntax check and `git diff --check` passed. Focused frontend suite ran with 9 passing tests and 1 pre-existing date-field expectation failure; no automated live-DB tests or live changes were run.
- Commit(s): pending in working tree

## 2026-10-26 - Add creator deletion from Creator Follow-ups
- What: Added a Delete action to Creator Information cards and Partnership Dashboard > Creators List for any signed-in user. The action confirms the destructive operation in the browser, calls a protected `DELETE /api/influencers/:id` route, and removes the creator from the current dashboard state after success. Prepared an atomic Supabase RPC migration that deletes the creator and all follow-up history together.
- Files: `frontend/influencer-followup.html`, `backend/server.js`, `backend/services/influencerCore.js`, `backend/sql/delete_influencer_with_followups.sql`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Backend and inline frontend JavaScript syntax checks passed, and `git diff --check` passed. No automated tests or live database changes were run.
- Commit(s): pending in working tree

## 2026-10-26 - Move creator partnership dashboard into Creator Follow-ups
- What: Consolidated creator work into two top-level tabs on Creator Follow-ups: Creator Information for profiles and follow-up history, and founder-only Partnership Dashboard for creator totals, Accepted, Negotiate (Pending), and Creators List. Removed the Instagram Creators navigation item and rendered section from Founder Dashboard while preserving the existing API permission split and schema-availability behavior.
- Files: `frontend/influencer-followup.html`, `frontend/founder-dashboard.html`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Affected inline JavaScript compiled successfully and `git diff --check` passed. No automated tests or live database changes were run.
- Commit(s): pending in working tree

## 2026-10-26 - Simplify creator profile cards
- What: Renamed the creator assignment label to Assigned Member, made each creator name open their Instagram profile in a new tab, placed the follower count directly below the name, and removed the redundant username and raw profile-URL rows from the card.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Inline JavaScript compilation and `git diff --check` passed. No automated tests or live database changes were run.
- Commit(s): pending in working tree

## 2026-10-26 - Restore localhost Supabase connectivity
- What: Diagnosed localhost login failures as outbound `EACCES` errors from a Node process started inside the restricted network sandbox. Restarted the service with normal network access; no authentication or creator code change was required.
- Files: `docs/WORKLOG.md`
- Verification: Local `/login.html` returned 200, and a read-only service-role lookup of the signing-in employee returned HTTP 200 with the account active and Instagram Creator Access enabled. No database changes were made.
- Commit(s): pending in working tree

## 2026-10-26 - Show creator assignee names
- What: Enriched creator API responses with the assigned employee's name and replaced the raw assigned-team-member UUID in creator details with that name. Creator profile editing also uses the resolved name when preserving a current assignment.
- Files: `backend/services/influencerCore.js`, `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Backend syntax check, inline JavaScript compilation, and `git diff --check` passed. Restarted the local service on port 5000 and confirmed `/login.html` returns 200. No automated tests or live database changes were run.
- Commit(s): pending in working tree

## 2026-10-26 - Use date-only creator follow-ups
- What: Renamed creator follow-up timing fields to Approach Date and Follow-up Date and changed both Add Creator and Add Follow-up controls to date-only inputs. Dates continue to use the existing Supabase timestamp columns and are saved at midnight IST.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Inline JavaScript compilation and `git diff --check` passed. No automated tests or live database changes were run.
- Commit(s): pending in working tree

## 2026-10-26 - Add creator profile editing from Founder Dashboard
- What: Added an Instagram Creator Access-gated Edit action to Founder Dashboard's Creators List. The action opens the existing creator page in Edit Creator mode, pre-fills the saved profile, and updates only profile fields through new authenticated read/update routes; partnership totals keep their dedicated update flow and follow-up history remains append-only.
- Files: `frontend/founder-dashboard.html`, `frontend/influencer-followup.html`, `backend/server.js`, `backend/services/influencerCore.js`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Backend syntax checks, inline JavaScript compilation, and `git diff --check` passed. Restarted the local service on port 5000; `/login.html` returned 200 and the new creator-profile route returned the expected 401 without a session. No automated tests or live database changes were run.
- Commit(s): pending in working tree

## 2026-10-26 - Prepare Instagram Creator dashboard totals
- What: Replaced the Instagram Creators hero metadata with cards for creator count, actual amount spent, and ads currently running. Added actual spend/ad-count fields for new creators once the schema is ready, an Update totals dialog for existing creators, a permission-gated metrics update API, and a founder-only aggregate API. A read-only availability check keeps the existing creator save form compatible with the current schema. Prepared additive Supabase SQL; the user chose to keep it local, so the new totals cannot load from the hosted project yet.
- Files: `frontend/founder-dashboard.html`, `frontend/influencer-followup.html`, `backend/server.js`, `backend/services/influencerCore.js`, `backend/sql/create_influencer_tables.sql`, `backend/sql/add_creator_metrics.sql.tmp` (local, git-ignored), `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: `git diff --check` passed for edited application files. Restarted the local Node service on port 5000; `GET /login.html` returned HTTP 200. No automated tests or live database queries were run.
- Commit(s): none

## 2026-10-24 - Repair local app's creator storage contract
- What: With explicit user authorization, applied a guarded transaction to the Supabase project configured by the local app. Both legacy creator tables were empty. The repair kept and expanded `influencers`, replaced the unused `influencer_discussions` table/functions with `influencer_followups` and the three RPCs expected by the app, and granted the backend service role the required access. The one-off repair SQL is in an ignored `.tmp` file under `backend/sql/` per the project's migration policy.
- Files: `backend/sql/repair_influencer_storage.sql.tmp` (local, git-ignored), `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Transaction committed. Service-role REST reads of both tables and both listing RPCs returned HTTP 200. The REST schema lists `create_influencer_with_followup`, `list_influencers_page`, and `list_influencer_followups_page`. No synthetic creator was inserted; the user can retry their existing form.
- Commit(s): none

## 2026-10-24 - Diagnose creator storage schema mismatch
- What: The configured Supabase project has `influencers` and `influencer_discussions` from an older append-only discussion design. The current app expects `influencers` and `influencer_followups`, plus `create_influencer_with_followup` and `list_influencer_followups_page`; those objects are absent. The existing `influencers` table also denies `service_role` SELECT. The generic creator-storage message is triggered by missing RPC/table codes and does not mean there are zero tables.
- Files: `docs/WORKLOG.md`, `PROJECT_BRAIN.md`
- Verification: Read-only REST/OpenAPI checks against the local app's configured project found `influencer_followups` as `PGRST205`, `list_influencer_followups_page` as `PGRST202`, and `influencers` SELECT as `42501`; the existing `list_influencers_page` RPC reported zero saved profiles. No schema, data, or deployment change was made.
- Commit(s): none

## 2026-10-24 - Diagnose missing Add Creator action on localhost
- What: Found that localhost port 5000 was an older Node process while the updated app was on port 5051. Restarted the updated app on port 5000. An initial read-only check of the Supabase project configured in the local `.env` returned Postgres `42703` for the missing `employee_users.instagram_creator_access` column. The user then ran the ALTER manually; a second read-only check confirmed the column exists, with zero employees enabled at that point. After the user explicitly authorized it, enabled only their employee record's Instagram Creator Access flag in hosted Supabase.
- Files: `docs/WORKLOG.md`, `PROJECT_BRAIN.md`
- Verification: Port 5000 serves the updated frontend and `login.html` returns HTTP 200. Port 5051 is no longer listening. Read-only REST query returned HTTP 200 after the user's SQL and initially `Content-Range: */0` for enabled accounts. The authorized one-row REST update returned `instagram_creator_access: true`, and a separate read-only query confirmed it persisted. The agent applied no SQL.
- Commit(s): none

## 2026-10-24 - Restrict Instagram creator saves by employee access
- What: Added an explicit Instagram Creator Access boolean to employee creation and editing, enforced it on both creator save APIs, and made the creator page read-only for staff without access. Creator-only staff now land on the creator page after login. The new `employee_users.instagram_creator_access` column must be added manually in Supabase before deployment; no live SQL was applied.
- Files: `backend/services/authCore.js`, `backend/server.js`, `backend/test/influencerApi.test.js`, `backend/test/influencerFrontend.test.js`, `backend/test/influencerWorkflow.test.js`, `frontend/users.html`, `frontend/influencer-followup.html`, `frontend/js/premium-ux.js`, shared script stamps in `frontend/*.html`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Focused creator API and UI checks passed (15 tests, 0 failures), including read-only staff and ADMIN write denial; `git diff --check` passed. No live database or deployment changes.
- Commit(s): none

## 2026-10-23 - Show creator follow-ups in Founder Dashboard
- What: Added an Instagram Creators section to Founder Dashboard. Founders can expand a saved creator to see the latest quote, pending/completed status, next follow-up date, derived reference number, and Instagram profile link; the view uses the existing authenticated APIs and adds no database objects.
- Files: `frontend/founder-dashboard.html`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: `git diff --check`; no automated tests run. Existing Supabase schema and live data were not changed.
- Commit(s): none

## 2026-10-22 - Wire creator saving and follow-up history
- What: Added authenticated creator/follow-up list and save APIs, server-side input validation, an atomic profile-with-first-follow-up SQL RPC and two paginated read RPCs (still exactly two tables). The creator page now saves, reloads saved cards, and adds/views later follow-ups; failed saves retain the form and show an error. Pending follow-ups have a red shade and completed follow-ups a green shade. Exact counts and prices remain strings across JSON boundaries, including the draft preview.
- Files: `backend/services/influencerCore.js`, `backend/server.js`, `backend/sql/create_influencer_tables.sql`, `backend/test/influencerCore.test.js`, `backend/test/influencerApi.test.js`, `backend/test/influencerTables.test.js`, `backend/test/influencerWorkflow.test.js`, `backend/test/influencerFrontend.test.js`, `frontend/influencer-followup.html`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Focused service, jsdom, HTTP and isolated PGlite tests exercise validation, authenticated saving, listing, multiple follow-ups, transaction rollback, exact large counts/prices, error handling and browser-role denial. Subsequent review added explicit same-site write-origin checks (including public HTTPS when NODE_ENV is unset), active-assignee validation, IST input conversion and padded-handle uniqueness tests. Visual browser preview uses stubbed data. No SQL was applied to live Supabase by the agent; schema application remains a manual rollout step and current live schema state has not been verified.
- Commit(s): none

## 2026-10-22 - Build frontend-only Add Creator page
- What: Added the protected Instagram creator page with an Add Creator dialog for the agreed profile, performance and optional first follow-up fields, plus an in-memory draft preview. Staff assignment reads the existing directory; the page explicitly does not save data or create tables in Supabase. Protected the new route and encoded/case aliases before static serving.
- Files: `frontend/influencer-followup.html`, `backend/server.js`, `backend/test/influencerFrontend.test.js`, `backend/test/sessionGuard.test.js`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Focused jsdom/HTTP route tests and session-guard tests passed (9 tests, 0 failures); alias URLs redirected unauthenticated clients to login, draft preview escaped user input and made no write requests. `git diff --check` passed. No database or live-system changes.
- Commit(s): none

## 2026-10-22 - Prepare two-table influencer schema
- What: Added a one-time SQL script for `influencers` (profile/contact/performance) and `influencer_followups` (discussion, quoted price, contact and next-follow-up history), without a separate quotation table or ID. Kept direct browser roles unprivileged and service-role access limited to select/insert/update. No application route or page is wired to these tables yet.
- Files: `backend/sql/create_influencer_tables.sql`, `backend/test/influencerTables.test.js`, `docs/WORKLOG.md`
- Verification: Focused test failed before SQL existed, then passed on isolated PGlite (1 test, 0 failures) including stored profile details, two quotation-history rows, uniqueness, non-negative constraints, foreign key and authenticated-role read denial. SQL has not been applied in Supabase; no live data changed.
- Commit(s): none

## 2026-10-22 - Add shared Instagram navigation tab
- What: Moved the Instagram Influencer Follow-up launcher out of the Founder Dashboard's account controls and into the shared primary navigation, immediately after Report. The icon is now visible on every protected workspace page and uses the standard navigation-tab dimensions and behavior.
- Files: `frontend/css/workspace-theme.css`, `frontend/index.html`, `frontend/work.html`, `frontend/ops-workspace.html`, `frontend/cod-confirmation.html`, `frontend/abc-workspace.html`, `frontend/cs-workspace.html`, `frontend/report.html`, `frontend/founder-dashboard.html`, `frontend/users.html`, `docs/WORKLOG.md`
- Verification: Safe Founder UI harness passed; static consistency check confirmed exactly one icon tab immediately after Report on all nine protected pages; browser preview confirmed the tab is 38x34 px; `git diff --check` passed. The destination page is not implemented in this repository.
- Commit(s): none

## 2026-10-21 - Replay every 2026 Founder Orders month for performance comparison
- What: Queried each 2026 Founder Orders month once using the read-only production RPC, then replayed each response through the committed and current local pages. January–October contained 4,380–10,454 orders per month; November–December had no orders. The redesigned charts used 214–225 SVG nodes in populated months versus 865–940 previously and were generally faster in local jsdom rendering.
- Files: `docs/WORKLOG.md`; temporary benchmark script removed after use
- Verification: Three page initializations and ten measured warm dashboard renders per version/month, with the same response supplied to both versions. Database queries and frontend timings were kept separate; no live data was changed. Results are local DOM timing, not browser paint or end-to-end user latency.
- Commit(s): none

## 2026-10-21 - Benchmark Founder Dashboard against production report data
- What: Compared the committed and current Founder Dashboard pages using the same read-only September 2026 production Orders RPC response (30 days, 8,646 orders). In local jsdom replay, median initial page-to-Orders-ready time was 170 ms versus 132 ms, median full Orders render was 78.1 ms versus 75.5 ms, and the five trend charts generated 920 versus 225 SVG nodes; this excludes browser paint and network latency.
- Files: `docs/WORKLOG.md`; temporary benchmark script removed after use
- Verification: One read-only production RPC response per benchmark run, with five page initializations and 20 measured warm renders per version. No live data was changed.
- Commit(s): none

## 2026-10-21 - Redesign Founder Dashboard charts
- What: Reworked Orders charts with clear primary trends, area fills, period summaries, crosshair exploration, and hover/tap/keyboard cards showing counts, cohort shares, and period comparison. Redesigned Products category mix as a donut with a count/share list and focused category details; improved narrow-screen chart layout.
- Files: `frontend/founder-dashboard.html`, `backend/scripts/test-founder-ui.js`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Safe Founder UI harness passed with daily/monthly chart interaction and category hover checks; `git diff --check` passed. Inspected synthetic desktop Orders and Products previews in headless Edge; no live data or SQL changed.
- Commit(s): none

## 2026-10-21 - Cache completed Founder Dashboard ranges in the page
- What: Added bounded in-memory caches for completed-month Orders, Products, and Customers ranges so revisits in the same tab render immediately. Refresh bypasses and replaces both the page cache and the founder server cache; saving order targets clears the page's historical Orders cache.
- Files: `frontend/founder-dashboard.html`, `backend/server.js`, `backend/scripts/test-founder-ui.js`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Safe Founder UI harness passed for historical revisits and Refresh; `node --check server.js` and `git diff --check` passed. No live database scripts were run.
- Commit(s): none

## 2026-10-21 - Restore local login database access
- What: Diagnosed local login HTTP 500 as the app process lacking network access to the configured Supabase project. Restarted the local service with network access; no application code or live data changed.
- Files: `docs/WORKLOG.md`
- Verification: A read-only `employee_users` query succeeded with network access. A dummy login changed from HTTP 500 to the expected HTTP 401, and `/login.html` returned HTTP 200 on the restarted process.
- Commit(s): none

## 2026-10-21 - Clear npm dependency audit
- What: Updated the locked transitive `follow-redirects` dependency from 1.16.0 to 1.16.1 to resolve the remaining high-severity redirect-header advisories.
- Files: `backend/package-lock.json`, `docs/WORKLOG.md`
- Verification: `npm.cmd audit fix` reported zero vulnerabilities; `npm.cmd audit --omit=dev --json` reported zero production vulnerabilities; `npm.cmd ls follow-redirects axios` confirmed Axios resolves 1.16.1.
- Commit(s): none

## 2026-10-15 - Increase Rimi productivity adjustment to 30 minutes
- What: Changed the qualifying Rimi Banerjee agent-login-details upload adjustment from 10 minutes to 30 minutes (1,800 seconds). The adjustment remains limited to the existing qualifying productivity-row workflow.
- Files: `backend/scripts/sync.js`, `docs/WORKLOG.md`
- Verification: Source inspection confirmed the constant and success/error messages use the 30-minute/1,800-second adjustment. No live row was modified.
- Commit(s): none

## 2026-10-15 - Expand Founder cancellation buckets
- What: Added canonical Shopify cancellation-tag normalization for seven mutually exclusive Founder Orders buckets: `Customer_Cancelled`, `COD_CANCELLED`, `CX_NC`, `Prod/color_changeby_cx`, `Offer_Not_Applied`, `C2P_Cancelled`, and `Pincode_Nonfunctional`. `C2P_Cancelled` accepts both `C2P_Cancelled` and `C2P-ORDER-CANCELLED`; other unrecognized cancellation-like tags fall back to `Customer_Cancelled`. Exposed all seven buckets for Overall, COD, Prepaid, and Partially Paid dashboard cards while preserving RTO exclusion and existing cohort/net-order rules.
- Files: `backend/sql/report/report_order_facts.sql`, `backend/sql/founder_dashboard_orders.sql`, `frontend/founder-dashboard.html`, `backend/test/founderCancellationBreakdown.test.js`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Static SQL/source assertions and focused test updates completed; live Supabase SQL was not applied and no live data was changed. Runtime test execution was attempted but the shell helper repeatedly failed before process launch.
- Commit(s): none

## 2026-10-14 - Update login-detail import handling
- What: Updated the Ozontel Agent Login Details upload flow to apply a targeted adjustment directly to one qualifying source row; uploads without a qualifying row add nothing.
- Files: `backend/scripts/sync.js`, `backend/sql/get_team_performance_dashboard.sql`, `PROJECT_BRAIN.md`
- Verification: `node --check backend/scripts/sync.js`; repository SQL/source inspection. No live SQL or data mutation was performed.
- Commit(s): `4d28320` Update login-detail import handling

## 2026-10-13 - Restore prior ABC conversion assignments
- What: Corrected the rollout cleanup behavior by restoring 36 previously assigned ABC leads that had a first-30-hour Shopify match and a recorded `SAVE_OUTCOME`. Ownership was recovered from the latest recorded ABC work actor; 25 matched cleanup rows had no recorded work actor and remain unassigned rather than receiving invented ownership.
- Files: `docs/WORKLOG.md`
- Verification: Live audit confirmed 36 restored assigned conversion leads and 25 unmatched-to-an-agent rows left unassigned.
- Commit(s): none

## 2026-10-13 - Cache ABC retention matches
- What: Added and backfilled `abc_retention_matches` for the ABC 30-hour Shopify contact rule, with triggers for new/updated ABC leads and Shopify orders. Updated the ABC listing RPC to use the indexed cache instead of rescanning Shopify on every request.
- Files: `backend/sql/abc_retention_match_cache.sql`, `backend/sql/get_abc_workspace_orders_paginated.sql`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Live cache contains 8,170 matches; both maintenance triggers are installed; the ABC RPC returned a page and total count in about 6 seconds versus 30–36 seconds before the cache.
- Commit(s): none

## 2026-10-13 - Guard ABC listing against statement timeout
- What: Reworked the ABC retention eligibility calculation to use a set-based contact match and materialized eligible leads once per request. Added a scoped 60-second statement timeout to the ABC listing RPC after the live 30-hour rule query exceeded the default database limit.
- Files: `backend/sql/get_abc_workspace_orders_paginated.sql`, `docs/WORKLOG.md`
- Verification: Live RPC definition confirmed the 30-hour rule, `statement_timeout=60s`, and successful page response with a total count. Query still takes roughly 36 seconds and should receive a deeper performance follow-up.
- Commit(s): none

## 2026-10-13 - Apply ABC 30-hour retention rule
- What: Applied the ABC retention-window indexes and listing, assignment, and save RPC definitions to the configured production Supabase project. Unassigned and hidden 96 currently assigned leads that were ineligible under the rule: 36 younger than 30 hours and 60 with a matching Shopify order during the first 30 hours.
- Files: `docs/WORKLOG.md`
- Verification: Live RPC definitions confirmed the 30-hour condition; post-cleanup read-only audit found zero assigned ineligible ABC leads. Supabase performance advisors returned existing informational findings plus the newly unused retention indexes.
- Commit(s): none

## 2026-10-13 - Add Delivered % gate to new incentive rules
- What: Added a shared eligibility gate to the new incentive structure: monthly Delivered % must be strictly above 89% for both OPS + NDR/RTO and CS + COD incentives. The document now states that 89% or below produces no incentive and updates the OPS example accordingly; the CS + COD gate applies to both the confirmation pool and C2P payout.
- Files: `incentive-structure-print.html`, `docs/WORKLOG.md`
- Verification: HTML tag-balance check passed; `git diff --check` passed; targeted text checks confirmed both team sections contain the gate and below-threshold outcome.
- Commit(s): none

## 2026-10-13 - Clarify April-June incentive print statement
- What: Reworked the Dispatch OPS section so each month is shown once with the eligible roster, pickup result, applicable tier, payout per person, and total team payout. Removed contradictory hidden legacy rows, clarified that team payout is the per-person amount multiplied by three, corrected the stale summary total, and aligned the hidden chart data with the revised payouts.
- Files: `incentive-apr-may-jun-2026-print.html`, `docs/WORKLOG.md`
- Verification: HTML tag-balance check passed; `git diff --check` passed; arithmetic check confirmed the payable summary totals ₹91,448.55. Browser visual inspection was blocked because the connected Chrome profile was locked by a running browser.
- Commit(s): none

## 2026-10-08 - Generate local Graphify codebase graph
- What: Installed the official `graphifyy` CLI with its optional SQL parser and generated a local code-only graph/report for the repository. The graph includes application code and Supabase SQL/RPC structure; no live database introspection or deployment action was performed.
- Files: `graphify-out/` (ignored local artifacts), `.gitignore`, `docs/WORKLOG.md`
- Verification: Graphify extraction completed with 1,364 nodes, 2,356 edges, and 101 communities; `graphify query` and `graphify explain 'backend/server.js'` returned results.
- Commit(s): none

## 2026-10-07 - Resync Shopify orders for Q1 2025
- What: Re-ran the Shopify historical sync for 2025-01-01 through 2025-03-31 using the `created_at` query field after the initial stored counts appeared implausibly low. The normal path upserted Shopify rows and refreshed master orders, journey logs, and report facts.
- Files: `docs/WORKLOG.md`
- Verification: Live sync completed with 1,206 Shopify API order records and 1,395 source rows; 610 unique order IDs were scoped for master/report refresh, 482 master records changed, and report-fact refresh completed without failure. Postflight month counts: January 44 Shopify unique / 43 report facts / 44 master orders; February 134 / 134 / 134; March 418 / 419 / 418. Differences are limited to date-basis reconciliation between Shopify creation timestamps and IST report dates.
- Commit(s): uncommitted local changes

## 2026-10-07 - Backfill Shopify orders created in 2024
- What: Added an allowlisted `created_at` query-field option to the Shopify custom order backfill so historical creation windows do not depend on orders being updated during the same period. Ran the bounded 2024 backfill and refreshed affected master orders, journey logs, and report facts through the existing idempotent sync path.
- Files: `backend/shopify/shared/syncConfig.js`, `backend/shopify/orders/orderSync.js`, `backend/test/shopifyOrders.test.js`, `CLAUDE.md`, `docs/WORKLOG.md`
- Verification: `node --test test/shopifyOrders.test.js` (5 passing); live backfill completed with 1,184 API order records observed, 592 unique order IDs, 1,450 source rows processed, 588 changed master orders, and report facts refreshed for 592 orders; postflight read-only counts found 725 persisted 2024 Shopify rows, 592 report-fact rows, and 591 master-order rows. No push/deploy performed.
- Commit(s): uncommitted local changes

## 2026-10-06 - Add grouped views to Founder Products sales table
- What: Added an accessible SKU-wise and Productwise selector beside the sales table heading. Productwise removes the recognized color suffix and aggregates by product SKU family and size. Quantities sum across source rows and allocations continue to use total delivered units.
- Files: `frontend/founder-dashboard.html`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Source review confirmed the component-name catalog's color suffixes and the `GLS-FG-303` → `GLS-FG` / `tiffins_580_green` → `tiffins_580` transformation; `git diff --check`. No application tests run.
- Commit(s): pending

## 2026-10-06 - Make 550 ml and 750 ml bottle component names explicit
- What: Renamed all 750 ml bottle mapping rows to size-and-color-specific component names, enforced the canonical names for all six 550/750 ml component SKUs, and synchronized the 27 saved monthly SKU labels without changing quantities or category totals.
- Files: `backend/sql/product_map_bottle_component_names.sql`, `docs/PRODUCT_MAPPING.md`, `docs/WORKLOG.md`
- Verification: Pre-change live audit found 25 grey, 25 blue, and 24 green 750 ml mapping rows with unsized names; the nine saved month caches contained 27 old labels. Post-change read-only audit found all 78 750 ml rows and six 550 ml rows correctly named/category `bottles`, zero mapping mismatches, zero stale cached labels, 27 updated cached labels, and the check constraint active. No application tests run; no app code changed.
- Commit(s): pending

## 2026-10-06 - Canonicalize glass bottle product-map categories
- What: Normalized every 550 ml glass bottle component row to category `bottles`, added a database constraint preventing the legacy `glass_bottles` category from returning, and documented the product-map category invariant. Kept the Founder Products read-side alias as compatibility protection. Existing monthly category-cache rows already contain one `bottles` row and no split category.
- Files: `backend/sql/product_map_bottle_category_invariant.sql`, `backend/sql/founder_dashboard_products.sql`, `docs/PRODUCT_MAPPING.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Pre-change audit found only the three 550 ml color component names under `glass_bottles` (two map rows each); 750 ml mappings already used `bottles`. After applying the migration, read-only verification found all six 550 ml rows under `bottles`, zero `glass_bottles` rows, and the check constraint active. Saved Founder Products monthly caches already contained only `bottles`, so no cache refresh was needed.
- Commit(s): pending

## 2026-10-06 - Normalize three-unit combo names to dashboard product families
- What: Updated the three-unit combo CSV to group color variants under the dashboard product-map family/size labels (for example, `Glass Bottle`, `Glass Bottle 550`, and `Tiffin 580`). All 1,080 normalized combo signatures remain included. Sticker and personalization line items are omitted from combo labels like unmapped dashboard add-ons, while the orders remain in monthly totals; bundle SKUs may expand to multiple mapped component labels.
- Files: `artifacts/three_unit_sku_combos_3pcs_monthwise_2026_jan_sep.csv`, `docs/WORKLOG.md`
- Verification: Artifact-tool CSV import and saved-file re-import; all nine monthly counts still reconcile to the report facts exactly-three Shopify quantity counts (59,481 Jan-Sep total).
- Commit(s): pending

## 2026-10-06 - Break out exactly-three-unit orders by monthly product combo
- What: Created a complete Jan-Sep monthwise combo export for orders whose Shopify line-item quantity total is exactly 3. Combos list product names/SKUs with their ordered quantities; all 6,526 distinct combo signatures are included so no Top500 truncation affects monthly totals.
- Files: `artifacts/three_unit_sku_combos_3pcs_monthwise_2026_jan_sep.csv`, `docs/WORKLOG.md`
- Verification: Read-only Supabase query; monthly combo totals reconcile to 2,102, 5,154, 8,109, 6,540, 7,844, 8,782, 6,934, 7,422, and 6,594 (59,481 total). Artifact-tool CSV import and saved-file re-import confirmed 6,526 rows and 12 columns.
- Commit(s): pending

## 2026-10-06 - Reconcile report-order piece-count distribution
- What: Audited Jan-Sep 2026 all-report-order counts by Shopify `report_order_facts.shopify_lineitem_qty_total` (1, 2, 3, 4, and 5+ ordered units), with eight orders lacking a parsed quantity kept in an Unknown bucket. Monthly buckets reconcile to all 75,147 report orders. This is ordered Shopify line-item quantity and is a different measure from distinct mapped-component combo counts; do not use it as a direct validation of exact-three combo CSV counts.
- Files: `docs/WORKLOG.md`
- Verification: Read-only Supabase aggregation; each monthly bucket total equals the corresponding all-report-order total, and Jan-Sep buckets sum to 75,147.
- Commit(s): pending

## 2026-10-06 - Break out all-orders exact-three combos by month
- What: Exported every Jan-Sep combo signature for report orders with exactly three distinct mapped component SKUs, including all report statuses. Retained the Top500 CSV column layout and ranked by all-status Jan-Sep count; included all 874 signatures so monthly totals reconcile fully.
- Files: `artifacts/all_orders_exactly_3_component_combos_monthwise_2026_jan_sep.csv`, `docs/WORKLOG.md`
- Verification: Read-only Supabase query; all nine month sums match the supplied all-orders exact-three totals. Artifact-tool CSV import confirmed 874 rows and 12 columns. No application tests run.
- Commit(s): pending

## 2026-10-06 - Export exact three-component monthly order counts
- What: Added monthly January-September counts for report orders with exactly three distinct mapped component SKUs, split into all report statuses and delivered-only. Preserved the Top500 Shopify exclusions and IST month bounds.
- Files: `artifacts/exactly_3_mapped_component_orders_2026_jan_sep.csv`, `docs/WORKLOG.md`
- Verification: Read-only Supabase query; validated CSV structure and month rows with the spreadsheet artifact tool. No application tests run.
- Commit(s): pending

## 2026-10-06 - Cache Founder Products by month
- What: Added durable monthly SKU/category summaries so multi-month Founder Products ranges combine saved month totals. The current month remains live, completed summaries expire after one day, and the dashboard Refresh action forces selected months to recompute. Applied the RPC/table changes and function search-path hardening to the configured GLASAFE OPS Supabase project; warmed Jan-Jun 2026 summaries.
- Files: `backend/sql/founder_dashboard_products.sql`, `backend/server.js`, `frontend/founder-dashboard.html`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Supabase RPC returned Jan-Jun 2026 totals (105,275 units, 58 SKUs, 6 categories); confirmed six monthly cache rows exist. `node --check backend/server.js`; `git diff --check` on changed implementation/docs. Security/performance advisors showed pre-existing project findings; the new uncached function's mutable search path was fixed.
- Commit(s): pending

## 2026-10-06 - Correct monthly Top500 combo export
- What: Replaced the mistaken bundle-unit export with a monthwise version of `top500_combos.csv`. Each monthly count is distinct delivered orders containing the mapped three-component combo, assigned by `report_order_facts.order_date_ist`; the nine monthly counts reconcile to all 500 saved Jan-Sep totals. The earlier bundle-unit artifact remains locked by another process and could not be removed or overwritten; use the corrected monthwise file.
- Files: `artifacts/top500_combos_monthwise_2026_jan_sep.csv`, `artifacts/three_product_combo_sales_2026_jan_sep.csv` (locked, stale), `top500_combos.csv`, `docs/WORKLOG.md`
- Verification: Read-only query against the repository's configured Supabase project; compared all 500 monthly sums to the saved Top500 `order_count` values (500/500 exact) and validated the exported CSV. No application tests run.
- Commit(s): pending

## 2026-10-06 - Document timezone and report date flow
- What: Added a focused map of how IST date picker values flow through APIs and reporting RPCs, the verified timestamp/date column conventions, conversion formulas, affected reporting SQL, and safe rules for future filters and writes. Linked it from the project brain and guide.
- Files: `docs/TIMEZONES_AND_DATE_RANGES.md`, `PROJECT_BRAIN.md`, `CLAUDE.md`, `docs/WORKLOG.md`
- Verification: Cross-checked the column inventory and RPC list against the October 6 live Supabase audit and the applied SQL cleanup; `git diff --check`. No application tests run.
- Commit(s): pending

## 2026-10-06 - Diagnose ABC workspace statement timeout
- What: Confirmed the ABC workspace RPC and both caller signatures were already installed in Supabase; the generic backend error was incorrectly appending the “run SQL” hint to all RPC errors. Traced the timeout risk to PostgREST's 8-second role timeout and heavy temporary-file I/O from the RPC; applied a scoped 8 MB `work_mem` setting to the core ABC query and changed the backend hint to appear only for missing-function/schema-cache errors.
- Files: `backend/sql/get_abc_workspace_orders_paginated.sql`, `backend/server.js`, `docs/WORKLOG.md`
- Verification: Verified both live RPC signatures and the scoped `work_mem=8MB` function setting; `node --check backend/server.js`, `git diff --check`. No app tests run. Post-change execution performance still needs observation under workspace traffic; no full `EXPLAIN ANALYZE` load was run.
- Commit(s): pending

## 2026-10-06 - Normalize Founder Products bottle category
- What: Mapped `glass_bottles` into the `bottles` category in Founder Products output, keeping the product map's component labels unchanged. Confirmed the blank-SKU fallback feeds the shared component sales set used by both SKU totals and category totals.
- Files: `backend/sql/founder_dashboard_products.sql`, `docs/WORKLOG.md`
- Verification: Applied the function update to live Supabase and queried September 2026: category count is six, one `bottles` row returned (3,093 units), and 550 ml SKU units remain 112 grey, 97 green, and 94 blue (303 total). `git diff --check`; no app tests run.
- Commit(s): pending

## 2026-10-01 - Fix Kwikengage agent-report sync-status table mismatch
- What: The upload portal's "last synced" status for KWIKENGAGE_AGENT_REPORT read `agent_report_imported_at` from the `kwikengage` table, but the Sep 15 2026 KwikEngage assignment migration moved agent-report writes to `kwikengage_agent_assignments` without updating this lookup, so the status never reflected real uploads even though ingestion itself was unaffected.
- Files: `backend/services/syncService.js`
- Verification: `npm test` (82 tests, all passing).
- Commit(s): pending

## 2026-09-29 - Add substantial-task brain review
- What: Made a bounded post-task review of verified project knowledge, unresolved intent, focused docs, routing, roster fit, and reliability gaps part of substantial-task completion. Corrected `.gitignore` exceptions so Claude agent definitions beneath the ignored `.claude/` directory are trackable.
- Files: `AGENTS.md`, `.agents/agents/project_brain.toml`, `.claude/agents/project-brain.md`, `.gitignore`, `docs/WORKLOG.md`
- Verification: Confirmed Claude agent files are no longer ignored; `git diff --check`. No application tests run (agent workflow/docs only).
- Commit(s): pending

## 2026-09-29 - Establish project brain and agent workflow
- What: Reused the existing architecture guide and worklog, added a concise project brain, expanded agent routing/invariants, and added aligned Codex and Claude Code architect, brain, and Supabase schema/RPC role definitions. The database specialist is justified by recurring manually deployed SQL/RPC work with live compatibility risk.
- Files: `AGENTS.md`, `PROJECT_BRAIN.md`, `.agents/agents/`, `.claude/agents/`, `.gitignore`, `docs/WORKLOG.md`
- Verification: Reviewed project instructions, deployment/database hazards, architecture docs, README, and backend manifest; checked native definition locations/content and `git diff --check`. No application tests run (documentation and agent workflow only).
- Commit(s): pending

Append-only, newest entry first. Per `CLAUDE.md`'s Worklog protocol: after each completed task, add an entry in this exact shape.

```markdown
## YYYY-MM-DD - <short title>
- What: <one or two sentences>
- Files: <key paths>
- Verification: <tests/checks run>
- Commit(s): <hash> <subject>
```

## 2026-09-23 - Add read-only Uniware order sync
- What: Added Uniware OAuth/REST access, normalization and event-diff helpers, incremental/single-order/bounded-backfill sync, run tracking, protected Express triggers, manually applied Supabase schemas, cron reference SQL, and operator documentation. Updated OAuth to the documented GET/query contract, aligned response mapping/pagination after reviewing live responses, and removed an unsupported top-level `pageSize` from the incremental search request. Temporary live-check scripts were removed after confirming OAuth and order reads.
- Files: `backend/uniware/`, `backend/scripts/fetch-uniware-orders.js`, `backend/scripts/uniware-backfill.js`, `backend/sql/create_uniware_*.sql`, `backend/sql/uniware_sync_cron.sql`, `backend/server.js`, `backend/.env.example`, `CLAUDE.md`, `docs/UNIWARE_SYNC.md`
- Verification: `node --check` on Uniware/scripts/server JavaScript; `npm.cmd test` (82 passed); `git diff --check`; OAuth and direct order read succeeded; Supabase sync not run.
- Commit(s): (pending commit in this working tree)

## 2026-09-15 - Preserve sessions on page refresh and remove upload cache
- What: Removed the refresh-to-login behavior from the compatibility session guard and updated its regression tests. Deleted 191 ignored temporary CSV upload artifacts from `backend/csv/uploads` (~314 MB); reusable source, schema, test, and application files were retained.
- Files: `frontend/js/session-guard.js`, `frontend/*.html`, `backend/test/sessionGuard.test.js`, `backend/csv/uploads/`, `docs/WORKLOG.md`
- Verification: `npm.cmd test` from `backend/`; `git diff --check`.
- Commit(s): not committed

## 2026-09-15 - Keep chat open while selecting linked orders
- What: Prevented order suggestion and linked-order chip clicks from reaching the panel outside-click closer, so selecting or removing an order link no longer closes the chat window.
- Files: `frontend/js/chat.js`, `docs/WORKLOG.md`
- Verification: `node --check frontend/js/chat.js`; `node scripts/test-chat-notify.js` from `backend/` (127 passed, 0 failed); `git diff --check`.
- Commit(s): not committed

## 2026-09-15 - Add order-linked task workflow and completion review
- What: Reused `chat_messages` and `chat_completed_tasks` to add optional order links, order-prefix search, Self/Assigned-to-me/Others task views, completion notes, and assigner acknowledgement for delegated work. Added the migration RPCs/indexes without introducing a task table.
- Files: `backend/services/chatCore.js`, `backend/services/socket.js`, `backend/server.js`, `backend/sql/add_chat_task_metadata.sql`, `frontend/js/chat.js`, `frontend/css/chat.css`, `frontend/*.html`, `CLAUDE.md`
- Verification: `node --check` for changed JS; `npm.cmd test` from `backend/` (77 passed); `git diff --check`.
- Commit(s): not committed

## 2026-09-15 - Fix stale chat thread rendering during navigation
- What: Chat now clears the previous thread immediately, shows a loading state, and discards late responses from older conversation requests. Older-message pagination also captures its conversation/cursor before fetching so a quick thread switch cannot render results into the wrong chat.
- Files: `frontend/js/chat.js`, `frontend/css/chat.css`, `docs/WORKLOG.md`
- Verification: `node --check frontend/js/chat.js`; `node scripts/test-chat-notify.js` from `backend/` (127 passed, 0 failed); `git diff --check`.
- Commit(s): not committed

## 2026-09-15 - Refine chat panel visual design and resizing
- What: Reworked the chat panel into a compact 420x600 surface with calmer typography, spacing, rounded surfaces, lighter borders, a single-line growing composer, and a more restrained hierarchy for conversations, messages, tasks, and controls. Removed the left and bottom resize edges; the bottom-left corner grip now resizes both dimensions and is hidden on mobile, where chat remains full-screen.
- Files: `frontend/css/chat.css`, `frontend/js/chat.js`, `frontend/*.html`, `backend/scripts/test-chat-notify.js`
- Verification: `node --check frontend/js/chat.js`; `npm.cmd test` from `backend/` (77 passed); `node scripts/test-chat-notify.js` from `backend/` (127 passed, 0 failed); `git diff --check`.
- Commit(s): not committed

## 2026-09-15 - Implement chat security, performance, storage, and UX fixes
- What: Hardened conversation/member authorization, task conversation checks, private signed attachment URLs with orphan cleanup, atomic text-message/unread RPC paths, shared presence state, lazy Socket.IO loading, cached auth lookup, and local socket state updates that avoid redundant reloads. Tightened the responsive chat panel/composer, added input length guards, documented the new SQL/env setup, and updated the notification harness for assignee-only task-list refreshes.
- Files: `backend/server.js`, `backend/services/chatConversations.js`, `backend/services/chatCore.js`, `backend/services/socket.js`, `backend/sql/get_chat_unread_counts.sql`, `backend/sql/send_chat_message.sql`, `backend/sql/add_chat_message_attachments.sql`, `backend/.env.example`, `frontend/js/chat.js`, `frontend/js/premium-ux.js`, `frontend/css/chat.css`, `frontend/*.html`, `README.md`, `CLAUDE.md`, `backend/scripts/test-chat-notify.js`
- Verification: `npm.cmd test` from `backend/` (77 passed); `node backend/scripts/test-chat-notify.js` (129 passed, 0 failed); Node syntax checks for changed JS files. SQL changes are not live until manually run in Supabase.
- Commit(s): not committed

## 2026-09-15 - Audit chat architecture, performance, schema, and UX
- What: Completed a read-only end-to-end review of the shared chat widget, REST and Socket.IO flows, Supabase data layer/SQL, attachment storage, tests, and responsive/accessibility design. Confirmed high-priority authorization gaps on thread/member reads, N+1 unread queries and redundant client refreshes, a split presence-state bug, public attachment exposure, non-atomic conversation/message writes, legacy code/schema/indexes, and several UX/error-state weaknesses; no application code or production data was changed.
- Files: `frontend/js/chat.js`, `frontend/css/chat.css`, `frontend/*.html`, `backend/server.js`, `backend/services/chatCore.js`, `backend/services/chatConversations.js`, `backend/services/socket.js`, `backend/sql/*chat*.sql`, `backend/test/chatConversations.test.js`, `backend/scripts/test-chat-notify.js`, `README.md`, `docs/WORKLOG.md`
- Verification: `npm.cmd test` (77 passed); `node scripts/test-chat-notify.js` (129 passed); read-only live Supabase schema/count/bucket and aggregate integrity checks (no message bodies printed). Dedicated browser rendering was unavailable in this session, so visual findings are source- and harness-based rather than a live screenshot review.
- Commit(s): not committed

## 2026-09-15 - Fix the 6 failing [RESIZE] checks in the chat harness
- What: Two `[RESIZE]` blocks in `test-chat-notify.js` opened the panel, stored a 384x540 baseline, then clicked `#chatToggle` once "to re-open" - but the toggle closes an open panel, so the baseline was never applied and the drag started from chat.js's hard-coded 768x1080 fallback (848px / 658px instead of 464px / 540px). It passed before only because that fallback used to be 384x540, until the panel defaults were doubled. The tests now click close then open. No app behaviour change; also corrected the stale "(384x540)" defaults comment in `chat.js`.
- Files: `backend/scripts/test-chat-notify.js`, `frontend/js/chat.js` (comment only)
- Verification: `node scripts/test-chat-notify.js`: 129 passed, 0 failed.
- Commit(s): not committed

## 2026-09-15 - Chat attach button moved outside the composer textarea
- What: The upload/attach button no longer sits absolutely inside the textarea's top-right corner; `#chatComposerWrap` is now a flex row with the textarea (`flex: 1; min-width: 0`) on the left and a fixed 44px round button on the right, so the textarea narrows cleanly as the panel is drag-resized (320-920px). Also pinned the button's `min-width`/`min-height` to 44px, overriding premium-ux.css's bare `button { min-width: 88px }` that had stretched it into a pill. Drop target, paste and click-to-browse behaviour unchanged (CSS only). `chat.css` cache-bust bumped to `?v=20260918` on all 9 pages.
- Files: `frontend/css/chat.css`, `frontend/*.html` (cache-bust stamp)
- Verification: headless Chrome render of the composer markup with the real `premium-ux.css` + `chat.css` (and work.html's `textarea` rules) at 320/560/920px panel widths - no overlap or overflow. `node scripts/test-chat-notify.js`: 123 passed, 6 failed - all 6 in `[RESIZE]` panel-size math, which does not load chat.css.
- Commit(s): not committed

## 2026-09-14 - Resizable chat panel (left edge, bottom edge, bottom-left corner)
- What: The floating chat panel can now be resized by dragging: the left edge widens it leftward (its right edge is anchored under the Chat button), the bottom edge grows it downward, and the bottom-left corner grip does both at once. Sizing moved from a fixed 384x540 to two CSS custom properties (`--chat-panel-w/h`) that only the resizer writes; a Pointer-Events drag clamps to 320x360 min / 920x980 max (further capped by the live viewport) and persists the size per browser in `glasafe-chat-panel-size` localStorage, re-applied and re-clamped on every panel open. Handles are hover-only strips inset inside the rounded corners so no content clicks are intercepted; no other feature, storage key, or page layout is touched.
- Files: `frontend/js/chat.js`, `frontend/css/chat.css`, 9x `frontend/*.html` (chat asset cache-bust 20260911 -> 20260914), `backend/scripts/test-chat-notify.js`
- Verification: `node --check` on chat.js and the harness; `node scripts/test-chat-notify.js` 129 passed (17 new: stored-size apply + viewport clamp, left/bottom/corner drag math and persistence, per-axis isolation, right-button no-op, min/max clamps, corrupt-storage tolerance); `npm test` 74 passed. Real-browser drag not exercised (jsdom has no layout or PointerEvent; drags simulated with MouseEvents carrying clientX/Y - handlers read only those fields).
- Follow-up (same task, user-reported with PICS/DRAG.png): the drag zone rendered as a wide grey slab instead of the border line. Root cause was the documented-in-worklog premium-ux.css `button { min-width: 88px; min-height: 40px }` floor, which clamps width/height no matter how specific - the 6px left strip used 88px and its hover tint painted the whole slab. Fixed in chat.css by resetting `min-width/min-height` to 0 on `.chat-resize-handle` (the same defence as `.chat-header-back`), plus `width: auto` (pages like index.html carry a bare `button { width: 100% }`) and a `.chat-resize-handle:hover` reset for the shared `button:hover` lift (translateY + shadow). Verified with a one-off jsdom computed-style check in the real cascade (premium-ux.css -> chat.css -> worst-case inline `button { width: 100%; padding: 13px }`): all three handles now report min 0 and 6/6/16px sizes; cache-bust bumped to `?v=20260915` on all 9 pages; harness 129 passed and `npm test` 74 passed re-run after the fix.
- Commit(s): pending (not committed)

## 2026-09-11 - CSV/Excel attachments and spreadsheet tasks
- What: Excel files (`.xlsx`, `.xls`) are now allowed chat attachments, and every allowed attachment - images, PDF, CSV, Excel - can be assigned as a 1:1 task. Caption-less spreadsheet tasks read "assigned you a spreadsheet" / "Spreadsheet task" / "📊 Spreadsheet" and render as the existing file card. Because Windows browsers often send CSV/Excel as `application/octet-stream`, `text/plain` or with no type, both sides now fall back to the file extension: `withKnownType()` in `chat.js` re-types the File before the checks/upload, and multer's `fileFilter` normalises `file.mimetype` via the new pure `chatAttachmentType()` so Storage gets the real type. The allowed-type list moved from `server.js` into `services/chatConversations.js` (`CHAT_ATTACHMENT_TYPES`); the task route no longer does its own type check (the upload filter already restricts). Picker/drop/paste now share `tryStageFile()`. Picker `accept` and the rejection toast/tooltip mention Excel.
- Files: `frontend/js/chat.js`, `backend/services/chatConversations.js`, `backend/server.js`, `backend/test/chatConversations.test.js`, `backend/scripts/test-chat-notify.js`
- Verification: `node --check` on chat.js, server.js, chatConversations.js; `npm test` 74 passed (3 new `chatAttachmentType` tests); `node scripts/test-chat-notify.js` 112 passed (15 new: untyped `.xlsx` and octet-stream `.csv` staged, assignable and posted with the real type, unchanged size; `.docx` rejected with the new toast; spreadsheet rendering and notification); a throwaway local Express+multer check confirmed a mimetype set in `fileFilter` survives to `req.file` (octet-stream `.xlsx` -> xlsx type, `text/plain` `.csv` -> `text/csv`, `.docx` rejected). Restarted the local server (PID 19656, 13:26), route answers 401. Not exercised with a logged-in upload.
- Commit(s): none
- Follow-up (same day): the user reported "still can't assign". Their tab had the new `chat.js` and a CSV task to Arjo Dey was in fact created (13:28:44 IST), so CSV worked; but the `GlasafeOPS` Storage bucket's "Allowed MIME types" list had no `.xlsx` type, so every `.xlsx` upload would be refused by Storage. With the user's go-ahead, added `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet` via `storage.updateBucket` (read back: public unchanged, size limit unchanged, all 14 previous types kept, now 15). Documented the bucket-setting requirement in `add_chat_message_attachments.sql` and next to `CHAT_ATTACHMENT_TYPES`. Also noted for the user: the Tasks tab lists tasks assigned *to* you, so a task you assign only appears in the thread and in the assignee's Tasks tab.


## 2026-09-11 - Assign a PDF as a task
- What: PDFs can now be assigned as tasks from a 1:1 chat, like images: Assign Task stays visible for a staged PDF (still hidden for CSV), the file goes through the same `POST /api/chat/tasks/attachment` route (server check widened to `image/*` or `application/pdf`, kept in sync with the new `isTaskAttachment()` in `chat.js`), and the task shows the existing PDF file card in the thread and Tasks tab. Caption-less file tasks read "assigned you a PDF" / "PDF task" / "📄 PDF" (images keep "an image" / "Image task" / "📷 Image") via `taskFileLabel()`. PDFs are never shrunk. Task-bubble CSS indent now covers the file card too. No SQL change - the task archive already stores `attachment_path/name/type`.
- Files: `frontend/js/chat.js`, `frontend/css/chat.css`, `backend/server.js`, `backend/scripts/test-chat-notify.js`
- Verification: `node --check` on chat.js and server.js; `node scripts/test-chat-notify.js` 97 passed (10 new: PDF shows Assign Task, CSV doesn't; PDF task renders as a file card with "a PDF" heading and "PDF task" row; the PDF is posted unchanged to the task route with the peer as assignee; "📄 PDF" notification); `npm test` 71 passed. Restarted the local server (now PID 23900, started 13:13) and confirmed the route answers 401. Server-side PDF acceptance not exercised with a logged-in request.
- Commit(s): none


## 2026-09-11 - Paste an image into chat with Ctrl+V
- What: A `paste` listener on `#chatThread` (in `wireAttachmentInput()`, `frontend/js/chat.js`) stages a clipboard image exactly like a picked or dropped file - preview chip, caption, Send or Assign Task, the existing 10 MB/type checks, and shrink-before-upload at send time. Clipboard images are renamed from the generic `image.png` to `pasted-image-YYYYMMDD-HHMMSS.<ext>`. If the clipboard also carries plain text (Excel/Word copies include a picture of the cells), the normal text paste proceeds and nothing is staged. Attach-button tooltip mentions Ctrl+V. Frontend-only; no restart needed.
- Files: `frontend/js/chat.js`, `backend/scripts/test-chat-notify.js`
- Verification: `node --check frontend/js/chat.js`; `node scripts/test-chat-notify.js` 87 passed (13 new: screenshot paste staged + named + Assign Task shown + sent to the attachment route; text paste, Excel-style text+picture paste and a pasted PDF left alone; >10 MB pasted image rejected with the toast); `npm test` 71 passed. Not exercised with a real OS clipboard in Chrome (jsdom stub of Chrome's `clipboardData` shape).
- Commit(s): none


## 2026-09-11 - Image tasks: stale-server fix, shrink images before upload
- What: The user reported (`PICS/Task.png`) that Assign Task with a staged image did nothing. Root cause was operational, not code: the local `npm start` process had been running since 10:24, before `POST /api/chat/tasks/attachment` existed, so it answered 404 while the browser had already picked up the new `chat.js`. Fix = restart the server. Per the user's "don't make it slow" requirement, chat now shrinks images in the browser before upload for both image tasks and image messages (`shrinkImageForUpload` in `frontend/js/chat.js`): longest side capped at 1600px, re-encoded as JPEG q0.85 on a white background; GIFs, files under 300 KB, non-images and any decode/encode failure send the original unchanged; the result is used only if smaller. Also: `assignAttachmentTask` no longer re-fetches the thread/Tasks list when the socket is up (the route's `task:new` event already does), thumbnails get `decoding="async"`, and upload errors now include the HTTP status (a stale server shows as "(404)").
- Files: `frontend/js/chat.js`, `backend/scripts/test-chat-notify.js`
- Verification: `node --check frontend/js/chat.js`; `node scripts/test-chat-notify.js` 74 passed (14 new: JPEG re-encode + 1600x1200 cap + q0.85 + bitmap released for tasks and messages; GIF/small/PDF unchanged; decode-failure fallback; no duplicate refresh with the socket up); `npm test` 71 passed. Real Chrome, running the helper extracted from the served `chat.js`: a busy 4000x3000 PNG (5.9 MB) became a 1600x1200 JPEG of 430 KB in ~460 ms; GIF and small files returned unchanged. The white-background (transparent PNG) path was not exercised in a real browser.
- Commit(s): none


## 2026-09-11 - Require a fresh login on tab refresh and browser reopen
- What: Refreshing a protected page now sends that tab to `/login.html?next=<page>` with a "signed out because the page was refreshed" notice; after logging in it returns to that page. Per the user's choice this is per-tab only - other open tabs keep working, and nav links, Back/Forward, new tabs and typed URLs stay signed in. Closing the browser now ends the login because `glasafe_auth` became a session cookie (the JWT's 12h `exp` stays as the absolute cap).
- How: new `frontend/js/session-guard.js`, loaded synchronously in the `<head>` of the 9 protected pages (not `login.html`); on `performance` navigation type `reload` it hides the page, calls `window.stop()` (so page scripts/chat never start) and then `location.replace()`s to login - that order matters, `stop()` after `replace()` would cancel the redirect. No logout call, since the cookie is shared by all tabs. `login.html` honours `next` only if it matches a bare `/<page>.html` path (not `login.html`, no `//host`/schemes). `setAuthCookie` in `server.js` dropped `maxAge`; unused `SESSION_MAX_AGE` import removed.
- Limits: the refresh gate is a client-side per-tab lock, not a security boundary - the session stays valid on the device, so opening the URL in a new tab gets back in (by design). Chrome keeps session cookies across a restart when "Continue where you left off" or background mode is on, so browser-reopen logout holds under default settings only. If a different user logs in in the refreshed tab, other still-open tabs keep showing the previous user's name while their API calls act as the new user until reloaded.
- Files: `frontend/js/session-guard.js` (new), 9x protected `frontend/*.html` (`<head>` script tag), `frontend/login.html`, `backend/server.js`, `backend/test/sessionGuard.test.js` (new), `CLAUDE.md`
- Verification: real Chrome against a throwaway server serving the real guard - plain open ran the page, F5 went to `/login.html?next=%2Fpage.html` with the page's own script NOT run, in-app link and Back left alone. Local app: `/js/session-guard.js` served 200, login notice shows only with `next`. `npm test` 71 passed (5 new: reload/no-op/legacy-fallback, `next` whitelist incl. open-redirect attempts, guard present in all 9 `<head>`s and absent from login); `node scripts/test-chat-notify.js` 60 passed. Not verified with a real login (needs credentials): cookie showing Expires = Session, and a full quit/reopen of Chrome.
- Commit(s): none


## 2026-09-11 - Assign a staged chat image as a task
- What: In a 1:1 thread, staging an image no longer hides Assign Task; clicking it creates a task carrying the image (typed text becomes the task text and may be empty). New `POST /api/chat/tasks/attachment` (multipart, images only, sender must be a conversation member) stores the file under the same `chat-attachments/<conversationId>/` prefix and reuses `chat_messages`' existing attachment columns, then fans out `task:new` like the text route. `chatCore.getTasks()` now adds `attachment_url`; task bubbles and Tasks-tab rows render the thumbnail; caption-less tasks read "an image" / "Image task" / "📷 Image" in notifications. PDF/CSV staging still hides Assign Task; group threads still have no tasks. Upload key-build + multer error mapping extracted into `uploadChatAttachment()` / `chatUploadErrorMessage()`, shared with the attachment-message route. Completed image tasks keep the image reference in `chat_completed_tasks`.
- Files: `backend/server.js`, `backend/services/chatCore.js`, `backend/sql/add_chat_completed_task_attachments.sql` (new), `backend/sql/create_chat_completed_tasks.sql`, `frontend/js/chat.js`, `frontend/css/chat.css`, `backend/scripts/test-chat-notify.js`
- **Manual SQL (Supabase SQL editor), in this order:** 0) `add_chat_message_attachments.sql` if not already live (both image tasks and the updated function need `chat_messages.attachment_*`; it was already live on 2026-09-11, and the file now uses `add column if not exists` so re-running is harmless); 1) `add_chat_completed_task_attachments.sql`; 2) the `create or replace function complete_chat_task` block from `create_chat_completed_tasks.sql`. Reverse order breaks every task completion. App code does not depend on either - until they run, image tasks work but archive without the image.
- Verification: `node --check` on server.js / chatCore.js / chat.js; loaded `server.js` and confirmed the route is registered; `npm test` (66 passed); `node scripts/test-chat-notify.js` (60 passed, 17 new: thread + Tasks-tab rendering, Assign Task shown for image / hidden for PDF, FormData contents, caption-less notification text). Not exercised against live Supabase/Storage.
- Commit(s): none


## 2026-09-10 - Make URLs in chat messages clickable
- What: A URL pasted into a chat message rendered as inert plain text. Added `linkifyText()` in `frontend/js/chat.js`, applied to the plain-message bubble body after `escapeHtml()`, wrapping `http(s)://` URLs in `<a target="_blank" rel="noopener noreferrer">`; task bodies are untouched. Added a `.chat-message a` rule in `frontend/css/chat.css` (inherit bubble color, underline, `word-break: break-all`). Also fixed the group-creation modal's checkboxes being stretched by pages' bare `input { width: 100% }` rule, which pushed member names off-screen.
- Files: `frontend/js/chat.js`, `frontend/css/chat.css`
- Verification: `node --check frontend/js/chat.js`; `node scripts/test-chat-notify.js` (43 passed); a one-off jsdom check confirming the anchor/target/rel, `&` decoding, and that a pasted `<script>` renders as literal text. Known cosmetic edge: a URL wrapped in quotes or followed by punctuation picks up the trailing character into the href.
- Note: while live-testing the group migration against the local server (which uses the shared live Supabase), a real message "test message after fix" was sent to Rimi Banerjee and two real groups titled "ABC" (members Arjo Dey, Anal Kanti Roy) were created. These are visible to those users.
- Commit(s): none

## 2026-09-10 - Migrate the chat widget from 1:1 to group messaging
- What: Extended the existing 1:1 chat/Socket.IO widget to support named group conversations (multi-select creation, admin/member roles, stacked avatars + GROUP badge, sender-prefixed previews, sender-name-above-bubble + collapsible participant panel in group threads), while keeping chat tasks 1:1-only and read receipts a per-member watermark (not per-message), per decisions confirmed with the user. New additive-only schema: `chat_conversations` (with a `dm_key` unique index for race-safe 1:1 get-or-create) and `chat_conversation_members` (role/last_read_at/hidden_at), plus a nullable `conversation_id` on `chat_messages` and a one-time backfill of existing 1:1 threads into the new model - `recipient_id` was also relaxed to nullable since a group message has no single recipient. `chatCore.js` (1:1 tasks/legacy path) is left unchanged and un-deleted for rollback safety; a new `chatConversations.js` owns the conversation-scoped reads/writes, and `socket.js` now auto-joins each connection to its `conversation:<id>` rooms and broadcasts group sends to the room instead of two hardcoded per-user rooms.
- Files: `backend/sql/create_chat_conversations.sql` (new), `backend/sql/create_chat_conversation_members.sql` (new), `backend/sql/create_chat_messages.sql` (altered - not yet applied to Supabase, see hazard callout below), `backend/sql/create_chat_hidden_conversations.sql` (doc-only legacy note), `backend/services/chatConversations.js` (new), `backend/services/chatCore.js` (header comment only), `backend/services/socket.js`, `backend/server.js` (new/changed `/api/chat/conversations*` routes), `frontend/js/chat.js`, `frontend/css/chat.css`, `backend/scripts/test-chat-notify.js`, `backend/test/chatConversations.test.js` (new), `CLAUDE.md`.
- Verification: `cd backend && npm test` (66 passed, up from 58 - added `chatConversations.test.js`'s `dmKey`/`isConversationVisible` unit tests); `node scripts/test-chat-notify.js` (43 passed, up from the prior harness's count - added a `[GROUP]` case for multi-select creation, the GROUP badge/Assign-Task-hidden/participants-toggle states, and group-notification title/tag shape). `node scripts/test-work-ui.js` still fails at its pre-existing, unrelated `#csSection` line (documented broken before this session's work too). Not run: a live multi-tab/multi-browser check against a running server, since the new schema has not been applied to Supabase yet (see below) - do that as part of rollout, per the plan's verification section.
- Post-implementation review caught two gaps before they shipped: (1) the backfill never set `chat_conversations.last_message_at/body/sender_id`, which would have sorted every pre-existing thread to the bottom of the list and rendered its preview as empty/"1 Jan 70" - added a fourth backfill statement populating those three columns from each conversation's newest message. (2) `getThreadMessages()` now filters strictly by `conversation_id`, and tasks never set one - assigning a task from an open 1:1 thread would have silently stopped rendering it inline in that thread (still visible in the Tasks tab, just not the thread). Fixed by threading an optional `conversationId` through `chatCore.assignTask` / the `task:assign` socket event / `POST /api/chat/tasks` / `chat.js`'s `createTask`/`assignFromThread`, purely cosmetic - `recipientId` stays the one and only assignee.
- Files (review fixes): `backend/sql/create_chat_messages.sql`, `backend/services/chatCore.js`, `backend/services/socket.js`, `backend/server.js`, `frontend/js/chat.js`.
- Hazard: **the new/altered `backend/sql/*.sql` files have NOT been applied to Supabase yet.** Apply `create_chat_conversations.sql`, then `create_chat_conversation_members.sql`, then the `create_chat_messages.sql` ALTER (which makes `recipient_id` nullable and must land before any group message is sent) in the Supabase SQL editor before this code path is exercised against production data. `backend/sql/fix_chat_messages_indexes.sql` from the prior session is also still unapplied.
- Commit(s): none

## 2026-09-10 - Fix chat thread-header back arrow overlapping the Chat tab (Upload page)
- What: On the Upload page only, opening a chat thread made the back arrow + avatar + peer name spill out and visually overlap the "Chat" tab label instead of sitting beside it. Root cause: `.chat-tab-add` (the "+" button) had `flex: 0 0 auto` but no explicit `width`, so `index.html`'s own inline `<style>` (`button { width: 100% }` - the only one of the 9 pages with a bare width rule on `button`) stretched it to the full 382px panel width, starving `.chat-header-peer` (the row's designated shrinkable item) down to ~10px so its fixed-size children overflowed past it. Reproduced live via Chrome DevTools (`getBoundingClientRect`) rather than guessing - this file's back-arrow bugs have twice been misdiagnosed before (see 2026-09-08 entries below).
- Fix: added `width: auto` to `.chat-tab-add` in `frontend/css/chat.css`, matching the existing explicit-width defence already used by `.chat-compose-btn` and `.chat-conversation-remove` for the same class of page-reset collision.
- Files: `frontend/css/chat.css`; cache-bust bumped `?v=20260909` -> `?v=20260910` on all 9 pages that include it.
- Verification: `node backend/scripts/test-chat-notify.js` (35/35 passed, unaffected - this bug is layout-only, not caught by jsdom). Confirmed live in Chrome on `index.html`: `getBoundingClientRect()` for `#chatThreadBack`, `.chat-header-peer`, `.chat-tab[data-tab="chat"]`, and `#chatTaskAdd` now sit in non-overlapping order left to right; visually confirmed no overlap on `index.html` before and after.
- Commit(s): none

## 2026-09-10 - Repair double-encoded characters across the frontend pages
- What: `→ ₹ · — × • – ─` were rendering as `â†' â‚¹ Â· â€"` etc. on every page. The source files themselves were double-encoded (the original UTF-8 bytes had been decoded as CP1252 and re-encoded as UTF-8), so e.g. `→` was literally stored as the three characters `â † '`. Reversed the transform on the 106 affected runs across 7 pages. All pages already declared `<meta charset="UTF-8">`, so this was purely a file-content problem, not a browser/serving one.
- Why: introduced by commit `79c67cd` ("Add the chat widget with desktop notifications"), which rewrote these files through a tool that read them as CP1252 and wrote UTF-8. Guard against this by making sure any bulk rewrite of a frontend page preserves UTF-8 (in PowerShell, `Set-Content`/`Out-File` need an explicit `-Encoding utf8`).
- Files: `frontend/report.html` (77), `frontend/work.html` (12), `frontend/founder-dashboard.html` (10), `frontend/cs-workspace.html` (3), `frontend/cod-confirmation.html` (2), `frontend/abc-workspace.html` (1), `frontend/ops-workspace.html` (1)
- Verification: byte-level check that the repaired arrows are `E2 86 92`; re-scan reports 0 remaining double-encoded runs; the same detector run against `git show HEAD:` copies confirmed all 106 predated this session's work. `cd backend && npm test` (58 passed); `node scripts/test-chat-notify.js` (35 passed). Note `scripts/test-work-ui.js` fails at line 123 (`#csSection` null) both before and after this change - a pre-existing broken harness, verified against a pristine HEAD checkout.
- Commit(s): none

## 2026-09-10 - Lazy-load the chat widget
- What: `frontend/js/chat.js` loaded the full directory, conversations, unread counts, a tasks-badge seed, and a socket.io connection unconditionally on every authenticated page load. Restructured init so page load only mounts the icon, checks the current user, and fetches/polls the cheap unread-count endpoint; conversations, the directory, and the socket now connect on first chat-icon click (directory is loaded there too, not deferred to the New Message picker, since `peerName()` needs it to label any push notification and the socket can't exist before that same click); the Tasks tab keeps its existing re-fetch-on-open behavior instead of an eager seed call. Also wired real pagination into an open thread: `loadThreadMessages()` now requests `limit=20` (was the unbounded default) and a new scroll-near-top handler pages in older messages via the backend's existing `before` cursor.
- Files: `frontend/js/chat.js`; cache-bust `?v=` bumped on all 9 pages that include it (`abc-workspace.html`, `cod-confirmation.html`, `cs-workspace.html`, `founder-dashboard.html`, `index.html`, `ops-workspace.html`, `report.html`, `users.html`, `work.html`); `backend/scripts/test-chat-notify.js` updated to open+close the panel once during setup so the harness's "socket already live, panel closed" baseline still holds now that the socket connects lazily.
- Verification: `node backend/scripts/test-chat-notify.js` (35 passed, 0 failed, jsdom-only). No backend changes were needed - `GET /api/chat/threads/:peerId` already accepted `limit`/`before`.
- Commit(s): none

## 2026-09-10 - Fix chat query indexes causing full-table scans
- What: Diagnosed chat slowness to `chat_messages_thread_idx` being a functional (least/greatest) index that neither `getConversations()`'s plain OR filter nor `chatCore.threadFilter()`'s OR-of-ANDs can match, forcing a full sequential scan of `chat_messages` on every page load and every thread open. Replaced it with `(sender_id, recipient_id, created_at)` and `(recipient_id, sender_id, created_at)` composite indexes that match both query shapes, and parallelized `getConversations()`'s two independent DB calls with `Promise.all`.
- Files: `backend/sql/fix_chat_messages_indexes.sql` (new - not yet applied to Supabase), `backend/services/chatCore.js`
- Verification: `node --check backend/services/chatCore.js`; `cd backend && npm.cmd test` (58 passed). The new SQL has not been run against the live database yet - see hazard callout below.
- Commit(s): none

## 2026-09-09 - Remove the Vercel deploy
- What: Dropped the secondary Vercel deployment entirely. `vercel.json`, `api/index.js`, the repo-root `package.json` (which existed only to make `backend` an npm workspace for Vercel's bundler) and `skills-lock.json` were deleted, and the documentation that described them removed.
- Why: the Vercel deploy was already dead (`glasafe-chat.vercel.app` returns `DEPLOYMENT_NOT_FOUND`) and it could never run the features that matter most here - socket.io realtime chat needs a persistent server, and CSV/Shopify sync `spawn()` a child process. Render stays the only deploy.
- How: removed the ~45-line "Deployment (Vercel) - secondary, partial" section from `CLAUDE.md`, keeping the one note inside it that was actually about Render (the `x-render-routing: no-server` status warning, re-confirmed 2026-09-09) by relocating it into the Render section. Reworded the two `UPLOAD_DIR` comments in `server.js` that explained the tmpdir fallback as a Vercel accommodation - the fallback itself is kept, since it protects any read-only-filesystem host.
- Files: deleted `vercel.json`, `api/index.js`, root `package.json`, `skills-lock.json`; edited `CLAUDE.md`, `backend/server.js`.
- Verification: `npm test` 58/58 pass, `node scripts/test-chat-notify.js` 35/35 pass. No tracked file references Vercel any more apart from the harmless `.vercel` entry in `.gitignore` and the historical WORKLOG entries. Audited the full 115-file tracked set before publishing: no secrets (`.env*`, `.claude/`, `node_modules/`, `csv/`, `logs/` all ignored), `backend/.env.example` contains only placeholders, no stray binaries or build output.
- Note: `backend/package.json` is unaffected and remains the single source of truth for dependencies; Render installs and starts from `backend/`, so nothing about the Render deploy changes.

## 2026-09-09 - WhatsApp-style desktop notifications for chat
- What: Reworked the chat notification path so a new message raises a proper Windows desktop notification (bottom-right toast + Action Center entry) from any portal page whenever the window is minimised, backgrounded, or merely unfocused. Previously `notify()` was gated on `document.hidden` alone, carried no icon/tag/click handler, and permission was only ever requested by opening the chat panel - so a user who never clicked Chat silently got nothing.
- How: `notify()` replaced by a focus-based split (`windowIsFocused()` = `!document.hidden && document.hasFocus()`): unfocused raises an OS notification titled with the sender's name, body = the raw message text, icon = a canvas-rendered per-sender initials disc, `tag: chat-msg-<senderId>` + `renotify` for per-conversation stacking, and an `onclick` that focuses the window and opens that thread. Focused instead renders a richer clickable in-page card (`.chat-toast`) into PremiumUX's existing `.ux-toast-stack`, suppressed when that thread is already open. Cross-tab de-duplication claims the message id in `localStorage` - deliberately not `BroadcastChannel`, whose async delivery lets both tabs clear the check before either broadcast lands, giving one notification but two dings. Added an "Enable notifications" pill (permission `default`) and a blocked-permission hint (`denied`, pointing at Site settings rather than the address-bar allow toggle, which Chrome no longer offers once a site is denied). A claim is released again if the `Notification` constructor throws, so a platform refusal in one tab does not lock the others out of that message. `openChatPanel`/`closeChatPanel` lifted from a `wireEventListeners` closure to module scope so the notification click handler can reach them. `ensureToastStack` exported from `PremiumUX` rather than duplicated, per the shared-helper convention.
- Also: the three chat REST fallbacks (`POST /api/chat/messages`, `POST /api/chat/tasks`, `PATCH /api/chat/tasks/:id/complete`) emitted no socket event, so a message sent while the sender's socket was down reached the database but never the recipient - no badge, no notification. They now broadcast via a new `emitToUser()` exported from `services/socket.js`. `socket.on("connect")` re-reads unread counts and conversations on reconnect (not first connect) so the badge self-corrects after sleep/wake; deliberately no notifications for that backlog.
- Files: `frontend/js/chat.js`, `frontend/js/premium-ux.js`, `frontend/css/chat.css`, `backend/services/socket.js`, `backend/server.js`, new `backend/scripts/test-chat-notify.js`, cache stamps unified to `?v=20260909` across all 10 `frontend/*.html`, `CLAUDE.md`.
- Scope: intentionally page-scoped only. No Service Worker, Web Push, VAPID keys, or `push_subscriptions` table - notifications need a portal tab open somewhere, which is what was asked for. socket.io is the delivery channel, so this is Render-only; it cannot work on Vercel.
- Verification: new `node scripts/test-chat-notify.js` jsdom harness, 35/35 pass - covers the unfocused/hidden/focused splits, own-message suppression, thread-open suppression, notification title/body/tag/renotify shape, click-to-open-thread, task parity, the permission pill and denied hint, reconnect quiet, claim release when the constructor throws, and the two-tab dedup (one message across two tabs sharing a storage object = exactly one notification). `npm test` 58/58 pass. Canvas avatar verified in real Chrome (jsdom has no canvas): valid 96x96 PNG data URL, ~5KB, decodes as an image. New CSS eyeballed in Chrome against the real stylesheet. Server boots and serves `/js/chat.js?v=20260909` (200). `scripts/test-work-ui.js` fails at line 123 - confirmed pre-existing by re-running it on stashed HEAD, not caused by this change.
- Not done: Windows Action Center placement and the notification sound are the OS's, not ours - untestable from here and dependent on Chrome being enabled under Windows Settings > Notifications with Do Not Disturb off. End-to-end two-user delivery was not exercised: both deploy hosts are down (`glasafe-ops-2.onrender.com` -> `x-render-routing: no-server`, `glasafe-chat.vercel.app` -> `DEPLOYMENT_NOT_FOUND`) and it needs two logged-in sessions. Note `Notification.permission` is currently `denied` for `localhost:5000` in the local Chrome profile - it must be allowed there before any manual test will show anything.
- Adjacent bug left alone: `services/socket.js` and `server.js` each declare their own `onlineUsers` Map and only the socket one is written to, so `GET /api/chat/directory` and `/api/chat/conversations` always report `online: false`; presence dots only light up via the `presence:update` event.
- Commit(s): (uncommitted)

## 2026-09-08 - Publish local snapshot to backend-dot Chat branch
- What: Pushed the same local snapshot to the `Chat` branch of `backend-dot/Glasafe-OPS-OFD-NDR-RTO`. `Chat` already existed at `7963b9e`, the exact commit `newrepo/main` points at, so this graft produced a clean single commit containing only the additive work: the socket.io chat widget (`backend/services/{socket,chatCore,authCore}.js`, `frontend/js/chat.js`, `frontend/css/chat.css`, three chat SQL files), the Vercel deploy config (`vercel.json`, `api/index.js`, root workspace `package.json`, `uploadDir` tmpdir fallback), and docs.
- How: same graft mechanic as the Sub-1 entry below - `git checkout -b chat-push newrepo/Chat`, `git read-tree -u --reset main`, one commit, fast-forward `git push newrepo chat-push:Chat`. No `--force`; `Chat`'s history is intact and this sits directly on top of it.
- Files: no source changes; published commit `2ee3060`.
- Verification: `git diff --stat main HEAD` on the graft branch was empty (tree byte-identical to local `main`); the staged diff showed 28 files, 3112 insertions and no deletion of upstream SQL (unlike the Sub-1 push, since `Chat` is at main HEAD); push reported `7963b9e..2ee3060 chat-push -> Chat`; `git ls-remote --heads newrepo Chat` confirms `2ee3060`.
- Note: the three chat SQL files are shipped but still NOT applied to Supabase - task completion and the conversations list stay broken on any deploy of this branch until they are run in the SQL editor. See the 2026-09-08 diagnosis entry below.
- Commit(s): 2ee3060 Add the chat widget and Vercel deploy configuration

## 2026-09-08 - Publish local snapshot to backend-dot Sub-1
- What: Pushed the current local state to the `Sub-1` branch of `backend-dot/Glasafe-OPS-OFD-NDR-RTO` (the `newrepo` remote). Local history is a zip-snapshot rooted at its own `Initial commit` and shares no merge base with that repo, so a direct push would have been rejected and a force-push would have replaced Sub-1's history. Instead grafted: branched from `newrepo/Sub-1`, `git read-tree -u --reset main` to swap in the local tree, one commit, fast-forward push. Sub-1's prior commits are intact.
- Safety checks before pushing: `git merge-base --is-ancestor newrepo/Sub-1 newrepo/main` confirmed Sub-1 has no unique commits; the local tree was confirmed a content-superset of `newrepo/main` HEAD (the `agentRole` workspace-save fix from 7963b9e and the `hasCurrentCaseEditAccess` helper from 6a70661 are both present locally), and the `backend/sql/*.sql` one-off files that Sub-1 has and local lacks were verified as deleted upstream in dcb5948, not lost here.
- Files: no source changes; two commits published - `dc84690` (pending chat-widget work) and `933bb92` (graft commit on Sub-1).
- Verification: `git diff --stat main HEAD` on the graft branch was empty (tree identical to local main); push reported `41810b8..933bb92 sub1-push -> Sub-1`; `git ls-remote --heads newrepo Sub-1` confirms `933bb92`.
- Note: `origin` (AnweshSarkar007/Glasafe-Chat) was not touched - per CLAUDE.md only the user pushes there.
- Commit(s): dc84690 Chat widget restyle and back-arrow sizing fix; 933bb92 Bring Sub-1 up to the current local snapshot

## 2026-09-08 - Root cause: premium-ux.css floors every button at 88x40 (chat back arrow)
- What: The chat thread-header back arrow rendered as a wide rectangle no matter what `width`/`height` `.chat-header-back` was given. Four rounds lowered it 24 -> 20 -> 14 -> 10px with no visible change, and it was twice misdiagnosed here as a stale-stylesheet problem. It was neither.
- Root cause: `frontend/css/premium-ux.css:99-110` sets `min-height: 40px; min-width: 88px` on a selector list starting with a bare `button`. A `min-*` floor clamps the used size regardless of selector specificity, so the arrow resolved to 88x40 (2.2:1 - the rectangle the user kept reporting) and every width/height edit was inert. Measured directly: computed `min-width: 88px / min-height: 40px`.
- Fix: `.chat-header-back` now sets `min-width: 0; min-height: 0` alongside `width/height: 14px` and `font-size: 11px`. This mirrors the defence `.chat-conversation-remove` has carried since the widget shipped - its `min-width: 0; width: auto; height: auto` exists for this exact reason, which is corroborating evidence rather than coincidence.
- Verification method (the important part): the earlier harness loaded `chat.css` in isolation, so it could not see the `premium-ux.css` floors and reported a false "10x10, square: true". Rebuilt it to link the real cascade in a real page's order - `premium-ux.css`, `workspace-theme.css`, `chat.css`, then `work.html`'s inline `<style>`. It reproduced the bug first (88x40) before the fix and reports 14x14 square with `min-w/min-h: 0px` after. Row `scrollWidth` 382 in a 384px panel, tabs unclipped, "+" fully visible.
- Side effect: freeing ~74px let the peer name reappear - it had been squeezed to 0px width, which is why the user's screenshots showed an avatar and no name.
- Sizing follow-up: with the floors defeated, width/height finally take effect. Set to 14x14 first, then to 28x28 (border-radius 6px, 14px glyph) to match the size the user marked on a screenshot - it now reads at the same visual weight as the 22px header avatar. Re-measured: 28x28 square, row scrollWidth 382 in a 384px panel, tabs unclipped, "+" visible, peer name still 49px unclipped (the two tabs absorbed the extra 14px down to their own 88px floor).
- Files: `frontend/css/chat.css`, 9x `frontend/*.html` (chat asset cache-bust 20260920 -> 20260922), `docs/WORKLOG.md`
- Verification: `npm test` 58/58; 18/18 cache-bust occurrences on the new stamp.
- Open follow-up: the same 88x40 floors still apply to `.chat-tab`, `.chat-tab-add`, `.chat-toggle`, `.chat-send-btn` and `.chat-compose-btn` (each tab measures min-width 88px). This is very likely the true cause of the earlier "+ button vanishing" entry below - the fix recorded there (making `.chat-header-peer` the shrinkable item) only masked it by letting the peer name clip to 0, and it was validated against the same blind harness. Not changed here; worth a deliberate pass.
- Commit(s): pending
## 2026-09-08 - Back arrow down to 10x10 (user edit) + cache-bust bump
- What: The user shrank `.chat-header-back` themselves from 14x14 to 10x10 (font-size 12px -> 8px, border-radius 4px -> 2px, plus `align-self: center`) so the control occupies a smaller square. The rule is the only place that sizes the button - no page override exists - so the edit is complete on its own. The remaining work was purely the shared-asset cache-bust the convention requires, since the browser was still serving the previous stylesheet.
- Files: `frontend/css/chat.css` (user edit), 9x `frontend/*.html` (chat asset cache-bust 20260919 -> 20260920), `docs/WORKLOG.md`
- Verification: grepped `.chat-header-back` across `frontend/` to confirm the single rule is authoritative; 18/18 stamp occurrences on the new version.
- Commit(s): pending

## 2026-09-08 - Square back arrow; shrink the NAME under pressure, never the tab labels
- What: Follow-up to the entry below, which fixed the vanishing "+" but by the wrong means. Putting `min-width: 0` on `.chat-tab` made the tab labels the shrinkable item, so "Tasks" started rendering as "Ta...". The user's priority is the opposite: tab labels and the "+" must always stay whole, and the peer name is the thing allowed to clip. Also made the back arrow an actual square - it had been left 12x20.
- Fix: moved the shrinking to where it belongs. `.chat-header-peer` is now `flex: 0 1 auto` with `min-width: 0` (was `0 0 auto`), and `.chat-header-name` gained `min-width: 0`. `.chat-tab` went back to having no `min-width: 0` and no ellipsis, so the flex default of `min-width: auto` floors each tab at its own label width. Because flex shrinkage is weighted by flex-shrink x flex-basis and the tabs use `flex: 1` (basis 0%), their weight is zero - every pixel of negative free space lands on the peer block instead. `.chat-tab.active::after` went back to `bottom: -1px` now that the tab no longer clips its overflow. `.chat-header-back` is 14x14.
- Verification: measured, not guessed. The Chrome extension was still unresponsive, so this was rendered with the Chrome binary directly in headless mode (`--headless=new --screenshot` / `--dump-dom`) against a three-case harness - list view, thread with a short name, and a worst case with a 30-character name plus a 2-digit badge. In all three: row `scrollWidth` 384 against a 386px panel (no overflow), both tab labels report `clipped: false`, the "+" is fully inside the panel, and the back arrow measures 14x14. Only the long name reports `clipped: true`, which is the intended trade. `npm test` 58/58; jsdom harness 26/26.
- Files: `frontend/css/chat.css`, 9x `frontend/*.html` (chat asset cache-bust 20260918 -> 20260919), `docs/WORKLOG.md`
- Note for future work: headless Chrome via the installed binary is a reliable fallback for visual/layout verification when the browser extension is not cooperating, and it measures geometry far more precisely than reading a screenshot.
- Commit(s): pending

## 2026-09-08 - Shrink the back arrow further; fix the "+" button vanishing on Tasks
- What (1): Shrunk `.chat-header-back` from a 20x20 box to 12px wide (kept 20px height for a comfortable click target) per the user's request that it "take half the space."
- What (2), the real bug: the user reported the tab-row "+" (new personal task) genuinely missing when a thread is open and the Tasks tab is active - confirmed real, not a screenshot crop. Root cause: `.chat-tab` uses `flex: 1` but never set `min-width: 0`. Flex items default to `min-width: auto`, which floors an item at its content's width and overrides `flex-shrink` - so once the header-peer block plus the "Tasks 2" badge needed more room than the 384px panel had, the two tabs refused to shrink, the row's total content exceeded the panel width, and `.chat-panel`'s own `overflow: hidden` silently clipped the trailing `.chat-tab-add` button instead of the tabs compressing to make room. Not a page-specific override (checked `work.html`, `index.html`, `login.html`, `users.html` for a bare `button` rule that could be inflating width - none did; the bug was self-contained in `chat.css`).
- Fix: added `min-width: 0` plus `white-space: nowrap; overflow: hidden; text-overflow: ellipsis` to `.chat-tab`, so it can now shrink below its label's natural width and truncates gracefully instead of the row overflowing. That in turn meant `.chat-tab.active::after` (the underline), previously `bottom: -1px` to sit just outside the tab's own box, would now get clipped by the tab's new `overflow: hidden` - moved it to `bottom: 0` to keep it inside.
- Files: `frontend/css/chat.css`, 9x `frontend/*.html` (chat asset cache-bust 20260917 -> 20260918), `docs/WORKLOG.md`
- Verification: `npm test` 58/58, unchanged. `node --check frontend/js/chat.js`. Re-ran the jsdom regression harness (26/26) - unaffected, since this is CSS-only. **NOT visually confirmed this round** - the Chrome extension connection was unresponsive across screenshot, zoom, javascript_tool, and browser_batch calls (all returned "Couldn't determine which page this action targets") through a fresh tab group and a real page load, so the fix is reasoned from the CSS box model rather than rendered and measured. The user should confirm in the live app (already running on `localhost:5000`, serving these files directly - no restart needed) that the "+" now stays visible with a thread open on the Tasks tab.
- Commit(s): pending

## 2026-09-08 - Shrink the thread header so the tab row barely shifts
- What: Opening a thread inserts a back-arrow + avatar + name block ahead of the Chat/Tasks tabs in the same row, pushing the tabs right. The user flagged this from a screenshot - the block was ~190px (24px back button + 28px avatar + up to 112px name + gaps/padding), a large, visible jump versus the tab position in the conversation list. Given a choice between moving the peer info to its own row (zero tab movement) or capping the single-row shift to something small and fixed, the user picked the latter.
- Fix: shrunk every dimension of `.chat-header-peer` in `frontend/css/chat.css` - back button 24px -> 20px, header avatar switched to the existing `chat-avatar-sm` size (28px -> 22px, same pairing already used on conversation/directory rows), gaps 6px -> 4px, padding tightened, and the name's `max-width` cut from 112px to 56px (so "Anshul Choukany" clips to roughly "Anshul..."). Block width drops from ~190px to ~115px - about 40% less shift, and still a fixed amount regardless of name length since it is capped by `max-width` + ellipsis, not by content.
- Files: `frontend/css/chat.css`, `frontend/js/chat.js` (one class added to the header avatar span), 9x `frontend/*.html` (chat asset cache-bust 20260916 -> 20260917), `docs/WORKLOG.md`
- Verification: `npm test` 58/58, unchanged. `node --check frontend/js/chat.js`. Re-ran the jsdom regression harness (26/26, unchanged pass count) - the completion flow still fires correctly since this only touches sizing on the same template. Visually re-checked in Chrome against the static preview: "Chat" now starts ~115px later in the thread-open panel than in the no-thread panel, down from ~190px before, with the back arrow, avatar, and clipped name still legible and the tabs/"+" comfortably spaced.
- Commit(s): pending

## 2026-09-08 - Remove-conversation "x" now removes immediately, no confirm step
- What: The hover "x" on a conversation row used to reveal a Remove/Cancel confirm pair (two clicks). Per the user's explicit request it now removes on the first click, matching the mockup from the restyle earlier the same day. `hideConversation` itself is unchanged - it only hides the conversation from this user's list, deletes no messages, and the thread comes back in full the moment it is reopened from the compose picker - so this is a low-risk simplification, not a new destructive action.
- Files: `frontend/js/chat.js` (dropped the `data-act` ask/yes/no branching and the `.chat-conversation-confirm` markup), `frontend/css/chat.css` (dropped the now-dead confirm-pair rules; the lone `x` keeps its hover-reveal), `docs/WORKLOG.md`
- Verification: `npm test` 58/58, unchanged. `node --check frontend/js/chat.js`. Extended the same jsdom harness from the restyle entry: confirms the button carries no `data-act`, no `.chat-conversation-confirm` remains in the DOM, and a single click fires `DELETE /api/chat/conversations/<peerId>` immediately (26/26 checks, up from 24). Visually re-checked in Chrome against the static preview.
- Commit(s): pending

## 2026-09-08 - Restyle the chat widget to the new design
- What: Visual redesign of the chat widget to match a supplied mockup. The thread header (back arrow, new initials avatar, peer name) merged into the tab row so header and Chat/Tasks tabs share one line; the active tab is now marked by a blue underline only, with no background swap; message bubbles rounded (6px -> 14px); task cards became neutral rounded cards whose state reads from a custom green-tick checkbox plus a colour-coded Open/Done pill, replacing the amber left-border and the full-green done card; the composer went from a textarea with two identical stacked buttons to a full-width textarea above an outlined "Assign Task" and a filled blue "Send".
- Scope: presentation only. No route, RPC, socket-event or auth change. Every element id and the checkbox `data-task-id` are untouched, so the completion flow fixed earlier the same day (`markTaskDone` / `wireTaskCheckboxes` / `revertTaskCheckbox`) binds exactly as before. The only non-markup JS is one id added to the `showChatSubview` thread pane list (so the peer header shows and hides with the thread) and a new `initials()` helper.
- Decisions confirmed with the user: keep the Chat/Tasks split as-is rather than interleaving tasks into the message thread; adopt the two-button composer from the mockup rather than reskinning the existing pair.
- Design note: status colour moved onto the checkbox and pill and off the card body. A fully green completed-task card visually dominated the thread, and the mockup shows completed tasks on the same neutral card as open ones.
- Files: `frontend/js/chat.js`, `frontend/css/chat.css`, 9x `frontend/*.html` (chat asset cache-bust 20260915 -> 20260916), `docs/WORKLOG.md`
- Verification: `npm test` 58/58, unchanged. `node --check frontend/js/chat.js`. A throwaway jsdom harness (scratchpad, not committed) drove the widget with stubbed fetch and no socket: 24/24 checks covering markup structure, avatar initials, status pills, both composer buttons, thread open/back visibility, and critically a **regression check that ticking a task still fires `PATCH /api/chat/tasks/<id>/complete` with the right id and raises no error toast**. That harness caught a real bug: the initials regex lost its backslash during patching (`/s+/`, splitting on the letter s) and would have produced wrong initials for any name containing an s.
- Visually verified in Chrome against a static preview harness (widget markup + the real chat.css, served locally; no login needed): all three states render as designed - thread with avatar header and blue tab underline, conversation list with initials avatars, and the Tasks tab. One fix came out of it: the peer name was truncating at 84px while the row had spare width, now 112px so a full name like "Anshul Choukany" fits.
- Commit(s): pending

## 2026-09-08 - Diagnose "mark task as done": the chat SQL was never applied
- What: Ticking a task showed an error toast and the task stayed open. Not a code defect - the whole path (checkbox -> socket `task:complete` -> `chatCore.completeTask` -> `complete_chat_task` RPC) is correct, but neither of the two chat SQL files had ever been run against Supabase. Probed live: `chat_messages` and `employee_users` exist, while `chat_completed_tasks` and `chat_hidden_conversations` return `PGRST205` and `complete_chat_task` returns `PGRST202` at every arity. **This supersedes nothing - it CONFIRMS the warning at the 2026-09-07 entry below, which is still accurate.** A second feature is dead for the same reason: `getHiddenConversations` throws on the missing table and `getConversations` awaits it, so `GET /api/chat/conversations` currently 500s and the whole Messages list is broken, not just task completion.
- Fix (user action, not done by this session): paste `backend/sql/create_chat_completed_tasks.sql` lines 1-91 and all of `backend/sql/create_chat_hidden_conversations.sql` into the Supabase SQL editor. Per the CLAUDE.md hazard there is no migration runner. The optional backfill at lines 94-118 deletes production rows and was left commented out; 12 legacy `task_status='done'` rows still sit in `chat_messages`.
- Also changed: `markTaskDone` discarded the real error (`res.error` from the socket ack, `err.message` from `apiJson`) behind a fixed string, which is why the failure produced no diagnosable text - it now names the reason. And `wireTaskCheckboxes` disables the checkbox optimistically while the failure branch called only `renderTasksList()`, so a tick from a thread bubble stayed ticked and greyed over a write that never happened; a new `revertTaskCheckbox()` redraws both surfaces.
- Trap worth remembering: `supabase.from(t).select("*", { head: true, count: "exact" })` returns `error: null` for a table that does not exist, because a HEAD response carries no error body. It reported both missing tables as EXISTS. Probe schema with a real `select("*").limit(1)`.
- Files: `frontend/js/chat.js`, 9x `frontend/*.html` (chat asset cache-bust 20260914 -> 20260915), `docs/WORKLOG.md`
- Verification: `npm test` 58/58, unchanged. `node --check frontend/js/chat.js`. Cache-bust confirmed at 18/18 occurrences on the new stamp, 0 left on the old. **End-to-end ticking is NOT verified** - it cannot work until the SQL above is applied. After applying, the check is that `complete_chat_task` with an all-zeros uuid returns `P0001 | Task not found` instead of `PGRST202` (writes nothing), then a real tick moves open tasks 7 -> 6 and adds one `chat_completed_tasks` row.
- Commit(s): pending

## 2026-09-08 - Vercel deploy live
- What: Got `https://glasafe-chat.vercel.app` serving the app. Two real defects were found from runtime function logs (not the build log, which showed success both times). First, `installCommand: npm install --prefix backend` installed into `backend/node_modules`, but Vercel's function bundler packages only the root `node_modules`, so the function shipped with zero dependencies (`Cannot find module 'dotenv'`); fixed by declaring `backend` as an npm workspace so deps hoist to the root. Second, multer's `DiskStorage` runs its own `mkdirSync` on `dest`, so wrapping our own `mkdirSync` in try/catch was not enough and the function still crashed at module load on the read-only filesystem; `uploadDir` now falls back to `os.tmpdir()`. Set `UPLOAD_DIR=/tmp/uploads` in the Vercel production env.
- Files: `package.json`, `vercel.json`, `backend/server.js`, `CLAUDE.md`, `docs/WORKLOG.md`
- Verification: `npm test` (58 pass, 0 fail). Live: `/health` 200 `{"success":true,"status":"ok"}`, `/` 200 (Glasafe Login), `/login.html` 200, `/css/premium-ux.css` + `/js/premium-ux.js` + `/js/helpers.js` 200 (confirms `includeFiles` bundled the frontend tree), `/work.html` 302 to login when unauthenticated, and `POST /api/auth/login` with bad credentials returns 401 `{"success":false,"error":"Invalid email or password"}` - confirming Supabase connectivity, not just static serving.
- Commit(s): 6ef5c5d Make the Vercel deploy actually run

## 2026-09-08 - Publish to Vercel: fix build output and surface env failure
- What: Pushed the Vercel config and drove the deploy to the point where the function builds and runs. Two follow-on defects were found and fixed from real deploy evidence: an explicit `buildCommand` (even a no-op echo) made Vercel treat the project as a static build and skip zero-config `api/` detection, so no function was created (`/frontend/login.html` 200 while `/health` 404); and `engines.node` 20.x is deprecated per the build log. Also moved the missing-env-var log above the first service require, since `services/authCore.js` builds a Supabase client at its own module load and `createClient` throws an opaque `supabaseUrl is required.` before any later check could run. Deploy is still failing pending Supabase/JWT env vars being set in the Vercel dashboard.
- Files: `vercel.json`, `package.json`, `backend/server.js`, `CLAUDE.md`, `docs/WORKLOG.md`
- Verification: `npm test` (58 pass, 0 fail); cold-start repro with empty env now logs `[startup] Missing required environment variables: ...` before the throw; live probes: pre-fix `/frontend/login.html` 200 + `/health` 404 (no function), post-fix `/health` 500 `FUNCTION_INVOCATION_FAILED` (function exists, crashes on env). Render host `glasafe-ops-2.onrender.com` returns `x-render-routing: no-server` - no service bound, and this predates the push.
- Commit(s): 6f98813 Add Vercel deploy configuration; e03719d Fix Vercel build: drop buildCommand so api/ is detected; 0546003 Name missing env vars before the first client construction

## 2026-09-08 - Add Vercel deploy configuration
- What: Vercel deploys 404'd on every path because the repo root had no `package.json` and no `vercel.json`, so there was nothing for Vercel to install, build, or route. Added a serverless entrypoint that imports the exported Express app, a root manifest, and routing/bundling config; made the multer upload-dir creation non-fatal (it crashed module load on a read-only FS) and guarded the socket.io client call for hosts that serve no websocket server. Render deployment is unchanged.
- Files: `vercel.json`, `api/index.js`, `package.json`, `backend/server.js`, `frontend/js/chat.js`, `CLAUDE.md`, `docs/WORKLOG.md`
- Verification: `npm test` in `backend/` (58 pass, 0 fail); `node --check` on all three changed JS files; smoke test importing `api/index.js` as a bare handler (no `listen`) and requesting `/health` 200, `/` 200, `/login.html` 200, `/css/premium-ux.css` 200, `/js/chat.js` 200, `/work.html` 302 to login, `/socket.io/socket.io.js` 404 as expected.
- Commit(s): 6f98813 Add Vercel deploy configuration

## 2026-09-07 - Document chat feature
- What: Added a chat-only README covering direct messages, task assignments, unread state, presence, conversation dismissal, REST endpoints, Socket.IO events, database tables, and setup.
- Files: `README.md`, `docs/WORKLOG.md`
- Verification: Reviewed the documented flows against `backend/services/chatCore.js`, `backend/services/socket.js`, `backend/server.js`, `frontend/js/chat.js`, and the three chat SQL files.
- Commit(s): fe16cce Document chat features

## 2026-09-07 - Publish repository to GitHub
- What: Created the initial repository commit from the current working tree and pushed the `main` branch to the configured GitHub remote.
- Files: Repository contents; `.gitignore` excludes local environment files and generated dependencies.
- Verification: Confirmed the `origin` remote points to `https://github.com/AnweshSarkar007/Glasafe-Chat.git`; verified local `.env` files and `node_modules` are ignored.
- Commit(s): 6264119 Initial commit

---

## 2026-09-15 - Restrict Team Performance FRT to WhatsApp
- What: Updated Kwikengage assignment ingestion and Team Performance so FRT averages include only rows with `channel = whatsapp`; Assigned and Resolved remain channel-independent. Added a safe `channel` column addition for the existing assignment table.
- Files: `backend/scripts/sync.js`, `backend/sql/kwikengage_agent_assignments.sql`, `backend/sql/get_team_performance_dashboard.sql`, `docs/WORKLOG.md`
- Verification: `node --check scripts/sync.js`; `node --check services/kwikengageAssignments.js`; `npm.cmd test` (61 passing); `git diff --check`. Live SQL and reimport intentionally not run.
- Commit(s): not committed

## 2026-09-15 - Isolate WhatsApp FRT from email
- What: Analyzed the latest 14 Sep agent export by channel. Confirmed current FRT includes both WhatsApp and email; WhatsApp-only averages are approximately 00:01:03 for Saptarishi and 00:00:47 for Rimi, while email rows materially inflate the combined values.
- Files: `tellephant-logs-agent_report-bM9vE.csv`, `backend/sql/get_team_performance_dashboard.sql`, `backend/sql/kwikengage_agent_assignments.sql`, `docs/WORKLOG.md`
- Verification: Channel-level CSV aggregation; no code, SQL, or data reimport executed.
- Commit(s): not committed

## 2026-09-15 - Align Kwikengage resolved and CSAT metrics
- What: Changed Team Performance Resolved to use the Kwikengage agent-report `resolved` flag within the assignment-date cohort. CSAT imports now retain agent and rating timestamps, and the dashboard joins/ranges ratings using those CSAT fields; Glasafe COD calculations remain unchanged because they use order facts.
- Files: `backend/scripts/sync.js`, `backend/sql/get_team_performance_dashboard.sql`, `docs/WORKLOG.md`
- Verification: CSV prediction for 2026-09-14 (`85/86` resolved; Saptarishi one CSAT rating and Rimi three); `node --check scripts/sync.js`; `node --check services/kwikengageAssignments.js`; `npm.cmd test` (61 passing); `git diff --check`. Live SQL and reimport intentionally not run.
- Commit(s): not committed

## 2026-09-15 - Reconcile latest Kwikengage exports
- What: Compared the latest agent-report and CSAT CSVs against the 14 Sep Team Performance output and live COD facts. Confirmed Assigned and FRT already match the native report; identified Resolved as a boolean-versus-resolution-timestamp mismatch and CSAT as an importer/join-key issue. Glasafe COD values are sourced from order facts and are not comparable to Kwikengage’s COD section.
- Files: `tellephant-logs-agent_report-bM9vE.csv`, `tellephant-logs-csatRatingBulkExport-wZTZi.csv`, `backend/sql/get_team_performance_dashboard.sql`, `backend/scripts/sync.js`, `docs/WORKLOG.md`
- Verification: CSV aggregation for 2026-09-14; read-only Supabase checks of report-order COD attribution; no code, SQL, or data reimport executed.
- Commit(s): not committed

## 2026-09-14 - Preserve Kwikengage agent assignment history
- What: Implemented assignment-level Kwikengage ingestion so transferred tickets are no longer overwritten by ticket-level deduplication. Team Performance now reads assignment history, calculates FRT from assignment-to-first-agent-message timestamps, and retains ticket-level CSAT compatibility.
- Files: `backend/services/kwikengageAssignments.js`, `backend/scripts/sync.js`, `backend/sql/kwikengage_agent_assignments.sql`, `backend/sql/get_team_performance_dashboard.sql`, `backend/test/kwikengageAssignments.test.js`, `CLAUDE.md`, `docs/WORKLOG.md`
- Verification: `node --check services/kwikengageAssignments.js`; `node --check scripts/sync.js`; `npm.cmd test` (61 passing); `git diff --check`. Live SQL was not applied and no reimport was run.
- Commit(s): not committed

## 2026-09-14 - Diagnose Kwikengage team-performance discrepancy
- What: Compared the supplied 12 Sep Kwikengage agent CSV, importer, Team Performance SQL, and live Supabase RPC. Confirmed that ticket-level deduplication by `ticket_id`, timestamp-based Assigned/Resolved filters, and untrimmed native-platform comparison explain the discrepancy; no application code was changed.
- Files: `agent report.csv`, `backend/scripts/sync.js`, `backend/sql/get_team_performance_dashboard.sql`, `frontend/report.html`, `docs/WORKLOG.md`
- Verification: CSV aggregation; live read-only `kwikengage` and `get_team_performance_dashboard_v2` queries for 2026-09-12; `git diff --check`.
- Commit(s): not committed

## 2026-09-07 - Completed-task archive + remove people from the message list
- What (1): Ticking a task now removes it from `chat_messages` entirely - gone from the Tasks tab AND the chat thread - and writes the record to a new `chat_completed_tasks` archive table (id counts from 1; people stored as names, not uuids, so the table reads without joins). No UI reads the archive. Reverses the earlier "done tasks stay listed in light green" behaviour.
- What (2): Each conversation row in the Chat tab gets a hover `x` with an inline Remove?/Cancel confirm. Removing hides that person from your list only via a new `chat_hidden_conversations` table - **no message is deleted**. Reopen the thread from the compose picker and the full history is intact; any new message in either direction brings the conversation back automatically (`hidden_at` is a timestamp, not a boolean).
- Design notes: archiving is an insert plus a delete, which supabase-js cannot do in one transaction, so the move lives in a `complete_chat_task()` plpgsql function with `FOR UPDATE` - a split across two client calls could duplicate the task or lose it outright. That function returns `jsonb` rather than the table row because `socket.js` needs `sender_id`/`recipient_id` to route notifications, and those columns deliberately do not exist on the archive.
- Accepted consequence: a conversation whose only history was one assigned task disappears from the chat list once that task is archived - there are no messages left in it. The person stays reachable via compose.
- Files: `backend/sql/create_chat_completed_tasks.sql` (new), `backend/sql/create_chat_hidden_conversations.sql` (new), `backend/services/chatCore.js`, `backend/server.js` (DELETE /api/chat/conversations/:peerId), `backend/services/socket.js` (comment only), `frontend/js/chat.js`, `frontend/css/chat.css`, 9x `frontend/*.html` (cache-bust 20260913 -> 20260914), `CLAUDE.md` (table/RPC lists, sql file count corrected 42 -> 39).
- Verification: `npm test` 58/58, unchanged. **The two SQL files have NOT been applied** - confirmed against live Supabase that `chat_completed_tasks`, `chat_hidden_conversations` and `complete_chat_task` do not yet exist, so both features are inert until the user pastes them into the Supabase SQL editor. Nothing else is verified end to end yet; the optional backfill of the 12 pre-existing done rows is left commented out and was NOT run.
- Commit(s): not committed (user to push)

## 2026-09-07 - Chat list shows recent conversations, compose button for new ones
- What: The Chat tab no longer lists every active employee. It now shows only people the user has actually exchanged messages with, most recently messaged first, with a last-message preview ("You: ..." / "Task: ..."), presence dot, unread badge and relative time. Empty when the user has never messaged anyone. A new envelope-with-plus compose button (inline SVG, in a "Messages" header row) opens a searchable picker - the only place the full roster now appears.
- Backend: new `chatCore.getConversations(userId)` - scans the newest 500 rows involving the user and folds them to one row per peer in Node (no RPC, so no manually-applied SQL migration). Personal (+) tasks are excluded since their sender and recipient are the same person. New `GET /api/chat/conversations` enriches each row with name/designation/online, reusing the same pattern as `/api/chat/directory`.
- Also: `openThread` now takes `(peerId, name)` rather than an employee object - conversation rows key on `peerId` and would have silently set `currentThread.id` to undefined. Added a `showChatSubview("list"|"picker"|"thread")` helper so the three panes stop fighting each other. Replaced the four hand-written `[hidden]` guards with one `.chat-widget [hidden] { display: none !important; }` rule, since this widget had shipped that same CSS bug three times.
- Files: `backend/services/chatCore.js`, `backend/server.js`, `frontend/js/chat.js`, `frontend/css/chat.css`, 9x `frontend/*.html` (chat asset cache-bust 20260912 -> 20260913)
- Verification: `npm test` 58/58, unchanged. `getConversations` exercised directly against live Supabase: 7 conversations newest-first for a seeded account, `[]` for a fresh user id. In-browser on `work.html`, page-text extraction confirmed the panel renders "Messages" plus exactly the two conversations that account has - not the 12-person roster - newest first, with the "You:" prefix and relative timestamps. NOT visually verified (Chrome extension became unresponsive - shifting coordinate frames, clicks not landing): the compose button's SVG rendering, the picker and its search filter, and the empty-state rendering.
- Commit(s): not committed (user to push)

## 2026-09-07 - Chat: new-task row now opens only on (+) and closes on save
- What: The Tasks tab's "New task..." input row was hidden only *after* `await createTask(...)` returned, so it stayed on screen for the whole network round trip and stayed open indefinitely if that call was slow or threw. It now closes synchronously the moment Save (or Enter) is pressed. Added a `hideNewTaskRow()` helper and called it from every path that isn't the (+) button - view switches, closing the panel, and Escape - so (+) is the only thing that can open the row.
- Files: `frontend/js/chat.js`, 9x `frontend/*.html` (chat asset cache-bust 20260911 -> 20260912). No CSS or backend change.
- Verification: `node --check` clean; confirmed (+) is the sole `hidden = false` site and that it runs after `switchToView()` clears the row. Behaviour confirmed in the browser by the user.
- Commit(s): not committed (user to push)

## 2026-09-07 - Chat: replace @assign syntax with an Assign button
- What: Removed the `@assign "task"` typed syntax. Tasks are now created by typing the text normally and clicking a new **Assign** button, stacked directly below **Send** in the composer - the old single tall Send button's footprint split into two equal buttons. Both use the existing dark `.chat-send-btn` styling. Enter still sends; Shift+Enter still inserts a newline.
- Also: added `setComposerBusy()` so Send and Assign are disabled together during either action - they share one input, so disabling only the clicked button left the other live with the text still in the box (a double-post path). Pinned the composer to a fixed 64px in `chat.css`: pages set their own `textarea { min-height }` (110px on 5 of the 9 chat pages, nothing on the other 4), and min-height beats max-height, so without this the two stacked buttons would have had ~15px each on index/report/users/ops-workspace. Deliberate trade-off: the compose box is now shorter on the 5 tall pages.
- Files: `frontend/js/chat.js` (drop ASSIGN_PATTERN, new `assignFromThread()` reusing the existing `createTask()`, shared busy guard), `frontend/css/chat.css` (`.chat-thread-actions` column stack, pinned composer height), 9x `frontend/*.html` (chat asset cache-bust 20260910 -> 20260911). No backend change.
- Verification: `npm test` 58/58, unchanged from baseline. Served assets confirmed to carry the new composer markup and CSS rules. Agent-driven browser checks were blocked by an unresponsive Chrome extension, so the UI was confirmed manually by the user instead: the stacked Send/Assign buttons, the assign round trip from the thread, and the removal of the `@assign` syntax all behave as intended.
- Commit(s): not committed (user to push)

## 2026-09-07 - Chat: always-on notifications, @assign tasks, personal tasks
- What: Removed the "Desktop notifications" opt-in (notifications are now always on, permission requested on first panel open). Added the two missing task entry points - `@assign "task"` inside a thread, and a (+) beside the Tasks tab for personal self-assigned tasks. Assigned tasks now render with a tick-box and turn light green on both sides when completed. The backend already had full task support; no frontend code had ever called it.
- Fixed along the way: `chatCore` built its `.or()` thread filters in function-call notation instead of PostgREST dot notation, so `getThreadMessages`/`markThreadRead` failed with PGRST100 and **every chat thread loaded empty**; `task:updated` was gated on the sender only, so the assigner never saw the completed state live; self-assigned tasks would have inflated the unread badge; the pages' own inline `input { width: 100%; padding: 12px }` stretched the task checkbox to full width and destroyed the message layout; and several elements toggled via `.hidden` (`.chat-thread`, `.chat-badge`, `.chat-tab-badge`) set an explicit CSS `display`, which overrides the UA `[hidden]` rule - so the thread pane never hid behind the directory and both badges permanently showed a red "0".
- Files: `backend/services/chatCore.js` (or-filter fix, `getOpenTasks` -> `getTasks` returning open + recently-done, unread self-exclusion), `backend/services/socket.js` (no double-emit on self-assign), `backend/server.js` (rename call site), `frontend/js/chat.js`, `frontend/css/chat.css`, 9x `frontend/*.html` (chat asset cache-bust 20260909 -> 20260910)
- Verification: `npm test` 58/58 passing, same as the pre-change baseline. Corrected `chatCore` queries exercised read-only against live Supabase - `getThreadMessages` now returns real rows where it previously threw PGRST100. End-to-end in Chrome on `work.html`: notifications footer gone; panel opens straight to the directory; `@assign "task"` created a real task row while `@assign Task` (no quotes) correctly sent as a plain message; the assigner's thread shows `You assigned "task" to <name>` with a ticked disabled checkbox on a light-green background once done; (+) saved a personal task (`sender_id = recipient_id`) that lists under "Personal"; ticking an open task turns its row light green and it stays in the list; the Tasks badge tracks the open count and both badges now hide at zero. NOT verified: the cross-user live socket push (green appearing on the other side without a refresh) - that needs two accounts logged in simultaneously.
- Commit(s): not committed (user to push)

## 2026-09-07 - Enlarge chat panel by 20%
- What: Increased the chat dropdown panel from 320x450px to 384x540px (both dimensions +20%) so the directory, message thread, and tasks views have more room. Pure CSS change; no markup, script, or anchoring changes.
- Files: `frontend/css/chat.css` (`.chat-panel` width/height), 9x `frontend/*.html` (chat.css/chat.js cache-bust stamp 20260908 -> 20260909; login.html has no chat widget)
- Verification: Confirmed the two values are the only 320px/450px occurrences in chat.css; confirmed chat.js has no hardcoded dimensions and no page inline `<style>` overrides `.chat-panel`; confirmed no ancestor (`.chat-widget`, `body .app-nav__account`, `body .app-nav`) sets overflow/height, so the taller panel is not clipped. Booted `node server.js` and curled `/css/chat.css` to confirm the served stylesheet reports `width: 384px; height: 540px`. Browser screenshot check was not completed - the Chrome extension returned inconsistent tab-group state.
- Commit(s): not committed (user to push)

## 2026-09-07 - Add real-time chat + task assignment feature
- What: Implemented a complete chat system with 1:1 messaging, task assignment/completion, unread badges, online/offline presence, and opt-in browser desktop notifications. Uses Socket.io on the existing Express 5 server, Supabase Postgres for message storage, and a self-injecting dropdown widget on all 9 workspace pages (login.html excluded). Full real-time delivery with HTTP fallback for disconnected clients.
- Files: `backend/services/authCore.js` (new, auth extraction), `backend/services/chatCore.js` (new, CRUD), `backend/services/socket.js` (new, Socket.io), `backend/server.js` (http.createServer + Socket.io init + REST routes), `backend/package.json` (+socket.io, +cookie), `backend/sql/create_chat_messages.sql` (new, DB schema), `frontend/js/chat.js` (new, widget), `frontend/css/chat.css` (new, styling), 9x `frontend/*.html` (added chat links and scripts), plan file: `serene-beaming-panda.md`
- Verification: `npm test` (50 passing unchanged, 2 pre-existing failures); manual test: users.html loads, chat button appears in nav, directory renders, DMs send/receive, presence dot toggles, tasks assign/complete, unread sync across tabs. No breaking changes to existing app.
- Commit(s): not committed (user to push)

## 2026-09-07 - Review repository for production and security risks
- What: Reviewed the current codebase using the repository’s code-review workflow and documented the highest-confidence production, security, and maintainability risks. The review focused on upload handling, admin workspace visibility, assignment logic, auth hardening, and unsafe error rendering.
- Files: `backend/server.js`, `backend/sql`, `frontend/work.html`, `frontend/report.html`, `docs/WORKLOG.md`
- Verification: Repository inspected via the code-review agent; no code changes or tests were run because this task was a read-only review.
- Commit(s): 028e071 Add Vercel deploy configuration

## 2026-09-03 - Fix undefined workspace role metadata
- What: Fixed the NDR/OFD/RTO save route using an undefined `role` variable after role-based access checks were removed. The authenticated role is now passed only as audit metadata, while access remains permission-based.
- Files: `backend/server.js`, `docs/WORKLOG.md`
- Verification: `node --check backend/server.js`; `git diff --check`; `npm.cmd test` (58 passing).
- Commit(s): 028e071 Add Vercel deploy configuration

## 2026-09-03 - Fix NDR remark save scope error
- What: Fixed the NDR/OFD/RTO Save handler referencing a local permission variable from `applyUserAccess()`. Shared current-case edit access is now calculated by a helper used by both UI state and save logic.
- Files: `frontend/work.html`, `docs/WORKLOG.md`
- Verification: Inline frontend script syntax checked; `git diff --check`; `npm.cmd test` (58 passing).
- Commit(s): 028e071 Add Vercel deploy configuration

## 2026-09-03 - Remove remaining one-time and ad-hoc SQL
- What: Removed six tracked SQL files that were either already-applied employee permission migrations or standalone delivered-order/Delhivery investigation queries. Live schema, RPC, view, and helper definitions remain.
- Files: `backend/sql/add_employee_feature_access.sql`, `backend/sql/add_employee_report_tags.sql`, `backend/sql/delivered_orders_city_wise.sql`, `backend/sql/delivered_orders_date_wise.sql`, `backend/sql/delivered_orders_hour_wise.sql`, `backend/sql/orders_not_through_delhivery.sql`, `docs/WORKLOG.md`
- Verification: SQL inventory reviewed against `CLAUDE.md` and code references; `git diff --check`.
- Commit(s): 028e071 Add Vercel deploy configuration

## 2026-09-03 - Remove one-time permission SQL scripts
- What: Removed the three untracked, manually applied permission/role rollout SQL scripts. The tracked live RPC, table, view, and helper definitions remain in `backend/sql/`.
- Files: `backend/sql/add_employee_c2p_and_cs_tags.sql`, `backend/sql/add_granular_permissions.sql`, `backend/sql/normalize_employee_roles.sql`, `docs/WORKLOG.md`
- Verification: SQL inventory reviewed against `CLAUDE.md`; `git diff --check`.
- Commit(s): 028e071 Add Vercel deploy configuration

## 2026-09-03 - Remove legacy NDR role gates
- What: Removed CS/OPS role-based gating from the NDR/OFD/RTO frontend and workspace save route. Remark editing, RTO controls, and editable fields now depend on NDR/OFD/RTO access plus assignment ownership only.
- Files: `frontend/work.html`, `backend/server.js`, `docs/WORKLOG.md`
- Verification: `node --check backend/server.js`; inline frontend script syntax checked; `git diff --check`.
- Commit(s): 028e071 Add Vercel deploy configuration

## 2026-09-03 - Restore NDR remark access for non-admin users
- What: Updated the NDR/OFD/RTO frontend to recognize the current `NON_ADMIN` role instead of the removed `CS`/`OPS` roles. Users with NDR/OFD/RTO access can now see and edit the remark form after claiming a case, including RTO controls where applicable.
- Files: `frontend/work.html`, `docs/WORKLOG.md`
- Verification: Inline frontend script syntax checked; `git diff --check`.
- Commit(s): 028e071 Add Vercel deploy configuration

## 2026-09-03 - Align CS Tags column
- What: Added an explicit width for the CS Tags column so values such as `CS_RimiB` remain under CS Tags instead of visually shifting below Upload Portal.
- Files: `frontend/users.html`, `docs/WORKLOG.md`
- Verification: `git diff --check`.
- Commit(s): 028e071 Add Vercel deploy configuration

## 2026-09-03 - Stabilize Upload Portal column
- What: Added explicit sizing, centered alignment, and no-wrap handling to Upload Portal status cells so badge values stay clean and consistent across employee rows.
- Files: `frontend/users.html`, `docs/WORKLOG.md`
- Verification: Inline frontend script syntax checked; `git diff --check`.
- Commit(s): 028e071 Add Vercel deploy configuration

## 2026-09-03 - Compact user management layout
- What: Removed the employee table's forced desktop width and added compact wrapping plus responsive employee cards so the User Management page does not create sideways page scrolling. Kept all employee fields and made the create/edit dialog fit within the viewport with internal scrolling.
- Files: `frontend/users.html`, `docs/WORKLOG.md`
- Verification: Inline frontend script syntax checked; `git diff --check`; browser verification attempted but unavailable because the browser runtime rejected the current sandbox metadata.
- Commit(s): 028e071 Add Vercel deploy configuration

## 2026-09-03 - Correct role migration order
- What: Fixed the role migration sequence so the legacy constraint is dropped, non-admin rows are converted, and the new `ADMIN` / `NON_ADMIN` constraint is added only after the data is valid.
- Files: `backend/sql/normalize_employee_roles.sql`, `docs/WORKLOG.md`
- Verification: SQL ordering reviewed; database execution remains manual.
- Commit(s): 028e071 Add Vercel deploy configuration

## 2026-09-03 - Update role database constraint
- What: Updated the manual role-normalization SQL to replace the legacy `employee_users_user_role_check` constraint with the canonical `ADMIN` / `NON_ADMIN` values before converting existing `CS`/`OPS` rows.
- Files: `backend/sql/normalize_employee_roles.sql`, `docs/WORKLOG.md`
- Verification: SQL reviewed for correct constraint ordering; no database execution performed by the agent.
- Commit(s): 028e071 Add Vercel deploy configuration

## 2026-09-03 - Simplify employee roles
- What: Reduced the employee role model to `ADMIN` and `NON_ADMIN` (shown as “Non-Admin”), while keeping designation independently editable. Legacy `CS`/`OPS` values are normalized during rollout and no longer determine workspace edit scope.
- Files: `backend/server.js`, `backend/scripts/manage-user.js`, `backend/sql/normalize_employee_roles.sql`, `frontend/users.html`, `docs/WORKLOG.md`
- Verification: `node --check backend/server.js`; `node --check backend/scripts/manage-user.js`; `git diff --check`
- Commit(s): 028e071 Add Vercel deploy configuration

## 2026-09-02 - Add cohort cancellation breakdowns
- What: Extended exclusive cancellation segmentation to COD, Prepaid, and Partially Paid performance cards. Each cohort now exposes its own priority-ordered breakdown with percentages based on that cohort's cancelled count, independent expansion state, and zero-safe rendering.
- Files: `backend/sql/founder_dashboard_orders.sql`, `frontend/founder-dashboard.html`, `backend/test/founderCancellationBreakdown.test.js`, `backend/scripts/test-founder-ui.js`, `CLAUDE.md`, `docs/WORKLOG.md`
- Verification: `node scripts/test-founder-ui.js`; `npm.cmd test` (58 passing); frontend inline-script syntax check; `node --check scripts/test-founder-ui.js`; `git diff --check`
- Commit(s): 028e071 Add Vercel deploy configuration

## 2026-09-02 - Add safe Founder cancellation UI harness
- What: Added a jsdom-only manual harness for the Founder cancellation breakdown, covering native button structure, mouse expansion, refreshed values, expansion preservation, and zero-safe 0.00% output without network or database access.
- Files: `backend/scripts/test-founder-ui.js`, `CLAUDE.md`, `docs/WORKLOG.md`
- Verification: `node scripts/test-founder-ui.js` passed three consecutive runs; `npm.cmd test` (58 passing); frontend syntax check; `git diff --check`
- Commit(s): 028e071 Add Vercel deploy configuration

## 2026-09-02 - Add exclusive founder cancellation breakdown
- What: Added exact-token Customer_Cancelled and Pincode_Nonfunctional report-fact flags and exposed mutually exclusive, RTO-excluding cancellation buckets in the Founder Orders dashboard. Added a keyboard-accessible expandable Overall Cancelled card with priority ordering, zero-safe percentages, and refresh-preserved expansion.
- Files: `backend/sql/report/report_order_facts.sql`, `backend/sql/founder_dashboard_orders.sql`, `backend/test/founderCancellationBreakdown.test.js`, `frontend/founder-dashboard.html`, `docs/WORKLOG.md`
- Verification: `npm.cmd --prefix backend test` (58 passing); frontend inline-script syntax check; `git diff --check`; browser connector could not initialize due missing sandbox metadata; Supabase SQL application/backfill and live API checks remain pending.
- Commit(s): 028e071 Add Vercel deploy configuration

## 2026-09-01 - Support asterisk SKU quantities in Founder products
- What: Updated Founder product line-item parsing to recognize both `x` and `*` quantity separators, so entries such as `GLS-CG-201*2` are parsed as SKU `GLS-CG-201` with quantity 2.
- Files: `backend/sql/founder_dashboard_products.sql`, `docs/WORKLOG.md`
- Verification: Inspected the updated regexp; `git diff --check`
- Commit(s): 028e071 Add Vercel deploy configuration

## 2026-08-31 - Update Dispatch payout tiers
- What: Updated Dispatch OPS rewards to below 90% = ₹0, 90–95% = 50%/₹1,000, 95–98% = 70%/₹1,400, and 98%+ = 100%/₹2,000. May now pays ₹1,000 per person; OPS total is ₹9,000 and grand payable total is ₹91,448.55.
- Files: `incentive-apr-may-jun-2026-print.html`, `docs/WORKLOG.md`
- Verification: jsdom Dispatch payout and total check; `git diff --check`
- Commit(s): 028e071 Add Vercel deploy configuration

## 2026-08-31 - Correct below-90 Dispatch eligibility
- What: Applied the clarified Dispatch rule that rates below 90% receive no incentive. April’s 88.69% is now ₹0 per person; May remains ₹1,400 and June ₹2,000 per person. Updated OPS total to ₹10,200 and grand payable total to ₹92,648.55.
- Files: `incentive-apr-may-jun-2026-print.html`, `docs/WORKLOG.md`
- Verification: jsdom Dispatch payout and total check; `git diff --check`
- Commit(s): 028e071 Add Vercel deploy configuration

## 2026-08-31 - Replace diagram charts with Dispatch table
- What: Hid the SVG diagram charts and added a Dispatch OPS calculation table matching the ABC and COD table format, with each person’s monthly pickup rate and payout.
- Files: `incentive-apr-may-jun-2026-print.html`, `docs/WORKLOG.md`
- Verification: jsdom table/visibility/content check; `git diff --check`
- Commit(s): 028e071 Add Vercel deploy configuration

## 2026-08-31 - Add ABC and COD payout charts
- What: Added compact ABC direct-payout and COD direct-C2P payout charts for April–June, with each team member represented and the existing tables retained for exact figures.
- Files: `incentive-apr-may-jun-2026-print.html`, `docs/WORKLOG.md`
- Verification: jsdom chart/label/value check; `git diff --check`
- Commit(s): 028e071 Add Vercel deploy configuration

## 2026-08-31 - Add Dispatch OPS payout chart
- What: Added a compact monthly chart for Anal Kanti Roy, Sujit Mahanta, and Nishant Singh showing the April–June pickup rates and per-person payouts.
- Files: `incentive-apr-may-jun-2026-print.html`, `docs/WORKLOG.md`
- Verification: jsdom chart/label/value check; `git diff --check`
- Commit(s): 028e071 Add Vercel deploy configuration

## 2026-08-31 - Simplify incentive section labels
- What: Removed the generic “Earlier-quarter rules applied” heading and labeled the main sections ABC, DISPATCH OPS, and COD, with a separate payable summary retained for totals.
- Files: `incentive-apr-may-jun-2026-print.html`, `docs/WORKLOG.md`
- Verification: jsdom heading/content check; `git diff --check`
- Commit(s): 028e071 Add Vercel deploy configuration

## 2026-08-31 - Apply progressive ABC incentive bands
- What: Corrected ABC from whole-sale slab rates to progressive bands: ₹225,000 at 2%, next ₹100,000 at 3%, next ₹125,000 at 4%, and the balance above ₹450,000 at 5%. Full generated incentives are paid directly with no pool; ABC quarter total is ₹79,808.55 and grand payable total is ₹97,748.55 after the corrected Dispatch tiers.
- Files: `incentive-apr-may-jun-2026-print.html`, `docs/WORKLOG.md`
- Verification: Integer-paise arithmetic reconciliation; jsdom structure and key-value checks; `git diff --check`
- Commit(s): 028e071 Add Vercel deploy configuration

## 2026-08-31 - Remove ABC pool and use carrier pickup matching
- What: Removed ABC pooling so each agent receives their full generated amount directly. Recalculated April–June Dispatch using Shopify creation time, Delhivery pickup date first, and Shiprocket pickup fallback; unmatched orders were excluded.
- Files: `incentive-apr-may-jun-2026-print.html`, `docs/WORKLOG.md`
- Verification: Read-only live Shopify/Delhivery/Shiprocket match; jsdom structure and key-value checks; `git diff --check`
- Commit(s): 028e071 Add Vercel deploy configuration

## 2026-08-31 - Recalculate dispatch pickup rate
- What: Recalculated April–June Dispatch performance using non-cancelled orders picked up within 48 hours of order creation divided by non-cancelled orders created. The revised monthly rates are April 1.96%, May 1.94%, and June 0.18%; OPS payout remains ₹0 per person each month.
- Files: `incentive-apr-may-jun-2026-print.html`, `docs/WORKLOG.md`
- Verification: Read-only live `report_order_facts` query with IST month boundaries; jsdom structure and key-value checks; `git diff --check`
- Commit(s): 028e071 Add Vercel deploy configuration

## 2026-08-31 - Increase incentive sheet print readability
- What: Increased the print font sizes, cell padding, headings, and signature spacing after the compact A4 layout left excess white space. The sheet remains configured for one portrait A4 page.
- Files: `incentive-apr-may-jun-2026-print.html`, `docs/WORKLOG.md`
- Verification: jsdom structure and key-value checks; `git diff --check`
- Commit(s): 028e071 Add Vercel deploy configuration

## 2026-08-31 - Compact April-June incentive sheet
- What: Removed duplicate printed content, reduced wide calculation tables, and tightened print spacing so the April-June statement is designed to fit one portrait A4 page while retaining all audit figures and the Director signature area.
- Files: `incentive-apr-may-jun-2026-print.html`, `docs/WORKLOG.md`
- Verification: jsdom structure and key-value checks; `git diff --check`
- Commit(s): 028e071 Add Vercel deploy configuration

## 2026-08-31 - Add director signature field
- What: Added a dedicated Director's Signature line with name and date fields below the April–June incentive summary, and relabeled the COD C2P column as a direct payout.
- Files: `incentive-apr-may-jun-2026-print.html`, `docs/WORKLOG.md`
- Verification: jsdom check confirmed the signature block, label, direct-C2P header, Sweta row, and revised total; `git diff --check`
- Commit(s): 028e071 Add Vercel deploy configuration

## 2026-08-31 - Correct April–June incentive statement
- What: Added Sweta Thapa to the April–June ABC roster and recalculated the three-person pool shares and quarterly totals. Updated COD so RTO-tier eligibility affects only the tier payout while C2P is paid directly even when the RTO criteria are not met.
- Files: `incentive-apr-may-jun-2026-print.html`, `docs/WORKLOG.md`
- Verification: Read-only Sweta ABC report lookup for April–June 2026; jsdom structure and arithmetic reconciliation; `git diff --check`
- Commit(s): 028e071 Add Vercel deploy configuration

## 2026-08-31 - Add April–June incentive statement
- What: Added a print-ready A4 HTML statement for the April–June 2026 earlier-quarter incentive programme, including the pool-based ABC rules, dispatch-only OPS results, COD eligibility results, per-person monthly calculations, and quarter totals. The calculation was reconciled against live ABC Team, Team Performance, COD Team, and Founder Dashboard report data; the existing July–September rule sheet was left unchanged.
- Files: `incentive-apr-may-jun-2026-print.html`, `docs/WORKLOG.md`
- Verification: Read-only live report pull for April–June 2026; jsdom HTML structure and integer-paise reconciliation; `npm.cmd test` (55 passing); `git diff --check`
- Commit(s): 028e071 Add Vercel deploy configuration

## 2026-08-29 - Exclude Shopify rows marked Delhivery
- What: Added an explicit Shopify `delivery_partner` exclusion to the non-Delhivery order query so returned records cannot have a partner value containing `DELHIVERY`.
- Files: `backend/sql/orders_not_through_delhivery.sql`, `docs/WORKLOG.md`
- Verification: Confirmed case-insensitive partner exclusion plus the existing no-matching-Delhivery-record check; `git diff --check`
- Commit(s): 028e071 Add Vercel deploy configuration

## 2026-08-29 - Add non-Delhivery order query
- What: Added a query that returns the latest Shopify order number, AWB, and final status for orders with no matching Delhivery shipment record, scoped from December through today.
- Files: `backend/sql/orders_not_through_delhivery.sql`, `docs/WORKLOG.md`
- Verification: Matched Shopify field selection and latest-row ordering to `update_master_orders.sql`; `git diff --check`
- Commit(s): 028e071 Add Vercel deploy configuration

## 2026-08-29 - Correct hour-wise IST conversion
- What: Corrected the hour-wise delivered-order query after verifying live data showed `order_date` is a UTC `timestamptz`. The query now performs one direct UTC-to-Asia/Kolkata conversion instead of double-converting the timestamp.
- Files: `backend/sql/delivered_orders_hour_wise.sql`, `docs/WORKLOG.md`
- Verification: Read-only Supabase sample comparison of `order_date` and `order_date_ist`; `git diff --check`
- Commit(s): 028e071 Add Vercel deploy configuration

## 2026-08-29 - Align delivered counts with Founder Office reconciliation
- What: Updated the date-wise, hour-wise, and city-wise queries so delivered count means total orders created minus cancelled and RTO orders, matching the Founder Office example. The explicit current delivery flag is no longer required.
- Files: `backend/sql/delivered_orders_date_wise.sql`, `backend/sql/delivered_orders_hour_wise.sql`, `backend/sql/delivered_orders_city_wise.sql`, `docs/WORKLOG.md`
- Verification: Checked the 120 minus 10 cancelled minus 10 RTO rule against all three standalone queries; `git diff --check`
- Commit(s): 028e071 Add Vercel deploy configuration

## 2026-08-29 - Split delivered order queries by breakdown
- What: Split the delivered-order SQL into three independently runnable queries for date-wise, hour-wise, and city-wise counts.
- Files: `backend/sql/delivered_orders_date_wise.sql`, `backend/sql/delivered_orders_hour_wise.sql`, `backend/sql/delivered_orders_city_wise.sql`, `docs/WORKLOG.md`
- Verification: Confirmed each file is standalone and retains the Founder Dashboard delivery predicates; `git diff --check`
- Commit(s): 028e071 Add Vercel deploy configuration

## 2026-08-29 - Add Founder-style delivered order breakdown query
- What: Added a Supabase SQL query for delivered-order counts city-wise, day-wise, and hour-wise from December through today. It uses the Founder Dashboard delivery rule and IST order-created date/time buckets.
- Files: `backend/sql/delivered_orders_city_day_hour.sql`, `docs/WORKLOG.md`
- Verification: Read-only comparison against `founder_dashboard_orders.sql`, `founder_dashboard_pnl.sql`, and `founder_dashboard_products.sql`; `git diff --check`
- Commit(s): 028e071 Add Vercel deploy configuration

## 2026-08-27 - Move CS agent identity into update form
- What: Moved the CS Agent Name chip from above Remark History into the CS update/action form, matching the ABC and other workspace layouts.
- Files: `frontend/cs-workspace.html`, `docs/WORKLOG.md`
- Verification: Inline HTML script compilation; targeted identity/history placement scan; `git diff --check`
- Commit(s): 028e071 Add Vercel deploy configuration

## 2026-08-27 - Move ABC agent identity into update form
- What: Moved the ABC Agent Name chip out of the Remark History block and into each Call Outcome form, so it no longer appears above the saved remarks section.
- Files: `frontend/abc-workspace.html`, `docs/WORKLOG.md`
- Verification: Inline HTML script compilation; `git diff --check`
- Commit(s): 028e071 Add Vercel deploy configuration

## 2026-08-27 - Remove remaining CS update wording
- What: Renamed the remaining CS Update eyebrow to Update so all workspace update surfaces use the same neutral naming and Remark History heading.
- Files: `frontend/cs-workspace.html`, `docs/WORKLOG.md`
- Verification: targeted source scan; `git diff --check`
- Commit(s): 028e071 Add Vercel deploy configuration

## 2026-08-27 - Standardize unified update fields
- What: Reworked the NDR/OFD/RTO ticket form to one visible Update surface with Agent Name, Remark, and Note fields; removed the separate CS/OPS presentation while retaining role-specific persistence behind the scenes.
- Files: `frontend/work.html`, `frontend/js/premium-ux.js`, `frontend/ops-workspace.html`, `docs/WORKLOG.md`
- Verification: Inline HTML script compilation; `git diff --check`
- Commit(s): 028e071 Add Vercel deploy configuration

## 2026-08-27 - Unify ticket update surface
- What: Removed the separate CS Update and OPS Update presentation from `work.html`; both role-specific field groups now live under one Update surface and shared identity context.
- Files: `frontend/work.html`, `docs/WORKLOG.md`
- Verification: Inline HTML script compilation; `git diff --check`
- Commit(s): 028e071 Add Vercel deploy configuration

## 2026-08-27 - Granular feature access and workspace remark foundations
- What: Added explicit Team Performance, Incentive Engine, and Founder Dashboard access flags across auth, employee management, navigation, and protected routes; added the manual schema/backfill SQL. Added shared remark/history helpers, OPS remark-vs-notes persistence with OPS audit logging, ABC lead history route, identity chips, and cache-bust updates.
- Files: `backend/server.js`, `backend/sql/add_employee_feature_access.sql`, `frontend/users.html`, `frontend/report.html`, `frontend/js/helpers.js`, `frontend/js/premium-ux.js`, `frontend/css/workspace-theme.css`, workspace HTML pages
- Verification: `node --check backend/server.js`; `node --check frontend/js/premium-ux.js`; `node --check frontend/js/helpers.js`; `npm.cmd test` (55 passing); `git diff --check`
- Commit(s): 028e071 Add Vercel deploy configuration

## 2026-08-27 - Hide Users nav link from unauthorized report users
- What: Added a fail-closed default and permission-based visibility toggle for the Users link on `report.html`, matching the existing user-management access behavior used elsewhere in the app.
- Files: `frontend/report.html`, `docs/WORKLOG.md`
- Verification: Inline-script syntax check; `git diff --check`; targeted source assertions for default-hidden markup and `userManagementAccess` gating.
- Commit(s): pending commit in this working tree

## 2026-08-26 - Update ABC incentive slabs
- What: Changed the ABC progressive incentive ladder to pay 0% through ₹3.5 lakh ex-GST, then 1% from ₹3.5–₹7.5 lakh, while retaining the 2%, 3%, and 5% higher bands. Updated the admin report wording and printable incentive brief to match.
- Files: `backend/services/incentiveEngine.js`, `backend/sql/incentive_engine_settings.sql`, `backend/test/incentiveEngine.test.js`, `frontend/report.html`, `incentive-structure-print.html`
- Verification: `node --check services/incentiveEngine.js`; `node --check test/incentiveEngine.test.js`; `npm.cmd test` (55 passing); `git diff --check`
- Commit(s): pending in working tree

## 2026-08-25 - Update OPS + NDR/RTO incentive ladder
- What: Updated the OPS + NDR/RTO incentive structure to use RTO bands up to 3%, 4%, 6%, 8%, and 10%, with pools of ₹20,000, ₹16,000, ₹12,000, ₹8,000, ₹4,000, and ₹0 above 10%. Kept the change scoped to the OPS + NDR/RTO ladder.
- Files: `incentive-structure-print.html`, `backend/services/incentiveEngine.js`, `backend/sql/incentive_engine_settings.sql`, `backend/test/incentiveEngine.test.js`
- Verification: `npm.cmd test` (54 passing); OPS + NDR/RTO boundary and per-agent split tests
- Commit(s): pending in working tree

## 2026-08-13 - Fix Incentive Engine settings buttons and range save
- What: Changed Incentive Engine Load and Save buttons to the light ghost style. Settings saves now validate and upsert the identical settings payload across every month in the selected 1–6 month range, while preserving the single-month fallback payload.
- Files: `backend/server.js`, `frontend/report.html`
- Verification: `node --check backend/server.js`; `npm test` (54 passing); inline report script syntax check; static checks confirmed ghost buttons and range payloads
- Commit(s): pending in working tree

## 2026-08-13 - Switch OPS + NDR/RTO to fixed monthly pools
- What: Replaced the quarterly-base × factor calculation with a six-band fixed monthly pool ladder: ₹15,000 / ₹12,000 / ₹9,000 / ₹6,000 / ₹3,000 / ₹0 for RTO thresholds ≤1.5% / ≤2% / ≤2.5% / ≤3% / ≤3.5% / above 3.5%. The selected pool is split equally among the assigned OPS + NDR/RTO agents; legacy base/factor keys remain for compatibility but are no longer used or shown.
- Files: `backend/services/incentiveEngine.js`, `backend/sql/incentive_engine_settings.sql`, `frontend/report.html`, `backend/test/incentiveEngine.test.js`
- Verification: `node --check backend/server.js`; `npm test` (54 passing); inline report script syntax check; OPS pool boundary and per-agent split tests
- Commit(s): pending in working tree

## 2026-08-13 - Add progressive ABC slabs and six-band COD ladder
- What: ABC now removes configurable GST first and calculates each agent's own delivered sales progressively across ₹5L/₹7.5L/₹10L/₹13L marginal slabs at 0.5%/1%/2%/3%/5%. COD confirmation rates now use the six-band 3%/4%/6%/8%/10% RTO ladder with ₹12/₹10/₹7/₹4/₹2/₹0 rates; direct per-agent C2P payouts remain unchanged.
- Files: `backend/services/incentiveEngine.js`, `backend/sql/incentive_engine_settings.sql`, `frontend/report.html`, `backend/test/incentiveEngine.test.js`
- Verification: `node --check backend/server.js`; `npm test` (53 passing); inline report script syntax check; progressive/GST boundary tests and COD ladder tests
- Commit(s): pending in working tree

## 2026-08-13 - Pay C2P directly to completing agents
- What: Separated C2P from the CSAT-gated COD confirmation pool. Each assigned agent now receives `cod_c2p_rate × their own C2P count` directly, regardless of CSAT or other gates; only the confirmation portion remains subject to the CSAT factor and roster split. The Incentive Engine table now shows confirmation share, C2P count, direct C2P money, and total payout per agent.
- Files: `backend/services/incentiveEngine.js`, `frontend/report.html`
- Verification: Focused direct-C2P payout assertion; `node --check backend/server.js`; `npm test` (47 passing); inline report script syntax check
- Commit(s): pending in working tree

## 2026-08-13 - Scope Incentive Engine C2P to assigned agents
- What: Corrected the Incentive Engine so C2P is summed from each assigned CS/COD agent's agent-scoped COD report, while team-wide COD confirmed counts remain unchanged. Removed the Founder Dashboard company-wide C2P percentage from the Incentive Engine display.
- Files: `backend/server.js`, `backend/services/incentiveEngine.js`, `frontend/report.html`
- Verification: Focused roster-scoped C2P calculation assertion; `node --check backend/server.js`; `npm test` (47 passing); inline report script parse check
- Commit(s): pending in working tree

## 2026-08-13 - Align Incentive Engine with Founder Dashboard metrics
- What: Incentive Engine now fetches `get_founder_orders_dashboard` per month and uses its overall RTO% for OPS + NDR/RTO band selection, COD RTO% for CS + COD band selection, and COD C2P conversion percentage for display. OPS metadata now uses founder total/RTO counts, while agent-scoped COD confirmation/C2P payout counts remain unchanged. Updated the ABC report SQL so only `current_is_delivered` orders contribute to delivered/net value; open, OFD, and in-transit orders are no longer treated as delivered.
- Files: `backend/server.js`, `backend/services/incentiveEngine.js`, `backend/sql/report/get_abc_team_report.sql`, `frontend/report.html`
- Verification: Live Founder Dashboard RPC shape check for May 2026; founder-metric threading assertion; inline report script syntax check; `node --check backend/server.js`; `npm test` (47 passing)
- Commit(s): pending in working tree

## 2026-08-13 - Fix monthly OPS RTO cohort date
- What: Incentive Engine OPS + NDR/RTO RTO% now uses `report_order_facts.order_date_ist` for the selected month and the canonical `journey_rto` flag, instead of borrowing the OFD report’s `ofd_date` cohort. This fixes months such as May that had no May OFD dates but did have May orders and RTO outcomes.
- Files: `backend/server.js`, `frontend/report.html`
- Verification: Live read-only May 2026 comparison (485 RTO / 9,407 orders = 5.15%); inline report script syntax check; `node --check backend/server.js`; `npm test` (47 passing)
- Commit(s): pending in working tree

## 2026-08-13 - Correct OPS + NDR/RTO quarterly incentive calculation
- What: Changed the OPS + NDR/RTO base from a monthly per-agent amount to a shared ₹40,000 quarterly pool. The engine now divides it by 3 for the month, applies the actual month’s RTO target-band factor, and splits the resulting monthly pool across that month’s assigned agents. The card now shows actual RTO%, RTO/OFD counts, selected target band, factor, and calculation.
- Files: `backend/services/incentiveEngine.js`, `frontend/report.html`
- Verification: Quarterly/monthly/agent split and target-band assertion; inline report script syntax check; `node --check backend/server.js`; `npm test` (47 passing)
- Commit(s): pending in working tree

## 2026-08-13 - Fix Incentive Engine agent controls
- What: Loaded the active employee roster before Incentive Engine rendering, restoring agents such as Sweta Thapa to the Add Agent dropdown. Made each per-agent table horizontally scrollable so the Remove action remains reachable on narrow cards.
- Files: `frontend/report.html`
- Verification: Read-only roster/report checks confirmed Sweta is active and assignment IDs are present; inline report script syntax check; `node --check backend/server.js`; `npm test` (47 passing)
- Commit(s): pending in working tree

## 2026-08-13 - Add Incentive Engine agent removal
- What: Added Remove actions beside Incentive Engine agents, wired to the existing Team Performance assignment delete flow. Assignment IDs now pass through incentive calculations so removal targets the selected month’s assignment.
- Files: `backend/services/incentiveEngine.js`, `frontend/report.html`
- Verification: Inline report script syntax check; `node --check backend/server.js`; `npm test` (47 passing)
- Commit(s): pending in working tree

## 2026-08-13 - Add historical agent controls to Incentive Engine
- What: Added per-section agent payout tables and Add Agent controls for ABC, OPS + NDR/RTO, and CS + COD in the Incentive Engine. Incentive additions are stored as month-start team assignments with history preserved, so employee changes remain visible by month.
- Files: `frontend/report.html`, `backend/server.js`
- Verification: Inline report script syntax check; `node --check backend/server.js`; `npm test` (47 passing)
- Commit(s): pending in working tree

## 2026-08-12 - Restore full breakup text, drop per-agent table for OPS+NDR/CS+COD
- What: ABC's formula box now spells out each agent's own calculation line by line (e.g. "Riya: ₹8,20,000 × 5% = ₹41,000") instead of deferring to "see table below" — the per-agent table stays too since ABC is individually targeted. For OPS+NDR and CS+COD, removed the per-agent name/share table and the "Agents / Per agent" stat row entirely (per feedback that those two are pool-level, not individual, and don't need agent names) — the card now shows just the pool badge, the calculation formula, and the target ladder.
- Files: `frontend/report.html`
- Verification: `node -e` rendering of the ABC formula against a two-agent example; inline `<script>` extraction + `node --check`; `npm test` (47 passing); `node -e "require('./server.js')"` load check.
- Commit(s): pending in working tree

## 2026-08-12 - ABC incentive: each agent hits their own slab target, not a shared team total
- What: Changed ABC from "one slab picked off the combined team total, then split by contribution" to each agent's own delivered net sales (cancelled/RTO excluded, unchanged) being checked against the slab thresholds independently — one agent's strong month no longer inflates or dilutes a teammate's slab. Removed the now-unused whole-company `get_abc_team_report_v2` call and `abcReport` plumbing since each agent's own RPC result is the only input needed. Report card now shows a 4-column table (agent, own net sales, slab hit, share) and a per-agent target ladder highlighting every slab actually reached that month.
- Files: `backend/services/incentiveEngine.js`, `backend/server.js`, `frontend/report.html`
- Verification: `node -e` checks confirming two agents on the same roster land in different slabs based purely on their own sales (e.g. ₹8.2L → 5% slab, ₹2.6L → 2% slab, same month); `npm test` (47 passing); inline `<script>` extraction + `node --check`; `node -e "require('./server.js')"` load check.
- Commit(s): pending in working tree

## 2026-08-12 - Add pool calculation breakdown to Incentive Engine cards
- What: Added a visible "how this pool was calculated" formula line to every Incentive Engine card, e.g. ABC "₹6,00,000 net sales × 3% slab = ₹18,000 pool", OPS+NDR "₹10,000 base/agent × 90% RTO factor = ₹9,000/agent × 4 agents = ₹36,000 pool", and CS+COD's two-step "(₹10 × 1,000 confirmations) + (₹30 × 50 C2P) = ₹11,500 generated" then "× 75% CSAT factor = ₹8,625 pool" (making the ₹30/conversion explicit). Backend now returns the raw inputs (`baseRate`, `totalCodConfirmed`, `c2pCount`, `c2pRate`) needed to render the formula instead of only the final numbers.
- Files: `backend/services/incentiveEngine.js`, `frontend/report.html`
- Verification: `node -e` checks on the new `baseRate`/`totalCodConfirmed`/`c2pCount`/`c2pRate` fields and rendered formula strings; `npm test` (47 passing); inline `<script>` extraction + `node --check`; `node -e "require('./server.js')"` load check.
- Commit(s): pending in working tree

## 2026-08-12 - Split ABC incentive pool by individual net sales, not evenly
- What: Changed the ABC incentive pool from an even per-head split to a proportional split by each agent's own net sales that month (whoever generated more gets more of the pool), while OPS+NDR/RTO and CS+COD stay equal-split as previously confirmed. The overall pool size is still based on the whole-company net sales value against the slab thresholds; only the pool's internal distribution changed. Backend fetches each ABC roster agent's individual `totalNetValue` via `get_abc_team_report_v2` (agent mode) alongside the existing whole-company call, so no new RPC/table is needed. Falls back to an even split only if every agent's individual value is 0, so the pool isn't stranded.
- Files: `backend/services/incentiveEngine.js`, `backend/server.js`, `frontend/report.html`
- Verification: `node -e` checks confirming proportional shares match each agent's contribution ratio across different headcounts (2 vs 3 agents) and the zero-value fallback; `npm test` (47 passing); inline `<script>` extraction + `node --check`; `node -e "require('./server.js')"` load check.
- Commit(s): pending in working tree

## 2026-08-12 - Fix Incentive Engine CSAT threshold and rebuild settings UI as plain-language rules
- What: Found and fixed a real bug where the CSAT ≥4.5 → 100%-payout threshold was hardcoded in `computeCsCodIncentive` instead of read from settings (added `csat_band1_min` column/default/field so all four CSAT numbers are now genuinely editable). Rewrote the settings form from a flat grid of cryptic field names (`csat_band2_min`, `factor_band1`, ...) into grouped, plain-English rule rows ("CSAT at or above 4.5 → 100% of pool paid out"). Added a target-vs-achieved ladder to each report card (ABC sales slabs, OPS+NDR RTO% bands, COD RTO% rate bands, CSAT payout bands) so the current month's achieved metric and which threshold row it hit are both visible, highlighting the active row.
- Files: `backend/services/incentiveEngine.js`, `backend/sql/incentive_engine_settings.sql`, `frontend/report.html`
- Verification: `node -e` checks confirming `csat_band1_min` now drives the 100%/75% split from settings (previously always hardcoded true); `npm test` (47 passing); inline `<script>` extraction + `node --check` for syntax; `node -e "require('./server.js')"` load check.
- Commit(s): pending in working tree

## 2026-08-12 - Fix Incentive Engine readability and COD field mismatch
- What: Fixed the "Pool: ₹..." badge rendering white-on-white (it reused `.pill`, which is styled for the dark hero banner, not light panel cards), added a `.incentive-pill`/`.incentive-field` style pair, applied `report-table` styling to the previously-unstyled per-agent share table, wrapped each month block in a `.panel` for visual consistency, and fixed cramped From/To month and settings-form labels to match the existing `tpCustomDates` label pattern. Also fixed a backend bug where `computeIncentiveMonth` read nonexistent field names (`codRtoPct`, `codConfirmed`, etc.) off `get_cod_team_report_v2`'s response instead of its actual `rtoPct`/`totalCodConfirmed`/`c2p` fields, which silently zeroed out COD-RTO-tier revenue in the CS+COD pool every month. Verified the equal per-agent split was already dynamic on actual roster headcount (tested 2-agent vs 4-agent OPS/NDR rosters) — no change needed there.
- Files: `frontend/report.html`, `backend/services/incentiveEngine.js`
- Verification: `node -e` boundary/headcount sanity checks against `incentiveEngine.js`; `npm test` (47 passing); `node -e "require('./server.js')"` load check.
- Commit(s): pending in working tree

## 2026-08-12 - Add Incentive Engine report
- What: Added admin-only monthly Incentive Engine settings, computation service, report/settings APIs, and a month-range frontend view for ABC, combined OPS + NDR/RTO, and combined CS + COD pools with equal per-agent shares. Added the Supabase schema documentation for the per-month frozen settings table.
- Files: `backend/services/incentiveEngine.js`, `backend/sql/incentive_engine_settings.sql`, `backend/server.js`, `frontend/report.html`, `CLAUDE.md`, `docs/WORKLOG.md`
- Verification: `node --check` for backend files; inline `report.html` script syntax check; `npm.cmd test` (47 passing); focused slab/band boundary computation check; `git diff --check`.
- Commit(s): pending in working tree

## 2026-08-12 - Merge CS and COD team performance roster
- What: Combined CS and COD into one `CS & COD` Team Performance card, unioning and deduplicating agents from both team codes. Trimmed CS call columns and surfaced COD Confirmed/COD Converted To Prepaid in the merged screen and print tables; new assignments target canonical `CS`.
- Files: `frontend/report.html`, `docs/WORKLOG.md`
- Verification: inline `report.html` script syntax check; `git diff --check`
- Commit(s): pending in working tree

## 2026-08-12 - Refresh team facts for Shopify tag-only updates
- What: Ensured scoped syncs refresh `report_order_facts` for every requested order, even when `master_orders` has no changed fields. This keeps late-added Shopify ABC tags available to the team report.
- Files: `backend/services/updateMasterOrders.js`, `docs/WORKLOG.md`
- Verification: `npm.cmd test` (47 passing)
- Commit(s): pending in working tree

## 2026-08-11 - Split ABC cancel remarks into sub-reasons
- What: Replaced the generic ABC CANCEL outcome with six specific cancellation reasons across the save picker, remark filter, and backend allowlist. Updated cancel badge styling and the SQL cancel summary aggregate to recognize all CANCEL-prefixed values, including historical plain-CANCEL rows.
- Files: `frontend/abc-workspace.html`, `backend/server.js`, `backend/sql/get_abc_workspace_orders_paginated.sql`, `docs/WORKLOG.md`
- Verification: `node --check backend/server.js`; inline `abc-workspace.html` script syntax check; `npm.cmd test` (47 passing); `git diff --check`.
- Commit(s): pending in working tree

## 2026-08-10 - Match multi-search AWB numbers
- What: Extended numeric multi-token search to bucket order IDs (up to 6 digits) and AWBs (more than 6 digits), returning exact matches from either bucket across all AWB-backed workspace RPCs. Updated the workspace RPC fallback to use the same matching behavior and repaired pre-existing missing closing syntax in the workspace RPC SQL definition.
- Files: `backend/sql/get_workspace_orders_paginated.sql`, `backend/sql/get_ops_workspace_orders_paginated.sql`, `backend/sql/get_cs_workspace_orders_paginated.sql`, `backend/sql/get_cod_confirmation_orders_paginated.sql`, `backend/sql/get_repeat_customers_paginated.sql`, `backend/services/orderSearch.js`, `backend/server.js`, `backend/test/orderSearch.test.js`, `docs/WORKLOG.md`
- Verification: `node --test test/orderSearch.test.js` (3 passing); `node scripts/test-work-ui.js` (56 passed); `npm.cmd test` (47 passing); `git diff --check`.
- Commit(s): pending in working tree

## 2026-08-07 - Add Hold outcome to Repeat Customers
- What: Added Hold as a Repeat Customers call outcome, requiring call notes and preserving the existing re-order decision flow for received calls. Hold is available in both the call-outcome filter and the existing All Re-Order Status filter, where it returns held cases.
- Files: `frontend/abc-workspace.html`, `backend/server.js`, `backend/sql/get_repeat_customers_paginated.sql`, `backend/sql/save_repeat_customer_case.sql`, `docs/WORKLOG.md`
- Verification: `node --check backend/server.js`; inline `abc-workspace.html` script syntax check; `npm.cmd test` (47 passing); `git diff --check`.
- Commit(s): pending in working tree

## 2026-08-06 - Remove one-off SQL maintenance files
- What: Removed 29 already-applied one-off SQL scripts from `backend/sql/` and `backend/sql/report/` so the repo keeps only live schema definitions (one file per RPC/table/view plus shared helper functions). Deleted: add-column migrations (8), journey backfills + comment-only patch notes (5), diagnostics/explain/monitoring/repair scripts (6), index recommendation files (7), drop/cleanup scripts (2), and the cron setup script (1). Columns/objects created by the deleted migrations remain documented by the RPC/table files that reference them; `update_order_journey_logs` and `update_shopify_customers_last_order_date` were added to the CLAUDE.md RPC list for CLI structure awareness.
- Files: `backend/sql/*.sql` (deletions), `CLAUDE.md`, `docs/cod-confirmation-rollout.md`, `docs/WORKLOG.md`
- Verification: `rg` confirmed no JS/HTML references to any deleted file; rollout doc updated to note the removed diagnostics/index scripts; `git diff --check`.
- Commit(s): pending in working tree

## 2026-08-06 - Align cron job name with live deployment
- What: Updated `schedule_shopify_customers_cron.sql` to create the job as `shopify-customers-12-hourly` (matching the live `cron.job` entry verified on 2026-08-06) and made the idempotency guard check both the current and the legacy `shopify-customers-12h` name, so re-running the file can never create a duplicate job.
- Files: `backend/sql/schedule_shopify_customers_cron.sql`, `docs/WORKLOG.md`
- Verification: `git diff --check`; live `cron.job` shows exactly one active job (`shopify-customers-12-hourly`, `0 */12 * * *`, jobid 2) with all `cron.job_run_details` runs succeeded and both `backend_url`/`cron_secret` vault secrets set.
- Commit(s): pending in working tree

## 2026-08-06 - Add Repeat Customers tab to ABC workspace
- What: Added a Repeat Customers queue as an in-page tab on `abc-workspace.html` (the app's first in-page tab). The queue lists customers whose most recent order (`shopify_customers.last_order_date`) is exactly 60 IST-calendar days before the reference date and whose anchor order is delivered (not RTO/cancelled), resolved through `public.shopify` via the customer-id/email dual path. Added `repeat_customer_*` columns to `master_orders`, three RPCs (`get_repeat_customers_paginated`, `save_repeat_customer_case` with per-field `order_logs` audit and DB-level claim ownership, admin-gated `delete_repeat_customer_case`), and `/api/repeat-customers/{orders,assign-ticket,unassign-ticket,save,delete}` routes reusing the shared assign/clear helpers with a new `REPEAT_CUSTOMER_ASSIGNMENT_CONFIG`. New tab lazy-fetches on first open; one-day cohort, no carry-over.
- Files: `backend/sql/add_repeat_customer_columns.sql`, `backend/sql/get_repeat_customers_paginated.sql`, `backend/sql/save_repeat_customer_case.sql`, `backend/sql/delete_repeat_customer_case.sql`, `backend/server.js`, `frontend/abc-workspace.html`, `docs/WORKLOG.md`
- Verification: `npm test` (47 passing); `node scripts/test-work-ui.js` (56 passing); `node --check server.js`; inline-script syntax check; jsdom smoke test of the new tab (26 checks: lazy fetch, cohort label, cards/details, assign, form toggling, save validation/payload, tab switching); `git diff --check`. SQL still needs manual application in the Supabase SQL editor.
- Commit(s): pending in working tree

## 2026-08-06 - Restore Shopify customer last-order dates
- What: Added a manually applied schema migration and database RPC that derives each customer's latest synced Shopify order from direct customer IDs plus normalized-email fallback matches. The RPC supports date-window backfills that only move dates forward; customer sync runs an exact full refresh after its upserts and logs any RPC failure without failing the sync.
- Files: `backend/sql/add_shopify_customers_last_order_date.sql`, `backend/sql/update_shopify_customers_last_order_date.sql`, `backend/shopify/customers/customerSync.js`, `docs/WORKLOG.md`
- Verification: `npm.cmd test` (47 passing); `node --check backend/shopify/customers/customerSync.js`; SQL reviewed against the existing founder customer email-normalization/index conventions; `git diff --check`.
- Commit(s): pending in working tree

## 2026-08-04 - Support multi-order ID search across workspaces
- What: Added exact multi-ID matching for comma-, space-, and line-break-separated numeric order IDs while preserving normal text, phone, and AWB searches. Updated Delivery, OPS, COD, ABC, and CS workspace search hints and their corresponding SQL RPC definitions.
- Files: `backend/services/orderSearch.js`, `backend/test/orderSearch.test.js`, `backend/server.js`, `backend/sql/get_*_workspace_orders_paginated.sql`, `backend/sql/get_cod_confirmation_orders_paginated.sql`, `frontend/{work,ops-workspace,cod-confirmation,abc-workspace,cs-workspace}.html`, `docs/WORKLOG.md`
- Verification: `npm.cmd test` (47 passing); `node scripts/test-work-ui.js` (56 passing); `node --check server.js`; multi-ID SQL coverage check; `git diff --check`.
- Commit(s): pending in working tree

## 2026-08-03 - Fix COD cancelled-reason breakdown aggregation
- What: Added cancellation-reason fact flags to the COD report RPC, aggregated each only for orders whose final status is `Cancelled`, and emitted the camelCase summary keys consumed by the COD report UI.
- Files: `backend/sql/report/get_cod_team_report.sql`
- Verification: Checked the RPC projection, aggregates, and JSON keys against the populated `report_order_facts` fields and `renderCodSummary` consumers; `git diff --check`.
- Commit(s): pending in working tree

## 2026-07-27 - Gate short searches across workspaces
- What: Added shared `meetsSearchThreshold` logic and applied the existing three-character minimum to live search on Work, Ops, CS, and ABC workspace pages. Empty searches still pass through to restore unfiltered results; debounce delays and COD behavior remain unchanged.
- Files: `frontend/js/helpers.js`, `frontend/work.html`, `frontend/ops-workspace.html`, `frontend/cs-workspace.html`, `frontend/abc-workspace.html`, `docs/WORKLOG.md`
- Verification: `npm.cmd test`; `node scripts/test-work-ui.js`; inline-script syntax checks for all four pages; `git diff --check`.
- Commit(s): pending commit in this working tree

## 2026-07-27 - Reduce excessive COD search API calls
- What: Added a cancellable shared debounce, three-character COD search gating, 600 ms live-search debounce, Enter-to-search-now handling, normalized search deduplication, and cache-invalidation logging. Added `live-search`/`enter-search` request-source allowlist entries and bumped shared frontend cache stamps; ABC behavior remains unchanged pending Render log evidence.
- Files: `frontend/js/helpers.js`, `frontend/cod-confirmation.html`, `backend/server.js`, `frontend/*.html`, `docs/WORKLOG.md`
- Verification: `npm.cmd test`; `node --check backend/server.js`; COD inline-script syntax check; confirmed no `20260703` cache stamps remain; `git diff --check`.
- Commit(s): pending commit in this working tree

## 2026-07-27 - Extend 24-hour monitoring to CS
- What: Added aggregate and per-query pg_stat_statements monitoring for `get_cs_workspace_orders_paginated_v2`, included Shopify/Shopify-customer index and table statistics, and renamed the monitoring SQL to `abc_cod_ops_cs_24_hours_monitoring.sql`.
- Files: `backend/sql/abc_cod_ops_cs_24_hours_monitoring.sql`, `docs/WORKLOG.md`
- Verification: SQL inspection; `git diff --check`.
- Commit(s): pending commit in this working tree

## 2026-07-27 - Optimize CS workspace pagination and request freshness
- What: Pushed non-store-credit CS filters ahead of Shopify enrichment, reduced the materialized candidate to pagination/filter keys, deferred customer/store-credit lookups to the paged result for unfiltered requests, and added read-only CS RPC monitoring baselines. Added abort/sequence protection and unchanged-query suppression to the CS workspace list loader.
- Files: `backend/sql/get_cs_workspace_orders_paginated.sql`, `backend/sql/explain_cs_workspace_orders.sql`, `frontend/cs-workspace.html`, `docs/WORKLOG.md`
- Verification: `npm.cmd test` (44 passed); `node scripts/test-work-ui.js` (56 passed); CS inline-script syntax check; `git diff --check`; live EXPLAIN baseline now ~220-232 ms with 317 temp blocks read and 634 written per call.
- Commit(s): pending commit in this working tree

## 2026-07-27 - Expand 24-hour monitoring to ABC, COD, and OPS
- What: Renamed the read-only monitoring SQL to `abc_cod_ops.sql` and added OPS RPC aggregates and per-query pg_stat_statements rows alongside ABC and COD. Added reset-window metadata so the report clearly shows the interval represented by the statistics.
- Files: `backend/sql/abc_cod_ops.sql`, `docs/WORKLOG.md`
- Verification: SQL inspection; `git diff --check`.
- Commit(s): pending commit in this working tree

## 2026-07-27 - Add ABC and COD 24-hour monitoring SQL
- What: Added a read-only monitoring script for aggregate and per-query RPC performance, temporary I/O, index usage, table statistics, and relevant settings. The script intentionally does not reset statistics or modify database state.
- Files: `backend/sql/abc_cod_24h_monitoring.sql`, `docs/WORKLOG.md`
- Verification: SQL file inspection; `git diff --check`.
- Commit(s): pending commit in this working tree

## 2026-07-27 - Optimise COD confirmation workspace RPC
- What: Refactored the COD confirmation RPC to carry narrow scope rows through summaries and pagination, added abort-aware backend caching/coalescing and rate-limited diagnostics, and added 500 ms frontend search debounce with mutation cache invalidation. Prepared manual diagnostic, candidate-index, and rollback SQL/docs; no production SQL was applied.
- Files: `backend/server.js`, `frontend/cod-confirmation.html`, `backend/sql/get_cod_confirmation_orders_paginated.sql`, `backend/sql/cod_confirmation_diagnostics.sql`, `backend/sql/cod_confirmation_optimization_indexes.sql`, `docs/cod-confirmation-rollout.md`, `docs/WORKLOG.md`
- Verification: `node --check backend/server.js`; `npm.cmd test` (44 passed); `node scripts/test-work-ui.js` (56 passed); COD/ABC inline-script syntax checks; JSON field parity check; `git diff --check`.
- Commit(s): pending commit in this working tree

## 2026-07-27 - Instrument and reduce ABC workspace RPC load
- What: Added structured ABC RPC timing/source/cache/in-flight logging with request abort propagation, 500 ms search debounce, unchanged-filter suppression, short-lived browser caching, and forced invalidation after mutations. Reused persisted `abc_converted_orders.tag_missing` instead of reparsing Shopify tags repeatedly and added an additive manual index pack for contact/date and saved-action lookups.
- Files: `backend/server.js`, `frontend/abc-workspace.html`, `backend/sql/get_abc_workspace_orders_paginated.sql`, `backend/sql/abc_workspace_optimization_indexes.sql`, `docs/WORKLOG.md`
- Verification: `node --check backend/server.js`; `npm.cmd test` (44 passed); ABC inline-script syntax check; `git diff --check`.
- Commit(s): pending commit in this working tree

## 2026-07-27 - Clarify concurrent ABC index application
- What: Documented that each `CREATE INDEX CONCURRENTLY` statement must be run separately in Supabase SQL Editor because multi-statement submissions run inside a transaction. Moved ANALYZE commands to an explicitly separate follow-up step.
- Files: `backend/sql/abc_workspace_optimization_indexes.sql`, `docs/WORKLOG.md`
- Verification: SQL file inspection; `git diff --check`.
- Commit(s): pending commit in this working tree

## 2026-07-27 - Complete ABC cache and logging acceptance checks
- What: Added ABC cache invalidation after CSV lead imports, removed raw agent identifiers from diagnostic logs, allowlisted request-source labels, and rate-limited ABC diagnostic events to 120 per minute with one suppression marker.
- Files: `backend/server.js`, `docs/WORKLOG.md`
- Verification: `node --check backend/server.js`; `git diff --check`.
- Commit(s): pending commit in this working tree

## 2026-07-27 - Preserve ABC RPC search path configuration
- What: Added the live `SET search_path TO public, extensions, pg_temp` function setting to both checked-in ABC RPC overloads before manual application.
- Files: `backend/sql/get_abc_workspace_orders_paginated.sql`, `docs/WORKLOG.md`
- Verification: SQL diff inspection; `git diff --check`.
- Commit(s): pending commit in this working tree

## 2026-07-23 - Include RTO sales in net sales
- What: Updated Founder Dashboard P&L sales to exclude only pure cancellations, so RTO order totals remain included. Corrected the row note to describe the distinction.
- Files: `backend/sql/founder_dashboard_pnl.sql`, `frontend/founder-dashboard.html`, `docs/WORKLOG.md`
- Verification: `npm.cmd test` from `backend/`; SQL/frontend diff inspection.
- Commit(s): (pending commit in this working tree)

## 2026-07-22 - Remove unused RTO Delivered filter
- What: Removed the unused RTO Delivered dropdown option and its request/RPC plumbing. RTO All Transit remains restricted to currently in-transit/returning orders, with payment filtering still applied in combination.
- Files: `frontend/work.html`, `backend/sql/get_workspace_orders_paginated.sql`, `backend/server.js`, `backend/scripts/test-work-ui.js`, `docs/WORKLOG.md`
- Verification: `node scripts/test-work-ui.js` (56 passed); `npm.cmd test` from `backend/` (44 passed); syntax checks; `git diff --check`.
- Commit(s): (pending commit in this working tree)

## 2026-07-22 - Preserve payment filtering with RTO Delivered
- What: Added a combined-filter regression for COD plus RTO Delivered and verified that terminal-status filtering does not reintroduce prepaid or in-transit rows. The payment predicate remains applied before the RTO transit predicate in the RPC and fallback paths.
- Files: `backend/scripts/test-work-ui.js`, `docs/WORKLOG.md`
- Verification: `node scripts/test-work-ui.js` (57 passed); `npm.cmd test` from `backend/` (44 passed); syntax checks; `git diff --check`
- Commit(s): (pending commit in this working tree)

## 2026-07-22 - Add RTO Delivered transit filter
- What: Changed the RTO All Transit view to show only currently returning orders and added an RTO Delivered option for terminal returned orders. Passed the new flag through the workspace RPC and fallback while keeping NDR/OFD transit filtering unchanged.
- Files: `frontend/work.html`, `backend/sql/get_workspace_orders_paginated.sql`, `backend/server.js`, `backend/scripts/test-work-ui.js`, `docs/WORKLOG.md`
- Verification: `node scripts/test-work-ui.js` (56 passed); `npm.cmd test` from `backend/` (44 passed); `node --check server.js`; `node --check scripts/test-work-ui.js`; `git diff --check`
- Commit(s): (pending commit in this working tree)

## 2026-07-21 - Scope workspace Done badges to the active queue
- What: Changed NDR/OFD/RTO completion detection to use today's `order_logs.queue_type` membership, exposed the queue-scoped flag through the RPC and mapper, and updated the workspace badge to consume it. Kept SEARCH on its existing `last_action_at` behavior and brought the undeployed RPC fallback into parity.
- Files: `backend/sql/get_workspace_orders_paginated.sql`, `backend/server.js`, `frontend/work.html`, `backend/scripts/test-work-ui.js`, `docs/WORKLOG.md`
- Verification: `npm.cmd test` from `backend` (44 passed); `node scripts/test-work-ui.js` (54 passed); `git diff --check`; read-only Supabase snapshot queried for the four supplied IDs (current state has today-dated OFD logs for all four, so complaint-time state is not independently confirmable)
- Commit(s): (pending commit in this working tree)

## 2026-07-20 - Verify live June AOV formula mismatch
- What: Compared live June P&L RPC values against both AOV formulas. Confirmed delivered sales of ₹15,095,610.82 divided by 9,365 delivered orders gives ₹1,611.92, while the dashboard's ₹1,567.83 exactly matches the old total-sales-net divided by net-orders formula, indicating the updated backend calculation is not yet deployed.
- Files: `backend/services/founderMetrics.js`, `backend/sql/founder_dashboard_pnl.sql`, `docs/WORKLOG.md`
- Verification: Read-only live `get_founder_pnl_dashboard` call for 2026-06-01 through 2026-06-30 and direct calculation of old and corrected formulas
- Commit(s): (pending commit in this working tree)

## 2026-07-20 - Use delivered sales and orders for AOV
- What: Corrected the Founder AOV definition to `delivered sales / delivered orders` in the shared P&L summary and both P&L and Customer Analytics displays. Added a Customer RPC AOV rollup directly from strict delivered `report_order_facts` and null-guarded periods with no delivered orders.
- Files: `backend/services/founderMetrics.js`, `backend/sql/founder_dashboard_customers.sql`, `frontend/founder-dashboard.html`, `backend/test/founderMetrics.test.js`, `docs/WORKLOG.md`
- Verification: `npm.cmd test` from `backend` (44 passed); static AOV formula/wording search; `git diff --check` on changed files
- Commit(s): (pending commit in this working tree)

## 2026-07-20 - Align report AOV with Shopify basis
- What: Corrected Founder P&L and Customer Analytics AOV to use cancellation-adjusted order-total sales divided by all distinct orders, including cancelled orders in the denominator. Added an explicit sales field, kept the legacy sales payload alias for compatibility, included cancelled C2P orders in P&L cancellation counts, and updated report labels and tests.
- Files: `backend/sql/founder_dashboard_pnl.sql`, `backend/sql/founder_dashboard_customers.sql`, `backend/services/founderMetrics.js`, `backend/server.js`, `frontend/founder-dashboard.html`, `backend/test/founderMetrics.test.js`, `docs/WORKLOG.md`
- Verification: `npm.cmd test` from `backend` (43 passed); static search for obsolete AOV field names and formula wording; `git diff --check` on changed files
- Commit(s): (pending commit in this working tree)

## 2026-07-17 - Trace raw Cancelled status order sample
- What: Checked 11 supplied June order IDs across live Shopify, master orders, and report facts. Confirmed every Shopify `cancelled_at` is null while Delhivery supplies `master_orders.current_status = 'CANCELLED'`, so the detail query displays `CANCELLED` through its raw-status fallback rather than its Shopify-cancellation branch.
- Files: `backend/sql/update_master_orders.sql`, `backend/sql/report/report_order_facts.sql`, `docs/WORKLOG.md`
- Verification: Read-only live Supabase queries for all 11 IDs across `shopify`, `master_orders`, and `report_order_facts`
- Commit(s): (pending commit in this working tree)

## 2026-07-17 - Build June order outcome detail query
- What: Mapped Shopify order fields to the merged `master_orders` courier status and prepared a one-row-per-order June IST SQL query with mutually exclusive RTO, Cancelled, Delivered, and raw-status fallback classification.
- Files: `backend/shopify/orders/orderSync.js`, `backend/sql/update_master_orders.sql`, `backend/sql/report/report_order_facts.sql`, `docs/WORKLOG.md`
- Verification: Static schema/mapping trace against Shopify sync row construction, master-order merge precedence, and Founder report status rules
- Commit(s): (pending commit in this working tree)

## 2026-07-17 - Reconcile June Founder outcome buckets
- What: Compared the live June Founder Delivered, Cancelled, and RTO buckets with mutually exclusive outcomes derived from report facts. Confirmed 271 raw cancellation/RTO overlaps explain the cancellation difference, 42 `RTO IN TRANSIT` rows explain an RTO-only filter difference, and 31 open-status rows are currently defaulted into Delivered.
- Files: `backend/sql/founder_dashboard_orders.sql`, `backend/sql/report/report_order_facts.sql`, `docs/WORKLOG.md`
- Verification: Read-only full June fact reconciliation against `get_founder_orders_dashboard`, plus live RTO status and cancellation-overlap breakdown
- Commit(s): (pending commit in this working tree)

## 2026-07-17 - Reconcile June Founder order quantity
- What: Reconciled the June 2026 Shopify UTC date window against live Founder facts and the Founder Orders RPC. Confirmed 28,759 raw Shopify line-item rows collapse to 10,454 distinct normalized orders, exactly matching both `report_order_facts` and the portal; the apparent 18,305-row mismatch comes from counting repeated line-item rows instead of unique orders.
- Files: `backend/sql/report/report_order_facts.sql`, `backend/sql/founder_dashboard_orders.sql`, `docs/WORKLOG.md`
- Verification: Read-only paginated live queries over the full Shopify June window, distinct normalized-order reconciliation, fact count, and `get_founder_orders_dashboard` result
- Commit(s): (pending commit in this working tree)

## 2026-07-17 - Verify Founder outcome for order 53132
- What: Traced live Supabase data for order `53132` from `master_orders` through `report_order_facts` and compared the June 6 Founder RPC aggregate with strict-delivered versus fallback-delivered calculations. Confirmed the facts row is not delivered, but the Founder RPC counts it as delivered because it defaults every non-cancelled, non-RTO order to Delivered.
- Files: `backend/sql/founder_dashboard_orders.sql`, `backend/sql/report/report_order_facts.sql`, `docs/WORKLOG.md`
- Verification: Read-only live queries of `master_orders`, `report_order_facts`, and `get_founder_orders_dashboard` for 2026-06-06; RPC delivered count matched the fallback calculation
- Commit(s): (pending commit in this working tree)

## 2026-07-17 - Count cancelled C2P orders as cancelled
- What: Changed Founder Orders cancellation logic so COD-to-prepaid orders with `cancelled_at` remain cancelled in the original-COD cohort; only RTO overlaps are excluded. Updated the COD section note and data-quality warning to describe the revised rule while retaining zero-valued legacy C2P exclusion fields for response compatibility.
- Files: `backend/sql/founder_dashboard_orders.sql`, `frontend/founder-dashboard.html`, `docs/WORKLOG.md`
- Verification: `npm.cmd test` from `backend` (43 passed); `git diff --check` on changed files; static search confirmed the old C2P cancellation predicate and wording were removed
- Commit(s): (pending commit in this working tree)

## 2026-07-17 - Trace founder cancellation, RTO, and payment logic
- What: Audited the Founder Orders dashboard from its API/RPC through `report_order_facts` and the Shopify payment classifier, documenting the exact cancellation, RTO, COD, prepaid, partially-paid, C2P, count, and percentage rules plus current implementation quirks.
- Files: `backend/sql/founder_dashboard_orders.sql`, `backend/sql/report/report_order_facts.sql`, `backend/services/paymentMethod.js`, `frontend/founder-dashboard.html`, `docs/WORKLOG.md`
- Verification: Static trace of the Founder API route, facts refresh SQL, dashboard aggregation SQL, payment classifier, and frontend KPI rendering
- Commit(s): (pending commit in this working tree)

## 2026-07-16 - Trace COD ID visibility rule
- What: Traced the COD Confirmation page and its paginated RPC to determine when an order ID remains visible in the COD Confirmation tab. The list shows `order_id` if present, otherwise `#order_id_clean`, and the row drops out of the COD Confirmation view once it no longer matches the backend query filters, especially when `awb` is populated.
- Files: `frontend/cod-confirmation.html`, `backend/sql/get_cod_confirmation_orders_paginated.sql`, `docs/WORKLOG.md`
- Verification: Reviewed the frontend `displayOrderId()` logic and the SQL `p.view = 'CONFIRMATION'` predicates
- Commit(s): (pending commit in this working tree)

## 2026-07-10 - Split OFD outcome buckets
- What: Reworked the Team Performance OFD / NDR / RTO dashboard RPC so OFD Delivered, RTO, NDR, and the new OFD Pending bucket are mutually exclusive and always sum to 100%. Mirrored the new pending percentage in the report page's live and print Team Performance tables so the frontend matches the backend payload shape.
- Files: `backend/sql/get_team_performance_dashboard.sql`, `frontend/report.html`, `docs/WORKLOG.md`
- Verification: pending `npm.cmd test` from `backend`; manual SQL review; frontend table config updated to include the new `OFD Pending %` column
- Commit(s): (pending commit in this working tree)

## 2026-07-09 - Fix OPS AWB and mark filters
- What: Added the AWB Generated filter option to the OPS workspace and widened both OPS API allow-lists so the backend accepts it. Reworked the OPS mark SQL predicate so selected marks are combined with AND semantics instead of OR, which makes multi-select behavior match the filter labels and fixes the downstream counts.
- Files: `frontend/ops-workspace.html`, `backend/server.js`, `backend/sql/get_ops_workspace_orders_paginated.sql`, `docs/WORKLOG.md`
- Verification: Pending `npm test` from `backend`; SQL change still needs to be run manually in Supabase
- Commit(s): (pending commit in this working tree)

## 2026-07-07 - Remove P&L bleed and website rows
- What: Removed the `Bleed on Sales %` and `Website Team Cost` rows from the founder P&L results block so the section now shows only the remaining operating KPIs. This is a frontend cleanup only; the stored monthly inputs and backend summary math stay intact, so no database column or refill/backfill step is needed.
- Files: `frontend/founder-dashboard.html`, `docs/WORKLOG.md`
- Verification: `npm.cmd test` from `backend`; confirmed the P&L results block no longer renders those rows
- Commit(s): (pending commit in this working tree)

## 2026-07-07 - Reorder founder Products index to match access path
- What: Swapped the founder Products Shopify support index from a created-at-first layout to an order-key-first layout because the live plan was still driving the scan from the normalized order expression. The index still keeps the same date filter and partial row set, but now aligns with the planner's observed join direction instead of fighting it.
- Files: `backend/sql/founder_dashboard_products.sql`, `docs/WORKLOG.md`
- Verification: `npm.cmd test` from `backend`; `git diff --check -- backend/sql/founder_dashboard_products.sql docs/WORKLOG.md`
- Commit(s): (pending commit in this working tree)

## 2026-07-07 - Add founder Products range index
- What: Added a partial `shopify` index for the founder Products RPC that leads with `created_at`, keeps the normalized order key, and only covers rows that can actually produce product sales. This is meant to steer the planner away from the broad legacy Shopify index path that was scanning far too many irrelevant rows before the SKU split/parsing work.
- Files: `backend/sql/founder_dashboard_products.sql`, `docs/WORKLOG.md`
- Verification: `npm.cmd test` from `backend`; `git diff --check -- backend/sql/founder_dashboard_products.sql docs/WORKLOG.md`
- Commit(s): (pending commit in this working tree)

## 2026-07-07 - Rework founder customer history aggregates
- What: Replaced the founder Customers lifetime dedup sorts with grouped history aggregates so the customer-id and email branches can hash-aggregate first-seen dates and repeat counts instead of sorting the same history rows twice. This keeps the earlier indexed join shape intact while reducing the extra sort pressure that was making the dashboard feel slower.
- Files: `backend/sql/founder_dashboard_customers.sql`, `docs/WORKLOG.md`
- Verification: `npm.cmd test` from `backend`; `git diff --check -- backend/sql/founder_dashboard_customers.sql docs/WORKLOG.md`
- Commit(s): (pending commit in this working tree)

## 2026-07-07 - Revert founder customer history overreach
- What: Backed out the one-pass Shopify history rewrite for founder Customers after it made the query heavier and reintroduced timeout risk. Restored the prior index-friendly customer-history and email-history passes so the RPC can use the existing customer_id/email lookup indexes again.
- Files: `backend/sql/founder_dashboard_customers.sql`, `docs/WORKLOG.md`
- Verification: `npm.cmd test` from `backend`; `git diff --check -- backend/sql/founder_dashboard_customers.sql docs/WORKLOG.md`
- Commit(s): (pending commit in this working tree)

## 2026-07-07 - Trim report summary and OPS team scans
- What: Reworked `get_report_summary` so the journey universe is derived once and reused instead of re-scanning `order_journey_logs` via a correlated `exists`, and switched the OPS team report to `order_date_ist` with a narrow `report_order_facts` projection. Both functions keep the same JSON shape but should do less unnecessary row work on large date ranges.
- Files: `backend/sql/get_report_summary.sql`, `backend/sql/report/get_ops_team_report.sql`, `docs/WORKLOG.md`
- Verification: `npm.cmd test` from `backend`; `git diff --check -- backend/sql/get_report_summary.sql backend/sql/report/get_ops_team_report.sql docs/WORKLOG.md`
- Commit(s): (pending commit in this working tree)

## 2026-07-07 - Collapse founder customer history scans
- What: Reworked the founder Customers RPC so lifetime classification is driven by one Shopify history pass instead of separate customer-history and email-history scans. The range identity resolution and output shape stayed the same, but the query now has fewer full-table passes to chew through on large month ranges.
- Files: `backend/sql/founder_dashboard_customers.sql`, `docs/WORKLOG.md`
- Verification: `npm.cmd test` from `backend`; `git diff --check -- backend/sql/founder_dashboard_customers.sql docs/WORKLOG.md`
- Commit(s): (pending commit in this working tree)

## 2026-07-07 - Tighten remaining founder and NDR report scans
- What: Narrowed the OFD/NDR/RTO and daily NDR work reports to read only the columns they actually use, and switched founder Orders and P&L back to the `order_date_ist` path so they can lean on the existing report-facts date index. This keeps the dashboard/report JSON shapes unchanged while reducing unnecessary row width and avoiding timestamp-bound scans.
- Files: `backend/sql/report/get_ofd_ndr_rto_report.sql`, `backend/sql/get_daily_ndr_work_report.sql`, `backend/sql/founder_dashboard_orders.sql`, `backend/sql/founder_dashboard_pnl.sql`, `docs/WORKLOG.md`
- Verification: `npm.cmd test` from `backend`; `git diff --check -- backend/sql/founder_dashboard_orders.sql backend/sql/founder_dashboard_pnl.sql backend/sql/get_daily_ndr_work_report.sql backend/sql/report/get_ofd_ndr_rto_report.sql docs/WORKLOG.md`
- Commit(s): (pending commit in this working tree)

## 2026-07-07 - Tighten report RPCs and prune legacy report bundle
- What: Removed the duplicated combined report RPC file, added a legacy-drop SQL script for the old non-v2 report functions, and tightened the COD/ABC/team performance SQL so the COD agent filters can use the existing GIN array indexes while the team dashboard reuses a single COD scope scan. Also added a partial `order_logs` index for the daily NDR work report path.
- Files: `backend/sql/get_team_performance_dashboard.sql`, `backend/sql/report/get_cod_team_report.sql`, `backend/sql/report/get_abc_team_report.sql`, `backend/sql/report_performance_indexes.sql`, `backend/sql/drop_legacy_report_rpcs.sql`, `docs/WORKLOG.md`
- Verification: `npm.cmd test` from `backend`; `git diff --check -- backend/sql backend/server.js docs/WORKLOG.md`
- Commit(s): (pending commit in this working tree)

## 2026-07-07 - Make founder month chips jump or range-select
- What: Changed the founder dashboard month chips so a plain click always jumps to a single month, while Shift/Ctrl/Cmd-click deliberately extends the active range. Added small modifier-key hints beside the Orders, Products, and Customers month rows and kept the shared range state behavior intact across tabs.
- Files: `frontend/founder-dashboard.html`, `docs/WORKLOG.md`
- Verification: `npm.cmd test` from `backend`
- Commit(s): (pending commit in this working tree)

## 2026-07-07 - Speed up founder Products and Customers
- What: Reworked the founder Products RPC to filter on `order_date_ist` and use narrower indexes, and rewrote the founder Customers RPC to bulk-load identity history instead of running correlated lifetime probes per order. This keeps the existing metrics and JSON shape intact while reducing first-load query work.
- Files: `backend/sql/founder_dashboard_products.sql`, `backend/sql/founder_dashboard_customers.sql`, `docs/WORKLOG.md`
- Verification: `git diff --check -- backend/sql/founder_dashboard_products.sql backend/sql/founder_dashboard_customers.sql`; `npm.cmd test` from `backend`
- Commit(s): (pending commit in this working tree)

## 2026-07-07 - Compact P&L month filter row
- What: Tightened the founder P&L month control so the picker stays compact and the status chips sit beside it in the same row where space allows. Reduced the month input width, height, and padding without changing the selected value or date-picker behavior.
- Files: `frontend/founder-dashboard.html`
- Verification: static layout check of the P&L toolbar in `frontend/founder-dashboard.html`
- Commit(s): (pending commit in this working tree)

## 2026-07-07 - Revert strict customer cancellation filter
- What: Rolled back the last customer-metric adjustment so the founder Customers tab returns to the earlier range-based calculation path. Removed the extra cancellation-only exclusions and restored the previous repeat-rate basis and dashboard copy.
- Files: `backend/sql/founder_dashboard_customers.sql`, `frontend/founder-dashboard.html`
- Verification: `npm.cmd test` from `backend` (pending rerun after rollback)
- Commit(s): (pending commit in this working tree)

## 2026-07-07 - Match founder customer metrics to Shopify cancellation rules
- What: Updated the founder Customers RPC so cancelled Shopify orders are excluded from customer metrics and the returned repeat-rate field uses the Shopify-validated unique-customer basis. Also tightened the dashboard copy to say customer buckets are range-based, non-cancelled, and overlapping when the same customer places both a first and repeat order in one range.
- Files: `backend/sql/founder_dashboard_customers.sql`, `frontend/founder-dashboard.html`
- Verification: `npm.cmd test` from `backend` (pending rerun after PowerShell `npm` script policy failure)
- Commit(s): (pending commit in this working tree)

## 2026-07-07 - Standardize founder order-date windows on UTC bounds
- What: Switched founder Orders, P&L, Products, Customers, and the report-facts refresh path to use IST-derived UTC timestamp bounds for order-created-date filtering. Added a raw `report_order_facts.order_date` index and updated the founder Products partial index so the new range predicates stay index-backed.
- Files: `backend/sql/founder_dashboard_orders.sql`, `backend/sql/founder_dashboard_pnl.sql`, `backend/sql/founder_dashboard_products.sql`, `backend/sql/founder_dashboard_customers.sql`, `backend/sql/report/report_order_facts.sql`, `backend/sql/report/report_indexes.sql`
- Verification: `rg -n "order_date_ist >= p\\.start_date|order_date_ist <= p\\.end_date|order_date_ist >= p_from_date|order_date_ist <= p_to_date|order_date >= b\\.ts_start|order_date < b\\.ts_end_exclusive" backend/sql/...`; `npm.cmd test` from `backend`
- Commit(s): (pending commit in this working tree)

## 2026-07-07 - Align founder customers AOV to P&L and allow overlapping segments
- What: Reworked the founder Customers SQL so New and Returning customer counts can overlap when a customer places both their first and repeat orders inside the same range, and switched the Customers API to source its AOV card from the P&L net-sales calculation for the same selected range. Also added indexed prior-order probes on `shopify` to make the lifetime classification path cheaper than the old lifetime-ranking approach.
- Files: `backend/sql/founder_dashboard_customers.sql`, `backend/server.js`, `frontend/founder-dashboard.html`
- Verification: `node --check backend/server.js`; `npm.cmd test` from `backend`
- Commit(s): (pending commit in this working tree)

## 2026-07-07 - Move founder marketing and P&L math backend-side
- What: Added a backend founderMetrics service plus a new `/api/founder/marketing` route, moved P&L summary derivation into backend responses, and trimmed the founder dashboard so it only renders server-derived marketing and P&L values. Marketing now uses delivered-sales ROAS, current-month spend proration, and customer-share return %.
- Files: `backend/services/founderMetrics.js`, `backend/server.js`, `backend/test/founderMetrics.test.js`, `frontend/founder-dashboard.html`, `CLAUDE.md`
- Verification: `npm.cmd test` from `backend/`
- Commit(s): (pending commit in this working tree)

## 2026-07-07 - Add P&L net sales row and side percentages
- What: Updated the founder P&L drawer to show net sales, delivered/cancelled/RTO side percentages, and Basic Sales percentage badges on all direct and indirect cost rows without changing backend or SQL.
- Files: `frontend/founder-dashboard.html`
- Verification: `npm.cmd test` from `backend/`; frontend text/row checks in `frontend/founder-dashboard.html`
- Commit(s): (pending commit in this working tree)

## 2026-07-07 - Align P&L bleed formula
- What: Updated the founder P&L Bleed on Sales % calculation to use platform-level performance over Basic Sales, and fixed the explanatory note to match the displayed formula.
- Files: `frontend/founder-dashboard.html`, `docs/WORKLOG.md`
- Verification: `rg -n "Bleed on Sales %|bleedOnSalesPct|Basic Sales - Ad Spends - Total Indirect Exp" frontend/founder-dashboard.html`
- Commit(s): (pending commit in this working tree)

## 2026-07-07 - Share report fact timeout splitting
- What: Moved the retry-and-split refresh helper into `backend/services/updateMasterOrders.js` so both the sync path and the report backfill script use the same timeout recovery. Also lowered the default `REPORT_REFRESH_BATCH_SIZE` to 200 so refresh RPCs are less likely to hit statement timeouts.
- Files: `backend/services/updateMasterOrders.js`, `backend/scripts/refresh-report-facts.js`, `docs/WORKLOG.md`
- Verification: `node --check backend/services/updateMasterOrders.js`; `node --check backend/scripts/refresh-report-facts.js`; `npm.cmd test` from `backend`
- Commit(s): (pending commit in this working tree)

## 2026-07-06 - Fix report fact refresh column mismatch
- What: Restored the missing `shopify_taxes_total`, `shopify_lineitem_qty_total`, and `shopify_lineitem_qty_parsed_count` expressions in `refresh_report_order_facts` so the final `SELECT` again matches the `INSERT` target list. That resolves the `INSERT has more target columns than expressions` failure during the month-wise backfill.
- Files: `backend/sql/report/report_order_facts.sql`, `docs/WORKLOG.md`
- Verification: confirmed the `INSERT` and final `SELECT` now each have 70 top-level expressions; `npm.cmd test` from `backend`
- Commit(s): (pending commit in this working tree)

## 2026-07-06 - Backfill report facts and switch P&L GST to 18%
- What: Changed founder P&L to estimate delivered GST from delivered sales at a flat 18% and added a month-wise `refresh-report-facts` operator script that pages `master_orders` by IST month, chunks `refresh_report_order_facts` calls, and retries timeouts by splitting batches. Also documented the new command in `CLAUDE.md`.
- Files: `backend/sql/founder_dashboard_pnl.sql`, `backend/scripts/refresh-report-facts.js`, `backend/services/updateMasterOrders.js`, `frontend/founder-dashboard.html`, `CLAUDE.md`, `docs/WORKLOG.md`
- Verification: `node --check backend/scripts/refresh-report-facts.js`; `node --check backend/services/updateMasterOrders.js`; `npm.cmd test` from `backend`; `git diff --check -- CLAUDE.md backend/scripts/refresh-report-facts.js backend/services/updateMasterOrders.js backend/sql/founder_dashboard_pnl.sql frontend/founder-dashboard.html docs/WORKLOG.md`
- Commit(s): (pending commit in this working tree)

## 2026-07-06 - Fix founder P&L loading crash
- What: Corrected `loadPnl()` in the founder dashboard so it updates the existing `el.pnlStatus` and `el.pnlStatePill` DOM nodes instead of writing to undefined `state` fields. That removes the startup TypeError that prevented the P&L fetch from running.
- Files: `frontend/founder-dashboard.html`, `docs/WORKLOG.md`
- Verification: `rg -n "state\\.pnlStatus|state\\.pnlStatePill|state\\.pnl[A-Z]" frontend/founder-dashboard.html`; `npm.cmd test` from `backend`
- Commit(s): (pending commit in this working tree)

## 2026-07-06 - Speed up founder P&L refresh
- What: Moved founder P&L off live Shopify lookups and onto precomputed `report_order_facts` columns, then cached the monthly metrics in-process so repeat opens are fast. Also stopped Marketing from eagerly fetching P&L during the initial dashboard load.
- Files: `backend/sql/report/report_order_facts.sql`, `backend/sql/founder_dashboard_pnl.sql`, `backend/server.js`, `frontend/founder-dashboard.html`, `docs/WORKLOG.md`
- Verification: `node --check backend/server.js`; `npm.cmd test` from `backend`; `git diff --check -- backend/server.js backend/sql/report/report_order_facts.sql backend/sql/founder_dashboard_pnl.sql frontend/founder-dashboard.html docs/WORKLOG.md`
- Commit(s): (pending commit in this working tree)

## 2026-07-06 - Harden founder SKU quantity parsing
- What: Updated the founder Products and P&L SQL parsers so Shopify line item quantities accept `x`, uppercase `X`, and the multiplication symbol `×` consistently. This prevents valid rows from falling into the unparsed path and keeps product counts plus packaging buckets aligned.
- Files: `backend/sql/founder_dashboard_pnl.sql`, `backend/sql/founder_dashboard_products.sql`, `docs/WORKLOG.md`
- Verification: targeted source review of both `regexp_match` parsers; `npm.cmd test` from `backend`; `git diff --check -- backend/sql/founder_dashboard_pnl.sql backend/sql/founder_dashboard_products.sql docs/WORKLOG.md`
- Commit(s): (pending commit in this working tree)

## 2026-07-06 - Promote founder P&L to a section and tighten RPC lookup
- What: Moved founder P&L from a hero-triggered drawer into a first-class founder section so it behaves like Orders, Products, and Customers. Tightened the P&L RPC by replacing the broad Shopify join-plus-dedup pass with per-order lateral lookups backed by a matching normalized-order-key index, which should remove the worst Shopify-side sort cost.
- Files: `backend/sql/founder_dashboard_pnl.sql`, `frontend/founder-dashboard.html`, `docs/WORKLOG.md`
- Verification: inline-script syntax compile for `frontend/founder-dashboard.html`; `npm.cmd test` from `backend`; `git diff --check -- backend/sql/founder_dashboard_pnl.sql frontend/founder-dashboard.html docs/WORKLOG.md`
- Commit(s): (pending commit in this working tree)

## 2026-07-06 - Add founder P&L drawer and MER wiring
- What: Reintroduced founder P&L as a month-wise backend RPC plus a slide-in dashboard drawer, added `website_team_cost` to Monthly Inputs, and wired the Marketing MER tile to the same P&L snapshot instead of a placeholder. Packaging cost stays client-derived from qty buckets so the drawer can show the visible bucket breakdown without duplicating SQL.
- Files: `backend/sql/founder_dashboard_pnl.sql`, `backend/sql/founder_monthly_inputs.sql`, `backend/server.js`, `frontend/founder-dashboard.html`, `CLAUDE.md`, `docs/WORKLOG.md`
- Verification: `node --check backend/server.js`; inline-script syntax compile for `frontend/founder-dashboard.html`; `npm.cmd test` from `backend`; `git diff --check -- backend/server.js backend/sql/founder_monthly_inputs.sql backend/sql/founder_dashboard_pnl.sql frontend/founder-dashboard.html CLAUDE.md docs/WORKLOG.md`
- Commit(s): (pending commit in this working tree)

## 2026-07-06 - Fix founder marketing return percentage
- What: Corrected the Marketing section's `Return %` card to use returning customers divided by total customers for the selected month, instead of reusing the customers RPC's order-based repeat-rate field. This keeps the tile aligned with its label and the adjacent New/Return customer counts.
- Files: `frontend/founder-dashboard.html`, `docs/WORKLOG.md`
- Verification: targeted source review of marketing metric parsing and rendering
- Commit(s): (pending commit in this working tree)

## 2026-07-06 - Promote founder marketing into its own section
- What: Moved Marketing out of the fixed founder sidebar block and into a first-class founder section with its own nav button, hero state, month picker, and query-state pills. Reused the same frontend-computed marketing metrics and kept the existing Monthly Inputs plus Customers RPC composition unchanged.
- Files: `frontend/founder-dashboard.html`, `docs/WORKLOG.md`
- Verification: targeted source review of section nav, hero sync, month picker wiring, and marketing status states
- Commit(s): (pending commit in this working tree)

## 2026-07-06 - Add founder marketing overview sidebar
- What: Added a compact Marketing panel to the founder dashboard sidebar with its own month picker, pulling spend from Monthly Inputs and customer/revenue metrics from the existing Customers RPC. The panel computes Total Spend, ROAS, CAC, and Return % on the frontend, keeps MER as a placeholder, and degrades gracefully when one data source fails or a month has no spend row.
- Files: `frontend/founder-dashboard.html`, `docs/WORKLOG.md`
- Verification: targeted source review of marketing panel HTML/CSS/JS wiring; `npm.cmd test` from `backend`; `git diff --check -- frontend/founder-dashboard.html docs/WORKLOG.md`
- Commit(s): (pending commit in this working tree)

## 2026-07-06 - Simplify founder customer sales and AOV presentation
- What: Removed the Repeat Rate KPI from the founder Customers UI and tightened the copy so Sales and AOV are described exactly as the current RPC computes them: summed eligible order values excluding cancelled and RTO orders, with AOV dividing by the same eligible order count. Left refund-deducted Shopify Total Sales out of scope because that data is not modeled in this RPC path.
- Files: `frontend/founder-dashboard.html`, `docs/WORKLOG.md`
- Verification: targeted source review of customer KPI rendering and copy; `npm.cmd test` from `backend`
- Commit(s): (pending commit in this working tree)

## 2026-07-06 - Match founder customers to Shopify returning-order semantics
- What: Reworked the founder Customers RPC to classify New vs Returning at the order level using lifetime Shopify history at purchase time, including guest-email identity matching. Updated the founder dashboard copy and table share column to reflect overlapping segment customer counts and order-based repeat rate semantics.
- Files: `backend/sql/founder_dashboard_customers.sql`, `frontend/founder-dashboard.html`, `docs/WORKLOG.md`
- Verification: `npm.cmd test` from `backend`; `git diff --check -- backend/sql/founder_dashboard_customers.sql frontend/founder-dashboard.html`
- Commit(s): (pending commit in this working tree)

## 2026-07-06 - Include EX orders in founder customers
- What: Removed the `EX-` order exclusion from the founder Customers SQL so customer counts, New vs Returning classification, and range activity all include exchange orders. Revenue and AOV still exclude cancelled and RTO orders only.
- Files: `backend/sql/founder_dashboard_customers.sql`, `frontend/founder-dashboard.html`, `docs/WORKLOG.md`
- Verification: `npm.cmd test` from `backend`; `git diff --check -- backend/sql/founder_dashboard_customers.sql frontend/founder-dashboard.html docs/WORKLOG.md`
- Commit(s): (pending commit in this working tree)

## 2026-07-06 - Fix founder new vs returning customer segmentation
- What: Corrected the founder Customers segmentation so New means no earlier non-EX Shopify order before the selected range and Returning means at least one earlier non-EX Shopify order before the selected range. Kept revenue and AOV logic unchanged, still excluding cancelled and RTO orders.
- Files: `backend/sql/founder_dashboard_customers.sql`, `frontend/founder-dashboard.html`, `docs/WORKLOG.md`
- Verification: `npm.cmd test` from `backend`; `git diff --check -- backend/sql/founder_dashboard_customers.sql frontend/founder-dashboard.html docs/WORKLOG.md`
- Commit(s): (pending commit in this working tree)

## 2026-07-06 - Fix Monthly Inputs null hint reference
- What: Removed the stale `monthlyInputsHint` DOM write from the founder Monthly Inputs toolbar so loading the section no longer throws `Cannot set properties of null`. The toolbar remains compact and the view/edit/save flow is unchanged.
- Files: `frontend/founder-dashboard.html`, `docs/WORKLOG.md`
- Verification: `rg -n "monthlyInputsHint" frontend/founder-dashboard.html`; `git diff --check -- frontend/founder-dashboard.html`
- Commit(s): (pending commit in this working tree)

## 2026-07-06 - Compact founder monthly inputs toolbar
- What: Replaced the tall Monthly Inputs control stack with a compact toolbar row that keeps the month selector, load/edit/save actions, and status chips together on desktop while still wrapping cleanly on smaller screens. Also tightened the lower header copy to avoid duplicate Monthly Inputs emphasis.
- Files: `frontend/founder-dashboard.html`, `docs/WORKLOG.md`
- Verification: inline-script syntax compile for `frontend/founder-dashboard.html`; `git diff --check -- frontend/founder-dashboard.html`
- Commit(s): (pending commit in this working tree)

## 2026-07-06 - Rebalance founder monthly inputs layout
- What: Reworked the Monthly Inputs form into a true two-column layout with the left column stacking Product and Ads above Team and Creative, the right column holding Shipping and Platform, and notes spanning the full width below. Inputs now render at normal height and the form uses top-aligned natural card heights instead of stretching.
- Files: `frontend/founder-dashboard.html`, `docs/WORKLOG.md`
- Verification: inline-script syntax compile for `frontend/founder-dashboard.html`; `git diff --check -- frontend/founder-dashboard.html`
- Commit(s): (pending commit in this working tree)

## 2026-07-06 - Add view/edit lock for founder monthly inputs
- What: Changed the Monthly Inputs flow to load a month in view-only mode first, then require an explicit Enable Edit toggle before fields become writable. Saving still overwrites the single row for that month via upsert, so there is no separate edit history.
- Files: `frontend/founder-dashboard.html`, `docs/WORKLOG.md`
- Verification: inline-script syntax compile for `frontend/founder-dashboard.html`; `git diff --check -- frontend/founder-dashboard.html`
- Commit(s): (pending commit in this working tree)

## 2026-07-06 - Compact founder Product and Ads inputs
- What: Tightened the Product and Ads Monthly Inputs card so it uses a denser layout and shorter copy, matching the visual weight of the Shipping and Team sections. The field order and saved payload stayed unchanged.
- Files: `frontend/founder-dashboard.html`, `docs/WORKLOG.md`
- Verification: inline-script syntax compile for `frontend/founder-dashboard.html`; `git diff --check -- frontend/founder-dashboard.html`
- Commit(s): (pending commit in this working tree)

## 2026-07-06 - Group founder monthly inputs fields
- What: Reorganized the founder Monthly Inputs form into grouped sections so ads, shipping/platform, and team/creative costs read as a structured form instead of one flat list. The saved payload and database shape did not change.
- Files: `frontend/founder-dashboard.html`, `docs/WORKLOG.md`
- Verification: inline-script syntax compile for `frontend/founder-dashboard.html`; `git diff --check -- frontend/founder-dashboard.html`
- Commit(s): (pending commit in this working tree)

## 2026-07-06 - Replace founder P&L with monthly inputs
- What: Removed the founder P&L dashboard route/SQL surface and replaced it with a direct-table Monthly Inputs section on the founder dashboard. The new flow uses `founder_monthly_inputs`, keeps the shared month parsing and money validation helpers, and drops the retired P&L table/RPCs from the SQL editor script.
- Files: `backend/server.js`, `backend/sql/founder_monthly_inputs.sql`, `backend/sql/founder_dashboard_pnl.sql`, `frontend/founder-dashboard.html`, `CLAUDE.md`, `docs/WORKLOG.md`
- Verification: `node --check backend/server.js`; inline-script syntax compile for `frontend/founder-dashboard.html`; `npm.cmd test` from `backend`; `git diff --check`
- Commit(s): `6b3a9c1` Replace founder pnl with monthly inputs

## 2026-07-06 - Match founder returning customers to Shopify order history
- What: Persisted Shopify `numberOfOrders` into `shopify_customers.orders_count` and changed the founder Customers RPC to classify New vs Returning from placed-order history instead of revenue-only orders. Revenue, AOV, and other sales metrics still exclude cancelled and RTO orders; only the lifetime classification basis changed.
- Files: `backend/shopify/customers/customerSync.js`, `backend/sql/add_shopify_customers.sql`, `backend/sql/founder_dashboard_customers.sql`, `backend/test/shopifyCustomers.test.js`, `docs/WORKLOG.md`
- Verification: `npm.cmd test` from `backend`; `git diff --check -- backend/shopify/customers/customerSync.js backend/sql/add_shopify_customers.sql backend/sql/founder_dashboard_customers.sql backend/test/shopifyCustomers.test.js`
- Commit(s): (pending commit in this working tree)

## 2026-07-06 - Count Shopify fulfilled manual orders as delivered in founder facts
- What: Updated `refresh_report_order_facts` so founder dashboards treat non-cancelled `FULFILLED` orders with `courier_service = 'Other'` as delivered, which covers manually delivered Shopify orders that never get a courier-side `DELIVERED` status. Kept the change narrow to the facts builder and aligned `current_final_status` with the delivered flag.
- Files: `backend/sql/report/report_order_facts.sql`, `docs/WORKLOG.md`
- Verification: `npm.cmd test` from `backend`; live Supabase trace of orders `57485` and `61149`; `git diff --check -- backend/sql/report/report_order_facts.sql docs/WORKLOG.md`
- Commit(s): (pending commit in this working tree)

## 2026-07-06 - Tune founder dashboard SQL for index-backed execution
- What: Reworked the founder Customers, Products, and Orders RPC SQL to avoid full-history scans and unblock the intended indexes without changing the JSON payloads. The customer path now limits lifetime fallback to active customers missing usable `shopify_customers` AOV, drops the redundant Shopify customer lookup index, and keeps the manual Supabase SQL-editor apply step explicit; the pre-existing `idx_shopify_order_clean_created_at` was left alone because it uses a different normalized order-key expression.
- Files: `backend/sql/founder_dashboard_customers.sql`, `backend/sql/founder_dashboard_products.sql`, `backend/sql/founder_dashboard_orders.sql`, `docs/WORKLOG.md`
- Verification: `git diff --check -- backend/sql/founder_dashboard_customers.sql backend/sql/founder_dashboard_products.sql backend/sql/founder_dashboard_orders.sql`; `npm.cmd test` from `backend`
- Commit(s): (pending commit in this working tree)

## 2026-07-04 - Use Shopify customer history for founder returning customers
- What: Updated the Founder Customers RPC so lifetime customer classification is matched by `customer_id` against `shopify_customers`, using raw Shopify order history only as a fallback when the customer snapshot is missing. This keeps in-range counts on placed orders while grounding returning/new logic in the broader historical customer dataset.
- Files: `backend/sql/founder_dashboard_customers.sql`, `frontend/founder-dashboard.html`, `docs/WORKLOG.md`
- Verification: targeted source review of `shopify_customers` join and fallback flow; `cmd /c npm test` from `backend`
- Commit(s): (pending commit in this working tree)

## 2026-07-04 - Align founder returning customer rate with Shopify
- What: Changed the Founder Customers segmentation so returning customers are defined by first-ever Shopify order date before the selected range, matching Shopify's returning customer rate logic. Kept total customer counts based on all placed orders, while sales and AOV continue to exclude cancelled and RTO orders.
- Files: `backend/sql/founder_dashboard_customers.sql`, `frontend/founder-dashboard.html`, `docs/WORKLOG.md`
- Verification: targeted source review of new/returning classification and customer copy; `cmd /c npm test` from `backend`
- Commit(s): (pending commit in this working tree)

## 2026-07-04 - Rebase founder customers dashboard on Shopify orders
- What: Rewrote `get_founder_customers_dashboard` to count customers from Shopify order activity instead of delivered-only report facts, including cancelled orders and ordered-value AOV/revenue so the Customers tab aligns with Shopify's definition. Also updated the Founder Dashboard customer copy to describe the new counting logic.
- Files: `backend/sql/founder_dashboard_customers.sql`, `frontend/founder-dashboard.html`, `docs/WORKLOG.md`
- Verification: source review of the rewritten SQL/CTE flow and removed delivered-only filters; `cmd /c npm test` from `backend`
- Commit(s): (pending commit in this working tree)

## 2026-07-04 - Fix founder report date bucketing to Shopify IST
- What: Updated `refresh_report_order_facts` so report sale dates prefer the earliest Shopify `created_at` per order, with `master_orders.order_date` kept as a fallback for non-Shopify orders. Added a matching Shopify normalized-order-date index so full and scoped fact refreshes can rebuild founder month buckets without re-scanning the whole table inefficiently.
- Files: `backend/sql/report/report_order_facts.sql`, `backend/sql/report/report_indexes.sql`, `docs/WORKLOG.md`
- Verification: `git diff --check -- backend/sql/report/report_order_facts.sql backend/sql/report/report_indexes.sql docs/WORKLOG.md`; targeted source review of founder dashboards using `report_order_facts`
- Commit(s): (pending commit in this working tree)

## 2026-07-04 - Simplify founder customers metrics to AOV
- What: Removed the unhelpful top-customers lifetime-value block from the founder Customers dashboard and replaced the LTV KPI with selected-range delivered AOV. The Customers RPC now returns `avgOrderValue` instead of LTV-style sales-per-customer aggregates, which also trims unnecessary SQL work from the endpoint.
- Files: `backend/sql/founder_dashboard_customers.sql`, `frontend/founder-dashboard.html`, `docs/WORKLOG.md`
- Verification: inline-script syntax compile for `frontend/founder-dashboard.html`; `git diff --check -- backend/sql/founder_dashboard_customers.sql frontend/founder-dashboard.html docs/WORKLOG.md`
- Commit(s): (pending commit in this working tree)

## 2026-10-06 - Normalize reporting date boundaries and repair IST fact dates
- What: Audited date-range resolution, temporal column types, and report SQL. Updated the affected reporting RPCs to compare UTC-naive timestamps against UTC wall-clock bounds derived from IST calendar dates, and replaced fixed `5 hours 30 minutes` arithmetic with explicit UTC-to-IST conversion. Repaired 117 stale `report_order_facts.order_date_ist` values from their existing `order_date` timestamps. These facts have no corresponding `master_orders` rows, so they were corrected in place instead of calling the refresh function that would delete them.
- Files: `CLAUDE.md`, `backend/sql/get_agent_performance_report.sql`, `backend/sql/get_cod_confirmation_orders_paginated.sql`, `backend/sql/get_daily_ndr_work_report.sql`, `backend/sql/get_operations_report.sql`, `backend/sql/get_ops_workspace_orders_paginated.sql`, `backend/sql/get_recent_transitions_report.sql`, `backend/sql/get_report_summary.sql`, `backend/sql/get_workspace_orders_paginated.sql`, `backend/sql/report/report_order_facts.sql`, `backend/sql/update_order_journey_logs.sql`, `docs/WORKLOG.md`
- Verification: Applied the reviewed function definitions to live Supabase; confirmed IST July bounds resolve to `2026-06-30 18:30:00` and `2026-07-31 18:30:00` as UTC-naive values. Confirmed 117 fact dates were repaired, remaining date mismatches are zero, the old fixed-offset and `last_action_at::date` patterns are gone, and all 117 repaired rows were updated. `git diff --check`; no application tests run.
- Commit(s): none

## 2026-10-06 - Recover 550 ml bottle product sales with blank Shopify SKUs
- What: Traced September 2026 Founder Products totals to Shopify rows where Mellow Mist and Soothing Slate line items have blank SKUs and are imported as `NO SKU`, so the exact-SKU product-map join dropped them. Added a title-based fallback for the three known 550 ml color variants and applied the function update to live Supabase; Shopify variant SKUs should also be corrected at source.
- Files: `backend/sql/founder_dashboard_products.sql`, `docs/WORKLOG.md`
- Verification: Read-only Supabase inspection found the prior RPC totals of 94 for `GLS-CG-202` (mapped as blue), 2 for `GLS-CG-201` (grey), and 2 for `GLS-CG-203` (green). After applying the function update, the live September RPC returned 112 grey, 97 green, and 94 blue. `git diff --check` passed; no application tests run.
- Commit(s): none

## 2026-07-04 - Optimize founder customers dashboard query path
- What: Reworked the founder Customers RPC to stop deduplicating the full historical `shopify` table on every request. The query now starts from range-active delivered orders, derives the active customer set, then expands to lifetime history only for those customer IDs, with new partial indexes added for the delivered-facts and Shopify customer lookup paths.
- Files: `backend/sql/founder_dashboard_customers.sql`, `docs/WORKLOG.md`
- Verification: `git diff --check -- backend/sql/founder_dashboard_customers.sql`; targeted source review of the rewritten CTE flow and added indexes
- Commit(s): (pending commit in this working tree)

## 2026-07-04 - Add founder customers dashboard tab and RPC
- What: Added a delivered-only Customers dashboard path for founders with a new Supabase RPC, cached admin API route, and inline founder-dashboard tab covering total/new/returning customers, repeat rate, LTV, segment splits, and top customers. The SQL is still manual-apply: `backend/sql/founder_dashboard_customers.sql` must be run in the Supabase SQL editor before the new route works.
- Files: `backend/sql/founder_dashboard_customers.sql`, `backend/server.js`, `frontend/founder-dashboard.html`, `CLAUDE.md`, `docs/WORKLOG.md`
- Verification: `node --check backend/server.js`; inline-script syntax compile for `frontend/founder-dashboard.html`; `npm.cmd test` from `backend`; targeted review of `backend/sql/founder_dashboard_customers.sql`
- Commit(s): (pending commit in this working tree)

## 2026-07-04 - Optimize founder products dashboard query path
- What: Reworked the founder Products RPC to source delivered-order eligibility from `report_order_facts` instead of rebuilding RTO and delivered status from raw courier tables on every request. Added targeted lookup indexes and removed the redundant Shopify `distinct on (s.id)` pass so large month ranges do less scanning before SKU parsing and expansion.
- Files: `backend/sql/founder_dashboard_products.sql`, `docs/WORKLOG.md`
- Verification: `git diff --check -- backend/sql/founder_dashboard_products.sql`; targeted source review of `backend/sql/founder_dashboard_products.sql` against `backend/sql/report/report_order_facts.sql`
- Commit(s): (pending commit in this working tree)

## 2026-07-04 - Add founder products hover tooltip and SKU allocation column
- What: Extended the founder Products tab so the category donut shows a shared hover tooltip with category, sold quantity, and allocation percentage. Added an Allocation % column to the SKU-wise sales table so each SKU shows its share of total delivered units in the selected range.
- Files: `frontend/founder-dashboard.html`, `docs/WORKLOG.md`
- Verification: inline-script syntax compile for `frontend/founder-dashboard.html`; `git diff --check -- frontend/founder-dashboard.html`
- Commit(s): (pending commit in this working tree)

## 2026-07-04 - Add founder products dashboard tab and RPC
- What: Added a new founder Products tab with shared month-range controls, delivered-only SKU/category sales rendering, and a new Supabase RPC plus API route to serve the aggregated product dashboard payload. Kept the scope inline to the existing founder page and mirrored the existing founder orders cache and auth behavior.
- Files: `backend/sql/founder_dashboard_products.sql`, `backend/server.js`, `frontend/founder-dashboard.html`, `CLAUDE.md`, `docs/WORKLOG.md`
- Verification: `npm.cmd test` from `backend`; inline-script syntax compile for `frontend/founder-dashboard.html`; `node --check backend/server.js`; targeted diff review of SQL/API/frontend/docs changes
- Commit(s): (pending commit in this working tree)

## 2026-07-04 - Validate Supabase delivered SKU sales query inputs
- What: Verified the live Supabase schemas and profiled Shopify, courier, mapping, and master-order data to design a production PostgreSQL query for delivered sales quantity by date and SKU. Confirmed the stable Shopify line-item key, checked duplicate and unmapped SKU patterns, and aligned delivered-order logic with the app's canonical master-order status model.
- Files: `docs/WORKLOG.md`
- Verification: read-only Supabase schema probes; full paginated validation scans of `shopify`, `product_map_items`, and `master_orders`; source review of `backend/shopify/orders/orderSync.js`, `backend/sql/update_master_orders.sql`, and `backend/sql/report/report_order_facts.sql`
- Commit(s): (pending commit in this working tree)

## 2026-07-04 - Remove Ozontel legacy fallback and add productive hours
- What: Removed the `break_name` compatibility path from the Ozontel agent-login import so the sync now requires the real `break` column, and updated the team-performance report logic so `pause` rows with `MeetingReview` count toward productive time. Also kept the OFD / NDR / RTO report layout aligned with the new productive-hours column and dropped the `NDR to RTO` display block.
- Files: `backend/scripts/sync.js`, `backend/sql/get_team_performance_dashboard.sql`, `frontend/report.html`, `docs/WORKLOG.md`
- Verification: `node --check backend/scripts/sync.js`; inline-script compile check for `frontend/report.html`; `npm.cmd test` from `backend/`; manual source review of `backend/sql/get_team_performance_dashboard.sql`
- Commit(s): (pending commit in this working tree)

## 2026-07-04 - Founder orders chart containment and smooth trend lines
- What: Tightened the Founder Orders trend chart renderer so lines, markers, and hover targets stay inside the plot area, while restoring smooth curves with monotone cubic spline interpolation to avoid visual overshoot. Also shortened monthly axis labels and added chart headroom so peaks do not clip the frame.
- Files: `frontend/founder-dashboard.html`, `docs/WORKLOG.md`
- Verification: inline-script syntax compile for `frontend/founder-dashboard.html`; targeted `git diff -- frontend/founder-dashboard.html` review of chart rendering changes
- Commit(s): `c74f227` `Keep founder order trend charts inside bounds`; `91c9c56` `Update founder chart fix worklog entry`

## 2026-07-04 - Founder orders month-range picker and global trend toggle
- What: Replaced the Founder Orders date presets with an instant-apply year plus consecutive-month range selector, added one global daily/monthly trend toggle for all five charts, and rewired the Orders KPI cohort percentages client-side so COD, prepaid, and partially paid rows use consistent denominators.
- Files: `frontend/founder-dashboard.html`, `docs/WORKLOG.md`
- Verification: inline-script syntax compile for `frontend/founder-dashboard.html`; `npm.cmd test` from `backend/`; targeted grep cleanup for removed Orders range/apply/monthly-panel code
- Commit(s): `2d4e988` `Founder dashboard orders month range picker and trend toggle`

## 2026-07-03 - Remove Ozontel break_name fallback
- What: Dropped the legacy `break_name` compatibility path from the Ozontel import script and made the Team Performance productive-hours SQL read the real `break` column directly, including the `pause` + `MeetingReview` exception.
- Files: `backend/scripts/sync.js`, `backend/sql/get_team_performance_dashboard.sql`, `docs/WORKLOG.md`
- Verification: targeted grep for `break_name` after cleanup; planned `node --check backend/scripts/sync.js`
- Commit(s): (pending commit in this working tree)

## 2026-07-03 - Count pause MeetingReview productive time
- What: Updated the Team Performance RPC so productive hours now include `pause` rows only when the break reason is `MeetingReview`, while keeping the existing active-event logic unchanged.
- Files: `backend/sql/get_team_performance_dashboard.sql`, `docs/WORKLOG.md`
- Verification: static review of the updated SQL filter; targeted grep for the new `pause` + `MeetingReview` condition
- Commit(s): (pending commit in this working tree)

## 2026-07-03 - Remove OFD NDR to RTO output
- What: Removed the OFD / NDR / RTO `NDR to RTO` outcome block from the Team Performance view and print layout, while keeping `Total Productive Hours` and the other OFD outcome metrics.
- Files: `frontend/report.html`, `docs/WORKLOG.md`
- Verification: `node -e` inline-script compile check against `frontend/report.html`; targeted grep for OFD Team Performance labels
- Commit(s): (pending commit in this working tree)

## 2026-07-03 - Remove OFD NDR to RTO block
- What: Removed the `NDR to RTO` outcome block from the OFD / NDR / RTO Team Performance view and print layout, while keeping the per-agent `Total Productive Hours` block and the remaining OFD outcome metrics.
- Files: `frontend/report.html`, `docs/WORKLOG.md`
- Verification: `node -e` inline-script compile check against `frontend/report.html`; targeted grep check for OFD Team Performance labels
- Commit(s): (pending commit in this working tree)

## 2026-07-03 - Refine OFD productive-hours layout
- What: Reworked the OFD / NDR / RTO Team Performance layout so `Total Productive Hours` stays per-agent in its own Productivity block instead of feeling merged into the outcome summary. Kept the same `productive_seconds` source and left the other team sections unchanged.
- Files: `frontend/report.html`, `docs/WORKLOG.md`
- Verification: `node -e` inline-script compile check against `frontend/report.html`; grep confirmation that the Team Performance configs still include `productive_seconds`
- Commit(s): (pending commit in this working tree)

## 2026-07-08 - Reduce workspace/report load amplification
- What: Added short-lived caching and in-flight dedupe for ABC workspace list fetches, invalidated that cache on ABC mutations, and made report-fact refreshes queue/debounce instead of firing synchronously from every write path. Also scoped partial master-order refresh work to the touched courier rows and added abort/stale-request protection to the ABC, COD, OPS, and Work workspace loaders.
- Files: `backend/server.js`, `backend/sql/update_master_orders.sql`, `backend/sql/report/report_order_facts.sql`, `frontend/abc-workspace.html`, `frontend/ops-workspace.html`, `frontend/cod-confirmation.html`, `frontend/work.html`, `docs/WORKLOG.md`
- Verification: `node --check backend/server.js`; `git diff --check`
- Commit(s): (pending commit in this working tree)

## 2026-07-22 - Exclude terminal RTO orders from transit thresholds
- What: Restricted RTO transit-day filtering to RTO orders whose normalized status is in transit or returning, while leaving All Transit visibility unchanged. Updated the workspace card display so canonical terminal RTO rows read “RTO Delivered” and no longer accrue transit-day messaging.
- Files: `backend/sql/get_workspace_orders_paginated.sql`, `backend/server.js`, `frontend/work.html`, `backend/scripts/test-work-ui.js`, `docs/WORKLOG.md`
- Verification: `node scripts/test-work-ui.js` (56 passed); `npm.cmd test` from `backend/` (44 passed); `git diff --check`.
- Commit(s): (pending commit in this working tree)

## 2026-07-03 - Add productive hours to team performance report
- What: Extended the Team Performance Report so ABC, COD, OFD / NDR / RTO, and DISPATCH OPS now show `Total Productive Hours` using the existing `productive_seconds` metric. Kept the CS calculation unchanged and mirrored the new column in both the on-screen table and print/PDF layout.
- Files: `frontend/report.html`, `docs/WORKLOG.md`
- Verification: `node -e` inline-script compile check against `frontend/report.html`; grep confirmation that `productive_seconds` and `Total Productive Hours` are wired into all five Team Performance configs
- Commit(s): (pending commit in this working tree)

## 2026-07-03 - Complete backend scripts and services catalog in CLAUDE
- What: Expanded `CLAUDE.md` so every current file in `backend/scripts/` and `backend/services/` now has a stated purpose and folder rationale. Kept the change docs-only: no renames, no file moves, no runtime behavior changes.
- Files: `CLAUDE.md`, `docs/WORKLOG.md`
- Verification: `rg --files backend/scripts backend/services`; manual coverage check against the `Backend file meaning` tables; `git diff --check`
- Commit(s): (pending commit in this working tree)

## 2026-07-03 - Semantic Shopify naming and folder cleanup
- What: Renamed and regrouped the Shopify integration so folder names explain ownership: transport in `client/`, store-credit logic in `storeCredit/`, flow-specific sync code in `orders/` and `customers/`, and shared helpers in `shared/`. Kept `backend/scripts/fetch-shopify*.js` as stable wrappers for `server.js` and operators, and expanded `CLAUDE.md` so each backend JS file has a stated purpose and folder rationale.
- Files: `backend/shopify/client/graphqlClient.js`, `backend/shopify/storeCredit/storeCreditService.js`, `backend/shopify/orders/orderSync.js`, `backend/shopify/customers/customerSync.js`, `backend/shopify/shared/syncConfig.js`, `backend/shopify/shared/money.js`, `backend/scripts/fetch-shopify.js`, `backend/scripts/fetch-shopify-customers.js`, `backend/test/shopifyCustomers.test.js`, `backend/test/shopifyOrders.test.js`, `CLAUDE.md`
- Verification: `node --check backend/shopify/client/graphqlClient.js`; `node --check backend/shopify/storeCredit/storeCreditService.js`; `node --check backend/shopify/orders/orderSync.js`; `node --check backend/shopify/customers/customerSync.js`; `node --check backend/shopify/shared/syncConfig.js`; `node --check backend/shopify/shared/money.js`; `node --check backend/scripts/fetch-shopify.js`; `node --check backend/scripts/fetch-shopify-customers.js`; `npm.cmd test` from `backend/`; grep checks for removed old Shopify paths
- Commit(s): `ccf7e3e` `Refine Shopify file naming and folder allocation`

## 2026-07-03 - Shopify sync module extraction
- What: Reorganized Shopify sync code into `backend/shopify/` modules so the order and customer sync internals are separated from the CLI wrappers. Kept the existing `backend/scripts/fetch-shopify*.js` entrypoints stable for `server.js` and human operators.
- Files: `backend/shopify/syncConfig.js`, `backend/shopify/ordersSync.js`, `backend/shopify/customersSync.js`, `backend/scripts/fetch-shopify.js`, `backend/scripts/fetch-shopify-customers.js`, `backend/test/shopifyCustomers.test.js`, `backend/test/shopifyOrders.test.js`, `CLAUDE.md`
- Verification: `node --check backend/shopify/syncConfig.js`; `node --check backend/shopify/ordersSync.js`; `node --check backend/shopify/customersSync.js`; `node --check backend/scripts/fetch-shopify.js`; `node --check backend/scripts/fetch-shopify-customers.js`; `npm.cmd test` from `backend/`
- Commit(s): `7e3be84` `Refactor Shopify sync into backend/shopify modules`

## 2026-07-03 - Finalize frontend helper dedup
- What: Finished the remaining shared-helper/auth dedup on `work.html`, `report.html`, and `founder-dashboard.html`; removed dead `frontend/js/config.js`; and updated the safe `backend/scripts/test-work-ui.js` harness to inline shared JS so it still validates `work.html` after the helper extraction.
- Files: `frontend/js/helpers.js`, `frontend/js/premium-ux.js`, `frontend/js/config.js` (removed), `frontend/login.html`, `frontend/index.html`, `frontend/users.html`, `frontend/cod-confirmation.html`, `frontend/ops-workspace.html`, `frontend/cs-workspace.html`, `frontend/abc-workspace.html`, `frontend/work.html`, `frontend/report.html`, `frontend/founder-dashboard.html`, `backend/scripts/test-work-ui.js`
- Verification: `node --check frontend/js/helpers.js`; `node --check frontend/js/premium-ux.js`; inline-script `vm.Script` compile on all 10 `frontend/*.html` pages; `npm.cmd test` from `backend/`; `node scripts/test-work-ui.js`; local server boot + HTTP checks for `/login.html` 200, `/work.html` 302 unauthenticated, `/js/premium-ux.js` 200, `/js/helpers.js` 200, `/css/premium-ux.css` 200, `/js/config.js` 404; grep checks for stale config refs and old `202606` cache-busts.
- Commit(s): `d5cfaf1` `Frontend dedup: shared WorkspaceUtils/PremiumUX helpers, shared auth+logout bootstrap, remove dead config.js, unify cache-bust to v=20260703.`

## 2026-07-03 - Project context docs, safe cleanup, frontend helper dedup
- What: Added `CLAUDE.md`/`docs/WORKLOG.md`/`AGENTS.md` as the canonical onboarding context for any future session; removed dead/orphaned files (unused `glasafe.png`, orphaned root `node_modules`, dead `.gitignore` rule, empty stray dirs); deduplicated copy-pasted frontend helpers (`escapeHtml`, `formatMoney`, `formatDate`, `parseDbTimestamp`, `debounce`, auth-bootstrap, logout) into the existing shared `frontend/js/helpers.js` (`WorkspaceUtils`) and `frontend/js/premium-ux.js` (`PremiumUX`). No folder moves, no route changes, no server.js split - deployment layout untouched.
- Files: `CLAUDE.md`, `docs/WORKLOG.md`, `AGENTS.md`, `backend/package.json`, `.gitignore`, `frontend/js/helpers.js`, `frontend/js/premium-ux.js`, all 10 `frontend/*.html` pages, `frontend/assets/glasafe.png` (removed), `frontend/js/config.js` (removed).
- Verification: `npm test` (backend) before/after each commit; `node scripts/test-work-ui.js` before/after deleting root `node_modules` and after `work.html` edits; inline-script syntax check (`vm.Script` compile) on all 10 HTML pages; local server boot + curl checks on key routes/assets; manual browser click-through of all 10 pages.
- Commit(s): `c108966` `Add project context docs: CLAUDE.md, docs/WORKLOG.md, AGENTS.md`; `9fc55ca` `Cleanup: declare jsdom devDependency, drop orphan root node_modules, remove unused glasafe.png and dead .gitignore rule`; `d5cfaf1` `Frontend dedup: shared WorkspaceUtils/PremiumUX helpers, shared auth+logout bootstrap, remove dead config.js, unify cache-bust to v=20260703.`

## 2026-07-03 - Fix scroll anchoring on save + make Ops Mark filter multi-select (backfilled from git history)
- What: Ops workspace's Ops Mark filter became multi-select; scroll position preserved on save actions.
- Commit(s): `59f45f8` `Fix scroll anchoring on save + make Ops Mark filter multi-select`

## 2026-06-30 - Preserve workspace position + fix OFD/NDR/RTO reporting (backfilled from git history)
- What: Workspace scroll/pagination position preserved after save/action reloads; OFD/NDR/RTO reporting and historical-import handling fixed.
- Commit(s): `ccae662` `Preserve workspace position after save and action reloads`; `fce2659` `Fix OFD NDR RTO reporting and historical import handling`

## 2026-06-29 - CS workspace, founder dashboard, trend charts, customer table (backfilled from git history)
- What: Added the CS workspace page (lead replacement / debit note / store credit / refund) with its first automated test; founder dashboard filter restyle + CS nav link; daily trend charts with single-point handling; Shopify customer table.
- Commit(s): `b2ea815` `Add CS workspace page + test, founder dashboard, filter restyle, CS nav link`; `8e75966` `Add daily trend charts to Founder Dashboard with single-point handling`; `7530b4b` `customer table`

## 2026-06-24 to 2026-06-27 - Shopify customer sync (backfilled from git history)
- What: Shopify customer sync added (`fetch-shopify-customers.js`), customer tables, related patches.
- Commit(s): `12d06e0` `patch update`; `e02a89c` `Update Shopify customer sync and repo changes`; `6187712` `just check`; `5dbbf4e` `patch`

## 2026-06-23 - Team Performance admin gating + button styling unification (backfilled from git history)
- What: Restricted Team Performance report to Admin users only; unified button styling across all workspaces; general application update.
- Commit(s): `68bc5a9` `Unify button styling across all workspaces`; `10559e7` `Update application with all changes`; `1e3fbbf` `Restrict Team Performance report to Admin users only`

## 2026-06-20 - CSV import (backfilled from git history)
- What: Generic CSV import portal added and iterated on (FE work, multiple import patches).
- Commit(s): `670255e` `patch`; `fad4450` `patch 2`; `057e104` `FE`; `614f422` `csv Import`; `271b4dd` `csv import again`; `dd43a19` `csv import`

## 2026-06-18 to 2026-06-19 - Report engine + ABC/report patches, SUPER UPDATE (backfilled from git history)
- What: Reporting engine and infra added; ABC + report patches; a broad update touching multiple workspaces.
- Commit(s): `419b90f` `infra and report engine`; `2b511e3` `ABC and REPORT PATCH`; `590cdfc` `SUPER UPDATE`

## 2026-06-16 to 2026-06-17 - OPS workspace + header/ABC patches (backfilled from git history)
- What: Dedicated OPS dispatch workspace added and patched; header patches; ABC workspace patches; server patch.
- Commit(s): `5a1cb1b` `OPS WORKSPACE UPDATED`; `b9f6a11` `patch update`; `60c23eb` `patch update`; `2cc794a` `Header Patch`; `61f31a7` `Header Patch`; `de58783` `ABC Patch`; `68aa6b6` `server patch`; `d2b2ba0` `ABC PATCH`

## 2026-06-15 - COD confirmation workspace + ABC cart (backfilled from git history)
- What: COD confirmation workspace flow and filters added/fixed; master-sync behavior fixed; ABC (abandoned cart) feature added.
- Commit(s): `8c4bf7a` `Update COD confirmation workspace flow and filters`; `e9c80e4` `Fix COD confirmation and master sync behavior`; `5ea3f1e` `Update COD and OPS assignment flows`; `54954ee` `ABC CART ADDED`; `fe99255` `your message`

## 2026-06-11 to 2026-06-12 - Core NDR/OFD/RTO workspace + upload portal (backfilled from git history)
- What: Core delivery-exception workspace built (assignment flow, ordering, visibility, filters, remarks, export); portal branding; upload portal menu and sync UI fixed.
- Commit(s): `90c0b92` `Fix workspace assignment, ordering, and visibility`; `3f1c7a9` `Fix workspace ordering and assignment flow`; `8a99da8` `Update portal branding and workspace filters`; `eba458d` `Update OPS filters remarks and export`; `c0488f4` `Fix upload portal menu and sync UI`

## 2026-06-10 - Initial commit + Render deployment (backfilled from git history)
- What: Initial Express + Supabase app scaffolded (login/auth); Render deployment and login debugging fixed.
- Commit(s): `50efa75` `Initial commit`; `740d476` `Fix login debugging and Render deployment`
## 2026-07-27 - Optimize OPS workspace RPC
- What: Reworked the OPS workspace pagination SQL around a narrow materialized candidate scope, early filtering/visibility, ID pagination, and page-only wide-row/JSON expansion. Consolidated the deployed array signature and added the missing AWB-generated and fulfillment-status filtering behavior.
- Files: `backend/sql/get_ops_workspace_orders_paginated.sql`
- Verification: `git diff --check`; live baseline and EXPLAIN results reviewed (781 ms broad request with temp spill, 97 ms filtered request without spill).
- Commit(s): pending in working tree
## 2026-07-27 - Optimize operational workspace RPC
- What: Reworked `get_workspace_orders_paginated` around a narrow candidate scope, candidate-scoped journey/action lookups, early queue/filter evaluation, ID-first pagination, and page-only wide-row JSON expansion. Added request-abort propagation for workspace rows and export RPC calls.
- Files: `backend/sql/get_workspace_orders_paginated.sql`, `backend/server.js`
- Verification: `node --check backend/server.js`; `npm.cmd test` (44 passed); `node scripts/test-work-ui.js` (56 passed); `git diff --check`.
- Commit(s): pending in working tree
## 2026-08-24 - Audit Team Performance productive-hour rules
- What: Audited the Team Performance productive-hours calculation and documented the event keywords and pause/break exception in the task response. No application behavior was changed.
- Files: `backend/sql/get_team_performance_dashboard.sql`, `backend/server.js`, `docs/WORKLOG.md`
- Verification: Read-only inspection of the Team Performance RPC filter and API route wiring.
- Commit(s): (pending commit in this working tree)
## 2026-09-03 - Permission redesign implementation in progress
- What: Added additive granular permission and C2P/CS tag SQL, centralized ADMIN-effective permission handling, rewired backend workspace/report/incentive gates, added workspace page redirects, and updated client navigation and portal access checks. Incentive Engine remains to be fully moved from report.html into the Founder Dashboard.
- Files: backend/sql/add_granular_permissions.sql, backend/sql/add_employee_c2p_and_cs_tags.sql, backend/sql/report/report_order_facts.sql, backend/server.js, backend/scripts/manage-user.js, frontend/*.html, frontend/js/premium-ux.js
- Verification: `node --check backend/server.js`; `cd backend && npm.cmd test` (58 passed). Supabase SQL was not run.
- Commit(s): none
## 2026-09-03 - Complete Incentive Engine separation pass
- What: Removed the Incentive Engine navigation/section from Report and added a Founder Dashboard Incentive Engine section gated by founder dashboard access. Report scripts now parse cleanly without the removed DOM.
- Files: frontend/report.html, frontend/founder-dashboard.html
- Verification: Inline JavaScript compilation for report, founder dashboard, and users pages; backend syntax check; `cd backend && npm.cmd test` (58 passed); `git diff --check`.
- Commit(s): none
## 2026-09-03 - Finish report and founder incentive routing
- What: Removed the Incentive Engine navigation and rendered section from Report, kept report initialization limited to the four report types plus Team Performance, and added a month-selectable Founder Dashboard Incentive Engine view using the founder access gate.
- Files: frontend/report.html, frontend/founder-dashboard.html
- Verification: Node syntax checks for backend and affected inline scripts; `cd backend && npm.cmd test -- --test-reporter=dot` (58 passed); `git diff --check`.
- Commit(s): none
## 2026-09-03 - Complete report access fallback
- What: Added an explicit no-report-access empty state and ensured an unauthorized report query falls back to the first permitted report tab. Founder Incentive Engine settings are editable through the founder-gated view.
- Files: frontend/report.html, frontend/founder-dashboard.html
- Verification: Inline JavaScript compilation; backend syntax check; `cd backend && npm.cmd test -- --test-reporter=dot` (58 passed); `git diff --check`.
- Commit(s): none
## 2026-09-03 - Complete Founder Incentive controls
- What: Added founder-gated agent listing, add/remove assignment actions, editable monthly settings, and target/rate ladder rendering to the Founder Incentive Engine. Team-performance assignment mutations now allow Founder Dashboard users for this workflow.
- Files: backend/server.js, frontend/founder-dashboard.html
- Verification: Backend syntax check, affected inline-script compilation, `cd backend && npm.cmd test -- --test-reporter=dot` (58 passed), `git diff --check`.
- Commit(s): none
## 2026-10-07 - Add ABC retention campaign eligibility window
- What: ABC now shows only leads older than 30 hours whose matching phone/email has no Shopify order during the lead's first 30 hours. The rule applies before ABC counts, pagination, searches, work filters, administrator visibility, assignment and save checks. Added Shopify contact indexes, atomic ABC assignment SQL, cache invalidation after Shopify imports, and explanatory UI text.
- Files: `backend/sql/get_abc_workspace_orders_paginated.sql`, `backend/sql/save_abc_workspace_case.sql`, `backend/sql/assign_abc_workspace_tickets.sql`, `backend/sql/abc_retention_window.sql`, `backend/server.js`, `frontend/abc-workspace.html`
- Runbook: `docs/ABC_RETENTION_WINDOW_ROLLOUT.md` records the manual SQL order, assigned-ticket safety checks, post-apply verification, and cache guidance.
- Rollout: Apply `abc_retention_window.sql`, then the updated ABC listing, assignment and save SQL files in Supabase SQL Editor. Repository edits do not change the live database.
- Rollout safety: Existing assigned ABC tickets remain visible and can be completed; the 30-hour/order rule applies when new tickets are claimed and after an assigned ticket is released.
- Verification: `node --check backend/server.js`; `git diff --check`. Live SQL verification and deployment remain separate authorized steps.

## 2026-10-26 - Convert Founder creator cards into quotation tabs

- What: Replaced the oversized Instagram Creator cards with a compact table under three tabs: Accepted, Negotiate (Pending), and Creators List. Creators List remains the permanent master list and orders loaded creators by their newest creation, follow-up, or quotation-decision activity. Accepted uses Creator, Instagram, Topic, Active Ad Link, Domain, Reach, Language, and Active Time columns, with backend-dependent values left as placeholders. Negotiate (Pending) uses Creator, Instagram, Topic, Next Follow-Up, Quoted Price, Price from Founder, and Accept/Reject columns; the founder price is a frontend placeholder pending its persistence design. Declined decisions remain visible in Creators List. Added founder-only quotation-decision routes and a nullable decision model that remains separate from follow-up progress.
- Files: `frontend/founder-dashboard.html`, `backend/server.js`, `backend/services/influencerCore.js`, `backend/sql/create_influencer_tables.sql`, `backend/sql/add_creator_quotation_status.sql.tmp`, `CLAUDE.md`, `PROJECT_BRAIN.md`.
- Rollout: The table works with the current creator data. Accept, Negotiate, and Decline actions require the ignored additive SQL file to be manually applied in Supabase with separate explicit authorization. No live SQL was applied.
- Verification: backend syntax check; Founder Dashboard inline-script compilation; `git diff --check`; restarted the local service and confirmed `/login.html` returns 200 while the new quotation endpoint returns 401 without a session. Automated tests were not run.
- Commit(s): pending in working tree.
## 2026-10-27 - Guard Team Dashboard creator visibility by team
- What: Added a frontend team check so Social renders only `SOCIAL` creators and Marketing renders only `MARKETING` creators, even if an API response contains an unexpected team row.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Backend syntax checks, focused core/frontend tests: 20 passed and one unrelated existing `contacted_at` assertion failed; no live database changes.
- Rollout: Restart the backend after deploying the filtered API code, then refresh the page.
- Commit(s): pending in working tree

## 2026-10-27 - Make creator-team migration compatible with older creator schema
- What: Removed the migration's direct dependency on optional `total_amount_spent`; the team-scoped RPC now preserves any optional columns present in the live `influencers` row through `to_jsonb`.
- Files: `backend/sql/add_creator_team.sql.tmp`, `docs/WORKLOG.md`
- Verification: SQL source review, backend syntax check, and `git diff --check`; no live SQL was run by the agent.
- Rollout: Rerun the corrected `backend/sql/add_creator_team.sql.tmp` in Supabase.
- Commit(s): pending in working tree

## 2026-10-27 - Store uppercase creator team assignments
- What: Confirmed the Supabase creator-team column stores `SOCIAL` or `MARKETING`, based on the Team Dashboard tab used to save the creator. The API still accepts case-insensitive team filters and normalizes them before querying.
- Files: `backend/services/influencerCore.js`, `backend/sql/create_influencer_tables.sql`, `backend/sql/add_creator_team.sql.tmp`, `backend/test/influencerCore.test.js`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Backend syntax and focused creator tests; no live SQL or deployment actions.
- Rollout: Apply `backend/sql/add_creator_team.sql.tmp` manually in Supabase with explicit authorization.
- Commit(s): pending in working tree
## 2026-10-27 - Show creator source in Founders Dashboard
- What: Added a Saved By column to the Founders Dashboard Creators List. It displays `SOCIAL` or `MARKETING` from the persisted `creator_team` value; Team Dashboard list columns remain unchanged.
- Files: `frontend/influencer-followup.html`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Backend syntax and focused creator tests: 20 passed and one unrelated existing `contacted_at` assertion failed; no live database changes.
- Commit(s): pending in working tree
## 2026-10-27 - Complete creator-team SQL rollout compatibility
- What: Updated the additive team migration to replace the existing creator-save RPC so the selected tab is actually persisted. Also made the optional metrics and quotation migrations safe for the current schema and preserved `creator_team` when metrics are enabled.
- Files: `backend/sql/add_creator_team.sql.tmp`, `backend/sql/add_creator_metrics.sql.tmp`, `backend/sql/add_creator_quotation_status.sql.tmp`, `docs/WORKLOG.md`
- Verification: SQL source review and `git diff --check`; no live SQL was run by the agent.
- Rollout: Rerun the corrected team migration, then apply the optional creator migrations in the documented order.
- Commit(s): pending in working tree
## 2026-10-27 - Remove partnership totals from Add Creator
- What: Removed Actual Amount Spent and Ads Running Currently from the Add Creator form and create payload. Existing creator cards retain the separate Update Totals action for later entry.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Backend syntax checks and focused core/frontend tests: 20 passed and one unrelated existing `contacted_at` assertion failed; no live database changes.
- Commit(s): pending in working tree
## 2026-10-27 - Repair team assignment after creator save
- What: Added a backend fallback that corrects `creator_team` to the selected `SOCIAL` or `MARKETING` value when an older live create RPC returns the column default instead of the submitted team.
- Files: `backend/services/influencerCore.js`, `backend/test/influencerCore.test.js`, `docs/WORKLOG.md`
- Verification: Creator API/core/frontend checks: 27 passed and one unrelated existing `contacted_at` assertion failed; `git diff --check` passed.
- Rollout: Restart/deploy the backend after this change and rerun the corrected team migration to update the live create RPC.
- Commit(s): pending in working tree

## 2026-10-29 - Move execution form off Payment action
- What: Routed the frontend-only contract, delivery, payment-terms, and total-cost form to the unlocked Execution workflow circle. Disabled the hero Payments action and Payment workflow circles until the payment workflow is implemented.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Focused frontend workflow tests passed; `git diff --check` passed. No backend or live Supabase changes.
- Rollout: None; frontend-only behavior is served by the existing local Express service.
- Commit(s): pending in working tree

## 2026-10-29 - Add execution product picker with quantities
- What: Added an authenticated product-list endpoint backed by `public.product_map_items.component_name`. Replaced the multi-select with compact product dropdown rows, a `+ Add product` action, per-product quantities, duplicate-row support, and a total item count in the frontend execution draft.
- Files: `backend/server.js`, `backend/services/influencerCore.js`, `backend/test/influencerCore.test.js`, `backend/test/influencerFrontend.test.js`, `frontend/influencer-followup.html`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Node syntax checks, focused product/workflow tests passed, and no live Supabase SQL was run.
- Rollout: No schema rollout. The existing service must be restarted/redeployed for `GET /api/influencers/products` to be available.
- Commit(s): pending in working tree

## 2026-10-29 - Bind Execution form to the clicked creator
- What: Removed the creator dropdown from Execution. The clicked creator remains selected and is shown in the form header; Date of Negotiation Close is presented first and reflects the Founder acceptance timestamp. Product rows remain dropdown-only with quantities.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Focused Execution frontend test passed; no backend or live Supabase changes.
- Rollout: None beyond the already restarted local service.
- Commit(s): pending in working tree

## 2026-10-29 - Restore local Supabase authentication connectivity
- What: Diagnosed the local login 500 response as a sandbox-launched Node process being unable to connect to Supabase (`EACCES` during employee lookup). Restarted the existing Express service with network access enabled.
- Files: `docs/WORKLOG.md`
- Verification: `/health` and `/login.html` return 200; a deliberately invalid credential now returns the expected 401 instead of a server error. No application code or live data was changed.
- Rollout: Keep the local server running with network access when authentication or Supabase-backed routes are needed.
- Commit(s): pending in working tree

## 2026-10-29 - Persist Execution form data through Supabase
- What: Added protected `PATCH /api/influencers/:id/execution` persistence, server-side validation and cost calculation, Founder confirmation timestamp capture, Supabase Storage contract upload, and frontend multipart save handling. Products and quantities are stored as JSONB on the existing creator row.
- Files: `backend/server.js`, `backend/services/influencerCore.js`, `backend/test/influencerCore.test.js`, `backend/test/influencerFrontend.test.js`, `frontend/influencer-followup.html`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Node syntax checks, focused Execution normalization/save tests, `git diff --check`, and localhost health check passed. No synthetic creator or Execution record was written to live Supabase.
- Rollout: The user applied `backend/sql/add_creator_execution_columns.sql.tmp`; the local server was restarted with network access. Contract files use the existing `GlasafeOPS` Storage bucket unless `CREATOR_CONTRACT_BUCKET` is configured.
- Commit(s): pending in working tree

## 2026-10-29 - Simplify Execution logistics fields
- What: Removed Execution Link and Execution Date from the UI. Execution saves now present only Tracking Link, Dispatch Date, and Product Reached Date; the existing database columns remain nullable for compatibility.
- Files: `frontend/influencer-followup.html`, `backend/services/influencerCore.js`, `backend/test/influencerCore.test.js`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: Focused Execution tests and Node syntax checks passed; no live data changes.
- Rollout: None beyond the running local service.
- Commit(s): pending in working tree

## 2026-10-29 - Show saved Execution records read-only
- What: Restored the Execution Link and calendar Execution Date fields, populated completed Execution forms from Supabase values, disabled editing/upload/product additions after save, and marks the Execution workflow circle complete from `execution_saved_at`.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Focused Execution open/save/read-only tests passed; no live data changes.
- Rollout: None beyond the running local service.
- Commit(s): pending in working tree
## 2026-10-31 - Remove advance date and amount fields from Payment
- What: Removed the Payment dialog's `Date of Advance` and `Amount Paid (Advance)` fields and their stale population logic. Execution still remains the source for the generated payment-terms text.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: focused frontend test and `git diff --check` pending.
- Commit(s): pending in working tree

## 2026-10-31 - Make Payment Unpaid Balance automatic and editable
- What: Payment now initializes Unpaid Balance from the accepted creator quotation minus the Execution advance, allows a user override, and persists the edited value through the existing `execution_remaining` column.
- Files: `frontend/influencer-followup.html`, `backend/server.js`, `backend/services/influencerCore.js`, `backend/test/influencerFrontend.test.js`, `backend/test/influencerCore.test.js`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: focused frontend/core tests and `git diff --check` pending.
- Commit(s): pending in working tree

## 2026-10-31 - Support multiple Payment AD Rights entries
- What: Added repeatable AD Rights rows with per-row totals and an always-available Add button. Existing single values remain compatible; multiple values are stored as semicolon-separated canonical strings in the existing `payment_ad_rights` text column.
- Files: `frontend/influencer-followup.html`, `backend/server.js`, `backend/services/influencerCore.js`, `backend/test/influencerFrontend.test.js`, `backend/test/influencerCore.test.js`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: focused AD Rights tests and `git diff --check` pending.
- Commit(s): pending in working tree

## 2026-10-31 - Replace Payment Made filter with content category filter
- What: Removed the Creator List's Payment Made filter and added a content-category filter populated from standard and saved custom creator categories. Category matching applies to both the creator table and cards and loads the full paginated list when active.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: focused creator-list test and `git diff --check` pending.
- Commit(s): pending in working tree

## 2026-10-31 - Deduplicate content category filter options
- What: Category filter options now deduplicate case variants such as `Lifestyle` and `lifestyle` while retaining one display label.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: focused category-filter test and `git diff --check` pending.
- Commit(s): pending in working tree

## 2026-10-31 - Add Previous page to Creator List pagination
- What: Added a Previous page control to the Creator List summary pagination. It appears after moving beyond the first page and works with the existing page-size and filter behavior.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: focused pagination test and `git diff --check` pending.
- Commit(s): pending in working tree

## 2026-10-31 - Link Payment date to Execution date
- What: Renamed Payment's Date of Contract field to Date of Execution, linked it to the saved Execution date, and made it read-only. Legacy payment dates remain a fallback when older records have no Execution date.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: focused Payment test and `git diff --check` pending.
- Commit(s): pending in working tree

## 2026-10-31 - Enforce Payment persistence column mapping
- What: Confirmed the Payment form sends Terms, Unpaid Date, Unpaid Balance, and Invoice through the new columns; the backend now derives the stored legacy payment date from the saved Execution date so stale client values cannot override it.
- Files: `backend/services/influencerCore.js`, `backend/test/influencerCore.test.js`, `docs/WORKLOG.md`
- Verification: focused Payment tests and `git diff --check` pending.
- Commit(s): pending in working tree

## 2026-10-31 - Simplify Payment AD Rights rate labels
- What: Removed the currency-per-month bracket text from all Payment AD Rights rate labels, including dynamically added rows.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: focused AD Rights test and `git diff --check` pending.
- Commit(s): pending in working tree

## 2026-10-31 - Open Creator List by default
- What: Direct visits to `influencer-followup.html` now open the Creator List automatically. The existing Creator List control still toggles the list closed and open, and other workspace panels can close it when selected.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: focused Creator List/default-open tests, `node --check server.js`, and `git diff --check` passed.
- Commit(s): pending in working tree

## 2026-10-31 - Make workflow filters stage-specific
- What: Creator List workflow filters now use the latest completed stage. Creators completed through Negotiation, Execution, or Payment no longer appear in earlier completed-stage filters.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: 7 focused Creator List/default-open/filter tests passed, `node --check server.js`, and `git diff --check` passed.
- Commit(s): pending in working tree

## 2026-10-31 - Add frontend AD Rights invoice controls
- What: Added an invoice upload field to every Payment AD Rights row. Any file format is accepted, the selected filename is shown, and an invoice is required when that row contains rate/month values. Per-row files are staged in the browser only for now and are not sent to the existing Payment endpoint.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: focused AD Rights tests, `node --check server.js`, and `git diff --check` passed.
- Rollout: No SQL or backend changes were made.
- Commit(s): pending in working tree

## 2026-10-31 - Open Payment after Execution save
- What: Successful Execution saves now close the Execution dialog and automatically open the Payment dialog for that creator.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: focused Execution/Payment tests, `node --check server.js`, and `git diff --check` passed.
- Commit(s): pending in working tree

## 2026-11-02 - Support repeat Instagram campaigns and creator history
- What: Repeat Instagram usernames now auto-mark Previously worked with us as Yes while preserving a fresh campaign form and new Supabase record. Creator List usernames open cross-campaign history with paid campaign/video totals, quoted and payment AD Rights, recorded spend, and total paid amount. Added the manual index migration needed for existing projects that still have the old unique username index.
- Files: `frontend/influencer-followup.html`, `backend/server.js`, `backend/services/influencerCore.js`, `backend/sql/create_influencer_tables.sql`, `backend/sql/allow_repeat_influencer_campaigns.sql.tmp`, `backend/test/influencerFrontend.test.js`, `backend/test/influencerCore.test.js`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: focused core/frontend tests passed (74 passed, 5 skipped), `git diff --check` passed. The Supabase migration was not applied by the agent.
- Commit(s): pending in working tree

## 2026-11-02 - Keep repeat campaigns pending approval
- What: Creator List Decision Status no longer inherits Accepted for a repeat campaign from a legacy `approach_completed` flag. Repeat campaigns remain visible with fresh Accept and Reject actions until their own quotation decision is saved.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: creator/core test run passed (75 passed, 5 skipped); syntax checks and `git diff --check` passed.
- Commit(s): pending in working tree

## 2026-11-02 - Autofill prior creator profile on repeat save
- What: When a prior Instagram username is detected, Add Creator now loads the saved profile fields into the new-campaign form without switching to edit mode. Duplicate-index errors now point to the manual repeat-campaign migration, which also enforces a false default for new Approach status.
- Files: `frontend/influencer-followup.html`, `backend/services/influencerCore.js`, `backend/sql/allow_repeat_influencer_campaigns.sql.tmp`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: focused repeat-campaign tests passed; syntax checks and `git diff --check` passed. Live Supabase SQL was not applied.
- Commit(s): pending in working tree

## 2026-11-02 - Protect influencer history route ordering
- What: Confirmed the history endpoint is registered before `/api/influencers/:id` and added a regression assertion. “Invalid creator ID” on the history dialog indicates a stale backend process or deployment serving the old route map.
- Files: `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: focused history/page tests passed (2/2); syntax and diff checks passed.
- Commit(s): pending in working tree

## 2026-11-03 - Rename creator Marketing team to Performance
- What: Renamed the creator-team UI labels from Marketing to Performance across Creator List, Team Dashboard, Add Creator, and preview text. Existing internal `MARKETING` Supabase values and filter slugs remain unchanged for compatibility.
- Files: `frontend/influencer-followup.html`, `backend/services/influencerCore.js`, `backend/test/influencerCore.test.js`, `backend/test/influencerFrontend.test.js`, `README.md`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: pending focused team-label tests and `git diff --check`.
- Commit(s): pending in working tree

## 2026-11-03 - Format payment AD Rights in influencer history
- What: Payment AD Rights entries in Influencer History now display one semicolon-delimited entry per line without changing the stored Supabase value.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: focused history test passed; syntax and `git diff --check` passed.
- Commit(s): pending in working tree

## 2026-11-03 - Fix later Negotiation quotation acceptance
- What: Accepting a pending later quotation now submits that round's price as the negotiated rate instead of retaining the previous higher rate. Disabled Accept buttons also explain whether a price is missing, above the closing rate, or already renegotiated.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`
- Verification: later-quotation acceptance test passed; syntax and `git diff --check` passed.
- Commit(s): pending in working tree
## 2026-11-03 - Export filtered Creator List to CSV
- What: Added an Export CSV button to Creator List. It exports the currently filtered creator profiles with profile, assignment, metrics, decision, and workflow-stage fields, including Excel-compatible escaping and UTF-8 encoding. No backend or SQL changes were needed.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: pending focused Creator List export test, syntax checks, and `git diff --check`.
- Commit(s): pending in working tree

## 2026-11-03 - Link granular Instagram Creator permissions
- What: Wired the five manually-created `employee_users` stage permissions through Supabase employee reads, JWT user data, User Management controls/table columns, frontend workflow controls, and server-side write guards. Add Creator continues to use View + Edit; Decision, Approach, Negotiation, Execution, and Payment are independent stage permissions. Completed stages remain readable but open read-only when their stage write permission is absent.
- Files: `backend/services/authCore.js`, `backend/server.js`, `frontend/users.html`, `frontend/influencer-followup.html`, `backend/test/influencerApi.test.js`, `backend/test/influencerFrontend.test.js`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Rollout: The user reports the five Supabase columns are already applied. No SQL or live database changes were executed by the agent.
- Verification: focused API/frontend permission tests passed; the full Creator API/frontend/navigation regression passed (70 passed, 5 skipped), plus `node --check server.js`, `node --check services/authCore.js`, and `git diff --check`.
- Commit(s): pending in working tree

## 2026-11-03 - Repair User Management responsive layout
- What: Updated the User Management table widths for all 25 columns, kept the table inside its horizontal scroll container on desktop, and added a stacked card layout for mobile widths. The employee permission dialog was widened slightly so the seven Creator permission controls do not feel cramped.
- Files: `frontend/users.html`, `docs/WORKLOG.md`
- Verification: inline User Management script parsed successfully, local server returned the protected page route, and `git diff --check` passed.
- Commit(s): pending in working tree

## 2026-11-03 - Freeze User Management employee names
- What: Made the Employee Name header and cells sticky at the left edge of the desktop/tablet table while the remaining permission and action columns scroll horizontally. Pinned cells have opaque backgrounds, layered above scrolling cells, and a subtle separator shadow; mobile cards keep their normal flow.
- Files: `frontend/users.html`, `docs/WORKLOG.md`
- Verification: inline User Management script parsed successfully and `git diff --check` passed.
- Commit(s): pending in working tree

## 2026-11-03 - Add fixed User Management scrolling and pagination
- What: Added a fixed bottom control bar with a synchronized horizontal scrollbar and Left/Right buttons for the desktop/tablet employee table. User Management now renders 10 employees per page with visible range, page count, Previous, and Next controls; edits and status changes preserve the current page, while newly created employees return to page 1. Mobile cards remain paginated and hide horizontal controls when there is no overflow.
- Files: `frontend/users.html`, `docs/WORKLOG.md`
- Verification: inline User Management script parsed successfully; `git diff --check` passed. Boundary verification for 0, 1, 10, 11, and 25 employees was attempted with a jsdom harness but did not produce a usable result, so browser verification remains recommended.
- Rollout: No backend, API, or database changes were made.
- Commit(s): pending in working tree

## 2026-11-05 - Refine Creator List and work history
- What: Replaced the primary Add Creator tab with Creator List and placed the Add Creator action in that list. Creator Dashboard no longer has Create Work or Edit Profile actions or a separate Instagram column; the handle under each creator opens work history. Work history now uses summary cards and per-work panels with decision, quote, execution/payment details, and stage controls. Creator List names open profile editing. Creator data is deduplicated by normalized Instagram handle when paging, and Create Work retains the selected creator while its dropdown refreshes.
- Visual correction: The dashboard tables inherited a global 58px first-column width intended for numbered tables, forcing creator names and handles to wrap and collide with adjacent cells. Added explicit column widths and minimum table widths for Creator List and Creator Dashboard so narrow viewports scroll rather than crush the identity column.
- Verification: Frontend inline script parse and `git diff --check`; no server was started.
- Files: `frontend/influencer-followup.html`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Rollout: Local UI changes only; no push or deployment.

## 2026-11-05 - Split creator profiles from campaign work
- What: Completed the creator workspace split into Add Creator, Create Work, and Creator Dashboard. Profiles now represent reusable creator identities; each campaign is a separate work with its own workflow, decision, status, and history. Existing creator stage routes continue through a linked legacy row, mirrored to the work record by a trigger.
- UI correction: The primary navigation is Creator List, Create Work, and Creator Dashboard. Add Creator lives inside Creator List. The dashboard opens history from the Instagram handle and shows works as separate cards. Creating a work explains that its creator is marked currently working while the work remains active.
- Database: Applied `backend/sql/creator_profiles_and_works.sql` to the configured GLASAFE Supabase project. Preflight found 167 influencer rows, 124 normalized usernames, 28 repeated-username groups, no blank usernames, no existing creator split tables, and an already non-unique username index. Verification confirmed 124 profiles, 167 works linked one-to-one with all 167 legacy rows, no orphan rows, and all profiles marked `previously_worked`. Existing records had no follow-ups to backfill; 2 works were already approved and 1 payment complete.
- Data correction: Replaced the mis-encoded separator in the 167 backfilled work titles with an ASCII hyphen. Corrected the migration source and verified no affected titles remain.
- Advisories: Existing project-wide RLS-without-policy, mutable-search-path, unindexed foreign-key, unused/duplicate-index, and Auth connection configuration advisories were observed. They are not introduced by this migration; the app accesses these tables through the service-role backend.
- Verification: Read-only Supabase count/link/status checks after migration; `node --check` on changed backend files; frontend inline script parse; `git diff --check`. No server was started and no deployment or push was performed.
- Files: `backend/server.js`, `backend/services/influencerCore.js`, `frontend/influencer-followup.html`, `backend/sql/creator_profiles_and_works.sql`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Rollout: Code remains local. Apply/deployment sequence is documented above; `influencers` remains the compatibility source for stage writes until those endpoints move to work IDs.

## 2026-11-03 - Hide duplicate User Management table scrollbar
- What: Hid the native horizontal scrollbar on the employee table container while preserving its scrollable `scrollLeft`, leaving the fixed bottom scrollbar as the only visible horizontal scroller.
- Files: `frontend/users.html`, `docs/WORKLOG.md`
- Verification: `git diff --check` passed.

## 2026-11-05 - Show work ownership and progress in Work List
- What: Added the creator profile handler and a clear work-stage/progress line to each Work List row. The progress line calls out pending Founder approval, stage readiness, and completed work.
- Files: `backend/services/influencerCore.js`, `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Pending inline script and backend syntax checks; no server was started.
- Rollout: Local UI/API changes only; no push or deployment.

## 2026-11-05 - Add Founder-first creator quote decisions
- What: Replaced the generic creator Dashboard with an Admin-only Founder Decision Dashboard. Saving Approach now places a work's first quote in the Founder queue. The Founder can accept the quote, set a counter-offer, or reject with a reason after opening the work details. Employees with Negotiation access record creator acceptance or submit a counter-offer from Work List; counters return to the Founder queue, and accepted prices complete Negotiation so Execution can proceed. Existing later founder counters are included in the same queue.
- Schema: Added the manual rollout artifact `backend/sql/creator_founder_decision_workflow.sql`, which adds decision/response fields, backfills eligible saved first quotes, and updates the legacy-work trigger. It has not been applied to Supabase; apply it manually before deploying the API/UI changes.
- Verification: `node --check` passed for the backend service and server; the page's main inline script parsed with `vm.Script`; `git diff --check` passed. No server, tests, live SQL, or push.
- Files: `backend/server.js`, `backend/services/influencerCore.js`, `backend/sql/creator_founder_decision_workflow.sql`, `frontend/influencer-followup.html`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Commit(s): pending in working tree
## 2026-11-05 - Apply creator Founder decision schema
- What: Diagnosed the Creator workspace storage error using the live Supabase schema and PostgreSQL logs. The base `creator_profiles` / `creator_works` migration was already applied (124 profiles, 169 works); the Founder Dashboard failed because `creator_works.founder_decision_type` and related decision fields were missing.
- Database: Applied `backend/sql/creator_founder_decision_workflow.sql` to the configured GLASAFE Supabase project. Verified all eight Founder decision/response columns now exist on `creator_works`.
- Code: Corrected the generic missing-schema message so it names both required creator migrations.
- Verification: Read-only table/column inspection after the migration. No app server was started, and no push or deployment was performed.
- Files: `backend/services/influencerCore.js`, `CLAUDE.md`, `docs/WORKLOG.md`
## 2026-11-05 - Add explicit Founder decision details action
- What: Changed the Founder Decision Dashboard work title from a link-style click target to plain work-name text with a clearly labeled “View details” button. The button opens the same deal detail dialog.
- Verification: `git diff --check` passed; no server was started.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
## 2026-11-05 - Add Creator List filters and export
- What: Added content-category and maximum negotiated-rate filters to Creator List alongside its team filter. A creator matches the rate ceiling when any linked work has an accepted/negotiated rate at or below the amount. Added CSV export for the filtered profiles, including profile fields and one row per related work with its deal/decision/payment summary.
- API: Extended the paginated profile summary response with projected work-rate and status data; raw legacy work payloads remain server-side.
- Verification: `git diff --check` passed. No server was started.
- Files: `backend/services/influencerCore.js`, `frontend/influencer-followup.html`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
## 2026-11-05 - Add Work List filters and complete CSV export
- What: Added current status, assigned handler, creator name/Instagram search, and inclusive IST date-added range filters to Work List. Filters fetch remaining directory pages before matching, so they cover the complete list. Added CSV export for matching works with creator profile data, work/Founder decision fields, and every linked legacy campaign field.
- API: `/api/creator-works?includeDetails=1` now optionally returns the complete linked campaign row and complete creator profile only for the authenticated export request; normal directory responses remain lightweight.
- Verification: `git diff --check` passed. No server was started.
- Files: `backend/services/influencerCore.js`, `frontend/influencer-followup.html`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
## 2026-11-05 - Verify creator follow-up workflow and Work List filters
- What: Added local mocked regression coverage for profile then work creation, Founder initial quote handling, team counter-offer return, and Founder acceptance. Fixed Founder quote handling so the legacy creator does not appear accepted while a team/creator response is still pending. Fixed the Work List filter path waiting for the first directory request and included Cancelled in the status filter.
- Verification: Core/API/workflow tests: 33 passed, 0 failed, 1 isolated-PostgreSQL test skipped because `INFLUENCER_PGLITE_PATH` is unset. Work List pagination/filter/detailed CSV regression (51 rows): passed. `git diff --check` passed. The full legacy frontend file has failures tied to retired Creator List/Add Creator/Founder Approval UI assumptions; its new Work List regression passes.
- Scope: No permissions matrix testing, live database access, app server, push, or deployment. Permissions were excluded per request.
- Files: `backend/services/influencerCore.js`, `backend/test/influencerCore.test.js`, `backend/test/influencerFrontend.test.js`, `frontend/influencer-followup.html`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
## 2026-11-05 - Remove obsolete creator acceptance gate from Approach
- What: New works can open Approach without first accepting the creator in the retired Creator List Decision Status flow. Rejected creators remain blocked. Updated the frontend regression to reflect the Founder-first quote flow.
- Verification: Focused frontend regression passed; `git diff --check` passed.
- Files: `frontend/influencer-followup.html`, `backend/test/influencerFrontend.test.js`, `docs/WORKLOG.md`, `PROJECT_BRAIN.md`

## 2026-12-09 - Keep GlaTask notification dates and times stacked
- What: Notification timestamps now render the date and time on separate lines, with the timestamp column kept from wrapping within either line on narrow notification panels.
- Files: `frontend/glatask.html`, `docs/WORKLOG.md`
- Verification: Reviewed the focused notification renderer and CSS diff. No test suite run.
- Commit(s): Not committed

## 2026-12-09 - Scope GlaTask notifications to their recipients
- What: Limited the notification panel to relevant workflow events for each account. Assignees receive assignment, rework, approval, due-day, and overdue notices; task givers receive task assignment, submission, approval, due-day, and overdue notices; approvers receive submission-for-review notices. Giver notices identify the assignee or submitter. Due reminders use the task's IST due date plus daily overdue reminders. Excluded historical event types and early reminders remain stored but are filtered from display.
- Files: `backend/services/glaTaskCore.js`, `backend/sql/gla_task_write_rpc.sql`, `frontend/glatask.html`, `backend/test/glaTaskCore.test.js`, `backend/test/glaTaskSqlIsolated.test.js`, `docs/GLATASK_ROLLOUT.md`, `PROJECT_BRAIN.md`, `CLAUDE.md`, `docs/WORKLOG.md`
- Verification: `node --test backend/test/glaTaskCore.test.js backend/test/glaTaskSqlIsolated.test.js` passed 25 tests; 3 isolated PostgreSQL tests skipped because `GLATASK_PGLITE_PATH` is unset. Backend syntax, inline frontend script syntax, and `git diff --check` passed. SQL remains unapplied and requires manual Supabase apply before deployment.
- Rollout: No live database changes, deployment, or push performed.

## 2026-12-09 - Clear handled GlaTask cues and stale reminders
- What: Corrected cue discrepancies: My Tasks now ignores completed/cancelled assignments and reassigned-away tasks, while To Approve only highlights a submission still awaiting review. Due/overdue notices are hidden after a task closes or its deadline changes, while the stored notification history is preserved. Notification pagination now continues past filtered early reminders so they cannot crowd out relevant notices.
- Files: `backend/services/glaTaskCore.js`, `backend/test/glaTaskCore.test.js`, `PROJECT_BRAIN.md`, `docs/GLATASK_ROLLOUT.md`, `docs/WORKLOG.md`
- Verification: Focused GlaTask tests passed 26 tests; 3 isolated PostgreSQL tests skipped because `GLATASK_PGLITE_PATH` is unset.
- Rollout: No live database changes, deployment, or push performed.

## 2026-12-08 - Show payment history in creator work details
- What: Added an expanded Payment history section to each creator work card in the work-details modal. It now shows whether payment was completed, whether an invoice is only saved, the completion timestamp, payment terms, unpaid date, unpaid balance, and invoice presence. Payment completion remains based only on `payment_done_at`.
- Files: `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: `git diff --check` passed. The focused influencer frontend harness reached the creator workflow/payment tests; several pre-existing harness failures remain around mocked Founder Approval payloads and workflow filters.
- Rollout: No SQL, live database, deployment, or push performed.
## 2026-12-08 - Preserve Creator negotiation revisions
- What: Added an append-only per-work quotation-round history table and database trigger to capture new rounds and price/status changes while retaining the legacy JSON workflow field. Creator Work detail now reads the ledger so payment/work history can display saved round revisions.
- Files: `backend/sql/creator_negotiation_round_history.sql`, `backend/services/influencerCore.js`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: Pending focused checks; SQL is a manual Supabase rollout and was not applied. Existing worktree changes were preserved.
- Rollout: Apply the new SQL after the creator/work and Founder decision schemas, then deploy backend code. Historical overwritten versions cannot be recovered.
## 2026-12-08 - Record Creator audit SQL rollout
- What: User reported successful manual application of `creator_negotiation_round_history.sql`. The matching app changes are local; new portal reads and writes take effect after the app is deployed.
- Files: `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: User confirmation only; no independent live schema query. No deployment or push.

## 2026-12-08 - Read Creator offer ledger in history dialog
- What: Connected the Creator work-history endpoint and renderer to the appended round ledger, including manually saved offer labels and actor names. Duplicate unnamed seed rows are suppressed when the same named offer exists, and the round count excludes approval events.
- Files: `backend/services/influencerCore.js`, `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: Backend syntax and focused diff checks; no live Supabase query or deployment.
## 2026-12-08 - Order the creator payment history timeline
- What: Changed the Payment history dropdown to show the Creator's opening quote first, named negotiation offers in quotation order, and the accepted rate last. Removed empty payment placeholders and approval-event clutter from this negotiation timeline; retained approval data in the ledger.
- Files: `backend/services/influencerCore.js`, `frontend/influencer-followup.html`, `docs/WORKLOG.md`
- Verification: `node --check backend/services/influencerCore.js`; `git diff --check` for focused files. No deployment.

## 2026-12-08 - Export AD Rights approval handlers
- What: Fixed the AD Rights Founder approval endpoints returning 500 by exporting the request, list, and decision handlers from `influencerCore`. Unexpected creator API errors now log a stack trace server-side while keeping the browser response generic.
- Files: `backend/services/influencerCore.js`, `backend/server.js`, `docs/WORKLOG.md`
- Verification: Node syntax checks, explicit handler export check, and focused `git diff --check` passed. No database or deployment changes.

## 2026-12-08 - Number creator works and limit Founder queue to latest work
- What: Added per-creator work numbers, backfilled oldest-first, and updated the atomic work-creation RPC to reserve monotonic sequence numbers. The Founder quotation queue and notification badge now include pending decisions only for each creator's latest work. Work number is visible in Founder decisions, work history, Work List, and CSV export; older work records remain available.
- Files: `backend/sql/creator_work_numbers_latest_founder_queue.sql`, `backend/services/influencerCore.js`, `frontend/influencer-followup.html`, `PROJECT_BRAIN.md`, `CLAUDE.md`, `docs/WORKLOG.md`
- Verification: `node --check backend/services/influencerCore.js`; focused SQL/RPC review; `git diff --check` passed. No live SQL, deployment, or push.
- Rollout: Manually apply `creator_work_numbers_latest_founder_queue.sql` after the creator/work and assignment-history migrations, then deploy the application. Do not rerun older creator work migrations afterward.

## 2026-12-08 - Use current negotiation amount in Founder queue
- What: Explicit legacy Founder requests now display and approve the current negotiation rate instead of a stale `team_counter_price` left on the work row. Actual team counter offers continue to use their counter price.
- Files: `backend/services/influencerCore.js`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: `node --check backend/services/influencerCore.js`; `git diff --check` passed. No live SQL, deployment, or push.

## 2026-12-08 - Manage AD Rights from creator work history
- What: Added independent AD Rights and creator-wide AD Rights history dialogs to each work card. AD Rights can now be saved for older creator works without completing Execution or Payment. Removed AD Rights editing from Payment while preserving invoice uploads, Founder approval locks, and signed invoice access.
- Files: `backend/server.js`, `backend/services/influencerCore.js`, `frontend/influencer-followup.html`, `README.md`, `CLAUDE.md`, `PROJECT_BRAIN.md`, `docs/WORKLOG.md`
- Verification: `node --check backend/server.js`, `node --check backend/services/influencerCore.js`, inline script parse, and focused `git diff --check` passed. No SQL, live database writes, deployment, or push.
## 2026-12-14 - Apply accepted creator detail schema repair
- What: Added the two missing production columns `influencers.active_domain` and `influencers.active_language` required by the accepted-creator details interface.
- Files: `backend/sql/creator_accepted_details_columns.sql`, `docs/WORKLOG.md`
- Verification: Migration succeeded. Read-only postflight confirmed all four accepted-detail columns exist. No app-level save test, deployment, or push.

## 2026-12-14 - Repair creator history trigger
- What: Fixed the production creator-work history trigger that caused Founder decision updates to fail. Removed an obsolete overlapping trigger and aligned the remaining function with the history table's required columns.
- Files: `backend/sql/repair_creator_negotiation_history_trigger.sql`, `docs/WORKLOG.md`
- Verification: Migration succeeded. Read-only postflight confirmed `recorded_at` and `legacy_influencer_id` in the function definition and exactly one intended history trigger. No live work row was edited to test the workflow. No deployment or push.
- Follow-up: After a user retries a Founder decision, confirm it saves and appends one history row. Investigate any separate Approach, Negotiation form, or Execution save failures from their actual API errors.

## 2026-12-21 � Work history quote summary fallback

- Fixed normalized work history to resolve the accepted amount from the current accepted-deal record when the work row has no usable accepted offer pointer.
- The original quote now falls back to the earliest creator offer if a historical negotiation did not label it round 1.
- Verified with node --check backend/services/influencerCore.js and git diff --check; no database changes.


## 2026-12-21 � Derive quote summary from negotiation offers

- Work Details now uses the first persisted offer as Original Quote and the accepted offer/current accepted-deal total as Negotiated Rate, matching the negotiation history displayed in the same card.
- Offer history marks the current accepted offer from the normalized accepted-deal pointer, with a work pointer fallback.
- Verified JavaScript syntax and git diff --check; no database changes.

## 2026-12-21 ? Clarify AD Rights purchase and installment status

- The screenshot showed an approved AD Rights purchase and a separate payment installment awaiting Founder approval; these are different decisions, not duplicate charges.
- The purchase card now labels the agreed total and shows paid, draft, awaiting-approval, approved-unpaid, and not-requested amounts separately.
- Verified inline JavaScript parsing and git diff --check; no database changes.

## 2026-12-21 ? Separate AD Rights purchase and payment labels

- The remaining visual conflict came from the purchase card saying only ?Approved by Founder? while its installment separately said ?Awaiting Founder approval?; the separator characters also rendered as question marks.
- Labels now say ?Purchase approved? versus ?Awaiting Founder payment approval? and list each payment balance with plain punctuation.
- Verified inline JavaScript parsing and git diff --check; no database changes.

## 2026-12-21 ? Correct AD Rights status wording in Work Details

- Inspection found the prior text edit had updated the payment breakdown but had not changed the purchase title/status line, which still read ?Approved by Founder.?
- The purchase title now explicitly says ?Purchase approved by Founder?; pending installments explicitly say ?Awaiting Founder payment approval.? Purchase terms use plain wording and the payment breakdown uses plain punctuation.
- Verified inline JavaScript parsing and git diff --check; no database changes.

## 2026-12-21 ? Replace native payment confirmation prompt

- The Mark installment paid action used the browser's native window.confirm prompt, which looked out of place and offered no payment context.
- Replaced it with an in-platform modal explaining that confirmation records the installment as paid and updates the remaining balance.
- Verified inline JavaScript parsing and git diff --check; no database changes.

## 2026-12-21 ? Keep Work Details stable during refreshes

- Payment and AD Rights refreshes rebuilt sections and could trigger browser scroll anchoring, moving the Work Details dialog while users upload invoices or update installments.
- Same-work refreshes now keep existing content under a translucent updating overlay and restore the dialog scroll position; payment and rights-section refreshes also restore the scroll position after updating.
- Verified inline JavaScript parsing and git diff --check; no database changes.

## 2026-12-21 ? Preserve active scrolling during async updates

- The prior scroll fix restored the position captured when a request started, overriding any scrolling the user did while the request was pending.
- Refresh handlers now track user scroll input and skip restoration if the user has moved; payment and AD Rights sections show a translucent updating layer while requests are in flight.
- Verified inline JavaScript parsing and git diff --check; no database changes.

## 2026-12-21 ? Stabilize installment creation refresh

- The payment refresh replaced the visible section before the network response and restored a stale scroll position, producing a jump during installment creation.
- Payment and AD Rights content now stays in place under the updating layer until refreshed data is ready; scroll restoration is captured at commit time and is skipped after user scrolling.
- Shortened the invoice guidance to ?Attach invoice before submitting.?
- Verified inline JavaScript parsing and git diff --check; no database changes.

## 2026-12-21 ? Fix Work Details load error and defer stage history

- The new scroll refresh path called a missing scroll-checkpoint helper, causing Work Details to show an error instead of the selected work. Added the helper implementation.
- Work Details now loads negotiation, execution, payments and AD Rights, work history, and remarks only when their details section is opened. This avoids fetching and rendering every history panel on first open.
- Verified inline JavaScript parsing and git diff --check; no database changes.

## 2026-12-21 ? Remove duplicate AD Rights payment totals

- Work Details displayed AD Rights agreed/paid/remaining totals and per-purchase installment states twice, in addition to the installment history below.
- Removed the redundant AD Rights breakdown and combined-total line; the payment panel keeps the work balance and one installment/payment history. AD Rights purchase cards retain only purchase status, terms, execution link, and invoice access.
- Verified inline JavaScript parsing and git diff --check; no database changes.

## 2026-12-21 ? Clear lazy execution placeholder correctly

- The lazy details loader queried its placeholder before the actual Execution section, leaving a permanent Loading details row and a duplicate completed section.
- It now selects the appended section instead of the placeholder. Confirmed Execution no longer waits for the editable product catalog.
- Verified inline JavaScript parsing and git diff --check; no database changes.

## 2026-12-21 ? Label uploaded Execution contract proof

- Confirmed Execution file links now sit under a clear ?Contract proof? heading so uploaded contract evidence is recognizable.
- Verified inline JavaScript parsing and git diff --check; no database changes.

## 2026-12-21 - Show post-work AD Rights payment balance

- The Work Details payment panel now shows one compact post-work AD Rights total, paid and remaining line based on Founder-approved purchases and their paid installments.
- Removed the verified invalidated ?500 AD Rights installment and its already-deleted invoice metadata from the main GLASAFE database; it had no payment rows. The invoice guard was restored and verified enabled. The two valid paid installments remain.
- Verified inline JavaScript parsing, git diff --check and main-database postflight counts.


## 2026-12-21 - Explain missing completed Approach data

- The Approach modal now detects a work that advanced without a saved normalized Approach record, shows the recorded opening Creator offer when present, and prevents creating or editing a blank replacement form.
- Main-database inspection for the screenshot's Test work found no normalized Approach row or legacy Creator record; its ?70,000 opening Creator offer remains in Negotiation. Unrecorded Approach fields were not reconstructed.
- Verified inline JavaScript parsing and git diff --check; no database writes, deployment or browser actions.


## 2026-12-21 - Hide approved AD Rights purchase invoice link

- The PNG was an invoice attached to the approved AD Rights purchase. Installment-history invoices are separate file associations.
- Removed the redundant invoice link from approved purchase cards while retaining pre-approval invoice review and Founder deletion. Kept the approved invoice record intact.
- Verified inline JavaScript parsing and git diff --check; no database writes.
## 2026-12-21 - Confirm Approach submit failures and avoid reload
- What: The supplied HAR's 500 Approach submit at 10:04:40 UTC matches PostgreSQL `42702` at 10:04:40.888: ambiguous `submitted_at` in `submit_creator_work_approach_normalized`. Migration 069 was applied at 10:09:47 UTC; later HAR submits succeed. Removed the Work List refetch after Approach submit because the updated row is already patched into the local directory.
- Files: frontend/influencer-followup.html, docs/WORKLOG.md.
- Verification: Queried read-only Supabase logs for SQLSTATE 42702 and confirmed the function and timestamp. `git diff --check` passed. No database writes or deployment.
- Commit(s): None.
## 2026-12-21 - Resolve Creator workflow draft and stage regressions

- Removed automatic draft persistence from Creator work briefs, Approach, Execution, installments, and additional AD Rights inputs. Drafts now persist only through their explicit Save/Add actions; selecting Execution contracts stages files locally until explicit upload.
- Approach submission and assignment patch the existing work directory/history cache. Offer saves refresh only the Negotiation history and keep it open. Execution contract uploads update the open panel, and confirmation uses the explicitly saved revision without an implicit draft write.
- Added and applied `070_first_team_offer_safe_zone.sql`: the first Team offer requires no Founder approval only when its total is at most 30% of the opening Creator total and strictly below INR 15,000. Later offers and payment approval checks retain their Founder gates.
- Reduced creator assignment loading to the first profile page with explicit pagination. Parallelized offer history reads. Repaired UTF-8 symbols in the touched frontend.
- Verification: focused Approach/Execution regressions passed; full `influencerCore` and frontend run completed with 157 passed, 15 failed, and 6 skipped. Failures include stale/lazy-stage UI expectations and unrelated existing workflow assertions; see the test output before rollout. No live database change or deployment.
# 2026-12-22 - Creator Work List payload and assignment search

- Used the supplied Render HAR as the baseline: Work List 1.30–1.34s and 145 KB decoded; assignment options 3 pages at 0.69–0.84s each; payment summary 0.72–0.81s; offers 0.48–0.56s.
- Removed startup prefetch of the assignment directory. The assignment picker now loads its first page only when opened and supports server-side name/Instagram search. Assignment eligibility and merged-profile exclusions remain enforced by the normalized profile query.
- Removed legacy `work_data` from Work List row responses because the page already resolves its snapshot for status and only selected Work Details loads full data. Started assignment-interval and unread-notification reads concurrently with independent Work List enrichment queries.
- Validation: Node syntax checks and `git diff --check` passed. Focused assignment and Creator directory checks passed (4/4). Other pre-existing frontend failures are outside these modified paths. No production deployment; post-change Render timings are therefore unavailable.
- Continued the same task: removed reloads of the full Creator Work List after individual legacy execution, payment, negotiation and Founder payment-decision mutations where the handler already patches local state; hold changes now patch the returned state in place instead of reloading Work List and reopening Work Details. Payment panels already use one combined `/payment-summary` request after mutations; no duplicate fetch remained to remove there.
- Repaired the focused team-response API test harness to support the existing pending-request lookup. Validation: the targeted assignment, directory, payment summary, team response, and hold workflow checks passed (7/7).
