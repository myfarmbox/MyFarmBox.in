# Harvest updates and reminder opt-in

Phone sender: `integrations/notifications/worker.mjs`; owner dashboard: `/notifications/`.

The adapter `assets/notifications.js` loads before `assets/reminder-optin.js`. It advertises readiness only after the live service provides its public signing key and the page has authenticated registration support. My Account retains manual enable/disable. Installed account/cart pages may offer opt-in at most twice, with the existing seven-day / three-use-day cooldown. Permission is requested only on a member tap. Only registered members can register; Team Desk owner test devices use a separate owner-only route and are excluded from broadcasts.

Installation alone is not a subscription. isSubscribed checks native permission, the browser subscription and the server's active registration. Disabling first deactivates the server record, then unsubscribes the browser. Website announcements require no phone permission.

The dashboard's cutoff template is for manual sending on Monday / Thursday before 7 PM IST, with expiry at 7 PM. Automatic recurring phone reminders are not enabled. The internal order acceptance rule is unchanged. Notifications are public harvest updates only, with no member-specific account data.

Run `node tests/reminder-optin.cjs`, `node tests/member-pwa.cjs` and the notification integration tests. Verify permission and arrival on actual iPhone and Android devices after activation.
