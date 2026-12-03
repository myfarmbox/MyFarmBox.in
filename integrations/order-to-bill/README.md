# MyFarmBox India store and warehouse staging package

For the new workbook's authenticated account history connection, see [PROFILE_SETUP.md](../../PROFILE_SETUP.md). That profile view is separate from the transaction migration described below.

Updated 29 November 2026. Start with the demo and then configure an isolated staging deployment. This package has not been connected to live member balances or published to GitHub.

## What is included

| Area | Prepared behavior |
| --- | --- |
| Store | Product search, variant selector, basket, delivery address, Coins checkout and order history |
| Membership | Google sign-in wiring, active member lookup, Coins balance and opening reconciliation flag |
| Warehouse | Active farm dropdown, add farm, receive stock, standard Bluetooth weight notifications, order packing, dispatch and 58 mm slip printing |
| Ledger | Single event per order including Coins debit, cancellation refund, receipts, packing deductions and verified manual payment credits |
| Duplicate handling | Request IDs and a script lock around mutations, plus independent state checks for packing and payment references |
| Delivery cycle | Wednesday cutoff for Sunday delivery and Sunday cutoff for Wednesday delivery, 11:59 pm IST |

The web folder is static and can be hosted on GitHub Pages. Private reads and writes pass through an authenticated Cloudflare Worker to an Apps Script service. Apps Script operates on your private Sheets. Cloudflare is an implementation choice in this staging package and requires your own account. Its Worker verifies Google token signatures, issuer and client audience before forwarding the identity. The shared service secret exists only in the Worker and Script Properties.

## Folder guide

- `staging/order-to-bill/` at the repository root contains the website files. The other references to `web/` below refer to this folder.
- `web/config.js` contains public deployment settings and the demo/live switch.
- `web/warehouse.html` is the warehouse connected to the shared store ledger.
- `web/warehouse/` preserves the earlier standalone camera and scale pilot. It has its own local ledger and is a diagnostic demo only.
- `backend/Code.gs` contains the Apps Script service and manual staging setup functions.
- `proxy/` contains the Cloudflare Worker, pinned dependencies and lockfile.
- `tests/backend.cjs` verifies the ledger logic with fake spreadsheets.

## Try the prepared demo

Open `staging/order-to-bill/` on a staging server that serves this branch. Preserve the relative folder paths. Keep `mode` set to `demo`. Serve it over HTTP or HTTPS. Direct `file://` opening cannot load the catalogue JSON.

1. Open the store and add a 250 g Tomato pack.
2. Choose Try a sample membership and enter a sample address.
3. Confirm with MFB Coins. The sample balance starts at 1,000 Coins and becomes 975 Coins.
4. Open Warehouse and choose Open sample warehouse.
5. Select Sample Farm and Tomato, receive 1 kg, and confirm.
6. Confirm packed on that order. Stock becomes 0.75 kg.
7. Mark dispatched, then return to the store and reopen the sample membership to see the order state.

Demo records belong to the browser origin. Another device will have its own sample records. The store and `warehouse.html` share the same demo records on one origin. The older `warehouse/index.html` diagnostic has a separate ledger. Demo sign-in impersonates a sample account only while `mode` is `demo`.

## Run a packing shift

1. Open `warehouse.html`, select the delivery date and click **Print farm consolidation**. The A4 report totals each product by unit across uncancelled orders for that date and excludes member details. Allocate the totals to farms separately when more than one farm supplies a product.
2. On an order, click **Print packing slip** for a 58 mm pick list. Receive stock if needed, and use **Confirm packed** to record the fixed pack quantities against stock.
3. Open **Record weights and bill**, choose an order item and optionally open the camera to confirm the produce visually. For items sold by weight, enter the total actual net kg for the entire line (all packs combined). You can also connect a standard BLE Weight Scale Service device via **Connect Bluetooth scale** and capture a fresh reading. Use Android Chrome on HTTPS and test that the browser actually exposes the device. Count and volume items retain their ordered quantities.
4. Save the bill, then choose **Print saved bill**. Use the operating system or vendor app print service configured for 58 mm paper. If the Bluetooth printer only has a vendor app, save the print view to PDF and check whether that app accepts it. The browser does not send raw Bluetooth printer commands.
5. The original checkout debit determines the bill amount. The measured weight is stored for reference and does not change the debit or deduct additional stock. The printout shows the order total in Coins. Any statutory invoice setup is separate.

## Existing Sheet mapping

| Purpose | Spreadsheet | Tab |
| --- | --- | --- |
| Members | `MEMBER_SHEET_ID` | `Members_3.0` |
| Farm directory | Same member workbook | `FARM` |
| Product catalogue | `PRODUCT_SHEET_ID` | `Products_3.0` |
| New order, Coins and stock event ledger | MyFarmBox India — Staging Orders | `Events` and `Orders_YYYY-MM` |

