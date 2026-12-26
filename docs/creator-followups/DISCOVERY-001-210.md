# Creator Follow-ups — working plan for answers 1–210

Historical first interview. Continue with the [combined plan](00-INDEX.md) and its open decisions.

This discovery draft predates the owner's D6 clarification. Its earlier wording that payment follows content delivery is superseded: payment may reach zero before content completion, with Founder approval and Founder-only settlement controls still required. See `20-DECISION-LOG.md` and `10-FRONTEND-SPECIFICATION.md`.

16 December 2026 · Discovery only · Resume with question 211

The business owner's answers through the locked final quotation are the source for this draft. It covers Instagram only. Treat the existing Markdown and generated maps as leads for investigation. Repository observations below are local, with no assertion about production. Questions 211–450 and the open decisions below are pending. This draft does not authorize implementation, data migration or deletion.

## What the team should be able to do

An Influencer Marketing employee opens the portal and sees in-progress work and unpaid obligations. They can start a brief before finding a creator, see who discovered a creator, assign the creator to work, and trace every offer to its source and the employee who recorded it. The Founder can negotiate, review rejections and authorize payment. The handler follows up on delivery and unpaid work. Later rights purchases remain possible after closure.

## Requirements to carry forward

| ID and questions | Business decision |
|---|---|
| CF01 · 1–24 | One Instagram directory for influencers, UGC creators, ambassadors and agencies. Social and Performance describe work. The same creator may do both concurrently with different handlers. No separate manager, Accounts or Dispatch workflow. Centralize operations and history. |
| CF02 · 25–40 | Two employee settings, View and Edit. All authorized users see all creators, works, prices and financial information and can download evidence, contracts and invoices. Admin gets full access. Founder approval and self-approval restrictions need resolution below. Flag unfinished work with inactive staff in red with a text warning until resolved. |
| CF03 · 41–60 | Stable internal creator ID, multiple Instagram accounts, historical usernames and work snapshots. Allow creation before contact or work without approval. Prevent duplicates and support merging. Editors and Admin can maintain profiles. No general profile revision log, follower history or verification badges. Deletion is intended to be permanent, with linked-record policy pending. |
| CF04 · 61–72 | Calculate relationship automatically. Any in-progress work takes precedence, including an older one. Otherwise completed work means Previously Worked even with unpaid money. Rejection and cancellation alone do not qualify. Blacklisting is a visible warning without approval, mandatory reason or assignment block. Other contact labels remain optional proposals. |
| CF05 · 73–88 | Alphabetical directory with name, username, city, relationship and work counts including total, active, completed and rejected. Search name, handle and phone. Filter by category and negotiated rate. Reset filters on return. No prices, follow-up dates or row action buttons. Select the row to open the profile, permitted edit/delete controls and all works. Select a work to open its details. One export row per creator with related work identifiable. No routine bulk operations. |
| CF06 · 89–117 | Follow-ups start with work. Use shared work remarks across stages. Optional channel, contact timestamp and scheduled time in IST. No required discussion form, attachment or structured quotation. A remark about price never changes an offer. Allow independent concurrent items, edit/delete, complete, reopen and reschedule. Preserve original schedule, author, completer and timestamps. No automatic closure on work completion or rejection, transfer on reassignment, standalone dashboard, GlaTask, alerts or escalation. |
| CF07 · 118–137 | Create work with a manual title and brief before selecting creator or handler. Optional deadline. Support multiple videos, products and deliverable types. Independent simultaneous works with per-creator numbers. No inherited terms, prior quotes on creation, duplication or concurrency warning. Rejection keeps history. Cancellation at any stage without Founder approval is requested, with deletion rules unresolved. |
| CF08 · 138–150 | Select handler per work without automatic inheritance. Record old and new handlers, who changed them and when. No reason, notification, acknowledgement or task assignment. Preserve past attribution and existing follow-ups. Track negotiating outcomes and deadline performance. |
| CF09 · 151–162 | One row per work with creation date, title, team, status, handler and assigned creator. Filter by stage, handler, team, date, cost and creator. Show time in status and highlight overdue work. Row opens that work only. Linked creator opens the same profile as the directory. Emphasize the current action. After work and payment finish, only AD Rights remain editable, subject to follow-up clarification. No bulk actions. |
| CF10 · 163–183 | Concept idea, concept link and script link belong to work details and are optional. Creator assignment unlocks Approach. Support multiple contact channels, date, quotation evidence and shared remarks. Evidence is required for the opening quotation. Allow partial stage progress. Lock the initial quotation on commitment. Approach needs no Founder review. Allow rejection with reason. |
| CF11 · 172–193 | Support separate quantities and prices for reels, stories, posts, UGC, raw footage and other deliverables, combined packages and barter. Original rights may cover an individual deliverable or the campaign, with multiple periods and rates. Keep rights, tax, product and delivery values separate from content approval calculations. |
| CF12 · 194–210 | Suggest a first offer. Employees cannot offer above the opening quotation. Allow offers to rise between rounds. Keep unlimited, immutable, ordered offers per work with party, responsible person, recorder, timestamps and remarks. No per-round evidence required. Allow voluntary Founder review. Require reasons for both handler and Founder rejection, visible to Founder. Final acceptance requires internal agreement and creator confirmation at the same price, without proof upload. Lock the accepted amount and keep it readable. |
| CF13 · 17, 23, 67, 160 | Separate content completion, Founder authorization to pay and recorded settlement. Founder approval must be irreversible and prevent duplicate payment. Only the Founder marks payment done after all content is delivered. Payment details and later rights purchases await the remaining answers. |

