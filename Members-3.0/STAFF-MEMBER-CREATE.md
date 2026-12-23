# Manual member creation

This is an additive module for the **existing live Members 3.0 Apps Script project**. Do not replace its Code.gs with the older integration baseline in this repository.

The team form creates an active member with an automatically generated `MFBIN-######` ID, zero bags, and a Posted zero Opening Balance in Coins_Ledger. Login email, alternate phone, map link, coordinates and internal notes are optional. Website Google login requires the matching email. Marketing messages are not sent and WhatsApp consent is not assumed.

## Activate the service

1. Add `StaffMemberCreate.gs` to the live project.
2. In the live `actionImpl_(action, data, email)` router, immediately after `if (!email) throw Error(...)` and **before** the call to `teamAccessRequireAction_`, add:

   ```js
   if (["staffMemberCreateBoot", "staffMemberCreate"].includes(action))
     return staffMemberCreateAction_(action, data, email);
   ```

   The module performs its own server permission check using `teamAccessFor_`: the account must be allowed and either an owner or assigned the Members workspace. This placement lets the existing TeamAccess action allowlist stay unchanged.

3. Existing Script Properties must point `MEMBER_PROFILE_SHEET_ID` to the active member/order/Coins workbook and have `SHEET_ORDER_FLOW_ENABLED=TRUE`. The module checks these properties and required headers; do not change the workbook settings to activate it.
4. Update the **existing** web-app deployment: Manage deployments → Edit → New version → Deploy. Preserve the API URL and access settings.
5. Merge/deploy the matching Members form changes. The Add member action checks `staffMemberCreateBoot` before enabling Save, so an unavailable service cannot create records.

## Storage and retries

The source of truth is the configured `Members_3.0` tab plus `Coins_Ledger`. Existing member rows and balances are not modified. Name, email, phone, address and delivery fields use the existing columns. Phone and email are checked against active **and inactive** records to avoid creating duplicate people.

The first authorized save creates an internal `Team_Member_Creations` journal in the same workbook. It records request ID, actor, allocated member ID, creation timestamp, normalized payload and status. A script lock serializes creation; retries preserve the request and recover an unfinished row/ledger write. The member is first reserved inactive and becomes active only after its zero Opening Balance is posted. No payment or positive Coins credit is recorded.

The browser retains an uncertain request in sessionStorage for that staff identity. Retry the same request rather than submitting the person again. If an existing member is found, open that record instead of creating a new ID. Corrected validation errors do not reserve a member.

## Checks

```sh
node Members-3.0/staff-member-create.test.cjs
node members/member-create.test.cjs
```

The UI checks require the development-only `linkedom` package. Tests use in-memory Sheets and mocked API responses; they never create a live member.
