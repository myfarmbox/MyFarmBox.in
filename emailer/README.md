# Team Desk Emailer

Owner dashboard: https://myfarmbox.in/emailer/

Live Members 3.0 deployment version 91 includes `Members-3.0/Emailer.gs` and an additive route in `actionImpl_`, before the existing TeamAccess action allowlist:

```js
if (["emailerBoot","emailerPreview","emailerDetails","emailerHistory","emailerImagePart","emailerExclude","emailerSend","emailerTest","emailerCancel","emailerRetry"].includes(action))
  return emailerAction_(action, data, email);
```

The module checks `teamAccessFor_` for owner permission on every action. Do not replace the live Code.gs with the older integration baseline. `flowBook_` and `MEMBER_PROFILE_SHEET_ID` refer to the existing private operational workbook. First owner access creates four private Emailer tabs and a one-minute `processEmailerQueue` trigger. No email is queued merely by opening the dashboard or viewing a preview.

Each selected unique email address receives its own Gmail message from the existing verified `health@myfarmbox.in` alias. The image uses CID inline content; no CC/BCC or ordinary image attachments are added. Preview HTML is rendered by the same backend template and placed in a sandboxed iframe. User copy is escaped, with line breaks preserved. Header and footer include 100% Natural Produce. The footer unsubscribe link opens an email request; the owner processes replies using Exclude future updates in recipient history. Existing Email_Opt_Out and explicit negative Email_Marketing_Consent values are honored.

PNG/JPEG uploads are resized in the browser and limited to 1 MB. They are transferred in 16,000-character chunks through the existing proxy, avoiding its 24,000-character request limit. Images stay in private Sheets rather than a public image host. Draft upload chunks are retained in Emailer_Images. No automated retention cleanup is installed.

Campaigns activate only after payload, all image chunks and recipient rows are saved. A request ID prevents the same submission from queueing twice. Sending marks each recipient before invoking Gmail. Ambiguous Gmail failures are shown as Review send and are never replayed automatically. Check Gmail Sent before a manual resend. Failed preflight rows can be retried; queued rows can be stopped. Already sent mail cannot be recalled. Member email changes and exclusions are rechecked before delivery.

Each minute handles at most 10 messages or 40 seconds of work. The worker leaves 50 of the available daily recipient quota for transactional mail. Larger campaigns remain queued until quota is available. Sent indicates acceptance by Gmail, not recipient delivery or opening. Gmail bounce processing and read tracking are not implemented.

Validation: `node tests/emailer.cjs` plus JS syntax checks. Tests mock Sheets/Gmail and send nothing. Live owner access, sender availability, member loading, select/deselect, quota display and branded preview were checked after deployment. No live campaign or test email was sent during installation.
