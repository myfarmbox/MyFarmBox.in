# Bill Payments sharing

`bill-payments/bill-sharing.js` creates a copyable member message from the staff-only `billPaymentsBoot` response. It includes ordered and packed quantities, saved line values, original order value, final bill value, revision and any return credits. Missing quantities stay “Not recorded”; zero quantities stay zero. It performs no payment, wallet or messaging mutations.

The live `BillPayments.gs` response includes `sharing:billSharingDetails_(o)` in each returned order. The helper in `backend/BillSharing.gs` mirrors the function appended to live `BillPayments.gs`; install it only once. The change was deployed to the existing web app as version 87 on 31 December 2026. The previous deployment was version 86.

“Received quantity” was clarified as the quantity in the member order, so the message labels it “Ordered”. Farm intake quantities are not part of this member message. The reserved `received` response field is unused by the preview.

Run `node tests/bill-sharing.cjs` and `node bill-payments/quick-payment-ui.test.cjs` from the repository root.
