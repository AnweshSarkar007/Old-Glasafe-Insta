# 03 GAP ANALYSIS

| ID | Change from inspected baseline | Plan sections |
|---|---|---|
| CF01 | Existing single page also mounts hidden workflows at CSS line 731. Retire dormant paths. | 10,13 |
| CF02 | Profile team and default handler in normalizeProfile and create_creator_work. Move classification to work. | 06,07 |
| CF03 | authCore.js lines 57–64 and users.html expose stage permissions. Replace guards and controls together. | 06 |
| CF04 | normalizeProfile and createCreatorProfile require single account fields. Add account relation and uniqueness. | 07,08 |
| CF05 | Payment status SQL and profile summaries use financial completion. Split projections. | 05 |
| CF06 | renderSplitCreatorDashboard and CSV export need projection changes. | 10,14 |
| CF07 | Profile and legacy follow-up endpoints coexist. Replace writes with work scope, preserve old records. | 05,10 |
| CF08 | submitCreateWork and SQL create_creator_work require a profile. Decouple identity. | 07,08 |
| CF09 | reassignCreatorWork filters designations and historical RPC inherits profile owner. Change eligibility. | 06,08 |
| CF10 | renderCreatorWorkDirectory and openCreatorWorkDetails combine history. Split detail context. | 05,10 |
| CF11 | normalizeApproachQuote adds rights to quotation. Separate components and immutable submission. | 07,11 |
| CF12 | normalizeCreatorWorkflowNegotiation rejects zero and caps rounds at 50. Replace array rewrite with append. | 04,11 |
| CF13 | listCreatorFounderDecisionQueue filters latest number. decideCreatorWork performs several writes. Replace with atomic request decision. | 08,09 |
| CF14 | respondToCreatorWorkOffer uses pending flags. Bind confirmations to offer ID. | 04,05 |
| CF15 | normalizeCreatorExecution and updateCreatorExecution reuse contract path and submitted cost. Add immutable dispatch snapshot. | 07,12 |
| CF16 | Single linked execution fields cannot describe independent delivery. Add units. | 05,10 |
| CF17 | normalizeCreatorExecution blocks full advance. normalizeCreatorPayment allows missing terms. markCreatorPaymentDone lacks a request actor argument. | 09,11 |
| CF18 | prepareAdRightsInvoices and decideAdRightsApproval operate on shared JSON. Use independent locked entries. | 09,12 |
| CF19 | delete_influencer_with_followups and legacy DELETE paths conflict. Existing ledger and assignment history must survive. | 07,08 |
| CF20 | Existing directory CSV and legacy print preview need replacement. | 11,14 |
| CF21 | setFounderApprovalNotification, refreshFounderApprovalNotification and count endpoint are removal candidates. | 13 |
| CF22 | Existing stage-specific upload and signed access paths in server.js. Replace mutable references. | 12 |
| CF23 | setWorkspaceTab, stage dialogs and hidden legacy panels need consolidation. | 10 |
| CF24 | Several SQL files redefine sync_creator_work_from_legacy_influencer. Reconcile actual installed definitions before rollout. | 16 |
| CF25 | Current profile-bound work creation cannot safely reuse terms for replacement creators. | 15 |
