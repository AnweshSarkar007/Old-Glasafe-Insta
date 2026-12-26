# 00 INDEX

**Confirmed payment rule (D5/D6)** - D6 permits repeated partial and final payments before or after content delivery, overriding D5's earlier no-pre-delivery wording. Founder approval and Founder-only Mark Paid still apply; block work completion while any balance remains.

**Confirmed identity rule (D16, latest clarification)** - Authenticated users may merge profiles only when their normalized Instagram usernames match. The selected profile survives with its primary details; every dependent reference, including work ownership, is reassigned atomically, and the duplicate profile is deleted only after validation. Preserve work IDs, assignments, statuses and history, and record conflicting source values in the merge audit. The earlier planning note to preserve each work's original creator profile ID is superseded.

**Current implementation scope (2026-12-18)** - Main GLASAFE OPS migrations 047-061 are applied. Migration 055 (`20261218090722`) moves offer-response and approval-decision writes to normalized records; 056 (`20261218091603`) makes legacy source tables read-only; and 057 (`20261218094854`) marks 71 incomplete accepted deals history-only. Migrations 058-059 add immutable aliases for exact-content duplicate historical document references. Migration 060 (`20261218122310`) adds the content-hash registry and owner-scoped invoice path uniqueness. Its main-only backfill verified 72 canonical blobs, 206 aliases and all 309 associations with zero issues. A separate read-only verifier confirmed 103 legacy references and ledger rows, 31 aliases, all 103 verified and zero issues. The 71 deals retain supported source values for history/reporting, remain nonpayable and cannot be reconciled; two exact-linked deals remain eligible. The user supplied Creator rows are already-stored historical records provided for validation, not import; all other Creator records are realtime operational data. This describes data context only and does not authorize reconstructing historical terms. Legacy-targeting `/api/influencers/**` mutations and accepted-deal reconciliation return HTTP 410; the metrics compatibility alias writes only to normalized profiles, and new operational writes use normalized Creator APIs. The app is not deployed. The latest catalog audit reports 33 legacy dependencies, so keep source tables and do not declare cutover complete. No further synthetic rehearsal, deployment or browser verification is in scope.

**Historical migration direction (2026-12-17)** - Earlier rollout notes describe additive migration planning. The current main-database status and read-only legacy dependencies are recorded in [implementation progress](22-IMPLEMENTATION-PROGRESS.md) and [migration and rollback](16-MIGRATION-AND-ROLLBACK.md); consult the [transfer map](24-DATA-TRANSFER-MAP.md) for current dependency findings. No accepted-deal term reconstruction or reconciliation is requested.

16 December 2026 Â· Planning handoff Â· Source baseline 6dda7a7

For active work, start with [decisions](20-DECISION-LOG.md) and [coverage](21-COVERAGE-MATRIX.md), then use the current task register in [implementation progress](22-IMPLEMENTATION-PROGRESS.md), the [data transfer map](24-DATA-TRANSFER-MAP.md), and [migration and rollback gates](16-MIGRATION-AND-ROLLBACK.md). [The implementation plan](17-IMPLEMENTATION-PLAN.md) is a historical planning handoff; consult it for context, not as the current task/status source. This package does not itself change deployed behavior.

The central design separates a reusable creator, an independent work brief, the creator engagement on that brief, handler intervals, decisions on individual terms, content delivery and actual payment. A replacement creator never inherits another creator's deal. Multiple pending actions on the same work remain independently visible.

## Reading order

- [01 BUSINESS REQUIREMENTS](01-BUSINESS-REQUIREMENTS.md)
- [02 CURRENT BEHAVIOUR](02-CURRENT-BEHAVIOUR.md)
- [03 GAP ANALYSIS](03-GAP-ANALYSIS.md)
- [04 WORKFLOW MAPS](04-WORKFLOW-MAPS.md)
- [05 STATUS TRANSITIONS](05-STATUS-TRANSITIONS.md)
- [06 PERMISSIONS](06-PERMISSIONS.md)
- [07 DATA DICTIONARY](07-DATA-DICTIONARY.md)
- [08 DATABASE ARCHITECTURE](08-DATABASE-ARCHITECTURE.md)
- [09 API CONTRACTS](09-API-CONTRACTS.md)
- [10 FRONTEND SPECIFICATION](10-FRONTEND-SPECIFICATION.md)
- [11 CALCULATIONS](11-CALCULATIONS.md)
- [12 ATTACHMENTS](12-ATTACHMENTS.md)
- [13 NOTIFICATIONS](13-NOTIFICATIONS.md)
- [14 REPORTING](14-REPORTING.md)
- [15 EDGE CASES](15-EDGE-CASES.md)
- [16 MIGRATION AND ROLLBACK](16-MIGRATION-AND-ROLLBACK.md)
- [17 IMPLEMENTATION PLAN](17-IMPLEMENTATION-PLAN.md)
- [18 TEST SCENARIOS](18-TEST-SCENARIOS.md)
- [19 ACCEPTANCE CRITERIA](19-ACCEPTANCE-CRITERIA.md)
- [20 DECISION LOG](20-DECISION-LOG.md)
- [21 COVERAGE MATRIX](21-COVERAGE-MATRIX.md)
- [22 IMPLEMENTATION PROGRESS](22-IMPLEMENTATION-PROGRESS.md)
- [23 LIVE DISCOVERY](23-LIVE-DISCOVERY-2026-12-16.md)
- [24 DATA TRANSFER MAP](24-DATA-TRANSFER-MAP.md)
- [26 CREATOR LOADING PERFORMANCE PLAN](26-READ-PERFORMANCE-PLAN.md)
- [27 CREATOR WORKFLOW RESOLUTION PLAN](27-WORKFLOW-RESOLUTION-PLAN.md)
- [28 CREATOR UPDATE INDICATORS PLAN](28-UPDATE-INDICATORS-PLAN.md)

## Limits

The main database has Creator migrations through 061. Current counts remain 147 profiles/accounts, 203 works, 73 accepted deals, two eligible linked deals and 71 history-only records. Migration 057 preserves their existing values, blocks reconciliation/payables and leaves unknowns explicit. The user clarified that supplied/pasted records are the already-stored historical dataset for validation, not import; all other Creator records are realtime operational records. The three D15 approval transactions were rolled back, leaving the real requests pending and unchanged. Database guards prevent writes to `influencers` and `influencer_followups`; legacy-targeting mutation routes return HTTP 410, except the metrics alias which writes normalized profile data, and new writes use normalized APIs. Migration 060 postflight verified 72 canonical blobs, 206 aliases and 309 associations with zero issues; migration 061 freezes Creator payable invoice sets at submission; the separate read-only verifier confirms 103 legacy references/ledger rows, 31 aliases, 103 verified and zero issues. The latest catalog audit reports 33 legacy dependencies. Keep both legacy tables. Legacy reads, recovery and operational cutover verification remain; deployment and browser acceptance are separate gates. The 71 records passed preservation parity and must never undergo term reconstruction or reconciliation.


