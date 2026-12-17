const COINS_OVERDRAFT_LIMIT = 1000 * 100;

function properties_() {
  return PropertiesService.getScriptProperties();
}
function masterId_() {
  return text_(properties_().getProperty("MEMBER_SHEET_ID"), 120);
}
function productId_() {
  return text_(properties_().getProperty("PRODUCT_SHEET_ID"), 120);
}
function rows_(id, tab) {
  const sheet = SpreadsheetApp.openById(id).getSheetByName(tab);
  if (!sheet) throw new Error("Missing tab " + tab);
  const values = sheet.getDataRange().getValues();
  const headers = values.shift().map(String);
  return values
    .filter((row) => row.some((value) => value !== ""))
    .map((row) => Object.fromEntries(headers.map((key, i) => [key, row[i]])));
}
function yes_(value) {
  return /^(yes|true|1)$/i.test(String(value));
}
function text_(value, limit) {
  const result = String(value || "").trim();
  if (!result || result.length > limit)
    throw new Error("Missing or invalid text field");
  return result;
}
function number_(value, min, max) {
  const result = Number(value);
  if (!Number.isFinite(result) || result < min || result > max)
    throw new Error("Invalid quantity or amount");
  return result;
}
function stockQuantity_(value) {
  const result = number_(value, 0.001, 1000000);
  if (Math.abs(result * 1000 - Math.round(result * 1000)) > 0.00001)
    throw new Error("Use up to three quantity decimals");
  return Math.round(result * 1000) / 1000;
}
function money_(value) {
  return Math.round(number_(value, 0, 10000000) * 100);
}
function eventsSheet_() {
  const id = properties_().getProperty("INVENTORY_SHEET_ID");
  if (!id) throw new Error("Set INVENTORY_SHEET_ID and run setupStaging");
  const sheet = SpreadsheetApp.openById(id).getSheetByName("Events");
  if (!sheet) throw new Error("Run setupStaging");
  return sheet;
}
function events_() {
  const sheet = eventsSheet_();
  if (sheet.getLastRow() < 2) return [];
  return sheet
    .getRange(2, 1, sheet.getLastRow() - 1, 6)
    .getValues()
    .map((row) => ({
      id: row[0],
      at: row[1],
      actor: row[2],
      type: row[3],
      key: row[4],
      data: JSON.parse(row[5]),
    }));
}
function append_(actor, type, key, data) {
  const event = {
    id: Utilities.getUuid(),
    at: new Date().toISOString(),
    actor,
    type,
    key,
    data,
  };
  const sheet = eventsSheet_();
  sheet
    .getRange(sheet.getLastRow() + 1, 1, 1, 6)
    .setValues([[event.id, event.at, actor, type, key, JSON.stringify(data)]]);
  SpreadsheetApp.flush();
  return event;
}
// The event ledger owns the order and debit. Monthly tabs are repairable views.
function syncOrderMonth_(month, events) {
  const ss = SpreadsheetApp.openById(properties_().getProperty("INVENTORY_SHEET_ID"));
  const name = "Orders_" + month;
  const sheet = ss.getSheetByName(name) || ss.insertSheet(name);
  const header = ["Order_ID", "Placed_At_IST", "Delivery_Date", "Member_ID",
    "Member_Name", "Address", "Status", "MFB_Coins", "Items", "Bill_ID"];
  const rows = orders_(events).filter((order) => orderMonth_(order.at) === month)
    .map((order) => [order.id,
      Utilities.formatDate(new Date(order.at), "Asia/Kolkata", "yyyy-MM-dd HH:mm:ss"),
      order.deliveryDate || "", order.member, order.name, order.address,
      order.state, order.total / 100, order.lines.map((line) =>
        line.name + " / " + line.label + " × " + line.quantity).join("\n"),
      order.bill?.id || "",
    ].map((value) => typeof value === "string" && /^[=+@-]/.test(value)
      ? "'" + value : value));
  const count = rows.length + 1;
  if (sheet.getMaxRows() < count)
    sheet.insertRowsAfter(sheet.getMaxRows(), count - sheet.getMaxRows());
  sheet.getRange(1, 1, count, header.length).setValues([header, ...rows]);
  sheet.setFrozenRows(1);
}
function orderMonth_(at) {
  return Utilities.formatDate(new Date(at), "Asia/Kolkata", "yyyy-MM");
}
function syncMonthlyOrders() {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const events = events_();
    const months = new Set(events.filter((event) => event.type === "ORDER")
      .map((event) => orderMonth_(event.at)));
    for (const month of months) syncOrderMonth_(month, events);
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
}
function updateOrderMonth_(event, events) {
  if (!["ORDER", "BILL", "PACK", "DISPATCH", "CANCEL"].includes(event.type)) return;
  const order = event.type === "ORDER" ? event :
    events.find((item) => item.type === "ORDER" && item.id === event.data.order);
  if (!order) return;
  try {
    syncOrderMonth_(orderMonth_(order.at), events);
    SpreadsheetApp.flush();
  } catch (error) {
    console.error("Monthly order view needs sync: " + error.message);
  }
}
function setupStaging() {
  const id = properties_().getProperty("INVENTORY_SHEET_ID");
  if (!id || [masterId_(), productId_()].includes(id))
    throw new Error("Use a separate new staging spreadsheet");
  const ss = SpreadsheetApp.openById(id);
  if (!ss.getSheetByName("Events")) {
    const sheet = ss.insertSheet("Events");
    sheet.appendRow([
      "Event_ID",
      "Created_At",
      "Actor",
      "Type",
      "Request_Key",
      "Payload_JSON",
    ]);
    sheet.setFrozenRows(1);
  }
}
function catalog_() {
  const rows = rows_(productId_(), "Products_3.0");
  const parents = rows.filter(
    (row) => row.Row_Type === "PRODUCT" && yes_(row.India) && yes_(row.Active),
  );
  const variants = rows.filter((row) => row.Row_Type === "VARIANT" &&
    yes_(row.Active) && yes_(row.Available) && row.handleId);
  const counts = new Map();
  for (const row of variants) counts.set(row.handleId, (counts.get(row.handleId) || 0) + 1);
  return parents
    .map((row) => ({
      id: row.handleId,
      name: row.name,
      tamil: row.Tanglish || "",
      category: row.collection || "",
      image: /^https:\/\//.test(row.Image_URL || "") ? row.Image_URL : "",
      description: row.Description || "",
      variants: variants.filter((v) =>
        v.Parent_Handle === row.handleId && counts.get(v.handleId) === 1 &&
        Number(v["Price INR"]) >= 0.01 && Number(v["Price INR"]) <= 10000000 &&
        Number(v.Net_Qty) >= 0.001 && Number(v.Net_Qty) <= 1000000 &&
        ["g", "kg", "ml", "mL", "L", "pcs", "bunch"].includes(v.UOM))
        .map((v) => ({
          id: v.handleId,
          label: [v.Option_1_Value, v.Option_2_Value]
            .filter(Boolean)
            .join(" / "),
          price: money_(v["Price INR"]),
          net: number_(v.Net_Qty, 0.001, 1000000),
          unit: String(v.UOM).toLowerCase() === "ml" ? "mL" : v.UOM,
          min: Number(v.Min_Qty || 1),
          max: Number(v.Max_Qty || 99),
        })),
    }))
    .filter((product) => product.variants.length);
}
function farms_() {
  return rows_(masterId_(), "FARM")
    .filter((row) => yes_(row.Active))
    .map((row) => ({ id: row.FarmID, name: row.FarmName }));
}
function memberRowsByEmail_(email) {
  return rows_(masterId_(), "Members_3.0").filter(
    (row) => String(row.Email).trim().toLowerCase() === email.toLowerCase(),
  );
}
function mobileForMember_(member) {
  const mobile = String(member.Mobile_Number ?? "").replace(/[\s()-]/g, "");
  if (/^\+[1-9]\d{9,14}$/.test(mobile)) return mobile;
  const country = String(member.Mobile_Country_Code ?? "").trim().replace(/^\+/, "");
  if (!/^\d+$/.test(country) || !/^\d+$/.test(mobile)) return "";
  const combined = "+" + country + mobile;
  return /^\+[1-9]\d{9,14}$/.test(combined) ? combined : "";
}

