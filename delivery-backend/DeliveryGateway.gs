/**
 * Read-only gateway for the GitHub-hosted delivery preview.
 * Deploy with the existing delivery viewer and its private Sheets bindings.
 */
function doGet() {
  return deliveryJson_({ ok: false, error: 'Use the Delivery Console in Team Desk.' });
}

function doPost(event) {
  const body = event?.postData?.contents;
  if (typeof body !== 'string' || body.length > 10000) {
    return deliveryJson_({ ok: false, error: 'Invalid delivery request.' });
  }
  let request;
  try {
    request = JSON.parse(body);
  } catch (_) {
    return deliveryJson_({ ok: false, error: 'Invalid delivery request.' });
  }
  if (!request || !Array.isArray(request.args) || request.args.length !== 0) {
    return deliveryJson_({ ok: false, error: 'Invalid delivery request.' });
  }
  if (request.action !== 'deliveryAccess' && request.action !== 'api_getViewerData') {
    return deliveryJson_({ ok: false, error: 'Updates are disabled during the Delivery Console preview.' });
  }
  try {
    if (!hasDeliveryTeamAccess_(request.credential)) {
      return deliveryJson_({ ok: false, error: 'Team Desk session expired or delivery access denied.', code: 'TEAM_ACCESS_DENIED' });
    }
    if (request.action === 'deliveryAccess') {
      return deliveryJson_({ ok: true, mode: 'preview' });
    }
    return deliveryJson_(api_getViewerData());
  } catch (_) {
    return deliveryJson_({ ok: false, error: 'The Delivery Console could not complete this request.' });
  }
}

function hasDeliveryTeamAccess_(credential) {
  if (typeof credential !== 'string' || !credential || credential.length > 8192) return false;

  const response = UrlFetchApp.fetch('https://myfarmbox-sheets-proxy.myfarmbox.workers.dev', {
    method: 'post',
    contentType: 'application/json',
    headers: {
      Authorization: 'Bearer ' + credential,
      Origin: 'https://myfarmbox.in'
    },
    payload: JSON.stringify({ action: 'teamAccess', data: { workspace: 'dashboard' } }),
    followRedirects: false,
    muteHttpExceptions: true
  });
  if (response.getResponseCode() !== 200) return false;
  const body = JSON.parse(response.getContentText());
  const access = body.result;
  return body.ok === true && access?.allowed === true &&
    Array.isArray(access.menus) && access.menus.includes('packing');
}

function deliveryJson_(result) {
  return ContentService.createTextOutput(JSON.stringify(result))
    .setMimeType(ContentService.MimeType.JSON);
}
