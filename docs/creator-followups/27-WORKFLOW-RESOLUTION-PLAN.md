# Creator workflow resolution plan

21 December 2026 · Implementation complete locally; migrations 069-071 applied to GLASAFE; application deployment pending

**First fix the work card and draft behavior.** They account for the missing Negotiation panel, both unexpected collapses and repeated writes. **Change the price rule in the database** so every client enforces the same decision. Measure the remaining slow reads and uploads separately. The [decision log](20-DECISION-LOG.md) records the updated requirements. The [read performance plan](26-READ-PERFORMANCE-PLAN.md) covers earlier optimizations.

## What the capture shows

The supplied localhost capture contains 67 requests. Of 17 draft PUTs, 11 returned HTTP 400. All other requests returned 2xx. Most elapsed time on the slow calls was spent waiting for the first response byte. The capture cannot separate Express processing, database round trips, Storage or connection delays.

| Action | Observed sequence | What to change |
| --- | --- | --- |
| Create Work | 1.15 s to create, 12.39 s for three profile pages, then 7.29 s for Work List. About **20.86 s** from click to last response including gaps. | Current local creation already inserts the returned row when the list is loaded. Assignment still waits for the full directory. |
| Assign creator | 0.60 s to assign, then 2.80 s for Work List | Use the saved assignment and selected account to update one row. |
| Submit Approach | 2.27 s to submit, then 3.63 s for Work List in the capture | The local submit path already skips this list fetch. Its card refresh breaks stage navigation. |
| Save Team offer | 1.62 s to save, then 3.16 s for history | Render the response in Negotiation. Keep the section open. |
| Attach contract | Two extra draft writes took 0.84 s before the 2.69 s upload | Separate explicit draft saving from attaching files. Show returned file rows in Execution. |
| Confirm Execution | 0.56 s draft, 0.60 s confirm, 2.21 s list and 1.72 s history | Confirm the already saved revision. Render the locked snapshot in place. |
| Founder decisions | Price decision 0.46 s followed by 3.91 s in queue and list reads. Payment decision 0.65 s followed by 5.55 s in reads. | Update only the decided request. Invalidate the affected work and reconcile visible data. |
| Invoice and payment | Invoice upload 4.68 s plus 1.98 s for the summary. Mark Paid 1.22 s plus 3.56 s for the summary. | Show successful writes immediately. Refresh balances independently and guard actions until amounts are current. |

Times describe one capture, including background requests. The first profile page took 5.63 s and the next two ran concurrently. The six Work List reads took 22.77 s in aggregate, six history reads 14.16 s and six payment summaries 12.68 s. These sums are request time, not total user wait. No new timings have been measured against a running service.

## 1. Make drafts explicit across Creator forms