function member_(email, emailMatches) {
  const phone = email.startsWith("phone:");
  if (phone && !yes_(properties_().getProperty("PHONE_LOGIN_ENABLED")))
    throw new Error("Mobile sign-in is unavailable");
  const members = phone
    ? rows_(masterId_(), "Members_3.0").filter((row) => mobileForMember_(row) === email.slice(6))
    : (emailMatches ?? memberRowsByEmail_(email));
  if (phone && members.length !== 1)
    throw new Error("This mobile number does not match a unique member profile. Please use Google sign-in or contact MyFarmBox.");
  if (members.length !== 1 || !yes_(members[0].Active))
    throw new Error("An active, uniquely matched membership is required");
  const member = members[0];
  const status = String(member.Account_Status || "").toLowerCase();
  if (status && status !== "active")
    throw new Error("Membership is not active");
  return {
    id: text_(member.Member_ID, 100),
    name: member.Name,
    memberCode: String(member.Legacy_Membership_ID || "").trim(),
    address: member.Address || "",
    coordinates: parseMemberPin_(member.Lat_Long),
    landmark: String(member.Delivery_Note || ""),
    alternateNumber: String(member.Alternate_Number || ""),
  };
}
function parseMemberPin_(value) {
  const match = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/.exec(String(value || ""));
  if (!match) return null;
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}

