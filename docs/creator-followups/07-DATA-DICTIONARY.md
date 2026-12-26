# 07 DATA DICTIONARY

Proposed logical fields. Reuse compatible columns after schema inspection. Every persistent entity has stable UUID, server creation instant and recorder. Mutable aggregates also have a revision. Foreign IDs refer to owning records. Store amounts as exact INR decimals with two fractional digits. Timestamps are timezone-aware, calendar dates use date. Required fields apply at submission. Drafts allow gaps.

| Record | Required data | Optional or derived |
|---|---|---|
| Creator | id, found_by_employee_id, recorded_by_employee_id, languages[] free entry, primary account | name, phone, email, city, categories[], highest views, audience location, gender, contact channel, blacklist flag, archived_at; finder is immutable after creation, recorder is the authenticated creating employee |
| Account | creator_id, normalized handle, matching Instagram URL, followers ≥0 | retired aliases, latest count only |
| Work | title, brief, team, responsible handler | objective, concept, concept_url, script_url, deadline, status_changed_at, is_on_hold, hold_set_at/by, hold_released_at/by, cancelled_at; hold is separate from lifecycle status, is changed only by the current assigned handler, and every transition is retained in work events; team and handler are work-scoped and may differ across a creator's works; historical status age is null if unknown |
| Deal | work_id, creator_id, account_id, creator_work_no, profile snapshot, start | ended_at, end_reason, accepted_offer_id |
| Handler interval | work_id, handler_id, changed_by, start | end, previous handler |
| Follow-up | work_id, author, remark or schedule, state | contact, channel, original_due, next_due, completed_by/at, removed_at |
| Approach | deal_id, date, channels[], evidence IDs, content amount, pricing mode | package amount, original rights amount, frozen_at |
| Deliverable | deal_id, type, quantity ≥1, agreed unit price or package reference | per-unit delivery facts |
| Offer | deal_id, sequence, party, recorder, amount, terms snapshot | comment, prior offer, withdrawal or supersession event |
| Agreement event | offer_id, party, outcome, recorder, time | reason, linked request |
| Request | kind, target_id, deal_id, immutable terms, requester, state | decided_by/at, outcome, reason, supersedes |
| Execution | creator_work_id, revision, state, contract set, dispatch date, products[{name,quantity,unit_price,line_total}] | address, optional courier/AWB; confirmed dispatch snapshot is immutable. No-product work has no dispatch fields |
| Product line | name, quantity, frozen unit price | catalog_id, suggested price |
| Content unit | creator_work_id, ordinal, submitted Approach video row | first delivery date, event history, multiple publication URL/date pairs |
| Content event | content_unit_id, event kind, event date, recorder | feedback/revision note, server recorded time; append-only |
| Payment | deal_id, accepted amount, terms, invoice set, invoice date and amount | due date, advance, manual balance, authorized request |
| Money event | payable ID, kind, actual amount, actor, time | request ID, correction reference |
| Rights | deal_id, original or additional, monthly rate, whole months | execution link per D10, offer events, request, invoice set |
| Document | parent kind/id, private key, original filename, verified media type, size, uploader, time | submission set ID |
| Work event | work_id, actor, event, time, target | deal_id, before/after permitted fields, reason |
| Draft | actor, scope, base revision, payload, updated_at | staged uploads |

Historical gaps remain null. No manager fields, creator team, default handler, manually maintained relationship, lifetime totals or running-ad inputs. No profile edit timeline. Snapshot the identity used on assignment. Do not duplicate private file contents in audit events.
