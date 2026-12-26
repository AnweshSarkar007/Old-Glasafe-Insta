# 11 CALCULATIONS

Use integer paise or decimal arithmetic. Validate nonnegative amounts. Derive totals on server from validated input and mirror in UI.

- Content = sum(quantity Ã— unit price) or package content component, never both. Original rights = sum(rate Ã— whole months). Show combined quote separately. D3 determines approval base.
- For positive opening quote Q and first Team offer F, no Founder price review is allowed only when Q <= INR 15,000, 100 x F <= 30 x Q, and F < INR 15,000, with D4 exceptions. Compare combined content and quoted AD Rights totals at paise precision. No automatic creator contact. Handle barter separately under D14.
- INR 10,000 -> INR 3,000 eligible; INR 3,001 requires review. INR 30,000 -> INR 9,000 requires review because Q exceeds INR 15,000. INR 50,000 -> INR 15,000 requires review. INR 15,000 opening quote remains eligible for a qualifying offer strictly below INR 15,000.
- Work List accepted creator cost filter uses the accepted combined offer total (content plus bundled AD Rights); unknown legacy totals stay unknown. It excludes product and delivery costs. This filter is a work-list search aid, not a report total.
- Creator Spend is paid creator video/work quotation plus paid AD Rights. Product cost and delivery cost remain separate categories and are excluded from Creator Spend. Preserve the existing quotation eligibility and handler-entered date attribution; do not infer payment from an invoice or approval. No GST or TDS calculation.
- Paid creator spend is the sum of settled creator/work allocations plus settled AD Rights allocations. Product and delivery expense totals are shown separately. Computed outstanding = accepted total - paid amount; partial payment is allowed before or after delivery. A zero balance can precede content completion (D6/A17). Keep entered legacy balance separately. Do not infer settlement from invoice or approval. Never silently convert a discrepancy into another payable.
- Historical reconciliation only. Test â‚¹12,000 accepted, â‚¹3,000 advance, â‚¹8,500 final. Computed difference â‚¹500 remains visible even if explicitly closed. Test â‚¹12,000 advance, no further cash and a single completion event.