const DELIVERY_COLUMNS = {
  pin: "Lat_Long", address: "Address", landmark: "Delivery_Note",
  alternateNumber: "Alternate_Number",
};
function addressCells_(id, fields) {
  const sheet = SpreadsheetApp.openById(masterId_()).getSheetByName("Members_3.0");
  const values = sheet.getDataRange().getValues();
  const headers = values[0];
  const idColumn = headers.indexOf("Member_ID");
  if (idColumn < 0) throw new Error("Missing Member_ID column");
  const matches = values.slice(1).flatMap((row, index) =>
    String(row[idColumn]).trim() === id ? [index + 2] : []);
  if (matches.length !== 1) throw new Error("Membership ID must match exactly one row");
  return Object.fromEntries(fields.map(field => {
    const column = headers.indexOf(DELIVERY_COLUMNS[field]);
    if (column < 0) throw new Error("Missing delivery column: " + DELIVERY_COLUMNS[field]);
    return [field, sheet.getRange(matches[0], column + 1, 1, 1)];
  }));
}

function applyAddressChange_(cells, event) {
  const { before, after } = event.data;
  const pending = Object.entries(cells).filter(([field, cell]) => {
    const value = String(cell.getValues()[0][0] ?? "");
    if (value === after[field]) return false;
    if (value !== before[field])
      throw new Error("The saved delivery details changed. Refresh My Account and try again.");
    return true;
  });
  for (const [field, cell] of pending) {
    const value = after[field];
    cell.setValues([[/^[=+@-]/.test(value) ? "'" + value : value]]);
  }
  SpreadsheetApp.flush();
}

function saveDeliveryAddress_(data, email, key, events, previous) {
  if (staff_(email)) throw new Error("Sign in with a member account");
  const member = member_(email);
  if (previous) {
    if (previous.type !== "DELIVERY_ADDRESS_CHANGED" || previous.data.member !== member.id)
      throw new Error("Request ID already used");
    // A retried write must not overwrite a later change.
    const later = events.slice(events.indexOf(previous) + 1).some((event) =>
      event.type === previous.type && event.data.member === member.id);
    if (!later) applyAddressChange_(addressCells_(member.id, Object.keys(previous.data.after).filter(field => Object.hasOwn(DELIVERY_COLUMNS, field))), previous);
    return { saved: true };
  }
  const pin = data.coordinates;
  if (typeof pin?.lat !== "number" || typeof pin?.lng !== "number" ||
      !Number.isFinite(pin.lat) || !Number.isFinite(pin.lng) ||
      Math.abs(pin.lat) > 90 || Math.abs(pin.lng) > 180)
    throw new Error("Choose a valid delivery pin");
  const address = text_(data.address, 1500);
  const after = { pin: pin.lat.toFixed(6) + "," + pin.lng.toFixed(6), address };
  for (const [field, limit] of [["landmark", 500], ["alternateNumber", 30]]) {
    if (data[field] === undefined) continue;
    const value = String(data[field] ?? "").trim();
    if (value.length > limit) throw new Error("Delivery detail is too long: " + field);
    after[field] = value;
  }
  if (after.alternateNumber && (!/^\+?[0-9 ()-]+$/.test(after.alternateNumber) ||
      !/^\d{10,15}$/.test(after.alternateNumber.replace(/\D/g, ""))))
    throw new Error("Enter a valid alternate phone number");
  const cells = addressCells_(member.id, Object.keys(after));
  const before = Object.fromEntries(Object.entries(cells).map(([field, cell]) =>
    [field, String(cell.getValues()[0][0] ?? "")]));
  if (Object.keys(after).every(field => before[field] === after[field])) return { saved: true };
  // Journal the intent first so a failed Sheet write can be retried without duplicate history.
  const event = append_(email, "DELIVERY_ADDRESS_CHANGED", key, { member: member.id, before, after });
  applyAddressChange_(cells, event);
  return { saved: true };
}

