**Current-status note (2026-12-18):** This discovery predates migrations 055-057. The 71 accepted deals described here as unresolved were later made history-only by migration 057; do not treat them as reconstruction or reconciliation work. Current status is in [22-IMPLEMENTATION-PROGRESS.md](22-IMPLEMENTATION-PROGRESS.md).

## 2026-12-17 additive source-capture refresh

At the 2026-12-17 08:34 UTC checkpoint, migration 20261217083429 creator_legacy_lineage had just been applied. Its postflight query reported 203 current influencers rows with 203 complete source snapshots and 203 mappings to existing creator_works UUIDs; all hashes matched and no work target was missing. The one influencer_followups row also had a matching complete source snapshot. Both append-only source-capture triggers and the work-lineage trigger were enabled. This was preservation evidence, not proof that Creator v2 typed records were fully populated. The statement below that migrations 001-014 were still unapplied is historical and was superseded later on 2026-12-17; see the final migration postflight and incremental cutover audit below. No legacy table was deleted.

# Read-only live Creator schema discovery Ã¢â‚¬â€ 2026-12-16

This is a point-in-time, read-only inspection of the connected GLASAFE OPS Supabase project (`srilfkxmkbpjkyryunvm`, PostgreSQL 17.6.1.127). No rows, schema, storage objects, or approvals were changed. Counts are from separate `SELECT count(*)` queries and may change after this inspection.

## Current Creator tables and counts

| Table | Rows | Relevant shape |
|---|---:|---|
| `creator_profiles` | 147 | `name` and primary `instagram_username` are NOT NULL. Team and relationship status live on profile. `legacy_profile_data` remains JSONB. |
| `creator_works` | 203 | `creator_profile_id` is NOT NULL; `legacy_influencer_id` is UNIQUE. Work title, stage, Founder decision, assignee and `work_data` JSONB are stored here. |
| `influencers` | 203 | Legacy workflow record; includes approach, negotiation, execution, payment, and AD Rights fields. Execution products and AD Rights approval/invoice details remain JSONB/single-path fields. |
| `influencer_followups` | 1 | Existing follow-up record; its content was not inspected. |
| `creator_work_assignment_history` | Ã¢â‚¬â€ | Work-scoped assignee periods, actor and timestamps. |
| `creator_negotiation_round_history` | 44 | Negotiation/decision history rows. |

All 203 works currently link to legacy influencer rows; zero are unlinked. Five work rows have a pending Founder decision. Current work statuses: 140 `not_started`, 5 `approach_complete` with pending Founder decisions, 33 `negotiation_complete`, 10 `execution_complete`, 14 `payment_complete`, and 1 approved `approach_complete`.

## Constraints and implementation impact

- A global unique index enforces normalized primary Instagram handles on `creator_profiles`, but there is no installed `creator_accounts` relation. The prepared local migration `backend/sql/creator_v2/001_creator_identity_accounts.sql` has not been applied.
- The installed profile requires a display name, so code that writes a split profile without one requires the prepared migration before deployment.
- Work creation is creator-bound today: `creator_profile_id` is required and one legacy influencer row can link to only one work. This cannot represent an unassigned brief or replace a creator on an existing work.
- Social/Performance classification currently lives on creator profiles and legacy influencer rows; it is not an independent per-work field.
- The only Creator-related tables found were profiles, works, assignment history, negotiation history, follow-ups, and legacy influencers. No distinct offer, delivery-unit, payment-event, or AD Rights purchase table is installed.
- The installed database exposes the legacy `delete_influencer_with_followups` function. Preserve it as a migration risk; do not call it as part of redesign work.

## Document storage

| Bucket | Public | File limit | Object count |
|---|---:|---:|---:|
| `GlasafeOPS` | Yes | No bucket-level limit | 181 |
| `creator-ad-rights-invoices` | No | 20 MiB | 5 |
| `gla-task-attachments` | No | 20 MiB | 0 |

Only bucket metadata and object counts were read; object names/content and storage policies were not inspected. Creator contracts and ordinary invoices may currently use the public `GlasafeOPS` bucket, which needs a path and access audit before the redesigned private document model is cut over.

## Triggers and boundaries observed

