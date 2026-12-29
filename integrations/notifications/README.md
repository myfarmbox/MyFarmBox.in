# MyFarmBox notifications

Owner dashboard: https://myfarmbox.in/notifications/

Website announcements and standards-based phone push share an owner-only composer, preview, test device, delivery history, expiry and stop action. The existing authenticated proxy verifies Team Desk owner access and member registration. No client-supplied member identity is trusted. Only public announcements should be sent; no account balances or private order information belong in notifications.

The notification Worker is separate from checkout and billing. Its AUTH service binding targets only myfarmbox-sheets-proxy, which continues to verify the original Google/member credentials and owner permissions. D1 stores device subscriptions, hashed device capabilities, campaigns, recipient state and server-only VAPID keys. Initial owner dashboard access runs idempotent setup; VAPID keys are generated on the server and are never returned to the frontend. Keep the D1 database when redeploying. Replacing its signing keys invalidates existing subscriptions.

Member enable/disable controls are under My Account → Harvest reminders. iPhone/iPad require Home Screen installation on supported OS versions. Members must grant notification permission. Owner test devices are excluded from member broadcasts. Website announcements load independently after page load, refresh every minute and disappear on expiry. Checkout and billing do not await them.

The cutoff template is manual: Monday and Thursday before 7 PM IST, expiring at 7 PM. No recurring cutoff campaign is enabled. The one-minute cron processes only messages the owner has already sent. Each batch handles at most 30 devices; larger broadcasts continue over subsequent minutes. Explicit 429 / 5xx responses retry up to three attempts. Ambiguous network failures are marked unconfirmed and are not automatically replayed. Accepted means accepted by the push service, not read by a member. A stop action removes website announcements and cancels queued recipients, but cannot recall alerts already accepted by a push service.

Build: `npm ci && npm run build` in this directory. Deploy the bundled Worker with the existing DB binding in wrangler.toml and the one-minute cron. Run `npm test` (Node 24) plus the root reminder-optin and member-pwa checks. Real iPhone/Android permission, arrival and tap behavior still need a device check after activation.