function staff_(email) {
  if (email.startsWith("phone:")) return false;
  return (properties_().getProperty("STAFF_EMAILS") || "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .includes(email);
}
function requireStaff_(email) {
  if (!staff_(email)) throw new Error("Warehouse access required");
}
function orders_(events, memberId) {
  const bills = new Map();
  const states = new Map();
  for (const { type, id, at, data } of events) {
    if (type === "BILL") bills.set(data.order, { id, at, weights: data.weights });
    if (["PACK", "DISPATCH", "CANCEL"].includes(type)) states.set(data.order, type.toLowerCase());
  }
  return events
    .filter((event) => event.type === "ORDER" &&
      (memberId === undefined || event.data.member === memberId))
    .map((event) => {
      return {
        id: event.id,
        at: event.at,
        ...event.data,
        state: states.get(event.id) || "confirmed",
        bill: bills.get(event.id) || null,
      };
    });
}
function wallet_(events, member) {
  return events.reduce((balance, event) => {
    if (event.data.member !== member) return balance;
    if (["OPENING_COINS", "CREDIT"].includes(event.type))
      return balance + event.data.amount;
    if (event.type === "ORDER") return balance - event.data.total;
    if (event.type === "CANCEL") return balance + event.data.refund;
    return balance;
  }, 0);
}
function walletActivity_(events, member, month) {
  const entries = [];
  let loadedThisMonth = 0;
  let lastLoaded = null;
  for (const event of events) {
    if (event.data.member !== member) continue;
    const { type, at, data } = event;
    if (!["OPENING_COINS", "CREDIT", "ORDER", "CANCEL"].includes(type)) continue;
    const change = type === "ORDER" ? -data.total : type === "CANCEL" ? data.refund : data.amount;
    const entry = { type, at, change };
    entries.push(entry);
    if (type === "CREDIT") {
      lastLoaded = entry;
      if (orderMonth_(at) === month) loadedThisMonth += change;
    }
  }
  entries.sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0));
  return {
    lastLoaded, loadedThisMonth, entries,
    recent: entries.filter(entry => entry.type !== "OPENING_COINS").slice(0, 8),
  };
}
function stock_(events) {
  const result = {};
  for (const event of events) {
    const changes =
      event.type === "RECEIVE"
        ? [event.data]
        : event.type === "PACK"
          ? event.data.lines
          : [];
    for (const line of changes) {
      const key = line.product + "|" + line.unit;
      result[key] = {
        product: line.product,
        unit: line.unit,
        quantity:
          Math.round(
            ((result[key]?.quantity || 0) +
              line.quantity * (event.type === "PACK" ? -1 : 1)) *
              1000,
          ) / 1000,
      };
    }
  }
  return Object.values(result);
}
function normalize_(quantity, unit) {
  if (unit === "g") return { quantity: quantity / 1000, unit: "kg" };
  if (unit === "mL") return { quantity: quantity / 1000, unit: "L" };
  if (!["kg", "L", "pcs", "bunch"].includes(unit))
    throw new Error("Unsupported stock unit " + unit);
  return { quantity, unit };
}
function packLines_(lines) {
  const map = {};
  for (const line of lines) {
    const converted = normalize_(line.net * line.quantity, line.unit);
    const key = line.product + "|" + converted.unit;
    map[key] = {
      product: line.product,
      unit: converted.unit,
      quantity:
        Math.round(((map[key]?.quantity || 0) + converted.quantity) * 1000) /
        1000,
    };
  }
  return Object.values(map);
}
function nextCycle_() {
  const now = new Date(Date.now() + 330 * 60000);
  for (let offset = 0; offset < 8; offset++) {
    const cutoff = new Date(now);
    cutoff.setUTCDate(cutoff.getUTCDate() + offset);
    cutoff.setUTCHours(23, 59, 0, 0);
    const day = cutoff.getUTCDay();
    if ((day === 0 || day === 3) && cutoff > now) {
      const delivery = new Date(cutoff);
      delivery.setUTCDate(delivery.getUTCDate() + (day === 3 ? 4 : 3));
      return {
        deliveryDate: delivery.toISOString().slice(0, 10),
        cutoffIST: cutoff.toISOString().slice(0, 16),
      };
    }
  }
  throw new Error("Could not calculate delivery cycle");
}
function doPost(request) {
  try {
    const body = JSON.parse(request.postData.contents);
    const secret = properties_().getProperty("PROXY_SECRET");
    if (!secret || body.secret !== secret) throw new Error("Access denied");
    const result = action_(
      body.action,
      body.data || {},
      String(body.email || "").toLowerCase(),
    );
    return json_({ ok: true, result });
  } catch (error) {
    return json_({ ok: false, error: error.message || "Request failed" });
  }
}
function json_(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(
    ContentService.MimeType.JSON,
  );
}
function action_(action, data, email) {
  if (action === "catalog") return catalog_();
  if (!email) throw new Error("Sign in first");
  if (action === "memberProfile") return sheetMemberProfile_(email);
  if (action === "me") {
    if (staff_(email)) return { staff: true, email };
    const emailMatches = email.startsWith("phone:") ? undefined : memberRowsByEmail_(email);
    if (emailMatches?.length === 0) {
      const request = events_().find((event) =>
        event.type === "MEMBERSHIP_REQUEST" && event.actor === email);
      return { signupRequired: true, requested: Boolean(request) };
    }
    const member = member_(email, emailMatches);
    const events = events_();
    return {
      ...member,
      email,
      staff: false,
      coins: wallet_(events, member.id),
      walletActivity: walletActivity_(events, member.id, orderMonth_(new Date())),
      coinsOverdraftLimit: COINS_OVERDRAFT_LIMIT,
      openingReady: events.some(
        (event) =>
          event.type === "OPENING_COINS" && event.data.member === member.id,
      ),
      orders: orders_(events, member.id),
    };
  }
  if (action === "warehouse") {
    requireStaff_(email);
    const events = events_();
    return {
      farms: farms_(),
      stock: stock_(events),
      orders: orders_(events),
      catalog: catalog_(),
    };
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const events = events_();
    const key = text_(data.requestId, 100);
    const previous = events.find(
      (event) => event.actor === email && event.key === key,
    );
    if (action === "saveDeliveryAddress")
      return saveDeliveryAddress_(data, email, key, events, previous);
    if (previous) {
      updateOrderMonth_(previous, events);
      updateCustomerTransactions_(previous, events);
      return previous;
    }
    const result = mutate_(action, data, email, key, events);
    if (result.type) {
      const updatedEvents = [...events, result];
      updateOrderMonth_(result, updatedEvents);
      updateCustomerTransactions_(result, updatedEvents);
    }
    return result;
  } finally {
    lock.releaseLock();
  }
}
function mutate_(action, data, email, key, events) {
  if (action === "requestMembership") {
    if (email.startsWith("phone:"))
      throw new Error("Use Google sign-in to request membership");
    if (!yes_(properties_().getProperty("MEMBERSHIP_REQUESTS_ENABLED")))
      throw new Error("Membership requests are not open yet");
    if (staff_(email) || memberRowsByEmail_(email).length)
      throw new Error("This account already has a membership record");
    const existing = events.find((event) =>
      event.type === "MEMBERSHIP_REQUEST" && event.actor === email);
    if (existing) return { requested: true };
    append_(email, "MEMBERSHIP_REQUEST", key, { name: text_(data.name, 120) });
    return { requested: true };
  }
  if (action === "checkout") {
    if (!yes_(properties_().getProperty("CHECKOUT_ENABLED")))
      throw new Error("Checkout is awaiting reconciliation");
    const member = member_(email);
    if (
      !events.some(
        (event) =>
          event.type === "OPENING_COINS" && event.data.member === member.id,
      )
    )
      throw new Error("Opening Coins have not been reconciled");
    if (
      !Array.isArray(data.lines) ||
      !data.lines.length ||
      data.lines.length > 80
    )
      throw new Error("Invalid basket");
    const catalog = catalog_();
    const grouped = Object.create(null);
    for (const line of data.lines)
      grouped[line.variant] =
        (grouped[line.variant] || 0) + number_(line.quantity, 1, 99);
    const lines = Object.entries(grouped).map(([id, quantity]) => {
      const product = catalog.find((p) => p.variants.some((v) => v.id === id));
      const variant = product?.variants.find((v) => v.id === id);
      if (
        !variant ||
        !Number.isInteger(quantity) ||
        quantity < variant.min ||
        quantity > variant.max
      )
        throw new Error("Product quantity is unavailable");
      return {
        product: product.id,
        name: product.name,
        variant: id,
        label: variant.label,
        quantity,
        price: variant.price,
        net: variant.net,
        unit: variant.unit,
      };
    });
    const total = lines.reduce(
      (sum, line) => sum + line.price * line.quantity,
      0,
    );
    const balance = wallet_(events, member.id);
    if (balance < 0)
      throw new Error("Your MFB Coins wallet is negative. Please load Coins before placing another order.");
    const coinsAfter = balance - total;
    if (coinsAfter < -COINS_OVERDRAFT_LIMIT)
      throw new Error("This order would exceed the 1,000 MFB Coins overdraft limit. Load Coins or reduce your basket.");
    const address = text_(data.address || member.address, 1500);
    return append_(email, "ORDER", key, {
      member: member.id,
      name: member.name,
      address,
      ...(address === String(member.address).trim() ? { deliveryProfile: {
        coordinates: member.coordinates,
        landmark: member.landmark,
        alternateNumber: member.alternateNumber,
      }} : {}),
      lines,
      total,
      coinsAfter,
      ...nextCycle_(),
    });
  }
  requireStaff_(email);
  if (action === "addFarm") {
    const name = text_(data.name, 80).replace(/\s+/g, " ");
    const all = rows_(masterId_(), "FARM");
    const match = all.find(
      (row) => String(row.FarmName).trim().toLowerCase() === name.toLowerCase(),
    );
    if (match) {
      if (!yes_(match.Active))
        throw new Error("This farm already exists and is inactive");
      return { data: { id: match.FarmID, name: match.FarmName } };
    }
    const id = "F-" + Utilities.getUuid();
    const sheet = SpreadsheetApp.openById(masterId_()).getSheetByName("FARM");
    sheet
      .getRange(sheet.getLastRow() + 1, 1, 1, 6)
      .setValues([
        [id, /^[=+@-]/.test(name) ? "'" + name : name, "", "", "", "Yes"],
      ]);
    SpreadsheetApp.flush();
    return { data: { id, name } };
  }
  if (action === "receive") {
    if (!farms_().some((farm) => farm.id === data.farm))
      throw new Error("Select an active farm");
    const product = catalog_().find((product) => product.id === data.product);
    if (!product) throw new Error("Select an active product");
    const converted = normalize_(stockQuantity_(data.quantity), data.unit);
    stockQuantity_(converted.quantity);
    if (
      ["pcs", "bunch"].includes(converted.unit) &&
      !Number.isInteger(converted.quantity)
    )
      throw new Error("Count whole pieces or bunches");
    if (
      !product.variants.some(
        (v) => normalize_(v.net, v.unit).unit === converted.unit,
      )
    )
      throw new Error("Product stock unit does not match");
    return append_(email, "RECEIVE", key, {
      farm: data.farm,
      product: data.product,
      ...converted,
    });
  }
  if (action === "credit") {
    const member = text_(data.member, 100);
    if (
      !rows_(masterId_(), "Members_3.0").some((row) => row.Member_ID === member)
    )
      throw new Error("Member not found");
    const reference = text_(data.reference, 100);
    if (
      events.some(
        (event) =>
          event.type === "CREDIT" && event.data.reference === reference,
      )
    )
      throw new Error("Payment reference already credited");
    const amount = money_(data.amount);
    if (!amount) throw new Error("Enter a positive Coins amount");
    return append_(email, "CREDIT", key, { member, reference, amount });
  }
  const order = orders_(events).find((order) => order.id === data.order);
  if (!order) throw new Error("Order not found");
  if (action === "bill") {
    if (order.bill) return { data: order.bill };
    if (!["pack", "dispatch"].includes(order.state))
      throw new Error("Confirm packing before saving the bill");
    const weights = billWeights_(order.lines, data.weights);
    return append_(email, "BILL", key, { order: order.id, weights });
  }
  if (action === "pack") {
    if (order.state === "pack")
      return { data: { order: order.id, state: "pack" } };
    if (order.state !== "confirmed")
      throw new Error("Order cannot be packed in this state");
    const lines = packLines_(order.lines);
    const stocks = stock_(events);
    for (const line of lines) {
      const available =
        stocks.find(
          (stock) => stock.product === line.product && stock.unit === line.unit,
        )?.quantity || 0;
      if (available < line.quantity)
        throw new Error("Insufficient stock for " + line.product);
    }
    return append_(email, "PACK", key, { order: order.id, lines });
  }
  if (action === "dispatch") {
    if (order.state !== "pack")
      throw new Error("Pack the order before dispatch");
    return append_(email, "DISPATCH", key, { order: order.id });
  }
  if (action === "cancel") {
    if (order.state !== "confirmed")
      throw new Error("Only unpacked orders can be cancelled");
    return append_(email, "CANCEL", key, {
      order: order.id,
      member: order.member,
      refund: order.total,
      reason: text_(data.reason, 300),
    });
  }
  throw new Error("Unknown operation");
}

