# 09 API CONTRACTS

Proposed API under /api. Preserve compatible GET shapes or migrate callers together. V = View, E = Edit, H = handler, F = Founder per 06. Each mutation requires session, trusted origin, revision and client operation ID. Never trust submitted actor, totals, approval state or storage paths. Use 07 field sets. Return {success:true,data,revision} with affected IDs, projections and next actions. Lists use offset, limit, stable id tie-breaker, total and hasMore. Filter before paging. Return 201 for creation and 200 for reads or transitions.

| Method and path | UI and guard | Input → transactional result |
|---|---|---|
| GET creator-profiles, creator-profiles/:id | Directory V | search/category/rate/archive or ID → profiles, account summaries, counts and linked history |
| POST creator-profiles, PATCH creator-profiles/:id | Profile E | profile + accounts → validate duplicates, save identity |
| POST creator-profiles/:id/merge or /archive | Profile E | survivor ID or archive → preserve references, refuse unresolved collisions |
| GET creator-team-members | Pickers V | active eligible accounts → choices |
| GET creator-works, creator-works/:id, creator-works/:id/history | Work List V | filters or ID -> selected work, events and linked IDs; list rows include status_changed_at (null when historical age is unknown) and accepted_offer_total (null when no accepted offer exists) |
| POST creator-works, PATCH creator-works/:id | Brief E | work fields → create or update unlocked fields |
| POST creator-works/:id/transitions | Work E | assign/unassign/hold/resume/cancel, creator and account where needed → assignment and status |
| PATCH creator-works/:id/assignment | Handler E | handler ID → interval and attribution |
| POST creator-works/:id/hold | Assigned handler E | `hold` or `release` → separate hold fields and actor/time work event; current assignment is checked atomically in the database |
| GET/POST creator-works/:id/followups, PATCH/DELETE creator-works/:id/followups/:item | Remarks V/E | work-scoped remark or scheduled item; original due date retained across reschedule; complete/reopen and soft-remove actions are actor-attributed |
| GET creator-works/:id/approach | Work V | work ID → saved draft/submission and evidence metadata |
| PUT creator-works/:id/approach-draft | Approach H | expected revision, partial fields, optional files → revisioned editable draft |
| POST creator-works/:id/approach | Approach H | expected revision, opening quote, date, channels and optional evidence → immutable Approach plus opening CREATOR offer and legacy read projection in one database transaction |
| GET creator-works/:id/approach-communication/:fileId | Files V | work and file ID → short-lived authorized preview |
| GET creator-works/:id/execution | Work V | work ID → execution draft or immutable dispatch snapshot and contract metadata |
| PUT creator-works/:id/execution-draft | Execution E | expected revision, product/dispatch fields plus `source` as `catalog` or `custom` → editable draft with price snapshots and provenance; absent legacy provenance remains unresolved |
| POST creator-works/:id/execution-contracts | Execution E | multiple contract files (20 MB each) → final contract set attached to the work |
| GET creator-works/:id/execution-contracts/:fileId | Files V | work and file ID → short-lived authorized preview |
| POST creator-works/:id/execution/confirm | Execution E | expected revision → immutable contract/dispatch snapshot and Execution status; 409 `EXECUTION_PRODUCT_SOURCE_REQUIRED` for unresolved legacy rows or `EXECUTION_CATALOG_PRICE_CHANGED` when a catalog item changed/disappeared |
| GET creator-works/:id/content | Work V | work ID → per-video delivery status, event history and publication links |
| POST creator-works/:id/content-units/:unitId/events | Content E | delivered/feedback/revision event and handler-supplied date → append-only unit history |
| POST creator-works/:id/content-units/:unitId/publications | Content E | publication URL and date → append-only publication record |
| PUT creator-works/:id/drafts/:stage | Stage E/H | partial fields → actor draft only |
| POST creator-deals/:id/approach | Approach H | opening pricing, date, one-or-more channels and optional evidence → immutable submitted quote |
| POST creator-deals/:id/offers | Negotiation H/F | party, amount, comment, previous ID → append next round |
| POST creator-deals/:id/responses | Negotiation H | offer ID, team accept/creator confirm/refuse/reject, reason → append agreement or rejection |
| POST creator-requests | Stage H/E | kind, target ID and revision → validated pending snapshot |
| GET creator-requests | Founder F | kind, pending, paging → requests, totals, deep links |
| POST creator-requests/:id/withdraw | Negotiation H | quote request → withdrawn only while pending |
| POST creator-requests/:id/decision | Founder F | approve/reject/counter, reason, new amount → decision plus event and updated target |
| PUT creator-deals/:id/execution | Execution H | contract set, products, date and optional fields → snapshot and costs |
| PATCH creator-deals/:id/content/:unit | Content H | delivery, feedback or links → unit and overall progress |
| PUT creator-deals/:id/payment | Payment H | terms, balance, invoice set and date → pending request per D5 |
| POST creator-deals/:id/payments | Payment F only | payable ID and authorized amount returns an irreversible receipt after Founder approval. Creator content delivery is independent; handler gets 403 and missing authorization gets 409 |
| POST creator-deals/:id/rights | Rights E | rate, months, link, type → independent rights record |
| POST creator-rights/:id/events | Rights E/H/F | offer, approved invoice binding or confirmed amount → immutable event |
| POST creator-documents, GET creator-documents/:id | Files E/V | multipart parent, type and files or ID → staged IDs or short-lived authorized preview |
| GET creator-reports/:kind | Embedded reports V | date range and filters → employee or spend rows |
| GET creator-exports/:kind | Directory/detail V | filters or creator ID → XLSX or PDF |

Use 400 field errors, 401 login, 403 permission/origin, 404 missing or unrelated target, 409 stale/locked/duplicate, 413 oversized, 415 unsupported and 503 unavailable storage. A losing decision returns 409 with actor display name, outcome and timestamp. An exact transport retry can retrieve the original receipt without executing again. Reusing an operation ID with changed input fails. Reload the affected target on conflict while preserving unsent text. Stage uploads before DB binding. Validate uploaded IDs against actor and parent. Clean up only confirmed unreferenced uploads. No generic endpoint accepts arbitrary status writes.