### Creator field contract

- Required fields are Instagram username, profile URL, one or more freely entered languages, follower count and discovery credit. Stamp the signed-in creator of the record and time automatically.
- Optional fields are name, phone, email, city, free-entry categories, highest reel views, audience location, gender and contact channel. Use the handle when the name is blank.
- Remove manager phone/email, creator team, default assignment at intake, Previously Worked question, total spend and running ad count from intake. Preserve historical values pending migration decisions.

### Work status vocabulary

Retain Not started, Approach pending, Approach completed, Negotiation ongoing, Awaiting Founder approval, Awaiting creator response, Negotiation accepted, Negotiation rejected, Execution pending, Content pending, Invoice pending, Payment pending, Payment completed, Cancelled and On hold. Exclude Product dispatched, Product delivered, Content under review and Content live from the status selector. This does not decide which dispatch or publication facts Execution records.

Define the exact event, prerequisites, actor, timestamp, next action and exit for each status after answers 211 onward. Avoid two automatic statuses for the same event. Keep work progress separate from payment and rights balances.

### Negotiation examples to preserve

Let Q be the opening content-only quotation and F the proposed content-only rate. For positive Q, team approval requires F at or below 30% of Q and below ₹15,000. Compare exact money amounts using 100 × F ≤ 30 × Q. Founder review remains available voluntarily. Confirm fractional rupees and zero-value deals below.

| Q | Team may accept | Founder required |
|---|---|---|
| ₹10,000 | ₹3,000 | ₹3,001 |
| ₹30,000 | ₹9,000 | Above ₹9,000 |
| ₹50,000 | Below ₹15,000 within limit | ₹15,000 |
| ₹1,00,000 | ₹14,999 | ₹20,000 and ₹30,000 |

For reporting, propose final content rate ÷ opening content quote × 100 and savings percentage as its complement. Show raw amounts and sample size. Exclude zero denominators and unavailable historical quotes. Record discovery, each offer and closing credit separately. Do not attribute prior rounds to a replacement handler.

## Proposed sequence for the later implementation specification