function billWeights_(lines, weights) {
  if (!Array.isArray(weights) || weights.length !== lines.length)
    throw new Error("Check all bill lines");
  return lines.map((line, index) => {
    const value = weights[index];
    if (!["g", "kg"].includes(line.unit)) {
      if (value !== null) throw new Error("Only weighed items accept a weight");
      return null;
    }
    return stockQuantity_(value);
  });
}

// Run manually once after the Shopify balance reconciliation has been signed off.
// Uses the current Members_3.0 balance as the accepted opening snapshot.
function importOpeningCoins() {
  if (properties_().getProperty("OPENING_RECONCILIATION_APPROVED") !== "YES")
    throw new Error(
      "Reconcile balances first and set OPENING_RECONCILIATION_APPROVED to YES",
    );
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const members = rows_(masterId_(), "Members_3.0").filter((row) =>
      yes_(row.Active),
    );
    const ids = members.map((row) => text_(row.Member_ID, 100));
    if (new Set(ids).size !== ids.length)
      throw new Error("Duplicate member IDs need resolution");
    const events = events_();
    for (const row of members) {
      if (
        !events.some(
          (event) =>
            event.type === "OPENING_COINS" &&
            event.data.member === row.Member_ID,
        )
      ) {
        append_("migration", "OPENING_COINS", "opening:" + row.Member_ID, {
          member: row.Member_ID,
          amount: money_(row.MFB_Coins_Balance),
        });
      }
    }
  } finally {
    lock.releaseLock();
  }
}

