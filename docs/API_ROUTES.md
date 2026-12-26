# HTTP route inventory

Source snapshot: 2026-12-18, `backend/server.js`. This lists all **214 explicit HTTP route declarations**, including pages and health. Shared `app.use` middleware, static assets, Socket.IO transport and socket events are additional surfaces, described in the [README](../README.md).

The guard column records declaration-level middleware. A handler can perform additional validation, permission or ownership checks internally; `requireAuth` alone does not prove an action is unrestricted. Creator writes also use trusted Origin/Referer. Relative API shorthand in the README expands to these exact paths.

## Creator compatibility cutover status (2026-12-18)

In the current local app, the early `requireCreatorWriteOrigin` gate returns HTTP 410 for every POST/PUT/PATCH/DELETE under `/api/influencers`, except `/api/influencers/:id/metrics`, which writes normalized `creator_profiles`. The accepted-deal reconciliation route also returns HTTP 410. Compatibility GET/read routes remain listed. Main migrations 055-057 are applied; migration 056 makes `influencers` and `influencer_followups` read-only at the database boundary, and migration 057 keeps the 71 incomplete accepted deals history-only, non-reconcilable, and nonpayable. Legacy reads and 33 catalog dependencies remain; retain the tables and do not treat this route inventory as cutover certification. The local app is not deployed.

Global transport includes CORS, cookie parsing, JSON parsing, cache headers and normalized static-page gating. Uploaded fields and JSON contracts are explained by page/workflow in the README and implemented in the linked handler.

## Authentication and employee administration