- In [Approach](../../frontend/influencer-followup.html#L3268) and [Execution](../../frontend/influencer-followup.html#L9331), replace the 700 ms timers with an unsaved-changes indicator. Remove saves on close, file change, catalog repricing and navigation. On a dirty close, offer **Keep editing** or **Discard changes**. Warn on page exit without writing. Discard must retain the last explicitly saved revision and files.
- Only **Save draft** sends a draft PUT. Allow one request at a time, preserve edits made during a save, and keep the form open on failure. On a revision conflict offer a reviewed reload, never replay stale edits over another user's changes. **Submit Approach** remains a distinct final action. Its [service](../../backend/services/influencerCore.js#L3058) currently commits the draft and submission via two RPC calls. Use a single transactional submission so a failed submit cannot leave a new draft. Reconcile uploaded evidence on failure without removing retained files.
- Stop automatic session storage writes and restoration of old automatic entries in [Create Work](../../frontend/influencer-followup.html#L10048), [installments](../../frontend/influencer-followup.html#L9787) and [additional AD Rights](../../frontend/influencer-followup.html#L9912). Keep explicit Create, Add and Submit actions. If retaining a browser draft option, label it **Save draft in this tab**, scope it to user and work/source as applicable and restore only manually saved entries. Preserve unrelated tab preferences and existing server records.
- The [Approach validator](../../backend/services/influencerCore.js#L343) requires a date even for drafts. The [Execution validator](../../backend/services/influencerCore.js#L3129) rejects a blank product name. Offline validation produced the same HTTP 400 response sizes as the capture, 53 and 54 bytes. The captured error bodies are absent. Allow a missing date on a manual Approach draft only, retain required submission fields and ignore wholly empty product placeholders. Keep partial product rows visible with field errors. Preserve migration 066's product, dispatch, source and price checks and the explicit no-product option.
- [Contract attachment](../../backend/services/influencerCore.js#L3165) requires an editable Execution row. Stage selected files locally. For new work, **Save execution draft** creates the row once, then attaches staged files in a single batch. For an existing draft, provide **Upload contracts** without persisting unrelated edits. On success merge the returned file IDs and names in the same panel. On failure retain selections, distinguish saved fields from failed uploads and retry only missing files. Confirm only a clean, saved revision with completed uploads and the required contract set. Explain any unmet condition next to Confirm.

## 2. Keep the selected work usable after every save

[Approach save](../../frontend/influencer-followup.html#L3463) calls a [refresh callback](../../frontend/influencer-followup.html#L7438) that replaces the card contents with old history. Only [openCreatorWorkDetails](../../frontend/influencer-followup.html#L8790) installs the five sections. The [stage button](../../frontend/influencer-followup.html#L7557) silently returns when its target is gone. Reopening rebuilds it. [Saving an offer](../../frontend/influencer-followup.html#L9026), responding, uploading a contract and confirming Execution each reopen Work Details, resetting expanded sections even when scroll is retained.

1. Give each selected work one persistent set of sections. Use the normalized work ID for updates, including local list and sibling history caches. The [existing directory patch](../../frontend/influencer-followup.html#L7071) only matches legacy IDs. Restrict writes and refreshes to the active work and dialog instance. Ignore late responses after navigation, including stale cache updates.
2. Update Approach status, opening total and badges from the successful response. A manual draft leaves offer entry locked. Submission unlocks Negotiation immediately. If Negotiation was already expanded, replace its stale prerequisite message. If closed, the next click must load it once. Give missing or failed sections a visible retry.
3. After an offer or response, patch the current round, status, amount and next action from the server. After acceptance, unlock Execution even if it was opened earlier. After confirmation, show the immutable Execution snapshot. Preserve open sections, other unsaved inputs, focus and scroll. Reconcile only affected data when needed. Never report a failed background read as a failed write.

## 3. Restore the first Team offer exception

[Migration 063](../../backend/sql/creator_v2/063_creator_negotiation_pending_request_gate.sql#L75) carries forward 062's rule. A Team offer requires an opening Creator quote, which makes `negotiation_now` true. That alone forces `founder_required` true before the amount can qualify. This explains the observed queue entry.

**Confirmed rule** · The first Team offer can go directly to an explicit creator response only when the opening Creator total is at most ₹15,000, and the Team offer total is at most 30% of the original total and strictly below ₹15,000. Use the original bundle including quoted AD Rights and compare exact monetary values. Later negotiations, payment requests and additional AD Rights retain their separate Founder checks.

| Opening total | First Team offer | Expected result |
| --- | --- | --- |
| ₹10,000 | ₹2,500 or ₹3,000 | Allow Accept or Counter without a PRICE request |
| ₹10,000 | ₹3,000.01 | Founder review |
| ₹11,000 bundled | ₹2,500 or ₹3,300 | Allow Accept or Counter without a PRICE request |
| ₹11,000 bundled | ₹3,300.01 | Founder review |
| ₹15,000 | qualifying offer below ₹15,000 | Allow Accept or Counter without a PRICE request |
| ₹30,000 | ₹9,000 | Founder review because the opening quote exceeds ₹15,000 |
| ₹50,000 | ₹14,999.99 / ₹15,000 | Founder review |

The captured submission entered ₹10,000 for content and **1,000 months × ₹1** in the AD Rights fields, giving ₹11,000. The ₹2,500 Team offer qualifies on either basis. Show the months, monthly price and combined total clearly before submission. Preserve the recorded terms.

- Migrations 070 and 071 update `submit_creator_offer`. Starting Negotiation is separate from requiring review. The function checks prior rounds and workflow state under the existing work lock and preserves the real pending PRICE guard, immutable accepted terms, opening-total ceiling, active actor checks and service-role-only access.
- Reuse the [existing direct-response branch](../../backend/sql/creator_v2/063_creator_negotiation_pending_request_gate.sql#L127) with no Founder actor, timestamp or request. The existing `approved` value keeps the response, Execution and payable checks compatible. Record a server-controlled reason distinguishing eligibility from human approval in both immediate and subsequent reads. Display **Within limit · Awaiting creator response** in the list and details. Keep [explicit acceptance](../../backend/sql/creator_v2/055_creator_legacy_approval_normalized_writes.sql#L41) tied to the exact offer and verify the accepted deal and Execution eligibility. Saving an offer alone must never create an accepted deal.
- Apply prospectively. Leave existing requests, decisions, payments and historical records untouched. Before authorized rollout, test the boundaries above, concurrent offers, pending requests, counters, acceptance, execution and payment approval in an isolated database. Check function signature, grants and search path before and after. Roll back routing by restoring the prior function definition without rewriting transactions.

## 4. Reduce remaining wait time

1. Assignment selector profile loading is resolved with a paged name/handle/account projection; all creator names preload in the background and the manual Load 50 more control is removed. Keep merged identities, account ownership and assignment rules intact. After assignment update one row. After a Founder action remove only the successful request, retaining other requests for the same work. Refresh offscreen lists on demand.
2. Load products only for editable Execution that needs them. Reuse a short-lived catalog within the session and keep server price validation at confirmation. Group independent [offer reads](../../backend/services/influencerCore.js#L1548) for work, accepted deal and rounds, then fetch actors and attached requests concurrently. Keep a single in-flight read per work and section, with invalidation on mutation.
3. Keep payment and rights balances authoritative. Merge returned invoice metadata without a full ledger reload where possible. After money or status changes, share one fresh summary between panels. Separate read retries from write retries. Preserve invoice locks and all payment authorization.
4. Measure route duration, database call counts and elapsed times, Storage upload, file association and serialization separately, without logging user data, document names or contents. Compare the same build, dataset and warm/cold conditions using the [existing targets](26-READ-PERFORMANCE-PLAN.md#release-checks). Investigate indexes only after identifying a slow query.

## Verification and release

- Offline JSDOM probes used real page handlers with mocked writes and the [test helper's forced panel expansion](../../backend/test/influencerFrontend.test.js#L547) disabled. They reproduced five sections disappearing after Approach, zero offer requests on the next click, both collapses and two draft PUTs on contract selection. With 130 synthetic profiles, local creation used one POST, opening assignment fetched three pages, and assignment sent a PATCH followed by a list GET.
- Add focused regression cases in `backend/test/influencerFrontend.test.js` with normal closed sections. Update autosave expectations and the existing assignment assertion at line 784, which counts the **Assign creator** button in the cell text. Exercise every form through idle, blur, close, cancel, reload, explicit save, failure and retry. Assert zero implicit draft writes, including browser storage, and no lost changes across unrelated actions.
- Check the full sequence without a reload, including an already-open locked panel, two works for one creator, delayed responses, duplicate clicks and failed upload recovery. Require zero full history/list reloads after offer save or contract upload. Test view-only users, immutable submissions, exact approved amounts and separation of payment approval from price eligibility.
- Ship the panel and draft fixes independently of the price migration where possible. Release compatible readers before activating direct price eligibility. Re-capture the same actions after each change. Database changes, production deployment and live transaction tests require separate authorization.
