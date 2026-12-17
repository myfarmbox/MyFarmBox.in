// Reporting views of Events. This file does not write to the ledger.
const ACTIVITY_LOG_HEADER = [
  "Event ID", "Recorded at (IST)", "Action", "Member ID", "Order ID", "Team actor", "Coins change",
];
const ACTIVITY_LOG_ACTIONS = {
  MEMBERSHIP_REQUEST: ["Members_Log", "Membership requested"],
  MEMBER_REGISTERED: ["Members_Log", "Membership registered"],
  ORDER: ["Members_Log", "Order placed"],
  DELIVERY_ADDRESS_CHANGED: ["Members_Log", "Address change recorded"],
  MEMBER_DETAILS_CHANGED: ["Members_Log", "Member details change recorded"],
  WHATSAPP_CONSENT_CHANGED: ["Members_Log", "WhatsApp preference changed"],
  TOPUP_REQUESTED: ["Members_Log", "Coins top-up requested"],
  TOPUP_PAYMENT_REPORTED: ["Members_Log", "Top-up payment reported"],
  OPENING_COINS: ["TeamDesk_Log", "Opening Coins recorded"],
  CREDIT: ["TeamDesk_Log", "Coins credited"],
  PACK: ["TeamDesk_Log", "Order packed"],
  BILL: ["TeamDesk_Log", "Order billed"],
  DISPATCH: ["TeamDesk_Log", "Order dispatched"],
  CANCEL: ["TeamDesk_Log", "Order cancelled"],
  RECEIVE: ["TeamDesk_Log", "Stock received"],
  REFUND: ["TeamDesk_Log", "Refund recorded"],
};

function activityLogText_(value) {
  if (typeof value !== "string" && typeof value !== "number") return "";
  const text = String(value).trim();
  return /^[=+@-]/.test(text) ? "'" + text : text;
}

function activityLogRecord_(event) {
  if (!Object.hasOwn(ACTIVITY_LOG_ACTIONS, event.type)) return null;
  const [tab, action] = ACTIVITY_LOG_ACTIONS[event.type];
  const recordedAt = new Date(event.at);
  if (!Number.isFinite(recordedAt.getTime())) return null;
  const data = event.data;
  let coins = "";
  if (event.type === "ORDER" && Number.isSafeInteger(data.total)) coins = -data.total / 100;
  if (["CREDIT", "OPENING_COINS", "REFUND"].includes(event.type) && Number.isSafeInteger(data.amount)) {
    coins = data.amount / 100;
  }
  if (event.type === "CANCEL" && Number.isSafeInteger(data.refund)) coins = data.refund / 100;
  const actor = tab === "TeamDesk_Log" && !/^phone:/i.test(String(event.actor ?? "")) ? event.actor : "";
  return {
    tab,
    values: [
      activityLogText_(event.id),
      Utilities.formatDate(recordedAt, "Asia/Kolkata", "yyyy-MM-dd HH:mm:ss"),
      action,
      activityLogText_(data.member),
      activityLogText_(event.type === "ORDER" ? event.id : data.order),
      activityLogText_(actor),
      coins,
    ],
  };
}

function activityLogTab_(book, name) {
  const sheet = book.getSheetByName(name) || book.insertSheet(name);
  const header = sheet.getRange(1, 1, 1, ACTIVITY_LOG_HEADER.length);
  if (sheet.getLastRow() === 0) {
    header.setValues([ACTIVITY_LOG_HEADER]).setFontWeight("bold");
    sheet.setFrozenRows(1);
  } else if (header.getValues()[0].join("\t") !== ACTIVITY_LOG_HEADER.join("\t")) {
    throw new Error("Existing " + name + " tab has a different header");
  }
  return sheet;
}

function appendActivityLog_(sheet, rows, batchSize) {
  if (!rows.length) return;
  const count = sheet.getLastRow();
  const tailSize = Math.min(batchSize, count - 1);
  const ids = new Set(tailSize ? sheet.getRange(count - tailSize + 1, 1, tailSize, 1).getValues()
    .map(([id]) => String(id)) : []);
  const pending = rows.filter(([id]) => {
    if (ids.has(id)) return false;
    ids.add(id);
    return true;
  });
  if (!pending.length) return;
  const required = count + pending.length;
  if (sheet.getMaxRows() < required) sheet.insertRowsAfter(sheet.getMaxRows(), required - sheet.getMaxRows());
  sheet.getRange(count + 1, 1, pending.length, ACTIVITY_LOG_HEADER.length).setValues(pending);
}

function syncActivityLogs() {
  const lock = LockService.getUserLock();
  if (!lock.tryLock(1000)) return;
  try {
    const properties = PropertiesService.getScriptProperties();
    const destinationId = properties.getProperty("ACTIVITY_LOG_SHEET_ID");
    if (!destinationId) throw new Error("Set ACTIVITY_LOG_SHEET_ID to the private reporting workbook");
    const source = eventsSheet_();
    const sourceId = source.getParent().getId();
    if (destinationId === sourceId) throw new Error("Use a separate reporting workbook");
    const sourceKey = sourceId + ":" + source.getSheetId();
    const checkpoint = JSON.parse(properties.getProperty("ACTIVITY_LOG_CHECKPOINT") || "null");
    const last = source.getLastRow();
    if (checkpoint && (checkpoint.source !== sourceKey || checkpoint.destination !== destinationId ||
        checkpoint.row > last || String(source.getRange(checkpoint.row, 1).getValue()) !== checkpoint.id)) {
      throw new Error("The log source or destination changed. Check the existing tabs before resetting the checkpoint.");
    }

    const workbook = SpreadsheetApp.openById(destinationId);
    const tabs = {
      Members_Log: activityLogTab_(workbook, "Members_Log"),
      TeamDesk_Log: activityLogTab_(workbook, "TeamDesk_Log"),
    };
    const batchSize = 500;
    const from = checkpoint?.row + 1 || 2;
    for (let row = from; row <= last && row < from + batchSize * 8; row += batchSize) {
      const rows = source.getRange(row, 1, Math.min(batchSize, last - row + 1), 6).getValues();
      const groups = { Members_Log: [], TeamDesk_Log: [] };
      for (const [id, at, actor, type, , payload] of rows) {
        if (!id || !Object.hasOwn(ACTIVITY_LOG_ACTIONS, type)) continue;
        const event = activityLogRecord_({ id, at, actor, type, data: JSON.parse(payload) });
        if (event) groups[event.tab].push(event.values);
      }
      for (const name of Object.keys(tabs)) appendActivityLog_(tabs[name], groups[name], batchSize);
      SpreadsheetApp.flush();
      properties.setProperty("ACTIVITY_LOG_CHECKPOINT", JSON.stringify({
        source: sourceKey, destination: destinationId, row: row + rows.length - 1, id: String(rows.at(-1)[0]),
      }));
    }
  } finally {
    lock.releaseLock();
  }
}

function installActivityLogSync() {
  syncActivityLogs();
  const exists = ScriptApp.getProjectTriggers().some(trigger => trigger.getHandlerFunction() === "syncActivityLogs");
  if (!exists) ScriptApp.newTrigger("syncActivityLogs").timeBased().everyMinutes(5).create();
}