// Customer tabs are staff-facing views. The Events ledger owns all Coins changes.
const CUSTOMER_PROFILE_FIELDS = [
  "Member_ID", "Auth_User_ID", "Legacy_Membership_ID", "Phone_Key", "Name",
  "Email", "Mobile_Country_Code", "Mobile_Number", "Active", "Account_Status",
  "Profile_Completion", "Waste_Collection", "Jute_Bag_Balance", "Location",
];
const CUSTOMER_COINS_TYPES = ["OPENING_COINS", "ORDER", "CREDIT", "CANCEL"];

function customerProfiles_() {
  const profiles = new Map();
  for (const row of rows_(masterId_(), "Members_3.0")) {
    const memberId = String(row.Member_ID ?? "").trim();
    if (!memberId) continue;
    if (profiles.has(memberId))
      throw new Error("Duplicate Member_ID in Members_3.0");
    const fields = CUSTOMER_PROFILE_FIELDS.map((field) => row[field] ?? "");
    profiles.set(memberId, { memberId, fields });
  }
  return profiles;
}

function customerViewRows_(profile, events) {
  let balance = 0;
  const transactions = [];
  for (const event of events) {
    if (event.data.member !== profile.memberId ||
        !CUSTOMER_COINS_TYPES.includes(event.type)) continue;
    const change = event.type === "ORDER" ? -event.data.total :
      event.type === "CANCEL" ? event.data.refund : event.data.amount;
    balance += change;
    transactions.push([
      Utilities.formatDate(new Date(event.at), "Asia/Kolkata", "yyyy-MM-dd HH:mm:ss"),
      event.type, event.data.order || event.data.reference || event.id,
      change / 100, balance / 100, event.data.reason || "", event.id,
    ]);
  }
  const profileRows = CUSTOMER_PROFILE_FIELDS.map((field, index) => [field, profile.fields[index] ?? ""]);
  // Keep the balance blank until an opening balance is recorded.
  const openingReady = transactions.some((row) => row[1] === "OPENING_COINS");
  return [
    ["Customer profile", "Value"],
    ...profileRows,
    ["Current MFB Coins", openingReady ? balance / 100 : ""],
    [],
    ["Date/time (IST)", "Transaction", "Order/payment reference", "Coins change", "Running balance", "Reason", "Event ID"],
    ...transactions,
  ].map((row) => Array.from({ length: 7 }, (_, index) => {
    const value = row[index] ?? "";
    return typeof value === "string" && /^[=+@-]/.test(value) ? "'" + value : value;
  }));
}

