# Harvest reminders

The member app can send phone reminders starting at 5 PM IST on Mondays and Thursdays. The message gives the public 7 PM cutoff and Wednesday or Sunday delivery. Tapping it opens Harvest. The website cutoff banner runs independently from 5 to 7 PM IST.

Members can enable or disable reminders under My Account in the installed app. The first offer requires the active push-capable service worker and a live sender. A second offer can appear after seven days and three distinct days of use. The phone permission prompt opens from the member's tap. The app stores a random device credential locally. The sender stores its hash, the push subscription and delivery status. It receives no member, order or wallet details.

## Cloudflare pilot

The dedicated Worker lives in `integrations/harvest-push`. Deploy it from that directory. It uses the `push.myfarmbox.in` custom domain, which requires the MyFarmBox zone in the Cloudflare account.

1. Run `npm ci` and `npx wrangler d1 create myfarmbox-harvest-push`. Set the resulting database ID in `wrangler.toml`. Run `npx wrangler d1 execute myfarmbox-harvest-push --remote --file=schema.sql`.
2. Generate signing keys once with `npx web-push generate-vapid-keys --json`. Put both keys in the Worker via `npx wrangler secret put VAPID_PUBLIC_KEY` and `npx wrangler secret put VAPID_PRIVATE_KEY`. Set `VAPID_SUBJECT` to a monitored `mailto:` address. Set `PUSH_ADMIN_TOKEN` and `PUSH_PILOT_CODE` to separate random values, each with at least 32 bytes of entropy and using URL-safe characters. Use `wrangler secret put` for each value. Keep signing keys and credentials out of Git.
3. Deploy with `npx wrangler deploy` in `pilot` mode. Publish the member-side changes to GitHub Pages. On the test iPhone, open the Home Screen app and go to **My Account → Harvest reminders → Team notification test**. Enter the pilot code and tap **Enable reminders**. If the old service worker is still active, close any existing MyFarmBox tabs and the Home Screen app, then reopen it.
4. Copy the device test code from the settings, close the app and have an operator run the command below using the private admin token. Check the phone receives the notification and opens Harvest on tap. Repeat on Android, then verify turning reminders off removes the device from the sender.

```sh
curl --fail-with-body -X POST \
  -H "Authorization: Bearer ${MFB_PUSH_ADMIN_TOKEN}" \
  "https://push.myfarmbox.in/test/${MFB_PUSH_DEVICE_CODE}"
```

A successful response means the push provider accepted the test. Confirm actual receipt on the phone.

## Enable scheduled reminders

Change `PUSH_MODE` from `pilot` to `live` and redeploy the Worker after the pilot. Pilot subscriptions are excluded from the schedule. Testers can opt in again as members.

The UTC schedule starts at 11:30 UTC (5 PM IST), processes up to 30 devices every five minutes and stops before the 7 PM cutoff. Concurrent runs claim devices in D1 to avoid sending each cycle twice. The sender retries transient failures in later batches, removes expired subscriptions and gives every notification a lifetime ending at cutoff. To pause all sends, change `PUSH_MODE` to `off` and redeploy.

Local checks: `node tests/member-pwa.cjs`, `node tests/reminder-optin.cjs`, and `node integrations/harvest-push/worker.test.mjs` after installing the sender dependencies.
