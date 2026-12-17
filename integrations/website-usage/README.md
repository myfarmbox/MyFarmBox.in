# MyFarmBox website usage

The browser sends anonymous usage events to a separate Cloudflare Worker and D1 database. The reporting script reads aggregates into the existing private activity spreadsheet. Page loading, checkout and sign-in do not wait for analytics.

## What the report measures

- Views of Home, Shop, Cart, Account and Community. The page codes do not include query strings, search terms, fragments or user-supplied text.
- Time with a page visible, paused after one minute without interaction. Reported seconds cover visits that sent duration records and do not measure attention. An abrupt close or offline exit can lose the last batch.
- Install button clicks, browser-confirmed installs where supported, first observed Home Screen opens, and distinct device identifiers seen in either display mode. Browser installs and Home Screen opens are separate measures. A reset or cleared browser storage can create a new identifier.
- Sessions that reached Cart, started checkout and finished checkout successfully, based on the site's received checkout result.
- Verified fresh and resumed sign-ins, only after the current production authentication Worker calls the server-to-server hook. Browsing events stay separate from account IDs.

The public collector accepts allowlisted events and checks origins. It receives no member identity, emails, phones, query strings, form values, payment details or IP fields. The browser respects Global Privacy Control and Do Not Track. Raw usage events and sign-in detail expire after 90 days. Aggregate spreadsheet rows stay for historical comparison. The private reporting workbook must remain restricted to authorised staff.

## Deployment

1. From this directory, create the D1 database with Wrangler, put its ID in `wrangler.toml`, and apply `schema.sql` to the remote database. The Worker uses its dedicated workers.dev address. Set separate random Worker secrets `USAGE_REPORT_TOKEN` and `USAGE_SIGNIN_TOKEN` with at least 32 bytes of entropy. Bind the `USAGE_LIMITER` rate limiter before rollout. It uses Cloudflare’s connecting IP transiently as a rate-limit key, without storing it in the report or event data. Deploy with `ENABLED=false` initially.
2. To capture verified sign-ins, add `verified-signin.mjs` to the **currently deployed** authentication Worker. Set `USAGE_SIGNIN_URL=https://myfarmbox-website-usage.myfarmbox.workers.dev/verified-signin` and the shared sign-in token there. Call `reportVerifiedSignIn(ctx, env, entry)` after successful authentication. Use the authenticated member ID for a member or a stable server-generated opaque staff reference. Use a stable event reference per successful sign-in and, if logging resumed sign-ins, one per verified resume per session/day. Do not count token refreshes, every API request, or unsuccessful attempts. Use the current deployed Worker as the source. The older proxy in this repository does not include the production member session flow.
3. Install `WebsiteUsageReport.gs` in the authorised Apps Script project. Set `USAGE_REPORT_SHEET_ID` to the private Activity Logs workbook and `USAGE_REPORT_TOKEN` to the matching token. Run `installWebsiteUsageReport` to create the Website_Usage and Website_SignIns tabs and refresh daily data each hour. The two days adjacent to the reporting boundary are synced again on every run.
4. Enable ingestion and opt in a staging copy of the website with `<meta name="mfb-usage-endpoint" content="https://myfarmbox-website-usage.myfarmbox.workers.dev/collect">`. When ready, add the same tag to the Home, Products, Cart, Account and Community pages and bump the member app script asset versions. Bump the Cart page's shared member script version for the checkout events.
5. Check a visit on regular mobile web and an opening from an actual iPhone Home Screen. Confirm the daily reports and, separately, the verified sign-in hook. Compare Shop and Cart loading to the current production pages before enabling site-wide. To pause collection, turn off `ENABLED` and remove the meta tags.

Local checks: `node --test integrations/website-usage/usage.test.mjs` with Node 22 or later. The Apps Script report never publishes a web endpoint and does not require republishing the storefront's Apps Script web app.
