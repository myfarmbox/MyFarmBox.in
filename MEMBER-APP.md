# MyFarmBox member app
The member PWA uses the existing Products, Cart and Account pages and backend. Install from the member page footer, Chrome's install action or Safari Share > Add to Home Screen. The existing Operations Dashboard PWA is unchanged.

## Updates and data
No offline data or asset cache is created. Member page navigations and JavaScript/CSS go to the network with no-store. API calls, mutations, authentication and existing basket storage are untouched. Future website deployments appear on navigation/reopen/refresh, subject to the hosting deployment completing. Already open pages are not forcibly reloaded, preserving forms and payment flows. This does not introduce server push or change existing backend data-refresh intervals.

Offline navigation shows a connection page; it never queues orders or payments. Existing tabs can show their last loaded contents until refreshed; the offline indicator asks members to reconnect.

## Files and checks
Run `node tests/member-pwa.cjs`. Device installation, Google sign-in in standalone mode and physical printer behaviour should also be checked on the team's actual devices. PWA installation does not add native printer access or push notifications.

## Rollback
Remove the member-app script/stylesheet/manifest links from the five member HTML pages and unregister only the worker whose script URL is /member-app-sw.js. Do not unregister /dashboard/sw.js or clear member local/session storage. The worker keeps no caches to remove. Keep its file available for already installed clients until migration is complete.
