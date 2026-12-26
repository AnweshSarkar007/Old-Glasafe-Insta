# 19 ACCEPTANCE CRITERIA

> **Current scope addendum (2026-12-18):** This document contains the original release acceptance criteria. Continue local implementation and code-level verification. Do not run further synthetic/disposable database rehearsals or branches. Main GLASAFE SQL migrations are the only authorized database target when a migration is needed. Deployment, browser walkthroughs, production observation, and physical legacy-table removal are owner-deferred and require their separate gates. Keep legacy tables as read-only backups; preserve the 71 incomplete accepted deals as history-only with unknown terms unchanged.

Payment acceptance follows D5/D6 and the owner's 2026-12-17 clarification: every installment needs Founder authorization and only the Founder can mark it paid, but payment may reach zero before all content is delivered. A handler receives 403 even with valid authorization. Concurrent Founder confirmations produce one immutable receipt. The earlier A16 wording that blocked payment after partial delivery is superseded; it describes content status only.

A task is ready for review when its D decisions are recorded, each associated case in 18 and relevant example in 15 has observed evidence, UI and direct API behavior agree, and no unreviewed database dependency remains. Track blocked, passed, failed and skipped separately.

Before release reconcile 02 routes and dynamic callers against 09. Verify every active control has a documented role, guard, data owner, error and next state. Use already recorded SQL/application evidence and main-only read-only reconciliation; do not run isolated Postgres rehearsals under the current owner instruction. Reconcile migration counts and pending actions in 16.

At implementation time refresh README section 10 and its Mermaid graph, docs/API_ROUTES.md, PROJECT_BRAIN.md, CLAUDE.md, docs/WORKLOG.md and architecture source/rendered SVG and PNG where affected. Check docs/ENGINEERING_REVIEW.md and AGENTS.md for stale references. Keep superseded Hermes plan historical. Treat graphify-out as generated, check its commit before use. Record remaining unknowns and never label a prepared migration as deployed.