| Method | Path | Declaration guard(s) | Source |
| --- | --- | --- | --- |
| POST | `/api/login` | Public; handleLogin validates credentials | [server.js:1913](../backend/server.js#L1913) |
| POST | `/api/auth/login` | Public; handleLogin validates credentials | [server.js:1914](../backend/server.js#L1914) |
| GET | `/api/auth/me` | requireAuth | [server.js:1916](../backend/server.js#L1916) |
| POST | `/api/auth/logout` | Handler-owned | [server.js:1920](../backend/server.js#L1920) |
| GET | `/api/admin/employees` | requireAuth, requireUserManagementAccess | [server.js:1925](../backend/server.js#L1925) |
| POST | `/api/admin/employees` | requireAuth, requireUserManagementAccess | [server.js:1998](../backend/server.js#L1998) |
| PATCH | `/api/admin/employees/:id` | requireAuth, requireUserManagementAccess | [server.js:2029](../backend/server.js#L2029) |
| POST | `/api/admin/employees/:id/reset-password` | requireAuth, requireUserManagementAccess | [server.js:2060](../backend/server.js#L2060) |
| POST | `/api/admin/employees/:id/toggle-active` | requireAuth, requireUserManagementAccess | [server.js:2078](../backend/server.js#L2078) |

## Creator profiles and works

| Method | Path | Declaration guard(s) | Source |
| --- | --- | --- | --- |
| GET | `/api/creator-profiles` | requireAuth, requireInstagramCreatorViewAccess | [server.js:383](../backend/server.js#L383) |
| GET | `/api/creator-works` | requireAuth, requireInstagramCreatorViewAccess | [server.js:389](../backend/server.js#L389) |
| GET | `/api/creator-works/:id/followups` | requireAuth, requireInstagramCreatorViewAccess | [server.js:412](../backend/server.js#L412); work-scoped follow-ups with actor history |
| POST | `/api/creator-works/:id/followups` | requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin | [server.js:417](../backend/server.js#L417); creates a remark or scheduled item and preserves original due date |
| PATCH/DELETE | `/api/creator-works/:id/followups/:followupId` | requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin | [server.js:422](../backend/server.js#L422); edit, reschedule, complete, reopen, or soft-remove |
| GET | `/api/creator-works/:id/offers` | requireAuth, requireInstagramCreatorViewAccess | [server.js:452](../backend/server.js#L452); immutable offer history plus any pending work-level price approval |
| POST | `/api/creator-works/:id/offers` | requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin | [server.js:438](../backend/server.js#L438); records a party-attributed offer and applies the combined-amount Founder rule |
| GET | `/api/creator-works/:id/approach` | requireAuth, requireInstagramCreatorViewAccess | [server.js:916](../backend/server.js#L916); work-scoped Approach draft/submission |
| PUT | `/api/creator-works/:id/approach-draft` | requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin | [server.js:1073](../backend/server.js#L1073); revisioned Approach draft |
| POST | `/api/creator-works/:id/approach` | requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin | [server.js:1083](../backend/server.js#L1083); submits Approach and opening quotation |
| GET | `/api/creator-works/:id/execution` | requireAuth, requireInstagramCreatorViewAccess | [server.js:944](../backend/server.js#L944); work-scoped execution draft/snapshot |
| PUT | `/api/creator-works/:id/execution-draft` | requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin | [server.js:950](../backend/server.js#L950); revisioned execution draft |
| POST | `/api/creator-works/:id/execution-contracts` | requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin | [server.js:957](../backend/server.js#L957); multiple signature-checked contract files, 20 MB each |
| GET | `/api/creator-works/:id/execution-contracts/:fileId` | requireAuth, requireInstagramCreatorViewAccess | [server.js:991](../backend/server.js#L991); short-lived signed contract file link |
| POST | `/api/creator-works/:id/execution/confirm` | requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin | [server.js:1000](../backend/server.js#L1000); immutable one-time confirmation |
| GET | `/api/creator-works/:id/content` | requireAuth, requireInstagramCreatorViewAccess | [server.js:1007](../backend/server.js#L1007); per-video delivery and publication history |
| POST | `/api/creator-works/:id/content-units/:unitId/events` | requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin | [server.js:1013](../backend/server.js#L1013); append-only delivery, feedback or revision event |
| POST | `/api/creator-works/:id/content-units/:unitId/publications` | requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin | [server.js:1020](../backend/server.js#L1020); append-only publication link/date |
| GET | `/api/creator-works/:id/payables` | requireAuth, requireInstagramCreatorViewAccess | [server.js:408](../backend/server.js#L408); payment installments and balance |
| POST | `/api/creator-works/:id/payables` | requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin | [server.js:413](../backend/server.js#L413); creates a reserved payment draft |
| POST | `/api/creator-works/:id/accepted-deal-reconciliations` | requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin | [server.js:470](../backend/server.js#L470); retired with HTTP 410 because unresolved imported accepted deals are historical-only |
| GET | `/api/creator-works/:id/rights-purchases` | requireAuth, requireInstagramCreatorViewAccess | [server.js:420](../backend/server.js#L420); additional AD Rights purchases and invoice metadata |
| POST | `/api/creator-works/:id/rights-purchases` | requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin | [server.js:425](../backend/server.js#L425); creates an additional rights purchase draft after offer acceptance |
| POST | `/api/creator-rights-purchases/:id/invoices` | requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin | [server.js:432](../backend/server.js#L432); multi-file rights invoice upload, 20 MB/file |
| POST | `/api/creator-rights-purchases/:id/submit` | requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin | [server.js:454](../backend/server.js#L454); submits invoice-backed rights purchase for Founder approval |
| GET | `/api/creator-rights-purchases/:id/invoices/:fileId` | requireAuth, requireInstagramCreatorViewAccess | [server.js:459](../backend/server.js#L459); short-lived signed rights invoice link |
| DELETE | `/api/creator-rights-purchases/:id/invoices/:fileId` | requireAuth, requireAdminFounderDashboardAccess, requireCreatorWriteOrigin | [server.js:468](../backend/server.js#L468); Founder soft-deletes invoice before approval; post-approval lock enforced by SQL trigger |
| POST | `/api/creator-payables/:id/invoices` | requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin | [server.js:476](../backend/server.js#L476); multi-file invoice upload, 20 MB/file |
| POST | `/api/creator-payables/:id/submit` | requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin | [server.js:502](../backend/server.js#L502); submits invoice set for Founder approval |
| DELETE | `/api/creator-payables/:id` | requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin | [server.js:507](../backend/server.js#L507); discards an unsubmitted draft |
| PATCH | `/api/creator-approval-requests/:id/payment-decision` | requireAuth, requireAdminFounderDashboardAccess, requireCreatorWriteOrigin | [server.js:512](../backend/server.js#L512); Founder approves or rejects payment request |
| POST | `/api/creator-payables/:id/paid` | requireAuth, requireAdminFounderDashboardAccess, requireCreatorWriteOrigin | [server.js:517](../backend/server.js#L517); Founder marks an approved installment paid |
| DELETE | `/api/creator-payables/:id/invoices/:fileId` | requireAuth, requireAdminFounderDashboardAccess, requireCreatorWriteOrigin | [server.js:522](../backend/server.js#L522); Founder removes a pre-approval invoice |
| GET | `/api/creator-payables/:id/invoices/:fileId` | requireAuth, requireInstagramCreatorViewAccess | [server.js:530](../backend/server.js#L530); short-lived signed invoice link |
| POST | `/api/creator-works` | requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin | [server.js:577](../backend/server.js#L577); creates an unassigned brief with an optional date-only deadline |
| GET | `/api/creator-works/founder-decisions` | requireAuth, requireAdminFounderDashboardAccess | [server.js:547](../backend/server.js#L547) |
| GET | `/api/creator-approval-requests` | requireAuth, requireAdminFounderDashboardAccess | [server.js:553](../backend/server.js#L553); independent pending requests |
| PATCH | `/api/creator-approval-requests/:id/decision` | requireAuth, requireAdminFounderDashboardAccess, requireCreatorWriteOrigin | [server.js:559](../backend/server.js#L559); records an atomic decision through the prepared approval RPC |
| PATCH | `/api/creator-works/:id/founder-decision` | requireAuth, requireAdminFounderDashboardAccess, requireCreatorWriteOrigin | [server.js:566](../backend/server.js#L566) |
| PATCH | `/api/creator-works/:id/team-response` | requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin | [server.js:610](../backend/server.js#L610) |
| PATCH | `/api/creator-works/:id/assignment` | requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin | [server.js:580](../backend/server.js#L580) |
| PATCH | `/api/creator-works/:id/creator` | requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin | [server.js:594](../backend/server.js#L594); one-time creator/account/team assignment |
| GET | `/api/creator-works/:id/history` | requireAuth, requireInstagramCreatorViewOrFounderAccess | [server.js:601](../backend/server.js#L601) |
| GET | `/api/creator-works/:id` | requireAuth, requireInstagramCreatorViewOrFounderAccess | [server.js:608](../backend/server.js#L608) |
| POST | `/api/creator-profiles` | requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin | [server.js:615](../backend/server.js#L615) |
| PATCH | `/api/creator-profiles/:id` | requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin | [server.js:622](../backend/server.js#L622) |
| PATCH | `/api/creator-profiles/:id/relationship-status` | requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin | [server.js](../backend/server.js); normalized Creator List relationship status |
| POST | `/api/creator-profiles/:id/merge` | requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin | [server.js:629](../backend/server.js#L629); service-only RPC preserves existing work creator IDs |
| GET | `/api/creator-profiles/:id` | requireAuth, requireInstagramCreatorViewAccess | [server.js:643](../backend/server.js#L643) |
| GET | `/api/creator-profiles/:id/accounts` | requireAuth, requireInstagramCreatorViewAccess | [server.js:650](../backend/server.js#L650) |
| POST | `/api/creator-profiles/:id/accounts` | requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin | [server.js:657](../backend/server.js#L657) |
| PATCH | `/api/creator-profiles/:id/accounts/:accountId/primary` | requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin | [server.js:664](../backend/server.js#L664) |
| GET | `/api/creator-profiles/:id/works` | requireAuth, requireInstagramCreatorViewAccess | [server.js:671](../backend/server.js#L671) |
| GET | `/api/creator-profiles/:id/followups` | requireAuth, requireInstagramCreatorViewAccess | [server.js:678](../backend/server.js#L678) |
| POST | `/api/creator-profiles/:id/followups` | requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin | [server.js:684](../backend/server.js#L684) |
| DELETE | `/api/creator-profiles/:id/followups/:followupId` | requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin | [server.js:691](../backend/server.js#L691) |
| POST | `/api/creator-profiles/:id/works` | requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin | [server.js:698](../backend/server.js#L698) |

## Linked creator stages and legacy compatibility

| Method | Path | Declaration guard(s) | Source |
| --- | --- | --- | --- |
| GET | `/api/influencers` | requireAuth, requireInstagramCreatorViewAccess | [server.js:705](../backend/server.js#L705); read-only compatibility projection for Creator List fields|
| GET | `/api/influencers/products` | requireAuth, requireInstagramCreatorViewAccess | [server.js:712](../backend/server.js#L712) |
| GET | `/api/influencers/followup-summaries` | requireAuth, requireInstagramCreatorViewAccess | [server.js:719](../backend/server.js#L719); retired profile follow-up summary returns HTTP 410|
| GET | `/api/influencers/metrics` | requireAuth, requireAdminFounderDashboardAccess | [server.js:727](../backend/server.js#L727) |
| GET | `/api/influencers/metrics/availability` | requireAuth, requireInstagramCreatorViewAccess | [server.js:734](../backend/server.js#L734) |
| GET | `/api/influencers/accepted-details/availability` | requireAuth, requireInstagramCreatorViewAccess | [server.js:741](../backend/server.js#L741) |
| GET | `/api/influencers/quotation-status/availability` | requireAuth, requireAdminFounderDashboardAccess | [server.js:748](../backend/server.js#L748); retired availability endpoint returns HTTP 410|
| GET | `/api/influencers/founder-price/availability` | requireAuth, requireAdminFounderDashboardAccess | [server.js:755](../backend/server.js#L755); retired availability endpoint returns HTTP 410|
| GET | `/api/influencers/team-negotiations/availability` | requireAuth, requireInstagramCreatorViewAccess | [server.js:762](../backend/server.js#L762); retired availability endpoint returns HTTP 410|
| GET | `/api/creator-team-members` | requireAuth, requireInstagramCreatorViewAccess | [server.js](../backend/server.js) |
| GET | `/api/influencers/team-negotiations` | requireAuth, requireInstagramCreatorViewAccess | [server.js:769](../backend/server.js#L769); retired negotiations endpoint returns HTTP 410|
| PATCH | `/api/influencers/:id/followups/:followupId/team-response` | requireAuth, requireInstagramCreatorNegotiationAccess, requireCreatorWriteOrigin | [server.js:837](../backend/server.js#L837); returns HTTP 410, retired in favor of normalized Creator/Work APIs|
| GET | `/api/influencers/lookup` | requireAuth, requireInstagramCreatorViewAccess | [server.js:844](../backend/server.js#L844) |
| GET | `/api/influencers/history` | requireAuth, requireInstagramCreatorViewAccess | [server.js:851](../backend/server.js#L851) |
| GET | `/api/influencers/:id` | requireAuth, requireInstagramCreatorViewAccess | [server.js:858](../backend/server.js#L858) |
| POST | `/api/influencers` | requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin | [server.js:865](../backend/server.js#L865); returns HTTP 410, retired in favor of normalized Creator/Work APIs|
| PATCH | `/api/influencers/:id` | requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin | [server.js](../backend/server.js); returns 410; normalized profile editor is the supported mutation path |
| PATCH | `/api/influencers/:id/approach` | requireAuth, requireInstagramCreatorApproachAccess, requireCreatorWriteOrigin | [server.js](../backend/server.js); returns 410 and directs callers to the work-scoped Approach route |
| PATCH | `/api/influencers/:id/negotiation` | requireAuth, requireInstagramCreatorNegotiationAccess, requireCreatorWriteOrigin | [server.js:926](../backend/server.js#L926) |
| PATCH | `/api/influencers/:id/negotiation/rejection` | requireAuth, requireInstagramCreatorNegotiationAccess, requireCreatorWriteOrigin | [server.js:933](../backend/server.js#L933) |
| PATCH | `/api/influencers/:id/negotiation/founder-confirmation` | requireAuth, requireAdminFounderDashboardAccess, requireCreatorWriteOrigin | [server.js:940](../backend/server.js#L940) |
| PATCH | `/api/influencers/:id/negotiation/founder-rejection` | requireAuth, requireAdminFounderDashboardAccess, requireCreatorWriteOrigin | [server.js:947](../backend/server.js#L947) |
| PATCH | `/api/influencers/:id/execution` | requireAuth, requireInstagramCreatorExecutionAccess, requireCreatorWriteOrigin | [server.js:954](../backend/server.js#L954) |
| PATCH | `/api/influencers/:id/payment` | requireAuth, requireInstagramCreatorPaymentAccess, requireCreatorWriteOrigin | [server.js:1012](../backend/server.js#L1012); blocked when a modern accepted offer exists |
| POST | `/api/influencers/:id/payment-done` | requireAuth, requireAdminFounderDashboardAccess, requireCreatorWriteOrigin | [server.js:1073](../backend/server.js#L1073); compatibility only, modern accepted offers must settle through approved payables |
| GET | `/api/influencers/:id/ad-rights-invoices/:entryId` | requireAuth, requireInstagramCreatorViewAccess | [server.js:1081](../backend/server.js#L1081) |
| GET | `/api/influencers/:id/payment-documents/:documentType` | requireAuth, requireInstagramCreatorViewAccess | [server.js:1092](../backend/server.js#L1092) |
| GET | `/api/influencers/:id/execution-contract` | requireAuth, requireInstagramCreatorViewAccess | [server.js:1103](../backend/server.js#L1103) |
| GET | `/api/influencers/:id/approach-communication/:fileId` | requireAuth, requireInstagramCreatorViewAccess | [server.js:1114](../backend/server.js#L1114) |
| DELETE | `/api/influencers/:id` | requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin | [server.js:1125](../backend/server.js#L1125); compatibility operation archives the linked creator profile and never deletes rows |
| PATCH | `/api/influencers/:id/metrics` | requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin | [server.js:1132](../backend/server.js#L1132) |
| PATCH | `/api/influencers/:id/accepted-details` | requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin | [server.js:1139](../backend/server.js#L1139) |
| PATCH | `/api/influencers/:id/quotation-status` | requireAuth, requireInstagramCreatorDecisionAccess, requireCreatorWriteOrigin | [server.js:1146](../backend/server.js#L1146); returns HTTP 410, retired in favor of normalized Creator/Work APIs|
| PATCH | `/api/influencers/:id/followups/:followupId/founder-price` | requireAuth, requireAdminFounderDashboardAccess, requireCreatorWriteOrigin | [server.js:1153](../backend/server.js#L1153); returns HTTP 410, retired in favor of normalized Creator/Work APIs|
| GET | `/api/influencers/:id/followups` | requireAuth, requireInstagramCreatorViewAccess | [server.js:1160](../backend/server.js#L1160); read-only snapshot history endpoint|
| POST | `/api/influencers/:id/followups` | requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin | [server.js:1167](../backend/server.js#L1167); returns HTTP 410, retired in favor of normalized Creator/Work APIs|
| DELETE | `/api/influencers/:id/followups/:followupId` | requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin | [server.js:1174](../backend/server.js#L1174); returns HTTP 410, retired in favor of normalized Creator/Work APIs|

## Imports and synchronization

| Method | Path | Declaration guard(s) | Source |
| --- | --- | --- | --- |
| GET | `/api/sync-status` | requireAuth, requireUploadAccess | [server.js:2109](../backend/server.js#L2109) |
| GET | `/api/shadowfax/unmapped-statuses` | requireAuth, requireUploadAccess | [server.js:2122](../backend/server.js#L2122) |
| POST | `/api/upload` | requireAuth, requireUploadAccess | [server.js:2141](../backend/server.js#L2141) |
| POST | `/api/sync-shopify` | requireAuth, requireUploadAccess | [server.js:2221](../backend/server.js#L2221) |
| POST | `/api/internal/sync-shopify-customers` | requireCronAuth | [server.js:2329](../backend/server.js#L2329) |
| POST | `/api/internal/sync-uniware` | requireCronAuth | [server.js:2408](../backend/server.js#L2408) |
| POST | `/api/sync-uniware` | requireAuth, requireUploadAccess | [server.js:2409](../backend/server.js#L2409) |

## ABC and Repeat Customers

| Method | Path | Declaration guard(s) | Source |
| --- | --- | --- | --- |
| GET | `/api/abc/orders` | requireAuth, requireAbcWorkspaceAccess | [server.js:3812](../backend/server.js#L3812) |
| POST | `/api/abc/assign-ticket` | requireAuth, requireAbcWorkspaceAccess | [server.js:3904](../backend/server.js#L3904) |
| POST | `/api/abc/unassign-ticket` | requireAuth, requireAbcWorkspaceAccess | [server.js:3922](../backend/server.js#L3922) |
| POST | `/api/abc/save` | requireAuth | [server.js:3940](../backend/server.js#L3940) |
| POST | `/api/abc/delete` | requireAuth, requireRemarkDeleteAccess | [server.js:4014](../backend/server.js#L4014) |
| GET | `/api/repeat-customers/orders` | requireAuth, requireAbcWorkspaceAccess | [server.js:4078](../backend/server.js#L4078) |
| POST | `/api/repeat-customers/assign-ticket` | requireAuth | [server.js:4102](../backend/server.js#L4102) |
| POST | `/api/repeat-customers/unassign-ticket` | requireAuth | [server.js:4119](../backend/server.js#L4119) |
| POST | `/api/repeat-customers/save` | requireAuth | [server.js:4136](../backend/server.js#L4136) |
| POST | `/api/repeat-customers/delete` | requireAuth, requireRemarkDeleteAccess | [server.js:4198](../backend/server.js#L4198) |
| GET | `/api/abc-workspace/logs/:leadId` | requireAuth, requireAbcWorkspaceAccess | [server.js:5488](../backend/server.js#L5488) |

## COD

| Method | Path | Declaration guard(s) | Source |
| --- | --- | --- | --- |
| GET | `/api/cod-confirmation/orders` | requireAuth, requireCodWorkspaceAccess | [server.js:4219](../backend/server.js#L4219) |
| GET | `/api/cod-confirmation/export` | requireAuth, requireCodWorkspaceAccess | [server.js:4260](../backend/server.js#L4260) |
| POST | `/api/cod-confirmation/assign-ticket` | requireAuth | [server.js:4302](../backend/server.js#L4302) |
| POST | `/api/cod-confirmation/unassign-ticket` | requireAuth | [server.js:4321](../backend/server.js#L4321) |
| POST | `/api/cod-confirmation/save` | requireAuth | [server.js:4339](../backend/server.js#L4339) |
| POST | `/api/cod-confirmation/retry-save` | requireAuth | [server.js:4419](../backend/server.js#L4419) |
| POST | `/api/cod-confirmation/delete` | requireAuth, requireRemarkDeleteAccess | [server.js:4461](../backend/server.js#L4461) |

## OPS

| Method | Path | Declaration guard(s) | Source |
| --- | --- | --- | --- |
| GET | `/api/ops-workspace/orders` | requireAuth, requireOpsWorkspaceAccess | [server.js:4557](../backend/server.js#L4557) |
| GET | `/api/ops-workspace/export` | requireAuth, requireOpsWorkspaceAccess | [server.js:4685](../backend/server.js#L4685) |
| GET | `/api/ops-workspace/import-template` | requireAuth, requireOpsWorkspaceAccess | [server.js:4748](../backend/server.js#L4748) |
| POST | `/api/ops-workspace/import` | requireAuth, requireOpsWorkspaceAccess | [server.js:4768](../backend/server.js#L4768) |
| POST | `/api/ops-workspace/bulk-action` | requireAuth, requireOpsWorkspaceAccess | [server.js:5016](../backend/server.js#L5016) |
| POST | `/api/ops-workspace/assign-ticket` | requireAuth, requireOpsWorkspaceAccess | [server.js:5131](../backend/server.js#L5131) |
| POST | `/api/ops-workspace/unassign-ticket` | requireAuth, requireOpsWorkspaceAccess | [server.js:5179](../backend/server.js#L5179) |
| POST | `/api/ops-workspace/remark` | requireAuth, requireOpsWorkspaceAccess | [server.js:5231](../backend/server.js#L5231) |

## Delivery and CS

| Method | Path | Declaration guard(s) | Source |
| --- | --- | --- | --- |
| GET | `/api/workspace/orders` | requireAuth, requireNdrOfdRtoAccess | [server.js:5282](../backend/server.js#L5282) |
| GET | `/api/workspace/export` | requireAuth, requireNdrOfdRtoAccess | [server.js:5339](../backend/server.js#L5339) |
| POST | `/api/workspace/assign-ticket` | requireAuth, requireNdrOfdRtoAccess | [server.js:5381](../backend/server.js#L5381) |
| POST | `/api/workspace/unassign-ticket` | requireAuth, requireNdrOfdRtoAccess | [server.js:5417](../backend/server.js#L5417) |
| GET | `/api/workspace/logs/:orderId` | requireAuth, requireNdrOfdRtoAccess | [server.js:5453](../backend/server.js#L5453) |
| POST | `/api/workspace/save` | requireAuth, requireNdrOfdRtoAccess | [server.js:5666](../backend/server.js#L5666) |
| GET | `/api/cs-workspace/orders` | requireAuth, requireCsWorkspaceAccess | [server.js:5836](../backend/server.js#L5836) |
| GET | `/api/cs-workspace/export` | requireAuth, requireCsWorkspaceAccess | [server.js:5863](../backend/server.js#L5863) |
| POST | `/api/cs-workspace/assign-ticket` | requireAuth, requireCsWorkspaceAccess | [server.js:5902](../backend/server.js#L5902) |
| POST | `/api/cs-workspace/unassign-ticket` | requireAuth, requireCsWorkspaceAccess | [server.js:5936](../backend/server.js#L5936) |
| POST | `/api/cs-workspace/save` | requireAuth, requireCsWorkspaceAccess | [server.js:5973](../backend/server.js#L5973) |
| DELETE | `/api/workspace/actions/:actionId` | requireAuth, requireRemarkDeleteAccess | [server.js:6057](../backend/server.js#L6057) |

## Reports, teams and incentives

| Method | Path | Declaration guard(s) | Source |
| --- | --- | --- | --- |
| GET | `/api/reports/agents` | requireAuth, requireAnyReportAccess | [server.js:6622](../backend/server.js#L6622) |
| GET | `/api/team-performance/dashboard` | requireAuth, requireTeamPerformanceAccess | [server.js:6646](../backend/server.js#L6646) |
| POST | `/api/team-performance/assignments` | requireAuth, requireTeamPerformanceOrFounderAccess | [server.js:6676](../backend/server.js#L6676) |
| PATCH | `/api/team-performance/assignments/:id` | requireAuth, requireTeamPerformanceOrFounderAccess | [server.js:6760](../backend/server.js#L6760) |
| DELETE | `/api/team-performance/assignments/:id` | requireAuth, requireTeamPerformanceOrFounderAccess | [server.js:6801](../backend/server.js#L6801) |
| GET | `/api/incentive-engine/settings` | requireAuth, requireFounderDashboardAccess | [server.js:6821](../backend/server.js#L6821) |
| POST | `/api/incentive-engine/settings` | requireAuth, requireFounderDashboardAccess | [server.js:6831](../backend/server.js#L6831) |
| GET | `/api/incentive-engine/agents` | requireAuth, requireFounderDashboardAccess | [server.js:6858](../backend/server.js#L6858) |
| GET | `/api/incentive-engine/report` | requireAuth, requireFounderDashboardAccess | [server.js:6872](../backend/server.js#L6872) |
| GET | `/api/reports/operations-summary` | requireAuth, requireAnyReportAccess | [server.js:6942](../backend/server.js#L6942) |
| GET | `/api/reports/agent-performance` | requireAuth, requireOpsReportAccess | [server.js:6975](../backend/server.js#L6975) |
| GET | `/api/reports/recent-transitions` | requireAuth, requireOfdNdrRtoReportAccess | [server.js:7025](../backend/server.js#L7025) |
| GET | `/api/reports/operations` | requireAuth, requireOpsReportAccess | [server.js:7068](../backend/server.js#L7068) |
| GET | `/api/reports/cod-team` | requireAuth, requireCodReportAccess | [server.js:7114](../backend/server.js#L7114) |
| GET | `/api/reports/abc-team` | requireAuth, requireAbcReportAccess | [server.js:7174](../backend/server.js#L7174) |
| GET | `/api/reports/ops-team` | requireAuth, requireOpsReportAccess | [server.js:7234](../backend/server.js#L7234) |
| GET | `/api/reports/ofd-ndr-rto` | requireAuth, requireOfdNdrRtoReportAccess | [server.js:7294](../backend/server.js#L7294) |
| GET | `/api/reports/ndr-work-export` | requireAuth, requireOfdNdrRtoReportAccess | [server.js:7799](../backend/server.js#L7799) |

## Founder business dashboard

| Method | Path | Declaration guard(s) | Source |
| --- | --- | --- | --- |
| GET | `/api/founder/orders` | requireAuth, requireFounderDashboardAccess | [server.js:7355](../backend/server.js#L7355) |
| GET | `/api/founder/products` | requireAuth, requireFounderDashboardAccess | [server.js:7417](../backend/server.js#L7417) |
| GET | `/api/founder/customers` | requireAuth, requireFounderDashboardAccess | [server.js:7480](../backend/server.js#L7480) |
| GET | `/api/founder/monthly-inputs` | requireAuth, requireFounderDashboardAccess | [server.js:7541](../backend/server.js#L7541) |
| GET | `/api/founder/pnl` | requireAuth, requireFounderDashboardAccess | [server.js:7562](../backend/server.js#L7562) |
| GET | `/api/founder/marketing` | requireAuth, requireFounderDashboardAccess | [server.js:7593](../backend/server.js#L7593) |
| POST | `/api/founder/monthly-inputs` | requireAuth, requireFounderDashboardAccess | [server.js:7665](../backend/server.js#L7665) |
| GET | `/api/founder/orders/targets/history` | requireAuth, requireFounderDashboardAccess | [server.js:7704](../backend/server.js#L7704) |
| POST | `/api/founder/orders/targets` | requireAuth, requireFounderDashboardAccess | [server.js:7726](../backend/server.js#L7726) |

## Pages and health

| Method | Path | Declaration guard(s) | Source |
| --- | --- | --- | --- |
| GET | `/` | Public login page | [server.js:1342](../backend/server.js#L1342) |
| GET | `/login.html` | Public login page | [server.js:1394](../backend/server.js#L1394) |
| GET | `/index.html` | requirePageAuth | [server.js:1396](../backend/server.js#L1396) |
| GET | `/work.html` | requirePageAuth, requirePagePermission("ndrOfdRtoAccess") | [server.js:1398](../backend/server.js#L1398) |
| GET | `/ops-workspace.html` | requirePageAuth, requirePagePermission("opsWorkspaceAccess") | [server.js:1400](../backend/server.js#L1400) |
| GET | `/cod-confirmation.html` | requirePageAuth, requirePagePermission("codWorkspaceAccess") | [server.js:1402](../backend/server.js#L1402) |
| GET | `/abc-workspace.html` | requirePageAuth, requirePagePermission("abcWorkspaceAccess") | [server.js:1404](../backend/server.js#L1404) |
| GET | `/cs-workspace.html` | requirePageAuth, requirePagePermission("csWorkspaceAccess") | [server.js:1406](../backend/server.js#L1406) |
| GET | `/report.html` | requirePageAuth | [server.js:1408](../backend/server.js#L1408) |
| GET | `/influencer-followup.html` | requirePageAuth, requirePagePermission("instagramCreatorPageAccess") | [server.js:1410](../backend/server.js#L1410) |
| GET | `/founder-dashboard.html` | requirePageAuth, requirePageFounderDashboardAccess | [server.js:1412](../backend/server.js#L1412) |
| GET | `/users.html` | requirePageAuth | [server.js:1414](../backend/server.js#L1414) |
| GET | `/health` | Public liveness with optional `X-App-Revision` response header for Render deploy checks | [server.js](../backend/server.js) |

## Guard interpretation

- `requireAuth`: valid cookie JWT and current active employee.
- `requirePageAuth`: page session validation and Creator-only redirect behavior.
- `requirePagePermission(...)`: ordinary page-specific capability.
- `requireFounderDashboardAccess` / `requirePageFounderDashboardAccess`: effective business Founder permission, including explicit NON_ADMIN grants.
- `requireAdminFounderDashboardAccess`: ADMIN role for Creator Founder decisions.
- Creator View/Edit/stage guards: visibility plus explicit appropriate capability.
- `requireCreatorWriteOrigin`: same-site/configured Origin/Referer validation.
- `requireCronAuth`: Bearer `CRON_SECRET`, independent of browser session.
- Other named guards correspond to employee capabilities; see [auth model](../README.md#authentication-and-permissions).

For exact business validation, request fields, transactional boundaries and response semantics, follow the source handler and service/RPC it invokes. This inventory does not assert deployment or live schema readiness.
