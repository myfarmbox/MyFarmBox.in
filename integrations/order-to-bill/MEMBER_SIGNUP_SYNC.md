# Member signup and login dates

The live `MemberSignup.gs` handler created member rows and zero opening entries, but did not populate member signup or login dates. Version 92 of the existing Members 3.0 web app deployment adds these metadata writes on 1 January 2027.

- A completed registration records `Created_At`, `Last_Login_At` and `Updated_At`.
- Authenticated access to an existing active member records `Last_Login_At`, including a resumed session. This is the latest successful account access, not just an explicit Google sign-in.
- Existing creation dates are preserved. Retried registrations use the original opening-entry timestamp and do not create another member or opening entry.
- Metadata writes hold the existing script lock and update individual cells, preserving wallet formulas and other member fields.
- Staff, unknown logins, duplicate identities, inactive members and incomplete registrations do not receive a successful member login stamp. A new Google sign-in still needs to complete the registration form before a member row is created.

Historical blank dates were filled only from existing posted website-signup entries and recorded member sign-ins. Missing evidence was left blank.

`backend/MemberSignup.gs` is the handler copied from the live project with this targeted change. The live project has additional modules maintained separately. Do not replace its entire source with the repository's older `Code.gs`. Future deployments should update only the relevant module and retain the current web app deployment URL.

Validation: `node integrations/order-to-bill/tests/member-signup-sync.cjs`, existing backend and profile tests, and the earlier full registration/recovery regression suite. Production deployment succeeded; a fresh end-to-end member registration requires a member's own authenticated session.
