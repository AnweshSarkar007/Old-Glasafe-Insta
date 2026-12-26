# Glasafe Ops

Internal order-operations dashboard for Glasafe, a D2C e-commerce brand (India; INR, IST). Single Express 5 service (`backend/server.js`, currently 7,800+ lines and 214 explicit HTTP route declarations) serves both a JSON API and a static multi-page HTML frontend (`frontend/`), backed by Supabase Postgres. The verified Render workspace host is `https://glasafe-ops-ofd-ndr-rto.onrender.com`.

**Read this file first in any new session.** After finishing a task, follow the [Worklog protocol](#worklog-protocol) below and update this file if architecture or commands changed.

## Architecture map

### Creator update indicators (current through 2026-12-21)

Creator migrations 072-080 are applied to the main GLASAFE database. They add recipient-scoped unread work update receipts, the guarded acknowledgement RPC, Founder pending request count support, triggers for workflow updates, allow active employees with Creator Edit and Payment access to record a Founder-approved installment as paid, permit Influencer Marketing employees as work assignees, and allow additional AD Rights purchases on legacy works only when Founder-approved and accepted by the Team. Founders retain settlement access and payment approvals remain Founder-only. The UI/API changes remain local and undeployed. Assignment dropdown names/accounts preload from the compact `assignmentOptions=1` profile projection. See `docs/creator-followups/28-UPDATE-INDICATORS-PLAN.md` for update cue behavior.

### Creator cutover gate (2026-12-19)

Creator migrations through 068 are applied to the main GLASAFE OPS database (065 at `20261219125455`; 066 at `20261219130610`; 067 at `20261219132148`; 068 at `20261219132843`). Migration 065 removes the obsolete Approach-video delivery trigger and advances confirmed Execution directly to `execution_complete`; content-delivery tracking is outside the portal. Migration 066 adds up to 20 optional Execution video links, persists them with the draft and freezes them in the confirmation snapshot. Confirmation still requires accepted Founder-approved work and a final contract set. Postflight after migration 065 found the latest `Test` work confirmed with one final contract file and `execution_complete` status at 2026-12-19 18:26 IST. Video-link RPC postflight confirms the old signature is removed, the replacement is service-role-only, and existing rows have valid empty arrays by default. Migration 067 adds total-only accepted-work installment entry and separate installment tracking for approved additional AD Rights purchases. Migration 068 restricts the new installment path to native Additional purchases; additional-rights payable rows do not reduce the original work balance. Migrations 069-071 fix Approach submission and limit the first Team offer exception to opening Creator quotes at or below INR 15,000, with a Team offer at most 30% and strictly below INR 15,000. The local UI routes each type through Founder payment approval and paid events; the migration is applied on main, but local UI/API changes are not deployed.

GLASAFE OPS main database has Creator migrations through 071 applied (055 at `20261218090722`; 056 at `20261218091603`; 057 at `20261218094854`; 058 at `20261218105151`; 059 at `20261218105239`; 060 at `20261218122310`; 061 at `20261218143908`; 062 at `20261219073157`; 063 at `20261219075503`; 064 at `20261219081701`; 065 at `20261219125455`; 066 at `20261219130610`; 067 at `20261219132148`; 068 at `20261219132843`). Migration 055 moves legacy offer-response and approval-decision RPC behavior to normalized Creator tables. Migration 056 revokes DML on `influencers` and `influencer_followups` and installs database write guards. Migration 057 marks the 71 unresolved accepted deals historical-only, disables reconciliation and blocks payables while preserving recorded values; two linked deals remain eligible. Migrations 058-059 add exact-content aliases for duplicate historical document copies and make that alias ledger read/insert-only. Migration 060 registers 72 canonical content-addressed blobs and 206 append-only aliases; all 309 references passed postflight with no issues. Migration 061 freezes Creator payable invoice sets at submission, allowing attachment and Founder deletion only while draft. Migration 062 keeps the Approach opening quote approval-free and sends the first Team offer that starts Negotiation to the Founder, regardless of safe-zone amount. Migration 063 lets the first Team offer proceed when no normalized Founder request is pending, even if the work status flag is stale; real pending requests still block another offer. Migration 064 marks the owner-confirmed historical work baseline explicitly and derives profile relationship status from actual current normalized work, correcting the earlier backfilled current label. In the local app, mutations targeting legacy Creator tables and accepted-deal reconciliation return HTTP 410; the metrics compatibility alias writes only to normalized `creator_profiles`. The local app is not deployed. Keep legacy rows and source objects; legacy reads, deployment, browser acceptance and physical table retirement are separate gates.

- `backend/server.js` - the entire app: CORS/auth/cookie middleware, 214 explicit HTTP route declarations (including JSON API and per-page `sendFile` routes, plus `express.static(FRONTEND_DIR)` for css/js/assets), `module.exports = app` with a `require.main === module` guard so tests can import it without binding a port.
- `backend/services/` - app/domain services that are not one-off operator scripts and are not specific to one external vendor. Current files: `courierStatus.js` (Delhivery/Shadowfax/Shiprocket status -> canonical `final_status`), `shadowfaxImport.js` (Shadowfax daily-report mapping, date parsing, dedupe, and unmapped-status grouping), `reportEngine.js` (Node-side report fallback + journey-transition derivation), `csWorkspace.js` (CS action config/validation), `updateMasterOrders.js` (batched RPC writer with retry), `syncService.js` (sync-log summaries), `paymentMethod.js`, `workspaceOrderFilters.js`, `socket.js` (authenticated Socket.IO notifications for GlaTask).
- `backend/services/incentiveEngine.js` contains the pure monthly incentive slab and pool computation used by the admin Incentive Engine report.
- `backend/services/influencerCore.js` validates creator/work/follow-up inputs and provides the authenticated service-role persistence boundary. The creator workspace APIs use `creator_profiles` and `creator_works`; work assignments are independent of a creator's default handler, and `creator_work_assignment_history` records each assignee period and who made the reassignment. The modern Work List and selected-work detail/history reads use `creator_works` plus the service-role-only `creator_legacy_latest_source_snapshot` view over the versioned transfer ledger. The legacy ID-keyed Creator detail and exact username lookups, Creator History preserves legacy snapshot rows and adds native work rows only when no legacy link exists; payment-history enrichment, AD Rights and Founder decision queue projections, and four legacy file-path readers use the service-role snapshot view. The active Creator Work List reads normalized profiles and works; Creator History combines legacy snapshots with unlinked native works without double-counting linked work. Legacy Approach and workflow mutation endpoints are blocked with HTTP 410; the `/metrics` compatibility alias writes normalized profile metrics only. Missing work mappings fail closed. `backend/sql/creator_profiles_and_works.sql` is the manually applied additive migration and includes the profile/work backfill, atomic work-creation RPC, and compatibility trigger. `backend/sql/creator_work_assignment_history.sql` snapshots the profile handler on each work, backfills existing assignments, and adds work-scoped reassignment history; `backend/sql/creator_work_assignment_indexes.sql` adds assignee/audit foreign-key indexes. Both migrations were applied to GLASAFE Supabase on 2026-11-05. Keep legacy campaign fields and source tables as read-only history until caller, parity, recovery, and retirement gates pass; normalized work APIs own operational writes.
- Creator v2 migrations 000-064 plus corrective migrations 012a and 014a are applied to GLASAFE. The series adds normalized Creator profiles, works, offers, approval requests, payables, rights, delivery, follow-ups, history, source snapshots and an immutable private-document copy ledger. Migration 055 makes compatibility offer responses and approval decisions write normalized records. Migration 056 makes the legacy source tables read-only at the database boundary; migration 057 retains 71 incomplete accepted deals as non-actionable, nonpayable history with unknown values unchanged. Two deals remain settlement-eligible. Migrations 058-059 preserve duplicate historical document references through a canonical-copy alias table whose rows are read/insert-only. Migration 060 adds immutable content hashes and append-only aliases; its main-database backfill preserves each association while deduplicating exact-byte objects. Migration 062 routes the first Team offer after Approach to Founder approval, independent of the safe-zone amount. Main table counts and remaining compatibility reads are recorded in `docs/creator-followups/16-MIGRATION-AND-ROLLBACK.md` and `24-DATA-TRANSFER-MAP.md`. Local legacy mutation and reconciliation APIs return HTTP 410; the app is not deployed. Remaining legacy reads and operational cutover audit remain open; browser acceptance and deployment are deferred to the owner.
- Creator migration 023 adds immutable `creator_accepted_deals` records separate from offer rounds. Migration 057 later marked the 71 incomplete imported deals history/reporting-only, left unknowns unchanged, disabled reconciliation and blocked payables; do not ask handlers to reconstruct terms or make these deals actionable. Two exact-linked records remain eligible under existing rules. The payment panel displays historical values without an outstanding payable balance for history-only deals. Main-database accepted-record parity is verified; normalized service/UI changes are local and not deployed.
- Migrations 026 (`20261217113056`) and 027 (`20261217113143`) restrict the payable-balance, content-status and legacy-rights reconciliation views to `service_role`. Live ACL postflight found no Creator base tables directly readable by `anon`/`authenticated`, no Creator base tables with RLS disabled, and no Creator operational views exposed to those roles.
- Migration 028 (`20261217114223`) marks the 24 legacy video units with no per-video delivery event as `delivery_history_unknown`; it does not assume they are awaiting delivery. Work Details now shows this uncertainty and requires an explicit confirmed date before recording an old delivery. Live counts: 24 history-unknown video units, 0 delivery events, 179 works without imported video units.
- `backend/sql/creator_work_numbers_latest_founder_queue.sql` was applied before the current normalized Creator workflow. A main-database read-only audit confirms all 203 works have unique non-null work numbers, no profile counter is behind, and the expected positive-number, nonnegative-counter, and unique profile/work-number constraints and index are installed. It numbers each creator's works oldest-first, keeps a monotonic `last_work_number` counter on the profile, and updates the work-creation RPC. The Founder quotation queue and approval badge show pending decisions only for the creator's latest work; older works remain in history. The local Founder queue filters pending decisions to each profile's latest numbered work. Deployment remains owner-deferred.
- `backend/scripts/` - operational entrypoints and harnesses only. These files answer "what command does a human or `server.js` run?" Current files: `sync.js` (CSV importer -> per-source tables -> `update_master_orders` RPC), thin wrappers `fetch-shopify.js` / `fetch-shopify-customers.js` (Shopify sync entrypoints), `manage-user.js`, plus 3 manual test harnesses (see [How to run & test](#how-to-run--test)).
- `backend/shopify/` - Shopify integration code only, grouped by responsibility so the tree explains intent:
  - `client/` - authenticated Shopify transport, currently `graphqlClient.js`.
  - `orders/` - Shopify order sync flow, currently `orderSync.js`.
  - `customers/` - Shopify customer sync flow, currently `customerSync.js`.
  - `storeCredit/` - store-credit-specific enrichment, currently `storeCreditService.js`.
  - `shared/` - helpers reused by multiple Shopify flows, currently `syncConfig.js` and `money.js`.
- `backend/uniware/` - read-only Uniware OMS integration: `client/` handles OAuth/REST, `shared/` contains normalization and event-diff helpers, and `orders/` owns sync orchestration/run tracking.
- `backend/sql/` - the `.sql` files defining the live Postgres schema: one file per RPC/table/view plus shared helper functions. One-off migrations are generally not kept here; `creator_profiles_and_works.sql` is an explicit reviewed rollout artifact because it performs a data-preserving multi-table backfill. SQL is always applied manually. **Repository SQL does not change live state** - see the hazard callout in [Database](#database-supabase).
- `frontend/*.html` - the legacy multi-page UI. The Founder Dashboard is the authorized exception: its legacy page remains for rollback while the React source/build lives under `backend/founder-ui/`.
- `frontend/glatask.html` - authenticated GlaTask My Tasks, Assign Task, Team Tasks, Team Workload, To Approve, and in-app notification views. Sidebar cues track unseen assignment/reassignment and submission events per account, separately from notification-panel read state. Notification delivery is recipient-scoped: assignees receive assignment, rework, approval, due-today, and overdue events; task givers receive assignment, submission, approval, due-today, and overdue events; approvers receive review submissions. Reminders use the task's IST due date and daily overdue cadence. `backend/services/glaTaskCore.js` filters legacy and irrelevant event types without deleting stored records. It scopes reads and projects company-wide task fields separately from participant-only links/history; writes go through service-role-only RPCs. Manager/employee links and protected GlaTask roles live separately from task rows. SQL is manual: fresh installs apply `backend/sql/create_gla_tasks.sql`; legacy installs apply `backend/sql/migrations/20261207_gla_task_workflow.sql`; both then require `backend/sql/gla_task_write_rpc.sql` and `backend/sql/gla_task_admin_config_rpc.sql`. The write RPC includes notification, tab-seen/read-state, and deduplicated reminder functions. Review `docs/GLATASK_ROLLOUT.md` and `docs/GLATASK_WORKBOOK_MAPPING.md` before any apply. A read-only check on 2026-12-09 confirmed all six workflow tables, the protected role column, and 31 active workbook memberships in the configured project; Pragna and Utsav still have no employee accounts.
- `frontend/js/premium-ux.js` -> `window.PremiumUX` / `window.apiFetch` - transport (fetch wrapper with credentials, JSON helper) + UX chrome (toasts, button/section loading states, dialog handling, nav-link highlighting).
- `frontend/js/session-guard.js` - compatibility no-op loaded in `<head>` on the protected pages; refresh keeps an authenticated session (see [Auth model](#auth-model)).
- `frontend/js/helpers.js` -> `window.WorkspaceUtils` - shared formatting/parsing utilities (`escapeHtml`, `formatMoney`, `formatDate`, `parseDbTimestamp`, `debounce`, sort-direction persistence).
- `frontend/css/premium-ux.css`, `frontend/css/workspace-theme.css` - shared design tokens/components.

Creator Execution migration `backend/sql/creator_v2/010_creator_execution_dispatch.sql` follows migration 009. It stores a work-scoped editable draft and an immutable confirmed contract/dispatch snapshot, with multi-file contract evidence, per-file storage bucket metadata, revision checks, and no-product dispatch omission. New work-scoped contract uploads use the private `creator-private-documents` bucket; historical files default to their `GlasafeOPS` source bucket. Matching authenticated APIs and Work Details controls are local in `backend/server.js`, `backend/services/influencerCore.js`, and `frontend/influencer-followup.html`; SQL remains manual and the UI has not had a browser walkthrough.

Creator content migration `backend/sql/creator_v2/011_creator_content_delivery.sql` follows 010. It seeds per-video units from submitted Approach rows, appends delivery/feedback/revision events and publication links, and updates content status after delivery or revisions. No-product jobs still retain creator-video content tracking; only product dispatch is skipped. Status changes attribute the acting employee in work history. Matching View/Edit routes and Work Details controls are local but unverified; migration 011 is applied, and browser/workflow acceptance remains open.

#### Founder Dashboard React migration

- `backend/founder-ui/` is the TypeScript/Vite React application for the seven Founder Dashboard sections. Its generated output is `backend/dist/founder/` and is ignored as build output.
- From `backend/`, use `npm run founder:typecheck`, `npm run founder:build`, `npm run founder:watch`, and `npm run founder:test`. The Render build command should run `npm ci --include=dev && npm run founder:typecheck && npm run founder:build`; the start command remains `node server.js`.
- `FOUNDER_DASHBOARD_UI` controls rollout: `legacy` (or unset) serves the existing HTML, `preview` serves React only with `?ui=react`, and `react` serves React by default. `?ui=legacy` always serves the legacy page. Authentication and founder permissions run before selection, including case-variant and encoded page paths.
- React reuses the existing same-origin API contracts and `PremiumUX.apiJson()` transport. Shared navigation, logout, and session guard remain outside the React root; no Supabase access is moved to the browser.

### Backend file meaning

**Folder rule:** `backend/scripts/` holds runnable entrypoints and manual harnesses; `backend/services/` holds reusable app/domain logic; `backend/shopify/` holds Shopify-specific integration internals.

#### Scripts

| File | What it is for | Why it lives there |
|---|---|---|
| `backend/scripts/sync.js` | Main CSV ingestion command for Delhivery, Shadowfax, Shiprocket, ABC, Kwikengage, and Ozontel uploads; dedupes source rows, upserts source tables, then calls `update_master_orders` | `scripts/` is for operator-run or server-spawned entrypoints, not reusable library code |
| `backend/scripts/manage-user.js` | Interactive CLI for creating users, resetting passwords, and toggling active status in `employee_users` | It is a one-off admin command, so it belongs in `scripts/` rather than request-path service code |
| `backend/scripts/fetch-shopify.js` | CLI/server entrypoint for Shopify order sync | `scripts/` is for runnable commands and wrappers |
| `backend/scripts/retry-shopify-failed-batches.js` | Operator-run replay for persisted Shopify upsert failures; requires `backend/sql/shopify_sync_failed_batches.sql` to be applied first | `scripts/` is for deliberate operational recovery commands |
| `backend/scripts/copy-creator-legacy-documents.js` | GLASAFE-only Creator file migration: default inventory preview, `--apply` copies only exact live references to the private bucket and SHA-256 verifies them, and `--verify-signed-reads` checks target link generation | Do not change the hardcoded project guard, infer unreferenced object ownership, or remove source objects; migration requires the root `.env` service-role credentials and is resumable |
| `backend/scripts/verify-creator-document-copies.js` | Read-only GLASAFE Creator storage audit: enumerates the five copy-source classes, reconciles live references with the immutable copy ledger, downloads source and target objects for size/SHA-256 checks, and prints a JSON manifest; `--manifest <path>` writes a new local manifest file | Never uploads, deletes, or updates database/storage rows. Do not run against live storage without explicit task authorization; offline tests use a stubbed client. |
| `backend/scripts/backup-creator-main-db.ps1` | Creates a full custom-format PostgreSQL dump of the GLASAFE main database in a user-only local AppData folder; verifies the project ref, uses `DATABASE_URL` from root `.env` through a temporary pgpass file, and reports archive SHA-256 | Requires PostgreSQL 17 `pg_dump`; database archive excludes Supabase Storage object bytes. Keep the dump private and verify it with `pg_restore --list`; it does not apply migrations or change database rows. |
| `backend/scripts/backup-creator-storage.js` | Read-only GLASAFE Creator Storage archive into ACL-restricted LocalAppData; scopes shared `GlasafeOPS` to Creator-prefixed paths and downloads the two dedicated Creator buckets | Requires root `.env` service-role credentials; verifies listed sizes, rechecks the live inventory and writes a SHA-256 manifest. `--verify <archive-path>` rechecks local files. It does not mutate Storage or database rows, and archive integrity is not a restore rehearsal. |
| `backend/scripts/audit-creator-history-spend.js` | Read-only GLASAFE parity audit comparing deduplicated Creator History service rows with the Creator metrics RPC | Requires root `.env` service-role credentials; reports aggregate totals only and refuses to query any project except GLASAFE. It performs no writes. |
| `backend/scripts/fetch-shopify-customers.js` | CLI/server entrypoint for Shopify customer sync | `scripts/` is for runnable commands and wrappers |
| `backend/scripts/fetch-uniware-orders.js` | CLI/server entrypoint for incremental or single-order Uniware sync | `scripts/` is for runnable commands and wrappers |
| `backend/scripts/uniware-backfill.js` | Operator-only bounded Uniware order backfill; requires a start date | `scripts/` is for runnable operational commands |
| `backend/scripts/refresh-report-facts.js` | Month-wise live-DB backfill for `report_order_facts`, chunked to avoid timeout-prone full-table refreshes | `scripts/` is for runnable operational commands, and this one is intentionally operator-run |
| `backend/scripts/remap-shadowfax-statuses.js` | Recomputes canonical Shadowfax statuses from saved raw fields; read-only by default, while `--apply` updates changed source rows and refreshes matching master orders | A mapping change does not rewrite already imported rows, so corrections require a deliberate operator action |
| `backend/scripts/test-work-ui.js` | Safe jsdom harness that loads `work.html`, stubs `fetch`, and checks client-side workspace behavior without touching Supabase | It is a manual verification harness, not an application service and not part of the regular test runner |
| `backend/scripts/test-founder-ui.js` | Safe jsdom harness that loads `founder-dashboard.html`, stubs dashboard responses, and checks cancellation-breakdown expansion, refresh preservation, and zero-safe values | It is a manual verification harness, not an application service and not part of the regular test runner |
| `backend/scripts/test-reports.js` | Manual end-to-end report harness that boots the app, seeds synthetic data in live Supabase, and checks report behavior | It is an operator test script with side effects, so it stays in `scripts/` and outside `npm test` |
| `backend/scripts/test-workspace-save.js` | Manual live-DB harness for workspace save flows, including temporary users, order mutations, and cleanup | It is a deliberate operational test entrypoint with side effects, not reusable runtime logic |

#### Services

| File | What it is for | Why it lives there |
|---|---|---|
| `backend/services/courierStatus.js` | Normalizes raw Delhivery, Shadowfax, and Shiprocket shipment states into Glasafe's canonical delivery status model; unknown Shadowfax values are marked for review and use `OTHER` | This logic is reusable domain behavior shared by sync/import flows, not a standalone command |
| `backend/services/shadowfaxImport.js` | Maps Shadowfax daily report rows, parses India-local timestamps, keeps one latest row per AWB within a file, and groups unmapped raw status/category combinations | It is pure reusable import logic, separate from the operator entrypoint and Supabase writes |
| `backend/services/reportEngine.js` | Node-side report computation helpers: IST date math, journey-transition attribution, chunked Supabase reads, and fallback report assembly | It is reusable reporting domain logic used by app routes/tests rather than a runnable script |
| `backend/services/csWorkspace.js` | Canonical CS action definitions plus validation, normalization, patch-building, and summary generation for lead replacement, debit note, store credit, and refund actions | It centralizes CS workspace business rules so routes do not duplicate workflow logic |
| `backend/services/founderMetrics.js` | Founder-dashboard math helpers for P&L summaries, packaging buckets, and marketing overview derivation | It centralizes reusable founder reporting calculations so routes can stay thin and the frontend can render backend-derived values |
| `backend/services/updateMasterOrders.js` | Batched RPC orchestrator for `update_master_orders`, `update_order_journey_logs`, and `refresh_report_order_facts`, including retry and perf logging | It is shared backend write-orchestration logic that multiple sync entrypoints can call |
| `backend/services/socket.js` | Socket.IO realtime layer: JWT-cookie auth handshake, per-user (`user:<id>`) and per-conversation (`conversation:<id>`) rooms, presence, message/task events | Centralizes the one long-running realtime connection so REST routes (which run outside its closure) can mirror its broadcasts via `emitToUser`/`emitToConversation` |
| `backend/services/syncService.js` | Shared sync-status readers and log-text parsers used to summarize import/sync runs and downstream `updateMasterOrders` outcomes | It is reusable application logic for sync monitoring, not a direct entrypoint |
| `backend/services/paymentMethod.js` | Derives Glasafe payment-method classification from Shopify order payloads, including store-credit handling and amount inspection | It is domain logic reused by Shopify ingestion/mapping, not a command wrapper |
| `backend/services/workspaceOrderFilters.js` | Pure helpers that decide whether an order belongs in the NDR, OFD, or RTO workspace queues based on canonical status and delivered/cancelled signals | It isolates queue-membership rules so filters stay reusable and testable outside route handlers |

#### Shopify modules

| File | What it is for | Why it lives there |
|---|---|---|
| `backend/shopify/client/graphqlClient.js` | Shared authenticated Shopify GraphQL POST + retry behavior | `client/` holds vendor transport code |
| `backend/shopify/storeCredit/storeCreditService.js` | Fetches Shopify customer `storeCreditAccounts` totals | `storeCredit/` names the business concept directly |
| `backend/shopify/orders/orderSync.js` | Order backfill config, fetch, row mapping, upsert, `updateMasterOrders` handoff | `orders/` owns order-sync behavior |
| `backend/shopify/customers/customerSync.js` | Customer fetch, store-credit enrichment, row mapping, upsert | `customers/` owns customer-sync behavior |
| `backend/shopify/shared/syncConfig.js` | Shared CLI/env date parsing and backfill window helpers | `shared/` is for Shopify helpers used by multiple flows |
| `backend/shopify/shared/money.js` | Shared Shopify money payload parsing | `shared/` is for cross-flow utility code |

#### Uniware modules

| File | What it is for | Why it lives there |
|---|---|---|
| `backend/uniware/client/oauthClient.js` | Caches and refreshes Uniware OAuth tokens | `client/` owns authenticated transport setup |
| `backend/uniware/client/restClient.js` | Authenticated Uniware REST POST with retry and one-time 401 refresh | `client/` owns vendor HTTP behavior |
| `backend/uniware/client/index.js` | Sale-order search/get endpoints and unused endpoint placeholders | `client/` exposes the Uniware API operations |
| `backend/uniware/shared/normalize.js` | Pure order/item/shipment field mapping and timestamp/payment normalization | `shared/` contains reusable, I/O-free transformations |
| `backend/uniware/shared/eventDiff.js` | Pure transition detection for Uniware order events | `shared/` isolates event semantics for testing |
| `backend/uniware/orders/orderSync.js` | Incremental, single-order, and bounded backfill orchestration with Supabase upserts | `orders/` owns order-sync behavior |
| `backend/uniware/orders/syncRunTracking.js` | Durable sync-run lifecycle and active-run lookup | `orders/` owns sync operational state |

### Page catalog

| Page | Purpose | Primary users |
|---|---|---|
| `login.html` | Email/password login | everyone |
| `index.html` | CSV upload portal (Delhivery/Shadowfax/Shiprocket/ABC/Kwikengage/Ozontel) + unmapped Shadowfax status review + Shopify sync trigger | data/admin operators |
| `work.html` | NDR/OFD/RTO delivery-exception queue, CS+OPS update tabs, remark history | CS + Ops agents |
| `ops-workspace.html` | Dispatch tracking: Punched / Quick Dispatched marking, bulk actions, CSV import | Ops/warehouse team |
| `cod-confirmation.html` | Confirm COD orders before dispatch, COD->prepaid conversion | CS / COD-confirmation agents |
| `cs-workspace.html` | Post-delivery resolution: lead replacement, debit note, store credit, refund | Customer Service |
| `abc-workspace.html` | Abandoned-cart calling queue | ABC/tele-sales agents |
| `report.html` | Team + operational reports (COD/ABC/OPS team, OFD-NDR-RTO, agent, team performance, admin Incentive Engine) | team leads + admins |
| `influencer-followup.html` | Creator workspace with reusable Creator profiles, a Work List with Add Work and paginated work history, Work Details, and an Admin-only Founder Decision Dashboard. Work and creator data use normalized Creator v2 records; legacy-linked compatibility routes remain during cutover. Approach records the creator's opening quotation. First-offer approval checks use the combined content-plus-AD-Rights amount when bundled; standalone AD Rights is a separate request. Later negotiation responses require Founder review. AD Rights purchases are work-scoped and approval is separate from invoice attachment; payment installments have immutable invoice sets and Founder decisions. Rejection reason and counter-offer notes are optional. Work assignment is restricted to active Social and Performance employees. See `docs/creator-followups/08-DATABASE-ARCHITECTURE.md` for schema dependencies and remaining cutover gates. | signed-in staff; stage writers; Admin Founder Decision Dashboard |
| `founder-dashboard.html` | Order KPIs, product sales analysis, customer analytics, monthly inputs, targets, trend charts, marketing, P&amp;L, and Incentive Engine - **ADMIN only** (server-enforced) | founder |
| `users.html` | Employee CRUD, roles, permissions, report tags | user-management admins |

### Creator repeat campaigns

The Creator List shows normalized Creator profiles, linked account handles and work history. Each campaign is a separate `creator_works` work. The 2026-12-18 merge requirement permits reassignment only as part of a matching-normalized-username duplicate merge; all references move atomically to the selected survivor and the duplicate profile is deleted after verification. Username handles are account identifiers rather than campaign identity, and may be reused after the original profile is archived or merged. Do not create a legacy `influencers` campaign row through the current normalized work flow. Legacy rows remain read-only backups; the 71 history-only accepted-deal records are not subject to term reconciliation or payables.

### Creator profile/work split rollout (historical notes; current status is in the cutover gate above)

The rollout notes below record earlier rollout states. Current applied schema and active workflow rules are in the cutover gate and Creator operations summary above; any `prepared`/`must apply` wording below is historical unless repeated in the current gate.

Historical rollout note (2026-11-05): the initial profile/work split backfilled campaign-shaped `influencers` rows into normalized `creator_profiles` and `creator_works`, preserving each source row and linking it with `legacy_influencer_id`; the contemporaneous verification found 124 profiles from 167 legacy rows. That note describes the initial migration state, not the current workflow. Current status (2026-12-18): Creator v2 migrations 000-064 and corrective migrations 012a/014a are applied to GLASAFE (see the current gate and reconciliation summary at the top of this file). New profile and work creation use normalized Creator v2 records; work creation does not need a legacy campaign row. The local app blocks legacy-table mutation routes and accepted-deal reconciliation with HTTP 410; `/api/influencers/:id/metrics` writes normalized profile metrics. The app is not deployed; legacy reads and the operational dependency/cutover audit remain. Retain the legacy tables until the documented parity, workflow, runtime/catalog, recovery and observation gates pass. D3 uses the combined content-plus-AD-Rights amount for a bundled first-offer approval check, and subsequent negotiation responses require Founder review.

Historical pre-Creator-v2 rollout (2026-11-05; superseded): `backend/sql/creator_founder_decision_workflow.sql` implemented first-quote and employee-counter decisions through the legacy-to-work synchronization path. Do not use this as the current workflow or reapply it. Creator approvals and offer responses now use normalized `creator_offers` and approval-request records; migrations 055-056 make legacy mutation routes/tables read-only. Current status is in the Creator cutover gate above.

Historical pre-Creator-v2 negotiation audit note (2026-12-08; superseded): `backend/sql/creator_negotiation_round_history.sql` captured legacy JSON negotiation rounds. It is not the active offer workflow and its old Payment-history dropdown description is obsolete. Current work details read normalized `creator_offers`, approval requests, and their event history; retained legacy rows and snapshot history are read-only provenance.

Current payment workflow: payable invoices are evidence only; they do not mark a payable as paid. Founder-authorized settlement records are stored in normalized Creator payables/payment events, and balances derive Partially Paid or Fully Paid. Payable invoice sets freeze when submitted (migration 061); AD Rights invoice sets freeze after approval. The legacy `influencers.payment_done_at` value is retained only as historical provenance. Do not apply the superseded `creator_payment_done.sql` or `creator_payment_status_semantics.sql` legacy workflow SQL; Creator migrations 000-064 are already applied to the main GLASAFE database, legacy Creator tables are read-only, and legacy mutation routes return HTTP 410.

## How to run & test

From `backend/`:
- `npm start` -> `node server.js` (Express 5, `PORT` env, default 5000)
- `npm test` -> `node --test test/*.test.js` (Node's built-in test runner)
- `node scripts/test-founder-ui.js` -> safe jsdom Founder Dashboard cancellation-breakdown harness (no network/DB access)
- `npm run sync` -> `node scripts/sync.js` (manual CSV/courier sync)
- `node scripts/fetch-shopify.js --mode=custom --start=YYYY-MM-DD --end=YYYY-MM-DD --query-field=created_at` -> bounded historical Shopify order backfill using creation-date filters and the normal Shopify/master/report-facts path
- `node scripts/retry-shopify-failed-batches.js` -> replay up to 20 pending Shopify upsert batches and refresh downstream master orders; it also clears expired payloads. Requires the failed-batch table migration in `backend/sql/shopify_sync_failed_batches.sql`.
- `node scripts/refresh-report-facts.js [--from YYYY-MM] [--to YYYY-MM]` -> month-wise live-DB backfill for `report_order_facts` (deliberate operational script; chunks refresh RPC calls to stay under statement timeouts)
- `node scripts/remap-shadowfax-statuses.js` -> read-only preview of stored Shadowfax status remaps; add `--apply` to update changed Shadowfax rows and refresh affected master orders, or `--apply --refresh-master` to retry master refresh after a prior partial run

`.env` resolution: `backend/.env` if present, else repo-root `.env` (see `server.js` top).

**Manual harness safety** (`backend/scripts/`, not part of `npm test`):
- `test-work-ui.js` - **safe**: jsdom-only, `fetch`/socket fully stubbed, no network/DB access.
- `test-reports.js`, `test-workspace-save.js` - **hit the live Supabase DB** (insert synthetic rows, then clean up). Run only deliberately, never as a routine check.
- `refresh-report-facts.js` - **hits the live Supabase DB** and can run for several minutes on a full backfill. Use only when explicitly backfilling `report_order_facts`.
- `remap-shadowfax-statuses.js` - reads all stored Shadowfax rows by default; `--apply` writes changed `final_status` / `status_is_mapped` values and calls `update_master_orders` for affected orders. Preview first; `--refresh-master` retries after a prior partial master refresh.

## Deployment (Render)

- Single Render web service. Start command `node server.js` from `backend/`. `PORT` is injected by Render.
- Verify the deployed commit on `GET /health` using the `X-App-Revision` response header. It shows the first 12 characters when Render supplies a valid `RENDER_GIT_COMMIT`. A successful health check alone does not verify a creator save.
- **All deploy config (build/start command, root dir, env vars) lives only in the Render dashboard** - nothing in this repo describes it.
- **Pushing to `origin/main` auto-deploys.** Commit locally; pushing is always an explicit human decision, never done automatically by an agent.
- Supabase runs a `pg_cron` job that HTTP-POSTs to `POST /api/internal/sync-shopify-customers` (guarded by `requireCronAuth` / Bearer `CRON_SECRET`) at the Render URL every 12h.
- Uniware's reference cron calls `POST /api/internal/sync-uniware` every 10 minutes with the same `requireCronAuth` / Bearer `CRON_SECRET` guard; see `docs/UNIWARE_SYNC.md` for setup and assumptions.
- **Status check before assuming this is live:** on 2026-11-04, the authenticated NDR workspace was
  available at `glasafe-ops-ofd-ndr-rto.onrender.com`; the alternate `glasafe-ops-2.onrender.com`
  returned `x-render-routing: no-server`. Recheck the verified workspace host before deployment claims.

## Database (Supabase)

Postgres, accessed via the service-role key (`@supabase/supabase-js`). Key tables: `employee_users`, `master_orders`, `order_journey_logs`, `order_logs`, `abc_leads`, `kwikengage`, `kwikengage_agent_assignments`, `report_order_facts`, `daily_agent_team_assignments`, `founder_dashboard_targets`, `founder_monthly_inputs`, `founder_product_monthly_cache`, `incentive_engine_settings`, `deleted_journey_events`, `shopify`, `shopify_customers`, `uniware_orders`, `uniware_order_items`, `uniware_shipments`, `uniware_order_events`, `uniware_sync_runs`, `delhivery`, `shadowfax`, `shadowfax_status_observations`, `shiprocket`. GlaTask's six workflow tables and protected role column were confirmed in the configured project on 2026-12-09; its 31 active workbook memberships and remaining roster gaps are documented in `docs/GLATASK_WORKBOOK_MAPPING.md`. Shadowfax schema and courier-priority SQL were applied to GLASAFE Supabase on 2026-11-04; keep `backend/sql/create_shadowfax_tables.sql` and the courier RPC definitions aligned with live state.

RPCs (defined in `backend/sql/`, called via `.rpc()`): `get_workspace_orders_paginated`, `get_abc_workspace_orders_paginated`, `save_abc_workspace_case`, `delete_abc_workspace_case`, `get_cod_confirmation_orders_paginated`, `get_ops_workspace_orders_paginated`, `save_workspace_case`, `get_cs_workspace_orders_paginated_v2`, `save_cs_workspace_case`, `record_manual_rto_transition`, `delete_workspace_action`, `update_master_orders`, `update_order_journey_logs`, `update_shopify_customers_last_order_date`, `refresh_report_order_facts`, `get_team_performance_dashboard_v2`, `get_report_summary`, `get_agent_performance_report`, `get_recent_transitions_report`, `get_operations_report`, `get_cod_team_report_v2`, `get_abc_team_report`, `get_ops_team_report`, `get_ofd_ndr_rto_report`, `get_founder_orders_dashboard`, `get_founder_products_dashboard`, `get_founder_customers_dashboard`, `get_founder_pnl_dashboard`, `save_founder_orders_targets`, `get_daily_ndr_work_report`, `get_repeat_customers_paginated`, `save_repeat_customer_case`, `delete_repeat_customer_case`.

> **HAZARD:** `backend/sql/*.sql` is applied **manually** in the Supabase SQL editor - there is no migration runner. Editing a `.sql` file in this repo does **not** change the database. Any RPC/schema change requires running the updated file in the Supabase SQL editor as a separate step, and keeping the file and the deployed function in sync.

Creator operations use the normalized `creator_profiles` and `creator_works` APIs, with work-scoped follow-ups at `/api/creator-works/:id/followups`. Historical profile follow-up reads use the versioned source snapshot; profile-level add/delete, negotiation, quotation-status and legacy Creator creation endpoints return HTTP 410. The old source tables and their lineage triggers remain during cutover. Creator write routes require a trusted same-site or configured-frontend Origin/Referer; browser roles have no direct table/RPC access.

Local configured project status (2026-10-24): its older, empty discussion schema was repaired with an explicitly approved one-off transaction. Service-role REST reads of the two current tables and both listing RPCs succeeded, and the create RPC appears in the REST schema. Do not apply the fresh-install creator SQL to this project again.

Superseded Creator metrics rollout note (prepared 2026-10-26): the manually entered profile spend and `add_creator_metrics.sql.tmp` rollout are not the current reporting workflow. D11 now defines Creator Spend from paid work quotation plus paid AD Rights, with product and delivery reported separately. The applied Creator v2 migrations and normalized report calculations are authoritative; do not reintroduce the retired profile-level spend inputs.

Historical Creator quotation-decision note (superseded): the profile-level quotation-status rollout and temporary SQL are not the operational workflow. Profile-level decisions are read-only history; new acceptance, counter-offer, Founder approval and rejection are work-scoped in Work List/Work Details. Mutations through the legacy `/api/influencers` namespace return HTTP 410.

Superseded Creator negotiation-history note (prepared 2026-10-27): `backend/sql/add_creator_negotiation_history.sql.tmp` and profile/follow-up negotiation writes are retired; do not apply the temporary SQL. Preserve the existing JSON history as legacy evidence. New offers and responses belong to normalized work-scoped offer records.

Superseded Creator accepted-details rollout note (2026-10-27): no temporary SQL or editable Team Accepted fields are part of the current workflow. The old profile-level PATCH route returns HTTP 410; legacy accepted-detail values are read-only historical snapshots, and new commercial actions are recorded against normalized works.

Historical team-dashboard note (superseded): Social and Performance compatibility views may remain available, but they do not define separate creator workflows or profile-level team ownership. Work List is the operational landing page; teams, handlers and decisions belong to each normalized work. Legacy partnership decision controls open the exact linked work in Work Details. Do not apply `add_creator_team.sql.tmp`.

Historical Creator manager contacts rollout note (prepared 2026-10-28): superseded. Manager contact fields are part of the normalized `creator_profiles` schema; the temporary legacy-table SQL is not a current prerequisite.

Historical Approach upload note (superseded): `/api/influencers/:id/approach` and the temporary `add_creator_approach_communication_files.sql.tmp` are retired paths. New Approach evidence and execution documents use normalized work-scoped APIs and the immutable private-document copy ledger; legacy records are served through verified snapshot/document references. Do not apply the temporary SQL.

Creator and work archiving are not part of the supported workflow. Archive actions and their local API routes are retired; existing historical archive metadata remains readable.

Historical Creator permission rollout note (superseded): do not apply the standalone `instagram_creator_access` ALTER as a current rollout step. Use the applied Creator permission schema and the granular view/edit/work-stage checks described in the Auth model above; all Creator writes still pass through authenticated APIs.

Uniware tables are manually applied using the five `create_uniware_*.sql` files. Its cron setup is reference-only in `backend/sql/uniware_sync_cron.sql` and reads `CRON_SECRET` from Supabase Vault.

## Auth model

Instagram Creator permissions are split into `employee_users.instagram_creator_view_access` and `employee_users.instagram_creator_edit_access`, plus independent `instagram_creator_decision_access`, `instagram_creator_approach_access`, `instagram_creator_negotiation_access`, `instagram_creator_execution_access`, and `instagram_creator_payment_access` fields. View Access gates the Creator page and read routes; Edit Access gates profile/follow-up writes and Add Creator, which has no separate permission and requires View + Edit. Each workflow-stage write is protected by its matching stage field; the UI opens completed stages read-only when the user can view but not edit that stage. The legacy `instagram_creator_access` field remains a compatibility fallback during rollout. ADMIN users retain Creator page visibility, while Creator Edit and stage access remain explicit.

Custom JWT in an httpOnly **session** cookie (`glasafe_auth`: no Expires, so closing the browser ends the login; the JWT's own 12h `exp` is the absolute cap), verified per-request. `frontend/js/session-guard.js` is a compatibility no-op on protected pages; reloading keeps the session, while the server redirects missing or invalid page sessions to login. `login.html` returns to `next` only if it is a bare `/<page>.html` path. Users live in `employee_users` (bcrypt-hashed passwords). Roles include `ADMIN` and `NON_ADMIN`, with granular workspace, report, upload, and user-management access flags. Instagram Creator Access is an explicit employee flag, including for ADMIN; the Instagram navigation link and page are available to ADMIN users or users with this flag. Non-admin users with the flag use the exclusive creator-only page mode, while ADMIN users retain all pages and existing permission flags. Creator listing remains authenticated and readable to signed-in staff. Pages are additionally gated server-side by `requirePageAuth` and per-page permission checks; Founder Dashboard uses `requirePageFounderDashboardAccess`. The `requireCronAuth` (Bearer `CRON_SECRET`) middleware guards the internal Shopify-customer-sync and Uniware cron endpoints.

## Environment variables

Creator document boundary: historical invoices and other legacy documents remain readable through the verified document-copy ledger and source metadata. New AD Rights invoice changes use work-scoped rights-purchase records and private `creator-private-documents` storage. The legacy `/api/influencers` mutation routes return HTTP 410; they must not be used to attach, replace or delete invoices. Founder deletion is allowed before approval, handler reattachment is allowed before approval, and approval freezes the invoice set.

Required: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `JWT_SECRET`.
Also used: `PORT`, `NODE_ENV`, `FRONTEND_URL` (enables cross-origin cookie mode), `CRON_SECRET`, `SHOPIFY_STORE`, `SHOPIFY_ACCESS_TOKEN`, `SHOPIFY_API_VERSION`, `UNIWARE_BASE_URL`, `UNIWARE_USERNAME`, `UNIWARE_PASSWORD`, optional `UNIWARE_CLIENT_ID`, `UNIWARE_SYNC_LOOKBACK_MINUTES`, `UNIWARE_FETCH_CONCURRENCY`, and backfill-only `UNIWARE_BACKFILL_FROM_DATE`, plus optional batch/backfill tuning vars (`SHOPIFY_CUSTOMER_*`, `SHOPIFY_BACKFILL_*`, `MASTER_UPDATE_*`, `REPORT_REFRESH_BATCH_SIZE`). See `backend/.env.example` for the full template. Production values live only in the Render dashboard; the local root `.env` holds a working subset for local dev.

## Data ingestion

CSV uploads (via `POST /api/upload`, multer -> `backend/csv/uploads/`, gitignored) for Delhivery, Shadowfax, Shiprocket, ABC leads, Kwikengage (ticket-level CSAT plus assignment-level agent history), and Ozontel (call summary + agent login) are parsed by the spawned `backend/scripts/sync.js`, deduped by source-specific keys, upserted into per-source tables, then merged into `master_orders` via the `update_master_orders` RPC. Shadowfax daily delta rows upsert by AWB and match orders by Client Order ID; the merge priority is Delhivery > Shadowfax > Shiprocket. Unmapped Shadowfax status combinations are retained in `shadowfax_status_observations` and reviewed from the upload portal. The Shadowfax tables/function are defined in `backend/sql/create_shadowfax_tables.sql`; the founder shipping-cost column and courier-priority RPCs are defined in their corresponding SQL files. These changes were applied to the GLASAFE Supabase project on 2026-11-04. Courier refresh RPCs are executable only by `service_role`. Shopify orders/customers sync via GraphQL scripts triggered from the upload portal or cron. Uniware order sync is read-only toward Uniware; `POST /api/internal/sync-uniware` is CRON_SECRET-gated and `POST /api/sync-uniware` is authenticated/upload-access-gated. Both share an in-process overlap lock and a defensive 20-minute `uniware_sync_runs` check. `services/courierStatus.js` normalizes raw courier statuses into: In Transit -> OFD (Out For Delivery) -> DELIVERED, or exception paths NDR *n* (numbered by attempt) and RTO / RTO In Transit.

## Collaborative development & branching strategy

**Team members:** Abhra, Anwesh. This repository uses one branch: `main`. Keep all work and commits on `main`; do not create feature branches or pull requests. Fetch `origin/main` before syncing. When local work is clean, fast-forward with `git merge --ff-only origin/main`; when local edits are present, preserve them, update from `origin/main`, then resolve and verify conflicts before committing.

Pushes to `origin/main` trigger deployment. Only push when the user explicitly asks. Coordinate overlapping edits before changing the same files:

| Area | Abhra | Anwesh |
|------|-------|--------|
| **Founder Dashboard** | Lead changes to products/bottles categorization, founder-facing metrics | Lead changes to orders/COD/payment workflows |
| **Backend services** | `founderMetrics.js`, `reportEngine.js` | `glaTaskCore.js`, `socket.js` |
| **Pages** | `founder-dashboard.html` | `work.html`, `glatask.html` |

If you need to edit the same file (e.g., `backend/server.js`), coordinate with the other person before starting and keep changes in separate, non-overlapping areas where possible. If changes overlap, finish and commit one set before beginning the other, or coordinate the shared edit directly on `main`.

For a conflict, edit files to retain compatible work, check for conflict markers, run relevant checks, then stage and commit the resolution on `main`.

## Deploy invariants - do NOT change without explicit confirmation

- `backend/` is the app root Render deploys: `npm install` + `node server.js` run from there. Do not move `server.js`, `package.json`, or restructure `backend/` relative to the repo root.
- `frontend/` must stay a sibling of `backend/` (`FRONTEND_DIR = path.join(__dirname, "..", "frontend")` in `server.js`).
- Frontend HTML filenames are hardcoded in per-page routes in `server.js` - do not rename or move any `frontend/*.html` file without updating every route/redirect/nav-link reference.
- API route paths are relied on externally (Supabase `pg_cron` calls `/api/internal/sync-shopify-customers` on the Render host) - do not change route paths casually.
- Keep `module.exports = app` and the `require.main === module` listen guard (tests depend on it).
- Do not rename the `glasafe_auth` cookie or change the JWT scheme without a coordinated rollout.
- **Never `git push`** as part of routine work - it auto-deploys to Render. Only the user pushes.

## Conventions

- All frontend->backend calls are same-origin relative paths via `window.apiFetch` / `PremiumUX.apiJson` - never hardcode a host.
- Shared utilities live in `frontend/js/helpers.js` (`WorkspaceUtils`) and `frontend/js/premium-ux.js` (`PremiumUX`). **Never copy-paste a helper into a page's inline script** - add it to the shared file and reference it.
- Inline per-page `<style>`/`<script>` blocks are the accepted status quo; do not extract them into separate files as part of unrelated work.
- Shared CSS/JS `<link>`/`<script>` tags carry a single cache-bust stamp `?v=YYYYMMDD`, bumped across **all** pages whenever a shared asset changes (the server also sends `no-store`/`no-cache` headers, so this is belt-and-braces).
- Naive DB timestamps (no timezone) are pinned to UTC on parse and rendered in IST. For report filters, treat date picker values as IST calendar dates: use inclusive dates directly for IST `date` columns, IST midnight to next-day exclusive bounds for `timestamptz` columns, and convert those bounds to UTC wall-clock `timestamp` values before comparing with naive UTC columns. Convert a naive UTC timestamp to an IST date with `((value AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Kolkata')::date`; avoid fixed `5 hours 30 minutes` offsets. Money renders via `en-IN` locale formatting.
- The date/time column inventory, data-flow map, tested July 2026 boundary example, and affected reporting SQL are documented in `docs/TIMEZONES_AND_DATE_RANGES.md`; check the live column type before adding new filters because the schema contains both timestamp types and IST date dimensions.
- Keep `backend/scripts/fetch-shopify.js` and `backend/scripts/fetch-shopify-customers.js` as stable wrappers unless the server spawn paths and docs are being changed in one coordinated task.

## Worklog protocol

After completing any non-trivial task, append a dated entry to `docs/WORKLOG.md` (newest first) in this format:

```markdown
## YYYY-MM-DD - <short title>
- What: <1-2 sentences>
- Files: <key paths>
- Verification: <tests/checks run>
- Commit(s): <hash> <subject>
```

If the task changed architecture, routes, env vars, or commands, update the relevant section of this file too.

Creator follow-up migration `backend/sql/creator_v2/012_creator_work_followups.sql` follows 011. It stores work-scoped remarks/schedules and append-only actor history; local routes and Work Details controls support edit, reschedule, complete, reopen and soft removal. Migration 012 is applied to GLASAFE (`20261217085438`); isolated transition and browser acceptance remain open.

Creator work-scoped Approach and Execution drafts, installments, additional AD Rights inputs, and Create Work forms save only through explicit actions. Do not add timer-based or browser-storage draft autosave. Closing an edited Approach or Execution form warns before discarding unsaved values. Migrations 069-071 are applied to GLASAFE; local app changes are not deployed.

Installment creator/AD Rights amounts remain local to the open form until Add installment is selected. Adding the payable, attaching invoice files, submitting for Founder approval and marking paid remain explicit actions.

Creator work-deadline migration `backend/sql/creator_v2/013_creator_work_deadline.sql` follows 012. It adds an optional date-only deadline to an unassigned work brief, uses a service-role RPC for brief creation, and returns the deadline in Work List rows. The UI flags overdue work by IST calendar date only while work is active and unarchived. Migration 013 is included in the applied Creator migrations through 061 on the main project.
 Migration `014_creator_work_status_age.sql` follows 013 and records actual work status changes; unrelated edits preserve the age, and unreconstructable historical ages remain null. The Work List filters by accepted combined creator offer total, excluding products and delivery.



## Creator follow-up status addendum ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â 2026-12-18
Current decisions supersede earlier workflow notes: AD Rights invoices may be attached/replaced before approval, Founder may delete them before approval, and the invoice set is frozen after approval. Creator Spend is paid creator/work quotation plus paid AD Rights; product and delivery costs are separate. Creator v2 migrations through 067 have been applied to the main GLASAFE OPS project (055 `20261218090722`; 056 `20261218091603`). Migration 055 moves offer-response and approval-decision writes to normalized tables; migration 056 makes the legacy Creator source tables read-only at the database boundary and removes the legacy follow-up link update from creator merge. The local app returns HTTP 410 for legacy-table mutation routes and accepted-deal reconciliation; `/api/influencers/:id/metrics` writes normalized profile data. The app is not deployed. The 71 incomplete deals are preserved as history-only with unknowns unchanged and cannot be reconciled or paid. Migration 060 postflight confirms 309 preserved associations across 72 canonical blobs and 206 aliases with zero issues; migration 061 freezes payable invoice sets at submission; migration 067 adds single-total work installments and payment installments against separately approved additional AD Rights purchases; migration 068 limits that payment path to native Additional purchases; 33 catalog dependencies remain, so cutover/retirement readiness is not established. No browser verification was performed.