The app reads member IDs, names, emails, active state, account state and address. Farm dropdown responses expose FarmID and FarmName only. Location, coordinates and WhatsApp remain in the master. New farms append to the existing six FARM columns. The service uses the existing headers and needs their order preserved for new farm writes.

Orders use `Products_3.0.handleId` for product and variant identifiers. These differ from the `PRODUCTS_V2.Product_ID` scheme. Existing orders and existing stock using Product-IDs require an explicit mapping before import. This package does not silently merge those identifiers.

Prices are read from Price INR and expressed as 100 integer subunits per Coin. A 25 Coin order is stored as 2500 subunits. As of 29 November 2026, 18 products and 57 variants meet the storefront rules. Variants require a positive price, a supported unit, an available and active status and a unique variant ID. Review prices and fix duplicate IDs in Products_3.0 before expanding the live assortment. `ml` is normalized to `mL`; packing converts grams to kg and mL to L. Pieces and bunches remain count units.

## Configure an isolated Sheets service

1. Use a private staging Orders workbook, separate from both master workbooks. Keep all spreadsheet IDs in Script Properties.
2. Create a new standalone Apps Script project under the Google account that can access the existing two master workbooks and the new staging workbook.
3. Paste `backend/Code.gs` into Code.gs. In Project Settings, add these Script Properties.

| Property | Initial value |
| --- | --- |
| MEMBER_SHEET_ID | Member and farm workbook ID |
| PRODUCT_SHEET_ID | Product master workbook ID |
| INVENTORY_SHEET_ID | ID of the new staging spreadsheet |
| PROXY_SECRET | A long random private secret used by this service and the Worker |
| STAFF_EMAILS | Comma-separated approved staff Gmail or Workspace email addresses |
| CHECKOUT_ENABLED | `NO` |
| OPENING_RECONCILIATION_APPROVED | `NO` |

4. Run `setupStaging` and complete Google's authorization flow. It creates only the Events tab in the new workbook. It refuses the two known master workbook IDs as an inventory target.
5. Deploy the script as a Web app executing as the deploying owner. For Worker access, the deployment must accept requests without an interactive Google session. The script independently rejects every request missing the configured proxy secret. Check your Workspace policy allows the deployment. Copy the deployment URL ending `/exec`.
6. Keep the deployment URL and service secret in backend configuration. Store neither secret nor member rows in public repository files. In particular, do not put PROXY_SECRET in config.js.
7. Use test copies of member/farm data during staging if new farms and credits need to be exercised against sample accounts. To use copies, set MEMBER_SHEET_ID and PRODUCT_SHEET_ID in Script Properties. Recheck those IDs before production setup.

## Configure Google sign-in and the Worker

1. Create or select your Google Cloud project and configure the OAuth consent screen. Create an OAuth web client for the storefront. Add the exact staging website origin as an authorized JavaScript origin. After publication is chosen, add the final website origin too. The origin contains scheme and host, with no page path.
2. Set `GOOGLE_CLIENT_ID`, `APPS_SCRIPT_URL`, and `ALLOWED_ORIGINS` in `proxy/wrangler.toml`. The origins are a comma-separated exact allowlist. Replace the localhost example with your staging origin before deploying.
3. In `proxy/`, run `npm ci`. Sign into your Cloudflare account using `npx wrangler login`.
4. Set the service secret using `npx wrangler secret put PROXY_SECRET`. Supply the same value privately as the Apps Script property.
5. Run `npm run deploy` and note the returned HTTPS Worker URL.
6. Set `apiUrl` and `googleClientId` in `web/config.js`. Switch `mode` to `live` only on staging after those values are filled.
7. Upload the updated web files and test real Google sign-in. An ordinary member must not be able to open Warehouse. Staff email addresses should be separate from member accounts because staff role is selected first.

The current sign-in path supports verified Gmail and Google Workspace accounts that match a single active row in Members_3.0. Member_ID is the business identity. The existing Auth_User_ID column is not overwritten. Membership requests use this same Google sign-in. Mobile OTP and non-Google email OTP are pending. Google sign-in sessions are held in memory and need signing in again on reload or moving between the store and warehouse pages.

## Coins reconciliation and activation

The new Events ledger is the source of truth for this staged store's orders and Coins. Monthly order tabs show one row per order, grouped by its placement month in IST. They update after checkout, packing, cancellation, dispatch and billing. Use `syncMonthlyOrders` to refresh them from Events or install a time-driven trigger for automatic repair. Keep manual notes outside the generated order columns. This version does not write a second copy to the existing MFB_Coins_Ledger or rewrite Members_3.0 balances after each order. Existing dashboards using those columns need a reporting sync before production. Publishing the same frontend does not provide that reporting sync.