function syncCustomerView_(ss, key, profile, events) {
  const hash = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, key)
    .slice(0, 8).map((byte) => (byte & 255).toString(16).padStart(2, "0")).join("");
  const label = key.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 60);
  const name = "Customer_" + label + "_" + hash;
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    if (sheet.getMaxColumns() > 7) sheet.deleteColumns(8, sheet.getMaxColumns() - 7);
    if (sheet.getMaxRows() > 100) sheet.deleteRows(101, sheet.getMaxRows() - 100);
  }
  const rows = customerViewRows_(profile, events);
  if (sheet.getMaxRows() < rows.length)
    sheet.insertRowsAfter(sheet.getMaxRows(), rows.length - sheet.getMaxRows());
  const oldRows = sheet.getLastRow();
  sheet.getRange(1, 1, rows.length, 7).setValues(rows);
  if (oldRows > rows.length)
    sheet.getRange(rows.length + 1, 1, oldRows - rows.length, 7).clearContent();
  sheet.setFrozenRows(1);
}

function syncCustomerTransactions() {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const events = events_(); // Also verifies the configured ledger tab exists.
    const ss = SpreadsheetApp.openById(properties_().getProperty("INVENTORY_SHEET_ID"));
    for (const [key, profile] of customerProfiles_()) {
      syncCustomerView_(ss, key, profile, events);
    }
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
}