Read-only metadata showed the legacy influencer-to-work compatibility trigger and negotiation-history triggers, along with `create_creator_work`, `reassign_creator_work`, and the destructive delete routine. Trigger definitions, grants, RLS policies, storage object references, pending-request reconciliation and exact migration history still need a focused pre-cutover audit. The local account migration and any future Creator workflow migrations remain prepared artifacts only; no SQL was applied.

## Next migration dependencies

1. Resolve duplicate-profile merge semantics while preserving D9's immutable creator-to-work ownership.
2. Reconcile current rows and document references against the new brief, assignment, approval, delivery, payable, rights, archive and event model.
3. Design additive tables and transactional RPCs; apply in place only after the source/target mapping, restartability, idempotency and recovery path have been reviewed. Keep old tables intact and use source/target reconciliation before any switch.
4. Apply additive SQL and data copy under the owner's redesign authorization. Push/deployment remains a separate human decision; source-table retirement remains conditional on the final data and caller checks.

## D15 request reconciliation (read-only, 2026-12-16)

The three requests reported by the owner were matched to live rows. These reads did not submit any decision or change live data.

Before migration 004, the legacy Founder price queue filtered to each creator's latest work: it showed two price rows plus Swastik's rights row and suppressed three other pending price rows (Darsh work #3, Pratyoosha work #1, and Simar work #1). Migration 004 is now applied, and the imported request-scoped queue includes all seven pending price requests plus the pending rights request. No approval remains committed. Later rollback-only main-database transactions exercised the three actual D15 requests and verified in-transaction queue and target changes; persistent post-commit queue refresh remains unverified.

- **Pujah / Gut Health** (`c04aea50-8204-43bb-866e-d55ff3b2998e`): current work state is `founder_decision='pending'`, `founder_decision_type='team_counter'`, `team_response_status='countered'`, `founder_offer_price=10000`, and `team_counter_price=10000`. Legacy creator state is negotiating at 10000 with no accepted price. Recorded history includes a Founder approval at 10000 on 2026-12-09, but the current row has since returned to pending after a team counter (team response timestamp 2026-12-10). The history table does not show that later team response event.
- **Rekha Beniwal / Influencer video for home finds** (`e249c297-b89f-4ad1-b516-c178d67d1d3b`): current work state is pending, type `team_counter`, `team_response_status='countered'`, `founder_offer_price=35000`, and `team_counter_price=45000`. Legacy creator state is negotiating at 35000 with no accepted price. History includes an earlier Founder approval at 35000 on 2026-12-09; the current 45000 team counter is timestamped 2026-12-14 and is not represented in the negotiation history rows returned.
- **Swastik AD Rights**: entry `b8dbfbd4-da77-4371-b76a-57d921746af0` on work #2 (`2e56ab1d-aa6a-4d06-89c3-ccedbcf2f8b3`) is `pending`, requested 2026-12-08 10:27:04 UTC, with no decision actor or timestamp. It is 7000 for one month. The linked work is already `payment_complete`; the rights approval is a separate legacy JSON entry. The supplied Drive execution link is present on the legacy creator row. Matching invoice metadata has no invoice path or filename.

**Live transition conclusion:** these remain three pending rows; their presence in the queue does not prove an approval transition. Migration 004 and `creator_approval_requests` are now installed. No live approval was performed, so linked work projection updates and queue removal after approval remain unverified.

**Source audit:** the applied request flow in migration 004 locks the pending request, writes its decision, and updates the linked work and legacy projection in the same database function transaction. For imported team-counter price snapshots, approval sets the work to Founder-approved/team-accepted and updates the linked creator negotiation to accepted. The request list filters `status='pending'`, so a committed decision removes that request from the redesigned queue. Imported AD Rights approval updates the matching JSON entry and request in the same transaction; it intentionally does not rewrite the already-completed work status. This remains source-level behavior until the function is rehearsed and a real approved transition is verified.

**Legacy compatibility path risk:** the existing `decideCreatorWork` fallback updates the work and creator in separate API database calls, so a partial failure can leave them inconsistent. The legacy-only queue hides three pending works when a creator has a newer work; the request-scoped queue exposes them. The legacy `decideAdRightsApproval` uses a compare-and-set update on the rights JSON and its pending-only list omits a decided row, but it does not create an independent decision-history record. Do not approve these production rows as a test. Migration reconciliation must preserve pending requests across all works; do not infer approval from older history.

## Read-only status refresh - 2026-12-17

The connected GLASAFE OPS project remains `ACTIVE_HEALTHY` on PostgreSQL 17.6.1. The current schema still has 147 creator profiles, 203 works, 203 linked legacy influencer rows, and zero unlinked/orphaned works. The seven pending price rows now include recent requests created after the 2026-12-16 snapshot. The earlier Pujah and Rekha requests remain pending. A direct read of `payment_ad_rights_approval` confirms Swastik's request (`b8dbfbd4-da77-4371-b76a-57d921746af0`) remains pending at INR 7,000; four other inspected legacy rights entries are already approved. No decision or write was submitted during this refresh. The current connected migration list still contains no `creator_v2` migrations.

Before cutover, re-run the queue reconciliation because live records changed after the earlier snapshot. Keep every pending price and rights entry as an independent request; do not infer approval from legacy timestamps or older history rows.

## Read-only Creator document reconciliation (2026-12-17)

This was an aggregate-only inspection of `storage.objects` and legacy Creator references. No object names or file contents were read and no objects/rows changed. The public `GlasafeOPS` bucket currently contains 182 objects in Creator prefixes: 101 Approach communication, 44 Execution contracts, 35 Payment invoices, and 2 Payment contracts. The separate private `creator-ad-rights-invoices` bucket contains 5 objects.

Exact-path joins against legacy `influencers` fields found 64 Approach communication references, 24 execution contract references, 14 payment invoice references, and 1 AD Rights invoice reference, each in the expected bucket. This leaves 37 Approach objects, 20 execution objects, 21 ordinary invoice objects, 2 payment-contract objects, and 4 rights-invoice objects with no exact reference in those checked legacy fields. A broader text scan of Creator profile/work rows found the same prefix reference counts for the three GlasafeOPS Creator prefixes. These unmatched objects are unknown; do not delete or relink them without identifying source records. `payment_contract_path` has no current nonempty legacy reference. Bucket policies were not inspected, and the public bucket may hold non-Creator files; a private-bucket cutover needs an explicit object-move plan and must preserve unknown files.
The 2026-12-17 policy metadata query returned no `storage.objects` RLS policies. `GlasafeOPS` is marked public, so object access may bypass the policy table; endpoint signed reads do not make already-public bucket URLs private. Reachability and the effect of a private-bucket cutover were not exercised. A dedicated private Creator bucket and a copy/verification plan are required before claiming attachment privacy; do not change the shared bucket flag because it contains non-Creator files.

## Creator private document bucket applied - 2026-12-17

After confirming the bucket ID did not exist, applied `creator_v2/015_creator_private_documents_bucket.sql` to GLASAFE through the Supabase migration tool. The migration history now includes `creator_private_documents_bucket`. Read-only verification returned creator-private-documents with public=false, file_size_limit=20971520, and explicit JPEG/PNG/GIF/WebP/PDF/DOCX MIME types. This bucket is empty; no object copy or legacy-path rewrite occurred. New work-scoped Approach, Execution and payable uploads are wired locally to the private bucket, with source-bucket metadata retained for signed reads. The shared public GlasafeOPS bucket remains unchanged and historical Creator objects there remain public until exact references are copied and cut over.

## Creator migration baseline refresh - 2026-12-17

An aggregate-only query confirmed: 147 `creator_profiles`; 203 `creator_works`, all 203 still linked by `legacy_influencer_id` to 203 `influencers`; one `influencer_followups` row, profile-linked. Legacy work rows include 64 completed Approach records, 24 rows with Execution time or contract path, 14 ordinary invoice paths, 5 `payment_done_at` timestamps, 3 rows with nonempty AD Rights approval JSON and 3 with nonempty AD Rights invoice JSON. These counts show source presence only; they do not prove that each fact has a complete structured target record.

Migration 016 (`creator_trigger_function_acl`) is now in live migration history. Read-only postflight confirmed `record_creator_negotiation_decision_history()` and `record_creator_negotiation_round_history()` still have one attached trigger each, while `anon` and `authenticated` cannot execute either function directly. No Creator business rows changed.

The owner prefers the additive live migration path without a development branch. The prepared v2 SQL still contains `influencers` dependencies in historical backfills, compatibility triggers, views and decision functions, and the service still reads/writes this table. Treat the current v2 set as transitional; do not drop old tables until every required fact is represented in typed targets, all application/database dependencies are removed, and source/target reconciliation plus live acceptance pass. The detailed field map is in `24-DATA-TRANSFER-MAP.md`.

## Creator v2 live migration postflight - 2026-12-17

Applied Creator v2 migrations 001-014 in dependency order after the already-applied 000/000a, and confirmed 015/016. Corrective migrations 012a and 014a fix the follow-up reconciliation scope and capture current source row shapes after schema-default columns were added. Live postflight reports: 203/203 influencer rows and 1/1 follow-up row with zero latest-snapshot mismatches; 203 works assigned to profiles/accounts/teams with work numbers; 211 imported offers; 5/5 rights entries with matching purchase/request payload and status, four historical decisions and one pending request; seven pending price requests matching seven pending source works; 156 payment/execution-cost history rows with no missing target or payload/lineage mismatch; one exact profile-only follow-up history row.

No old table was dropped. The active app and SQL still include legacy compatibility references. Historical storage objects have not been copied and verified. Approval/payment workflow transitions, UI acceptance, report parity, restorable recovery, and observation-window checks remain outstanding. Keep legacy sources until all gates in `16-MIGRATION-AND-ROLLBACK.md` pass.
D15 post-transfer check: the Pujah / Gut Health ₹25,000 vs ₹10,000 request, Rekha Beniwal / Influencer video for home finds ₹60,000 vs ₹35,000 request, and Swastik ₹7,000 one-month AD Rights request are all present in the new queue with pending status. The other five pending price requests are also represented, matching all seven pending source works. No decision was made; queue removal and linked-work transitions after a real approval remain unverified.

After migrations 029 (`20261217135327`) and 030 (`20261217140003`) were applied, read-only checks reconfirmed Pujah request `99179899-bbeb-49a7-9de1-0c8c30149ce1` and Rekha request `88e309b8-b580-42fa-9437-28c7f3e8960c` remain pending at revision 1 with zero decision events; each has three legacy negotiation-history rows. Their works remain countered at ₹10,000 and ₹45,000 respectively, each has only its original opening offer, no accepted offer, and no accepted deal. Current legacy snapshots show `ad_rights_total=0`, empty AD Rights approval arrays, no normalized rights purchase, and no active payable for both; migration 030 rechecks these facts at decision time and creates a distinct bridge offer only if they still hold. Swastik request `baec6c28-0733-4497-b165-25d9876ab88e` remains pending at revision 1 with zero decision events, two legacy negotiation-history rows, an associated legacy rights purchase, and no invoice file reference. No live approval was submitted. The bridge migration's installed grants and trigger order were verified read-only; transaction behavior on these actual records remains untested.

## Stage-level transfer checks - 2026-12-17

Read-only field comparisons report zero Approach payload/amount/status mismatches across 203 target rows; 24 confirmed Execution snapshots match the corresponding legacy execution facts and all 24 legacy contract references have target file-reference rows; 24 content units match 24 explicit quoted video rows. All five legacy rights invoice payloads exactly match their purchase source snapshots. This verified stored metadata and relationships at that time; later document-copy verification is recorded below.

## Cutover dependency and document-copy audit - 2026-12-17

Migrations 020 and 021 added an immutable service-role document-copy ledger. A bucket-aware script copied the 103 exact referenced legacy objects (64 Approach, 24 Execution contracts, 14 ordinary payment invoices, 1 AD Rights invoice; 25,266,868 bytes) into `creator-private-documents`. It downloaded each target after upload and verified byte length and SHA-256 before recording the mapping. Live checks found 103 ledger rows, two source buckets, zero missing sources/targets, zero size mismatches and zero invalid hashes. Signed-read URL creation succeeded for all 103. Source objects and stored source paths remain untouched. The 84 unmatched Creator-prefixed objects remain untouched.

The current local application resolves these document reads through the copy ledger, but it has not been deployed and browser downloads have not been verified. A live catalog dependency check still finds `creator_works_legacy_influencer_id_fkey`, the self-table `influencer_followups_influencer_id_fkey`, two legacy history triggers on follow-ups, and six triggers on influencers (archive guard, payment/source/negotiation history, work projection, immutable Approach and rights queue). Static service inspection also finds extensive direct reads/writes to both old tables. Existing SQL compatibility functions and views remain. This is a concrete blocker to retiring either table. Keep both source tables and original storage objects until the runtime/catalog, parity, recovery, live-workflow and observation gates in `16-MIGRATION-AND-ROLLBACK.md` pass.


## Read-only live refresh - 2026-12-18

The live migration registry contains the complete Creator migration sequence through 043, matching the local sequence. A read-only section-23-equivalent SELECT returned `source_issues=0`, `typed_data_issues=0`, `unresolved_deals=71`, `unverified_copies=0`, and `legacy_dependency_count=31`. The separate document-reference verifier is still required; these counts do not establish complete retirement readiness. At this pre-migration-057 checkpoint, the 71 accepted deals were unresolved. Migration 057 now retains them as historical-only, blocks reconstruction/reconciliation and payables, and preserves unknown terms. The post-057 retirement audit later reported 33 legacy catalog dependencies; recovery and cutover gates remain separate. The 31 count above is the pre-056/057 snapshot only.

The three identified D15 requests remain pending at revision 1, each with zero request-decision rows and no `decided_at`/`decided_by`: Pujah `99179899...`, Rekha Beniwal `88e309b8...`, and Swastik AD Rights `baec6c28...`. Pujah and Rekha works remain pending `team_counter`; neither has an accepted offer or deal. Swastik's rights JSON request remains pending at ?7,000 for one month, with no invoice path. Its linked work is `approved`/`team accepted`, but has no `accepted_offer_id` and is unpaid. No live decisions or writes were performed. This refresh confirms current read-only state only; it does not verify approval transitions, document-reference coverage, backup/restore, authenticated workflows, deployment/observation, or permission to retire source tables.


### Current document-reference verification - 2026-12-18 04:12 UTC

The read-only verifier matched all 103 current document references to 103 ledger entries and source/target objects, with 103/103 size and SHA-256 matches and `issue_count=0`. It made no storage or database changes. Unknown and unreferenced source objects remain preserved. This verifies the current referenced copies only; it does not establish that all file-retention, recovery, workflow, deployment, observation, or cutover gates pass.


### Current live legacy-dependency inventory - 2026-12-18

A read-only catalog query found 31 installed legacy dependencies: two foreign keys (`creator_works_legacy_influencer_id_fkey`, `influencer_followups_influencer_id_fkey`), nine triggers (two on `influencer_followups`, seven on `influencers`), 15 routines, and five `creator_legacy_*` reconciliation views. Full routine signatures are available in the catalog; this note does not infer their safety or retirement order. All remain installed, and no source-table drop is authorized. The reconciliation views must not be treated as safe to drop until data gates pass.

### 2026-12-18 migration and D15 transaction update

Main migrations 055 (`20261218090722`) and 056 (`20261218091603`) are applied. Migration 055 moves offer-response and approval-decision RPC writes to normalized Creator records. Migration 056 removes direct DML on `influencers` and `influencer_followups`, installs database write guards and removes the legacy follow-up profile FK/update from merge. The 31-dependency inventory above predates these changes; refresh it before making any retirement claim. The source tables remain retained.

The approval transactions for all three actual D15 requests were exercised against the main database and rolled back. Their in-transaction request, target and queue transitions were checked; after rollback all three requests remain pending and unchanged, with no committed decision. Persistent approval behavior and post-commit queue refresh remain unverified. The local app is not deployed; no browser verification was performed.

### 2026-12-18 accepted-deal history-only decision and migration 057

The owner confirmed that all 71 accepted-deal records with incomplete terms are stale history. They must not be reconstructed, reconciled, or treated as actionable/payable; preserve only existing source-backed values and leave unknowns explicit. Migration 057 (`20261218094854`) applied to the main project adds `historical_only`, marks the 71 imports whose transfer status is not `linked` or `native_accepted`, revokes the service-role reconciliation RPC, changes payable balances to report `historical_only`/unavailable, and blocks payable insert/update for those deal IDs. It does not alter accepted totals, allocations, source snapshots, assignments, workflow statuses, or legacy tables. Postflight returned 73 imported deals, 71 history-only, two eligible, zero historical balance mismatches, zero historical payables, zero reconciliation rows, zero handler-reconciled deals, RPC execution privilege false for `service_role`, and one payable guard trigger. Status breakdown remains: 52 accepted-total/offer mismatches with known unallocated totals, 16 with missing accepted terms, one missing creator allocation, and two legacy payment/status conflicts. This check used the main database only. Local UI/API changes block reconciliation and payment for these records; no deployment or browser verification was performed.


