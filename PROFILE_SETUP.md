# MyFarmBox member profile — workbook connection

Prepared from GitHub commit 7318c4889cb64e8073ad53e8b6921965559316ba.

This update connects My Account to the private **MyFarmBox IN 3.0 - Members Orders and Coins** workbook. It reads Members_3.0, Orders, Coins_Ledger and Bills. Customer data stays in Google Sheets; no exported member, order, billing or bank data belongs in GitHub.

## Activate in this order

1. Open the **existing Apps Script project currently used by the Cloudflare Worker's APPS_SCRIPT_URL**. Confirm it is the deployed order-to-bill service before replacing code. Preserve its Script Properties and any separately maintained files. If your deployed Code.gs has changes that are not in GitHub, merge this update into that copy: the only Code.gs change is the authenticated `memberProfile` action near the start of action_().
2. Add a Script file called **MemberProfile** and paste integrations/order-to-bill/backend/MemberProfile.gs. Update Code.gs with the included version (or the one-line action addition above).
3. Run **configureMemberProfile** once. It sets MEMBER_PROFILE_SHEET_ID to `1LV2VwqV66XF4HavDbS5vhRB65J5cJ4F7CrdR22UdyxU`. The script's deploying Google account must be able to read that private workbook. Do not change MEMBER_SHEET_ID, INVENTORY_SHEET_ID, PRODUCT_SHEET_ID or the service secret for this profile update.
4. Choose **Deploy → Manage deployments → Edit → New version → Deploy** on the existing web-app deployment. Keep its deployment URL. No Cloudflare Worker code change is required for this new authenticated action.
5. Upload the included account/ and assets/ files to the same paths in the MyFarmBox.in repository. Keep all other website files. Use the supplied GitHub patch for review if preferred; it is based on the commit above.
6. Open `/MyFarmBox.in/account/` and sign in with a unique active member email from the new Members_3.0 tab. Check that member's balance and two known orders against Sheets. Test another member to verify separate histories. Mobile OTP works only if already configured and PHONE_LOGIN_ENABLED is YES.

## Profile behavior

- Shows the member's master Coins balance only when a Posted opening entry exists. Pending balances stay “Balance pending”.
- Shows only Orders with that signed-in Member_ID. Unmatched names and ambiguous phone matches never grant access to another member's orders.
- Shows full order IDs, placement date, order value, bill value, Bill minus Order, recorded payment status, matched POS bill number/date, historical balance and confirmed Coins used.
- Blank amounts are not converted to zero. Historical Coins snapshots are not treated as spending.
- Existing-bill conflicts from Bills are shown as “Under review” until resolved; no conflicting amount or difference is presented as confirmed.
- Shows current orders or the latest order first, plus up to five earlier orders with Load more orders. All amounts are converted from sheet INR values to the site's integer subunits.
- Imports no wallet transactions and changes no payment statuses. Recorded payment statuses remain explicitly labelled as awaiting bank verification.
- Shows the delivery address and landmark from the member profile. When the deployed profile permits editing, the existing Edit action opens the address form and map.

## Separate transaction migration

This is a profile connection, not a checkout/ledger migration. The cart and warehouse still use the existing Events backend and its balances. Checkout, Coins credits, POS settlement, and address-edit writes must be migrated and tested against the new workbook separately before presenting the new workbook as the live transaction source. Future orders appear here only once written to its Orders tab.

## Validation

- `node integrations/order-to-bill/tests/member-profile.cjs`
- `node integrations/order-to-bill/tests/backend.cjs`
- `git diff --check`

Tests cover private member filtering, duplicate identity rejection, pending/zero balances, bill conflicts, cents conversion, missing values, pagination and regressions in the existing transaction backend. Live Google sign-in and native browser layout still require the deployment check; a working local Chromium binary was unavailable in the build environment.

## Full Coins transaction list

The compact Account page reads `walletActivity.entries` for the full signed-in member ledger and keeps compatibility with the older `walletActivity.recent` response. The older response is displayed as recent transactions only.

In the existing live Apps Script project, check the authenticated handler returning the Account profile and find the wallet activity object it returns. Add `entries` with the complete newest-first list of that member's posted rows. GitHub's `MemberProfile.gs` shows the change for `Coins_Ledger` and `Code.gs` shows it for the older Events wallet. Apply the small change to the current deployed source. The repository versions predate some live actions, so replacing the entire live script with either repository file can remove features added after this setup.

Use the existing member filter and signed subunits for `change`. Include each posted top-up, debit, refund, adjustment and recorded opening balance that exists in the ledger. Leave existing `recent`, top-up totals and order data in the response. Redeploy a new version of the same Apps Script deployment and verify that two authorised test accounts see only their own transactions, including entries beyond the first eight.
