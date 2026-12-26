# Creator loading performance plan

21 December 2026 · Investigation and implementation update

**Protect the selected work first.** In an offline test, opening A, closing it while loading and opening B showed B correctly until A's response arrived. The heading then identified B while the selected card belonged to A. Slow responses make this easier to encounter. No write was attempted.

Next, eliminate duplicate requests, shorten the chain of database reads behind the first useful screen, and measure what remains before changing indexes.

## What the checks established

The review covers the working tree based on `e392f45`, including pre-existing local edits. The local dialog already defers five sections until opened. The commit calls the section loaders in sequence after history renders. Identify the running frontend and backend revisions before comparing timings. Chrome's browser connection was unavailable. No live Supabase queries, production measurements or load tests were run.

After implementation, the user supplied a localhost sample showing `/payment-summary` at 8.03 seconds (304, 0.2 kB transfer) and another UUID-named request at 7.75 seconds. The cached JSON representation contained five payable rows and duplicated their AD Rights installment details under two rights purchases. This confirms the observed wait and exposes duplicate response data, but no Timing tab/TTFB breakdown was supplied. A 304 means the browser displayed a cached body after validation; it does not show a fresh body transfer. The current payment-summary path was subsequently reduced to four source-level rounds and no longer nests those duplicate installment rows; remeasure after restarting the local server with the new source and disabling cache for one baseline run.

The next localhost sample showed `payment-summary` as a 200 at 2.44 seconds and 14.1 kB; a second row was 1.23 seconds and 1.2 kB, but work identity/data conditions were not specified. The 2.44 second request is an apparent improvement against the earlier 8.03 second sample, not a controlled before/after comparison; exact same-work cold/warm conditions and TTFB remain unknown. The UUID route was 5.22 seconds and 72.2 kB. Source inspection identified this as the broad work-detail endpoint used only to render the Work History panel. A narrow audit endpoint has since replaced it, returning only hold/archive and displayed audit fields.

After restarting localhost, the user confirmed `/audit` at 1.16 seconds and 3.7 kB, versus the previous broad UUID route at 5.22 seconds and 72.2 kB (about 78% lower duration and 95% less transfer, as observed). Payment summary was 1.50 seconds and 14.1 kB in that sample, versus 8.03 seconds earlier; Work List was 1.41 seconds and 136 kB versus 1.62 seconds and 148 kB earlier. These are user-provided DevTools totals, not controlled benchmarks; the original payment request was a 304 and the newer one was 200. TTFB and environment load were not isolated. Other opened sections ranged from 0.56 to 2.42 seconds. The measurements show improvement in the paths changed, while Work List still transfers 136 kB for 50 rows and Work Details sections still each take around 1–2 seconds to fetch.

| Action | Observed offline | First change to verify |
| --- | --- | --- |
| Open Work Details from a row | One uncached `/history` request. One assigned native work took 15 service reads in 12 successive rounds. A linked example with a negotiation actor took 17 in 13. Immediate reopen made no request. | Resolve the creator once, combine employee reads, show the selected work first. |
| Expand Payments | `/payables` → `/rights-purchases` → `/rights-purchases`. With paid work and additional rights installments, the service performed 11 + 15 + 15 reads in 24 rounds. | Return both panels from one authorized request and one payment ledger load. |
| Open Work List | With 101 profiles and 101 works, the page fetched one work page and three profile pages. It rendered 50 visible works and 50 hidden profile rows. One assigned work page took 7 serial reads, or 9 with a legacy link and response author. | Request the first 50 works without the profile directory. Group independent reads. |
| Focus the assignee filter | Both remaining work pages loaded before a selection was made. | Populate options from team data. Fetch only matching pages when a filter changes. |
| Open Founder Decision Dashboard | Three identical requests for one mixed approval page. Each required 9 serial service reads in the mixed example, or 27 across the dashboard. An empty page needed 1 read per request. | Fetch each pending page once, then distribute rows to all three tables. |