1. Reconcile every active member's current Shopify wallet against the accepted Members_3.0 MFB_Coins_Balance. Resolve missing IDs, negative balances, duplicate emails and duplicate IDs. Document the approved balance source and snapshot time.
2. For a staging test, work with test copies. Set OPENING_RECONCILIATION_APPROVED to YES and run `importOpeningCoins` manually. Repeating the import skips members already imported, allowing a partial run to resume. It never refreshes an existing opening balance.
3. Set CHECKOUT_ENABLED to YES for the isolated staging deployment and place a test order. Verify its debit and order exist in one event row.
4. Test cancellation, duplicate submit, duplicate payment reference, insufficient stock and a non-staff warehouse attempt.
5. Test an order larger than the current wallet balance. A wallet at zero or above can confirm an order if the resulting balance is at least −1,000 MFB Coins. An order that would go below −1,000 is rejected with no debit. Test both the exact limit and a cart just above it. The cart shows the resulting shortfall in an order confirmation dialog. A later order is rejected until verified credits bring the wallet to zero or above. A retry of the original request returns the original confirmation. Verify all three cases with a sample member.
6. At the actual switch, export Shopify members, wallet balances, open orders and historical order references. Pause purchases for the final snapshot and reconcile again against the production ledger. A rehearsal snapshot must not become the production opening without that final reconciliation.

A stock receipt and a packing event are each recorded once. Stock is deducted when the whole order is confirmed packed. Dispatch changes order state only. Confirmed unfilled orders express harvest demand and may exceed stock on hand. Packed cancellations, partial packing, substitutions, waste, returns and stock adjustments need explicit additional workflows before using those operations.

Manual Coins credit is restricted to staff and requires a unique verified payment reference. Automatic payment gateway confirmation and a customer top-up flow remain to be connected. Manual credit is appropriate only after the team verifies the payment externally.

## Cutover review before the domain switch

| Review | Current status |
| --- | --- |
| Search, basket, sample Coins debit, inward, pack and dispatch | Passed in browser demo |
| Backend ledger calculations and retry/state checks | Passed using mocked Sheets |
| Worker compilation and dependency install | Passed local dry run |
| Real Google login and authorization policy | Awaiting OAuth and deployment configuration |
| Real Sheets writes and two-device synchronization | Awaiting staging deployment |
| Full catalogue and prices | Requires completion and review of Products_3.0 |
| Shopify member history and opening Coins | Requires export, ID mapping and reconciliation |
| Existing reporting and Coins dashboards | Reporting sync still required |
| Payment top-up and automatic confirmation | Pending integration |
| Membership requests and staff approval | Implemented for verified Google accounts; live staging test pending |
| Non-member trials and membership invitation | Pending launch scope decision |
| Product photos and official logo | Staging uses text tiles and a wordmark; replace with approved brand assets |
| Shopify-hosted hero photo | Copy to owned assets before removing its source |
| Mobile/email OTP beyond Google login | Pending |
| Actual Bluetooth scale | Requires model-specific device test; standard Weight Scale Service is supported |
| Produce identification | Live rear-camera preview with staff confirmation |
| 58 mm physical printing | Requires printer test |
| Returns, substitutions, partial orders, customer delivery statuses | Pending operational workflow |
| Delivery areas, taxes, shipping charges, minimum order and terms | Confirm and implement applicable rules before launch |
| Domain, redirect rules and rollback | Awaiting chosen repository/staging URL and final approval |

Keep a backup of each master workbook and the deployment settings for each accepted snapshot. Complete the above tests on test accounts before enabling production checkout. When rolling back after real orders exist, reconcile those debits and orders first. Reverting DNS alone does not restore wallet state.

## Development checks

Run `node tests/backend.cjs` from this package root. The test uses fake member and farm data and performs no external writes. It checks opening import retries, staff access, gram and millilitre conversion, duplicate receiving/checkout/packing, cancellation refund, shortage rejection and duplicate credit references.

In `proxy/`, run `npm ci` and `npx wrangler deploy --dry-run` to check the Worker bundle without deployment. Browser acceptance was performed locally with demo data. Real identity verification, Sheets access, network failures across two devices, Bluetooth hardware and physical printing remain part of staging acceptance.

## Official references

- Google Apps Script web app deployment — https://developers.google.com/apps-script/guides/web
- Apps Script lock service — https://developers.google.com/apps-script/reference/lock
- Google ID token validation — https://developers.google.com/identity/gsi/web/guides/verify-google-id-token