function updateCustomerTransactions_(event, events) {
  if (!yes_(properties_().getProperty("CUSTOMER_TABS_ENABLED")) ||
      !CUSTOMER_COINS_TYPES.includes(event.type)) return;
  try {
    const ss = SpreadsheetApp.openById(properties_().getProperty("INVENTORY_SHEET_ID"));
    const profile = customerProfiles_().get(event.data.member);
    if (profile) syncCustomerView_(ss, profile.memberId, profile, events);
    SpreadsheetApp.flush();
  } catch (error) {
    console.error("Customer transaction views need sync: " + error.message);
  }
}

// For one verified, genuinely new member after staff approval in Members_3.0.
function activateNewMemberWallet() {
  const id = text_(properties_().getProperty("NEW_MEMBER_ID_TO_ACTIVATE"), 100);
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const records = rows_(masterId_(), "Members_3.0").filter((row) => row.Member_ID === id);
    const row = records[0];
    if (records.length !== 1 || !row.Email || member_(row.Email).id !== id ||
        row.Legacy_Membership_ID || row.MFB_Coins_Balance !== 0)
      throw new Error("Use an approved new member with no legacy ID and a numeric zero starting balance");
    const events = events_();
    const existing = events.find((event) =>
      event.type === "OPENING_COINS" && event.data.member === id);
    if (!existing) {
      const event = append_("membership-admin", "OPENING_COINS", "opening:" + id, {
        member: id, amount: 0,
      });
      updateCustomerTransactions_(event, [...events, event]);
    } else {
      updateCustomerTransactions_(existing, events);
    }
  } finally {
    lock.releaseLock();
  }
}
