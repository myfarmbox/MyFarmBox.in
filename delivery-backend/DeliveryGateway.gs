/**
 * Entry points for the GitHub-hosted console. Use a separate Apps Script
 * project with the delivery functions and bindings from the current console.
 */
function doGet() {
  return deliveryJson_({ ok: false, error: 'Use the Delivery Console in Team Desk.' });
}

function doPost(event) {
  let request;
  try {
    request = JSON.parse(event.postData.contents);
  } catch (_) {
    return deliveryJson_({ ok: false, error: 'Invalid delivery request.' });
  }

  if (!request || typeof request.action !== 'string' || !Array.isArray(request.args)) {
    return deliveryJson_({ ok: false, error: 'Invalid delivery request.' });
  }

  const actions = {
    api_getViewerData,
    api_getDriversForLogin,
    api_driverLoginByPin,
    api_logoutDriver,
    api_getDriverData,
    api_updateDelivery,
    api_upsertDriverLocation
  };
  const accessCheck = request.action === 'deliveryAccess';
  if (!accessCheck && !Object.prototype.hasOwnProperty.call(actions, request.action)) {
    return deliveryJson_({ ok: false, error: 'Unknown delivery action.' });
  }

  try {
    if (!hasDeliveryTeamAccess_(request.credential)) {
      return deliveryJson_({ ok: false, error: 'Team Desk session expired or delivery access denied.', code: 'TEAM_ACCESS_DENIED' });
    }

    const live = PropertiesService.getScriptProperties().getProperty('DELIVERY_GITHUB_MODE') === 'live';
    if (accessCheck) {
      return deliveryJson_({ ok: true, mode: live ? 'live' : 'preview' });
    }
    if (!live && request.action !== 'api_getViewerData') {
      return deliveryJson_({ ok: false, error: 'Updates are disabled during the Delivery Console preview.' });
    }

    return deliveryJson_(actions[request.action].apply(null, request.args));
  } catch (error) {
    if (/session expired|login required/i.test(String(error.message))) {
      return deliveryJson_({ ok: false, error: 'Driver session expired. Sign in as a driver again.' });
    }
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
