# 18 TEST SCENARIOS

Planned acceptance checks. Current owner instructions prohibit synthetic database rehearsals and browser checks by the implementation agent. Use local unit, API-mock and DOM tests for code behavior; the owner will perform authenticated browser acceptance. Main-database migration or verification actions must follow the current explicit authorization and rollback notes.

- A01 — Open one common Work List, see unfinished content and unpaid items independently.
- A02 — One person has concurrent Social and Performance works under different handlers with original finder intact.
- A03 — View sees another handler's prices. Direct write denied under D1. Inactive handler warning persists on open work.
- A04 — Rename without changing previous work snapshot. Concurrent duplicate inserts produce one creator. Blank optional name sorts by handle.
- A05 — Older active work wins. Only delivered unpaid work shows Previously Worked plus Payment pending.
- A06 — Click anywhere or press Enter to open profile, then one work. Filter across page boundaries. One Excel row per creator.
- A07 — Reschedule A, complete B, reopen B. A retains original date. Price text changes no offer. No standalone tab.
- A08 — Save empty-assignment brief, assign later, cancel and retrieve history without renumbering other works.
- A09 — Switch handler without changing creator, past offer actors or follow-up ownership.
- A10 - Open #2 without #1 details. Update status and counts after save without reload. Status age resets only on status change, remains stable after unrelated edits, and is unavailable when historical timing is unknown. Accepted-cost min/max uses the combined accepted creator offer, excluding products and delivery; unknown legacy totals do not match an active range.
- A11 — Draft editable, submitted quote immutable even by direct API. Two deliverable types and package do not double count.
- A12 — Round 51 succeeds. A higher counter within opening allowed. Internal approval alone cannot unlock Execution.
- A13 — Two works plus two rights requests remain individually visible. Decision removes exactly one. Losing actor sees winner, outcome and time.
- A14 — After counter, old acceptance remains visible but cannot unlock Execution. Confirm the exact new price.
- A15 — Custom item plus edited catalog product recalculate. Later catalog changes have no effect. Replacement contract refused.
- A16 — Two of three delivered leaves content pending. Third delivery completes content without a publication requirement; D6/A17 permit payment balance to reach zero before that delivery.
- A17 — Invoice alone stays pending until Founder authorization. Allow repeated partial and final payments before or after content delivery. Positive balance remains Partially Paid; zero is Fully Paid. Reject handler Mark Paid even with approval. A retry cannot create a second settlement.
- A18 — Two renewals on completed work have independent decisions. Reject one permanently; approve the other with its own invoice set attached before approval. The rejected request cannot be reopened. Cancelled and rejected work are blocked.
- A19 - Retrieve creator history and download original evidence. Work archival is covered separately by T19; creator profiles are not archived.
- A20 — Date boundary in IST, zero quote, missing dates and two voices in a negotiation handled as in 14.
- A21 — No Creator notification timer, badge fetch or event. Queue still opens correct pending requests.
- A22 — Retry failed upload without duplicate binding. Existing file inaccessible remains unknown. Viewer and replacement rules follow D1/D8.
- A23 — Draft survives navigation, final action never autosaves, returning to list preserves context until user leaves.
  - Give a first-time user sample work without instructions. Ask them to find an overdue work, identify the handler, explain what remains before payment and return to the same row. Record where they hesitate or need help.
  - In a simulated Founder session, ask what “Approve payment” does and whether money has already been marked paid. If the user confuses these steps, revise the screen and repeat the check. Never use a real payment for this walkthrough.
  - Review visual alignment, text contrast, keyboard navigation, long names, large amounts and 200% zoom. No clipped amounts, hidden actions or color-only warnings.
- A24 — Source IDs reconcile, no invented approval or reopened payment. Three discrepancies each have an evidence outcome.
- A25 — Run all 21 examples, recording unresolved decisions separately from passing results.

Also run the local API/DOM cases for 15 and 11. Historical two-session database races, rollback injections and migration rehearsals are retained as past evidence only; do not repeat synthetic database rehearsals. Where live authorization behavior still needs verification, record it for owner acceptance instead of modifying business rows during this local implementation.

From backend, use node --test test/influencerCore.test.js test/influencerApi.test.js for rules and HTTP, node --test test/influencerAdRights.test.js test/influencerAdRightsApi.test.js for rights, and node --test test/influencerFrontend.test.js for UI after updating retired expectations. Inspect test fixtures before execution. Use test/influencerTables.test.js and test/influencerWorkflow.test.js only with isolated database configuration. A skipped integration case is unverified. No live harness.
