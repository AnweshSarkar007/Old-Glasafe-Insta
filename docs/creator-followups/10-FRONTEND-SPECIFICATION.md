# 10 FRONTEND SPECIFICATION

## Design goal

Make the workspace beautiful and immediately understandable to a first-time user. On each screen the user should be able to identify the work, its current state and the next action without training. Keep the tone professional and the wording simple.

## Recommended visual direction

Use the portal's existing typography and theme tokens. Give the work title the strongest visual emphasis. Use generous white space, aligned columns, subtle dividers and a single accent for the main action. Align rupee amounts on the right and use Indian digit grouping. Use readable dates such as 16 Dec 2026. Pair every color cue with words. Keep text contrast at least 4.5 to 1, provide visible keyboard focus and give every action a clear text label.

## Screen hierarchy

- Work List opens with a clear heading, Create work where permitted, search and quick filters. Put less common filters behind More filters. Keep each row easy to scan. Show the work title, creator and handler with distinct labels. Use “No creator yet” for an unassigned work.
- Work details starts with the title, then a single sentence about what needs attention and one prominent next action when available. Keep later stages compact and previous stages readable on demand. Avoid stacked dialogs. Give every detail page a visible way back.
- For two of three delivered videos, show “2 of 3 videos delivered” and keep the content status pending. Show payment balance and settlement status separately; D6 allows the Founder-authorized balance to reach zero before the last video is delivered. Link directly to the remaining video. Never suggest that delivery gates payment.
- On Founder Approval show who requested what, for which work and how much. Keep “Approve payment” and “Mark paid” on separate steps. Before the irreversible action, repeat the creator, work and amount and explain that it cannot be undone. After success show who marked it paid and when.
- Keep language specific. Prefer “Add creator”, “Save first quote” and “Waiting for the creator” over generic Submit buttons or internal status codes. Place errors beside the relevant input with a recovery action. Preserve answers on retry.

## Interaction details

1. Land everyone on Work List. Show Creator List, Work List and authorized Founder Approval. Use inline filters for status, overdue, date, accepted creator cost, team and handler. Show current status age when known; preserve unknown historical age. The accepted-cost range uses the accepted combined creator total (content plus bundled rights), excluding products and delivery. No extra Follow-ups tab. Highlight overdue dates and inactive employees in text and color. Keep creator and handler names visually distinct.
2. Use a full-width detail view inside the current page with a Back action preserving list position. Whole rows keyboard accessible. Creator → profile and work history → single work. Work → selected deal only → creator profile. Show edit/archive inside detail. Confirm archive consequences.
3. Work header contains name, brief, team, creator, handler, deadline, optional concept and links. Present Approach, Negotiation, Execution and Payment as four sections with current action expanded. Earlier details readable. Allow payment drafts, approval and settlement while content remains open. Show remaining deliverables and separate content status from payment balance. Keep shared remarks, timeline and additional rights alongside the work.
4. Show content and rights subtotals separately, approval limit, suggested offer, named party and amount for each chronological round. Use explicit actions for Submit opening quote, Record creator agreement, Request Founder approval, Withdraw request and Reject. Display which side is still pending. Never auto-send a suggestion.
5. Founder Approval groups pending requests by kind. Selecting an item opens the exact offer, rights entry or invoice with terms, requester and prior decisions. Expand creator history on demand. Show amount and affected target before committing. Remove resolved rows immediately. Preserve history.
6. Execution shows locked contract, dispatch snapshot and individual content rows. Show content and payment states independently: payment may be pending, authorized or fully paid before content is complete. Show Mark Paid only to the Founder after approval. Show outstanding and manually entered balance separately. Keep renewals available after completion.
7. Autosave private draft after idle changes, show Saving, Saved or Retry. Warn before discarding unsaved edits. Never autosubmit approvals, file locks, rejection or payment. Restore failed input. Disable duplicate actions while saving. Patch all affected visible records from response then reconcile in background. Refresh on tab focus. Show empty, loading, forbidden, stale and retry states with clear text.