**How to interpret these numbers.** The page check used the existing [jsdom helper](../../backend/test/influencerFrontend.test.js#L11) with stubbed fetch and a frame callback shim. The service check ran the real [Creator service](../../backend/services/influencerCore.js) against in-memory rows, grouping calls issued before the previous batch resolved. The fixtures had an assigned work, an account and no profile merge. The approval fixture included PRICE, AD_RIGHTS and PAYMENT. Counts vary with the data. A read is one Supabase client call. Concurrent reads count as one waiting round. These are separate UI and service checks, not SQL execution times. Each authenticated API request also performs an [employee lookup](../../backend/services/authCore.js#L73).

## Implementation order

### 1. Guard the dialog and capture a baseline

- Give each [dialog opening](../../frontend/influencer-followup.html#L8664) a sequence number and selected work ID. Invalidate it on close or navigation. Ignore obsolete successes, errors and cleanup, including late panel responses. Cancel superseded reads where possible. Keep draft saves independent. Verify the selected ID exists in the returned history before enabling actions.
- Fix the [no-deal branch](../../backend/services/influencerCore.js#L1612). An offline call with no current accepted deal threw a TypeError at line 1637. Return an explicit unavailable balance and disable installment creation. Keep unknown totals unknown and historical-only deals nonpayable. This affects payment expansion separately from opening Details.
- Measure from click to a usable selected card, first 50 works, all three accurate approval sections and usable payment balances. Record page navigation separately from tab changes. Measure cold startup, warm uncached reads, cache hits and refresh after a change separately.
- Add lightweight browser marks and server timings for authentication, each database group, response assembly, bytes and rendering. Record route templates and counts only. Keep names, IDs, tokens, document paths and financial values out of logs. Compare the same build, network, role and data shape across runs.

### 2. Remove avoidable browser requests

- **Approvals.** Replace the three [kind-specific passes](../../frontend/influencer-followup.html#L7641) with one paginated reader of `/api/creator-approval-requests`. Distribute each page by kind immediately. Show loading until each section is complete. Keep request IDs distinct even on the same work. Coalesce simultaneous refreshes and invalidate old responses after a decision. Never present a failed page as an empty queue.
- **Work List.** Remove the [background profile load and hidden render](../../frontend/influencer-followup.html#L9938). Load profiles when Creator List or assignment needs them. Keep unassigned briefs visible. Remove the [focus request](../../frontend/influencer-followup.html#L10203). Replace the [full profile fallback](../../frontend/influencer-followup.html#L7986) on generic failure with an explicit retry and prior rows marked stale. That fallback omits unassigned works. Preserve permission errors.
- **Payments.** Pass the same rights result to both [panel renderers](../../frontend/influencer-followup.html#L8708). Do this together with the ledger change below so the two renderers agree after a payment, invoice change or approval.

### 3. Shorten the backend paths

| Path | Proposed change |
| --- | --- |
| [Work Details history](../../backend/services/influencerCore.js#L2157) | The selected row and all sibling works use `select("*")`. The [profile helper](../../backend/services/influencerCore.js#L939) repeats identity resolution. Reuse canonical and alias IDs, select only required fields, group independent work reads with bounded concurrency and resolve all actors in one lookup. Return selected work, summary counts and lightweight sibling cards first. Defer detailed rounds and audit snapshots. Keep all works accessible with the selected one first. |
| [Work List](../../backend/services/influencerCore.js#L1157) | Introduce a compact list projection. After fetching work IDs, group independent profile, account, deal and required legacy lookups. Consolidate employee IDs. Derive only the legacy flags needed for status. Avoid transferring whole snapshot JSON or aggregating unused content fields once parity is proven. Keep detailed CSV reads separate. |
| [Approvals](../../backend/services/influencerCore.js#L1359) | Page pending requests first. Load referenced works, relevant offers, payables, rights and invoice metadata in bounded groups. Fetch profile and employee data once per page. Keep exact request targets, opening and counteroffer amounts, legacy terms and frozen invoice references. Preserve requested time and ID order. |
| [Payments](../../backend/services/influencerCore.js#L1582) | [Rights reads](../../backend/services/influencerCore.js#L1736) call the entire payable loader again when purchases exist. Build one work-scoped response from a single ledger read and the rights rows. Keep work and additional rights balances separate, including paid and reserved amounts. Reuse existing View authorization. Keep Founder decisions and all writes on their existing guarded routes. |

Route every entry point through the exact normalized work ID. Test Work List, Creator List and history, and all three Founder tables. Use known row information for an immediate read-only preview. Keep fresh data authoritative. Share in-flight reads within the session and invalidate affected work, profile, list and queue data after changes. Do not cache approvals or balances across users.

Move [search and filters](../../frontend/influencer-followup.html#L8164) before server pagination. Debounce text and cost input and discard outdated responses. Preserve creator name, handle, work title, team, assignee, overdue, payment state, IST dates and accepted combined cost. Unknown costs stay excluded from active ranges. Keep matching CSV results complete beyond page one. **Open decision** — the page promises pending first, while the comparator sorts newest first and uses priority only for ties. Preserve observed ordering during optimization and add a stable ID tie-breaker. Confirm intent before changing global priority.

### 4. Tune SQL only where measurements justify it

Repository SQL already defines indexes for [active works](../../backend/sql/creator_v2/007_creator_archive_and_work_history.sql#L16), [pending approvals](../../backend/sql/creator_v2/004_creator_commercial_records.sql#L163), [profile history](../../backend/sql/creator_profiles_and_works.sql#L51), [current deals](../../backend/sql/creator_v2/023_creator_accepted_deals.sql#L55) and [latest legacy rows](../../backend/sql/creator_v2/000_creator_legacy_lineage.sql#L19). Live definitions and usage remain unverified.

With separate database authorization, inspect representative read plans with `EXPLAIN (ANALYZE, BUFFERS)`. Compare exact counts, latest snapshot selection, content aggregation and approval joins against network time and payload size. If round trips still dominate, use a narrow service-role-only read function per slow path. If a scan or sort dominates, test a matching index against the same workload. Avoid joining multiple one-to-many collections into duplicate totals. Keep new SQL additive, manually applied and separately reversible after validating grants and result parity.

## Release checks

- **Proposed targets** for warm service, ordinary data and an uncached screen are median under 1 second and p95 under 2 seconds for each action above. Collect at least 50 comparable samples per action in a controlled environment or from ordinary traffic. Report cold starts separately. Compare error rates, bytes, total reads and dependent rounds before and after each change.
- **Request checks** require one fetch per approval page, zero background profile pages on Work List, zero work pages on filter focus, no unopened stage requests and one payment ledger load per expansion. Target at most five dependent service rounds for the selected card and four for the list or queue on the example fixtures.
- **Correctness checks** cover a delayed A response after B opens, multiple works per creator, merged and historical profiles, missing deals, exact quotes, assignments, independent balances, authorized actions, simultaneous decisions, missing pages, retries, and filters matching beyond row 50. Update the focused frontend tests to explicitly open deferred sections and add service call-count assertions.
- Roll out changes one path at a time. Keep the old response available during comparison. Revert the affected reader on mismatched IDs, totals, permissions, omissions or worse p95. Deployment and live SQL remain separate owner decisions.

## Implementation status · 21 December 2026

Implemented locally:

- Work Details now rejects late history responses after another work opens or the dialog closes. Its previously lazy sections remain lazy.
- A no-deal work returns an unavailable payment balance with unknown amounts preserved instead of throwing.
- Work List no longer loads the profile directory in the background or loads extra work pages when the assignee control receives focus. Search and cost input are debounced. The existing complete-filter behavior still loads pages when a filter is actually used.
- Founder approval requests are fetched once per page and partitioned across PRICE, PAYMENT and AD_RIGHTS sections. Independent referenced-row and invoice reads are grouped; work actor names share one lookup.
- Work Details history reuses resolved creator identity and profile data, combines independent history reads, and resolves work/assignment/negotiation actors in one employee query.
- Payments and post-work AD Rights share the `/payment-summary` response and one payable ledger load on expansion and after payment or invoice mutations. The payment form uses the returned rights list, and settlement status is shown in the summary.
- The combined payment-summary service loads rights purchase rows alongside accepted-deal/payable/balance reads, batches payable and rights invoice/approval metadata, and resolves names once. It skips the duplicate work lookup and omits installments nested a second time under rights purchases. This puts the ordinary route at four dependent query rounds in source-level review; elapsed time remains unmeasured.
- Work History now calls a narrow audit endpoint. It no longer loads the full work row, accepted-deal/offer history, creator profile/accounts or before/after event snapshots for that panel; required event and actor lookups are grouped.
- Work List batches content, accepted deals, profile/account, legacy snapshot and assignment data. Employee name requests are consolidated across row, profile and assignment actors.
- Creator List now starts with its first 10 profile summaries and fetches another page only when the user advances; a search/filter can still load the full directory. Creating a work no longer preloads every profile or refetches the work page after inserting the created row locally.
- Approach autosave no longer leaves a timer retrying while another save is in flight. A single stale-revision conflict refreshes the draft revision and retries once; submitted drafts remain immutable.

The revised code path has about six dependent rounds for uncached Work Details in the ordinary profile case (selected work, two-step canonical/alias resolution, parallel work/profile/account reads, parallel history reads, employee names), four for Work List and approval, and four for payment summary. Archived profile history can add a Work Details round. These are source-level dependency counts, not runtime measurements. Work List and approval query counts can stay similar or rise because independent reads are now concurrent; fewer dependent rounds can reduce waiting time when network latency dominates, but this has not been measured. The payment UI uses one summary API request on expansion instead of its previous three sequential requests.

The 2026-12-21 network capture showed repeated stale-revision failures in `approach-draft`. Supabase Postgres logs contain the matching `40001` “Approach draft changed; reload before saving” once per second and subsequent `23514` immutable-submit errors. This supports a client-side autosave retry loop; the local Express `approach` 500 is not present in Supabase logs, so its exact response body is still needed to identify that error.

Verification: `node --check` passed for the changed service and server. The Creator core suite passed (81/81). Focused checks cover payment summary shape, compact audit reads, no-deal balance, late-response race, audit panel rendering, Founder approval queue, accepted-cost Work List filter, payment draft autosave, incomplete legacy deal and partial-to-full installment flow. The latest full frontend run before the audit endpoint reported 16 failures in existing UI assumptions, including retired content delivery, changed list defaults/text and old form payloads; it is not green. Update or replace those cases while preserving real workflow coverage.

Still required before claiming a measured timing improvement: authenticated browser measurements on the same deployed build, and live query-plan evidence for any SQL/index change. The connected Chrome session was unavailable; no production data was queried or changed. SQL/index work is therefore deferred. The local code is not deployed.
