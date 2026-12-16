# Harvest reminder opt-in

The website cutoff banner is live separately. Phone push delivery is NOT enabled by this change.

This module provides a first offer in the installed member app, followed by one further offer after at least seven days and three distinct days of use. It offers no more than twice per browser storage profile. Reloads on the same day do not count as more days. Clearing browser data resets this local preference. It avoids checkout, active fields and open dialogs. My Account retains a manual setting. Permission is requested only on an Enable tap; denied permission suppresses further offers and leads to settings guidance. If local storage is unavailable, automatic offers are suppressed.

## Sender integration required before activation
Load a `window.MFBCutoffPush` adapter before reminder-optin.js, providing:
- `isReady(): Promise<boolean>`: true only when production sender, subscriptions, Monday/Thursday 11:30 UTC schedule and member service worker push/click handlers have been deployed and tested.
- `isSubscribed(): Promise<boolean>`: checks this device's subscription and active server registration; permission alone is insufficient.
- `enable(): Promise<void>`: idempotently registers this device with the sender; reject until acknowledged. Called after permission is granted.
- `disable(): Promise<void>`: stops this device's server registration and push subscription; reject if not confirmed.

Never place signing keys or sender credentials in frontend code. Use authenticated/validated subscription endpoints, device-scoped preferences, no private order/balance data in cutoff notifications, and deduplicate each device/cycle. Expire cutoff pushes at 7 PM IST so delayed reminders are not delivered after cutoff. Do not modify the internal 8:30 PM order acceptance rule. Never identify a member or receive push on a different member's behalf merely from a client-supplied ID.

Without this adapter the module makes no network calls, requests no native permission and shows no automatic prompt. My Account explains that phone reminders are coming soon. Do not add a fake adapter that returns true.

Run `node tests/reminder-optin.cjs`. Real device installation and native permission behaviour require iPhone/Android checks once the sender is connected.
