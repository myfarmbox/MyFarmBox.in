// Private reporting only. Production secrets belong in Script Properties.
function syncWebsiteUsage() {
  const lock = LockService.getUserLock();
  if (!lock.tryLock(1000)) return;
  try {
    const properties = PropertiesService.getScriptProperties();
    const token = properties.getProperty("USAGE_REPORT_TOKEN");
    const destinationId = properties.getProperty("USAGE_REPORT_SHEET_ID");
    if (!token || !destinationId) throw new Error("Configure the website usage report properties.");
    const book = SpreadsheetApp.openById(destinationId);
    const usage = websiteUsageTab_(book, "Website_Usage", ["Date (IST)", "Surface", "Page", "Measure", "Count"]);
    const signins = websiteUsageTab_(book, "Website_SignIns", ["Event ID", "Recorded at (IST)", "Role", "Account reference", "Sign-in type"]);
    const stamp = ms => Utilities.formatDate(new Date(ms), "Asia/Kolkata", "yyyy-MM-dd");
    const now = Date.now();
    const days = [stamp(now - 86400000), stamp(now)];
    const usageRows = [], signinRows = [];
    for (const day of days) {
      const response = UrlFetchApp.fetch("https://myfarmbox-website-usage.myfarmbox.workers.dev/daily?day=" + day, {
        headers: { Authorization: "Bearer " + token },
        muteHttpExceptions: true, followRedirects: false,
      });
      if (response.getResponseCode() !== 200) throw new Error("Usage report unavailable for " + day);
      const report = JSON.parse(response.getContentText());
      if (report.day !== day || report.signinsTruncated) throw new Error("Incomplete usage report for " + day);
      for (const row of report.pages) {
        usageRows.push([day, row.surface, row.page, "Page views", row.views],
          [day, row.surface, row.page, "Active seconds", row.active_seconds],
          [day, row.surface, row.page, "Visits measured for active time", row.measured_visits]);
      }
      const funnelLabels = {
        page_view: "Sessions that reached Cart", install_click: "Install button clicks",
        install_confirmed: "Browser-confirmed installs", first_home_screen: "First observed Home Screen opens",
        checkout_started: "Sessions with checkout started", checkout_completed: "Sessions with checkout completed",
      };
      for (const row of report.funnels) {
        const label = funnelLabels[row.event];
        if (!label) continue;
        const count = ["install_click", "install_confirmed", "first_home_screen"].includes(row.event)
          ? row.events : row.sessions;
        usageRows.push([day, row.surface, "", label, count]);
      }
      for (const row of report.devices) usageRows.push([day, row.surface, "", "Observed devices", row.devices]);
      for (const entry of report.logins) {
        signinRows.push([entry.id, Utilities.formatDate(new Date(entry.ts), "Asia/Kolkata", "yyyy-MM-dd HH:mm:ss"),
          entry.role, entry.subject, entry.kind]);
      }
    }
    websiteUsageMerge_(usage, usageRows, row => row.slice(0, 4).join("|"), row => !days.includes(row[0]));
    websiteUsageMerge_(signins, signinRows, row => String(row[0]), row => Date.parse(String(row[1]).replace(" ", "T") + "+05:30") >= now - 90 * 86400000);
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
}

function websiteUsageTab_(book, title, headers) {
  const sheet = book.getSheetByName(title) || book.insertSheet(title);
  const range = sheet.getRange(1, 1, 1, headers.length);
  if (!sheet.getLastRow()) {
    range.setValues([headers]).setFontWeight("bold");
    sheet.setFrozenRows(1);
  } else if (range.getValues()[0].join("|") !== headers.join("|")) {
    throw new Error("Unexpected header in " + title);
  }
  return sheet;
}

function websiteUsageMerge_(sheet, incoming, key, keep) {
  const last = sheet.getLastRow(), width = 5;
  const existing = last > 1 ? sheet.getRange(2, 1, last - 1, width).getValues() : [];
  const records = new Map(existing.filter(row => row[0] && keep(row)).map(row => [key(row), row]));
  for (const row of incoming) records.set(key(row), row);
  const values = [...records.values()];
  const missing = values.length + 1 - sheet.getMaxRows();
  if (missing > 0) sheet.insertRowsAfter(sheet.getMaxRows(), missing);
  if (values.length) {
    const plainTextColumns = sheet.getName() === "Website_SignIns" ? 5 : 4;
    sheet.getRange(2, 1, values.length, plainTextColumns).setNumberFormat("@");
    sheet.getRange(2, 1, values.length, width).setValues(values);
  }
  if (last - 1 > values.length) sheet.getRange(values.length + 2, 1, last - 1 - values.length, width).clearContent();
}

function installWebsiteUsageReport() {
  syncWebsiteUsage();
  if (!ScriptApp.getProjectTriggers().some(trigger => trigger.getHandlerFunction() === "syncWebsiteUsage")) {
    ScriptApp.newTrigger("syncWebsiteUsage").timeBased().everyHours(1).create();
  }
}