## SC588 thermal printer test

The SC588 is sold as an Android Bluetooth printer. Confirm in the printer's Android app that it prints a test receipt, then open a sample packing slip and check whether the app offers an Android print service or PDF import. Check alignment and clipping on the loaded roll before printing member orders. Direct browser Bluetooth printing depends on the printer's Bluetooth profile and command protocol, which have yet to be verified for this model.

## Customer transaction tabs

Run `syncCustomerTransactions` in the configured Apps Script project to create or refresh one staff-facing tab per `Member_ID` in the private Orders workbook. Keep access to this workbook limited to staff who may view member profiles. Tabs are named using the member ID and a stable suffix.

Customer profiles use `Members_3.0!A:M` and `Members_3.0!O:O`. Column O is Location. Column N (MFB_Coins_Balance) is outside the profile field selection. The displayed current MFB Coins balance is calculated from Events after the opening balance is imported. The profile and ledger join directly on Member_ID. Duplicate member IDs stop the rebuild for correction.

The history starts with the store's recorded opening balance and lists checkout debits, verified top-ups and cancellation refunds with the reference, signed amount and running balance. Previous Shopify transactions are represented by the reconciled opening balance. The Events tab remains the source of truth. Set the script property `CUSTOMER_TABS_ENABLED` to `YES` to refresh the affected view on checkout, credit and refund. Run the full sync again after importing opening balances or refreshing legacy profile fields.

## Approve a new membership

1. Keep the member master and Orders workbook restricted to authorised staff. Keep live signup and checkout disabled during public demo testing.
2. Set `MEMBERSHIP_REQUESTS_ENABLED` to `YES` for a private test of signed-in requests. Staff can review `MEMBERSHIP_REQUEST` events in the private Events tab. The Actor column holds the verified email; the payload contains the submitted name.
3. To approve, add the member to `Members_3.0` with a unique Member_ID, the verified email, active status and a numeric zero MFB_Coins_Balance. Leave Legacy_Membership_ID blank for a genuinely new member. Reconcile any existing customer through the migration flow instead.
4. Set `CUSTOMER_TABS_ENABLED` to `YES` and `NEW_MEMBER_ID_TO_ACTIVATE` to the approved ID. Run `activateNewMemberWallet` from Apps Script and clear the ID property afterward. It records the zero opening balance once and refreshes that member's transaction tab. The same steps apply to a genuinely new member added directly by staff.
5. Sign in as that test member, place an order, verify it in the monthly Orders tab and the customer tab, then test a top-up and cancellation. Confirm warehouse access, packing, measured billing and 58 mm printing on the target tablet before cutover.

## Mobile SMS sign-in

1. In Firebase Authentication, enable Phone sign-in in your Firebase project and add `myfarmbox.github.io` to authorised domains. Register the web app for its public Firebase configuration. Set the SMS region policy for the countries you serve and use Firebase fictional numbers for the first test.
2. Set `FIREBASE_PROJECT_ID` in the Worker to that same project ID and redeploy. Keep the existing Google OAuth configuration in place. Add the exact staging origin to the Worker allowlist.
3. In Apps Script set `PHONE_LOGIN_ENABLED` to `YES` and deploy the updated code. Verify every test member has a unique `Mobile_Country_Code` and `Mobile_Number` combination in `Members_3.0`. A full international number in `Mobile_Number` also works. Start with a restricted test member workbook.
4. In `staging/order-to-bill/config.js`, supply `firebasePhone` with the public Firebase web app configuration along with the existing live Worker URL and Google client ID. Test Cart and My Account using the same member's Google account and verified mobile. Both should display the same wallet and orders.
5. Enable billing for real SMS and verify delivery to a real test number on the staging site before announcing the feature. Phone login applies to existing member profiles. A new member can submit a membership request through Google sign-in.

## Delivery address and map pin

1. Configure the browser-restricted Google Maps key in `assets/maps-config.js`. Enable Maps JavaScript API and Geocoding API. Set a JavaScript map ID for production. The Google Maps lookup provides a temporary reference; the app saves the address the member enters and the pin they choose.
2. Update the existing Apps Script deployment to a new version with the included `backend/Code.gs`. The member workbook configured by `MEMBER_SHEET_ID` needs adjacent `Lat_Long` and `Address` columns in `Members_3.0`. Restrict access to both that workbook and the Orders workbook.
3. Upload the changed website files. Keep the existing `staging/order-to-bill/config.js`. Sign in to My Account, choose a pin, enter a sample address and save. Check both member cells and the `DELIVERY_ADDRESS_CHANGED` event in the private `Events` tab. The record contains the time, authenticated actor, Member_ID, and before and after values.