1. **Baseline and coverage.** Reproduce reported failures with sanitized examples. Inventory visible and hidden controls, routes, authorization, services, SQL, storage, import/export, reports and tests. Compare deployed evidence separately if authorized. Map every requirement ID to the current evidence and a keep/change/add/retire decision.
2. **Identity and access.** Define actors, self-approval restrictions, legacy permission conversion, account uniqueness, duplicate merge, historical snapshots and import exceptions. Require backend checks and matching UI controls. Verify a viewer cannot bypass agreed limits through direct API calls.
3. **Independent work.** Design stable work IDs before assignment, nullable creator and handler, work team, briefs, numbering on creator assignment, immutable attribution and historic links. Prove a work can exist with neither person and a creator can have two simultaneous works.
4. **Lifecycle and lists.** Define status transitions, ageing, relationship precedence, filters, profile navigation and work-only detail. Derive passive indicators for approaching deadlines, unassigned work and unpaid obligations. Refresh affected views after successful saves. Verify that a newer finished work cannot hide an older active one.
5. **Remarks and follow-ups.** Separate manual records from indicators derived from work data. Retain original schedule and employee attribution. Verify rescheduling one item leaves others untouched and a price remark never edits commercial terms.
6. **Approach and negotiation.** Specify draft versus final actions, evidence, package allocation and separate rights. Model immutable offers and agreement against the same offer ID. Verify thresholds, voluntary escalation, more than 50 rounds, rejection, parallel works, stale offers and duplicate submissions.
7. **Downstream workflows.** Complete Founder decisions, Execution, content delivery, payment authorization, settlement, later rights and exceptions after the next answers. Define one-time authorization per payable item, safe retries and concurrent payment handling. Verify that a pending invoice cannot reopen completed content work.
8. **Migration and handoff.** Map historical records, unknowns, existing approvals and old endpoints. Prepare reversible rollout steps, reconciliation counts, recovery, API contracts, diagrams, permission matrix, acceptance scenarios and task-by-task execution prompts. Link every requirement to tests and documentation. Keep SQL application and deployment separate from preparation.

### Local implementation leads

- [Current routes](../../backend/server.js) include profile-scoped work creation, profile follow-ups, independent stage guards and payment completion. Reconcile all callers before changing them.
- [Creator service](../../backend/services/influencerCore.js) currently validates a single username and limits the submitted negotiation rounds array to 50. The Founder queue filters by latest work number. Review the approval calculation and all writers together.
- [Work creation SQL](../../backend/sql/creator_work_numbers_latest_founder_queue.sql) requires a profile for numbered work creation. [Payment status SQL](../../backend/sql/creator_payment_status_semantics.sql) ties relationship calculations to work status. Both assumptions need review for unassigned briefs and finished content with unpaid balances.
- [Workspace](../../frontend/influencer-followup.html) contains hidden legacy screens. Trace reachable actions separately from dormant code. Include [CSV importer](../../backend/scripts/import-influencer-csv.js) in the field migration review.

## Decision register for the next interview

Recommendations below are provisional. Do not silently turn them into approved rules.

1. **Access.** Recommend View for reads/downloads and Edit for all normal writes, including work creation and reassignment. Confirm whether viewers may create work, and whether editors may change another handler's active work or only renew rights.
2. **Founder.** Are all Admin accounts authorized Founders? If a Founder originates a request and no second approver exists, who may approve? Keep self-approval blocked pending a decision.
3. **Attribution.** Recommend separate Found by, Entered by and current work handler. Is a separate changeable profile handler still needed? When a handler changes, who owns outstanding work and payment?
4. **Identity.** Should a match on either normalized phone or handle block creation? Can agencies share a phone? Preserve old handles on history and allow a new current handle? Confirm which account owns follower count and which account is selected for each work.
5. **Import.** Is CSV/Excel restricted to a one-time historical import? Confirm missing-field policy and whether export includes all or filtered profiles with a separate linked works sheet.
6. **Work.** One creator per work or several candidates? Is team Social, Performance or both per work? When is it required? Does title cover campaign name or is a separate objective required?
7. **Progress.** Does assignment, agreement or execution start Currently Working? Which event ends it? Define On hold, unassigned deadlines, and treatment of rejected-only histories.
8. **Cancellation.** Resolve removal versus Cancelled status, financial history, profile deletion with linked works and number reuse. Recommend retaining a minimal cancellation and payment record with stable IDs. Confirm whether rejected works open for inspection only.
9. **Editing.** Define draft saves versus permanent quote lock, mistaken quote correction, follow-ups after closure and what earlier fields can change after later stages begin.
10. **Offers.** Confirm suggestion amount, rounding, ₹14,999.50, barter, mixed rights packages, one active offer per work and whether suggestions ever leave the portal.
11. **Indicators and metrics.** Decide deadline warning window, negotiated-rate filter semantics, handler credit and on-time denominator. Confirm whether the opening view is personal or company-wide.
12. **Evidence.** Confirm the intended file rules against the actual upload controls. Collect reproducible errors without private creator or financial data.

Resume the questionnaire at 211. Reconcile later answers against these decisions before preparing any execution package.
