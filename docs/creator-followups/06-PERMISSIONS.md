# 06 PERMISSIONS

Proposed matrix under D1 and D8. Validate signed-in active staff, derive actor from session, reload capabilities and enforce trusted origin for every mutation. Keep page gate, guard API and disable unavailable UI actions consistently.

| Action | View | Edit | Admin acting as Founder |
|---|---|---|---|
| All profiles, history, prices, documents, exports | Yes | Yes | Yes |
| Create/edit brief, profile, assignment, manual item | No | Yes | Yes |
| Commercial stages, upload, withdraw own pending quote | No | Current handler | Yes subject to locks |
| Request renewal | No | Yes including past handler | Yes |
| Founder queue and decisions | No | No | Yes, including an Admin's own request as confirmed in D1 |
| Record a payment | No | No | Founder only after approval; D6 allows partial and final amounts before or after delivery |
| Rewrite closed history or replace locked evidence | No | No | No |

Team price acceptance is distinct from approving one's own escalated request. Never grant Edit automatically to a stage-only legacy user without a reviewed mapping. Show the before/after access list for manual reconciliation. Disable inactive actors, retain their attribution. Use a warning with text for active obligations owned by inactive staff.
