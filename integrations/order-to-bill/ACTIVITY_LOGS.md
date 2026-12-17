# MyFarmBox activity logs

Use one private Google spreadsheet for the `Members_Log` and `TeamDesk_Log` tabs. These are reporting views of the existing `Events` ledger.

| Tab | Recorded actions |
| --- | --- |
| Members_Log | Membership, order placement, address or profile changes, WhatsApp preference changes and top-up requests when the application writes a matching event |
| TeamDesk_Log | Opening Coins, credits, stock inward, packing, billing, dispatch, cancellations and refunds when the application writes a matching event |

Both tabs show an event ID, time in IST, action, member ID, order ID, team actor where applicable and signed Coins change where the event provides one. Address text, coordinates, phone numbers, bank references and raw event payloads are omitted. Team actor emails are included when they are recorded in the ledger. A request or address journal entry records that step, even if the full business process is still pending.

## Activate the report

1. Create or choose a private reporting workbook and limit access to authorised staff. Both tabs are accessible to anyone with workbook access.
2. Add `backend/ActivityLogs.gs` as a new file in the live Apps Script project that owns the correct `Events` ledger. Confirm its `eventsSheet_()` helper returns the original six-column ledger headed Event_ID, Created_At, Actor, Type, Request_Key and Payload_JSON. Keep the current deployment code and script properties.
3. Set the script property `ACTIVITY_LOG_SHEET_ID` to the reporting spreadsheet ID. Run `installActivityLogSync` once as its owner and grant the requested permissions. The function synchronises existing ledger rows and sets up a five-minute trigger for new records. Larger histories continue backfilling on subsequent runs. This reporting function runs through the installed trigger and does not need a new storefront web app deployment.
4. Verify a known member order and a Team Desk event against the source. Use filter views for sorting and filtering. Keep generated rows and headers intact so the event ID checkpoint can recover from retries.

The tabs include recorded events only. Sign-ins, page views, cart drafts, direct spreadsheet edits and actions in other systems need their own event source if you want them included. Confirm the event types written by the current Apps Script project before expecting any optional workflows, such as WhatsApp consent, to appear in the report.
