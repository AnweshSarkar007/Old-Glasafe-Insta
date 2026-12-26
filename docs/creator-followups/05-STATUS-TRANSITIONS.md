# 05 STATUS TRANSITIONS

Store independent facts. Project the current action in Work List. Payment may reach zero before all required content is delivered (D6/A17); content and settlement remain independent. Record status transition time server-side. Re-saving unrelated fields must not reset age. Historical status-entry time stays unknown when it cannot be reconstructed.

| Display | Entry | Next action |
|---|---|---|
| Not started | Brief without creator | Assign |
| Approach pending | Creator assigned | Save draft or submit quote |
| Approach completed | Opening frozen | Start negotiation |
| Negotiation ongoing | Round started, no decision outstanding | Add offer or submit |
| Awaiting Founder approval | Open quote request | Decide or withdraw |
| Awaiting creator response | Active internal offer | Record confirmation, refusal or counter |
| Negotiation accepted | Matching approvals | Open Execution |
| Negotiation rejected | Final rejection | History only, new deal required |
| Execution pending | Execution draft started | Save minimum fields |
| Content pending | Execution saved, outstanding units | Record delivery and feedback; payment can proceed independently |
| Invoice pending | Content delivered, no invoice | Attach documents; payment can also occur before delivery |
| Payment pending | Invoice saved and balance remains | Founder reviews payment request |
| Authorized for payment | Founder approved the invoice and amount | Founder alone can select Mark Paid |
| Payment completed | Founder marked paid and outstanding balance is zero | Content status may still be pending; lock payment settlement |
| On hold | Explicit hold on active work | Resume from underlying facts |
| Cancelled | Explicit cancellation | Archived history only |

When all units arrive, show content finished and outstanding financial action. When both finish, show Payment completed and lock base edits. Subsequent rights have separate records. Holds and cancellation override normal actions. Reject stale writes to inactive assignments. Keep manual remarks independent per D9. Use IST day boundaries and explicit unknown dates.
