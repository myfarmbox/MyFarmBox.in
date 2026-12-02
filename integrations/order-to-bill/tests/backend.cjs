const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const root = __dirname + "/..";
const catalog = JSON.parse(
  fs.readFileSync(root + "/../../staging/order-to-bill/catalog-demo.json", "utf8"),
);
let uuid = 0;
const data = {};
const master = "test-members";
const product = "test-products";
const table = (objects) => {
  const h = [...new Set(objects.flatMap(Object.keys))];
  return [h, ...objects.map((o) => h.map((k) => o[k] ?? ""))];
};
data[master] = {
  "Members_3.0": table([
    {
      Member_ID: "M1",
      Email: "member@gmail.com",
      Active: "Yes",
      Account_Status: "Active",
      Name: "Test Member",
      Address: "Test address",
      MFB_Coins_Balance: 1000,
    },
  ]),
  FARM: [
    ["FarmID", "FarmName", "Location", "LatLong", "WhatsApp", "Active"],
    ["F1", "Test Farm", "", "", "", "Yes"],
  ],
};
const products = [];
for (const p of catalog) {
  products.push({
    Row_Type: "PRODUCT",
    handleId: p.id,
    name: p.name,
    India: "Yes",
    Active: "Yes",
  });
  for (const v of p.variants)
    products.push({
      Row_Type: "VARIANT",
      handleId: v.id,
      Parent_Handle: p.id,
      Active: "Yes",
      Available: "Yes",
      Net_Qty: v.net,
      UOM: v.unit,
      "Price INR": v.price / 100,
      Min_Qty: v.min,
      Max_Qty: v.max,
    });
}
data[product] = { "Products_3.0": table(products) };
data.inventory = {
  Events: [
    ["Event_ID", "Created_At", "Actor", "Type", "Request_Key", "Payload_JSON"],
  ],
};
const props = {
  INVENTORY_SHEET_ID: "inventory",
  MEMBER_SHEET_ID: master,
  PRODUCT_SHEET_ID: product,
  MEMBERSHIP_REQUESTS_ENABLED: "YES",
  CHECKOUT_ENABLED: "YES",
  STAFF_EMAILS: "staff@gmail.com",
  OPENING_RECONCILIATION_APPROVED: "YES",
};
const sheets = (id, name) => ({
  getDataRange: () => ({
    getValues: () => data[id][name].map((r) => r.slice()),
  }),
  getLastRow: () => data[id][name].length,
  getMaxRows: () => 1000,
  setFrozenRows: () => {},
  getRange: (row, col, n, cols) => ({
    getValues: () =>
      data[id][name]
        .slice(row - 1, row - 1 + n)
        .map((r) => r.slice(col - 1, col - 1 + cols)),
    setValues: (values) =>
      values.forEach((v, i) => {
        const target = data[id][name][row - 1 + i] ||= [];
        v.forEach((value, j) => { target[col - 1 + j] = value; });
      }),
  }),
});
const context = {
  console,
  PropertiesService: {
    getScriptProperties: () => ({ getProperty: (key) => props[key] }),
  },
  Utilities: {
    getUuid: () => String(++uuid),
    formatDate: (date, timezone, pattern) => {
      assert.equal(timezone, "Asia/Kolkata");
      const local = new Date(date.getTime() + 330 * 60000).toISOString();
      return pattern === "yyyy-MM" ? local.slice(0, 7) : local.slice(0, 19).replace("T", " ");
    },
  },
  SpreadsheetApp: {
    openById: (id) => ({
      getSheetByName: (name) => (data[id][name] ? sheets(id, name) : null),
      insertSheet: (name) => {
        data[id][name] = [];
        return sheets(id, name);
      },
    }),
    flush: () => {},
  },
  LockService: {
    getScriptLock: () => ({ waitLock: () => {}, releaseLock: () => {} }),
  },
};
vm.createContext(context);
vm.runInContext(fs.readFileSync(root + "/backend/Code.gs", "utf8"), context);
const act = (action, data, email = "staff@gmail.com") =>
  context.action_(action, data, email);
context.importOpeningCoins();
context.importOpeningCoins();
assert.equal(
  context.events_().filter((e) => e.type === "OPENING_COINS").length,
  1,
);
assert.throws(
  () => act("warehouse", {}, "member@gmail.com"),
  /Warehouse access/,
);
const v = catalog[0].variants[0];
const received = act("receive", {
  farm: "F1",
  product: catalog[0].id,
  quantity: 1000,
  unit: "g",
  requestId: "receive1",
});
act("receive", {
  farm: "F1",
  product: catalog[0].id,
  quantity: 1000,
  unit: "g",
  requestId: "receive1",
});
assert.equal(context.stock_(context.events_())[0].quantity, 1);
const order = act(
  "checkout",
  {
    requestId: "checkout1",
    lines: [{ variant: v.id, quantity: 2 }],
    address: "Test delivery",
  },
  "member@gmail.com",
);
assert.equal(
  act("checkout", { requestId: "checkout1" }, "member@gmail.com").id,
  order.id,
);
assert.equal(act("me", {}, "member@gmail.com").coins, 100000 - v.price * 2);
act("pack", { requestId: "pack1", order: order.id });
act("pack", { requestId: "pack2", order: order.id });
assert.equal(context.stock_(context.events_())[0].quantity, 0.5);
assert.throws(
  () =>
    act("cancel", {
      requestId: "cancelpacked",
      order: order.id,
      reason: "Test",
    }),
  /Only unpacked/,
);
act("dispatch", { requestId: "dispatch", order: order.id });
assert.throws(
  () => act("pack", { requestId: "pack-dispatch", order: order.id }),
  /cannot be packed/,
);
const second = act(
  "checkout",
  {
    requestId: "checkout2",
    lines: [{ variant: v.id, quantity: 3 }],
    address: "Test address",
  },
  "member@gmail.com",
);
assert.throws(
  () => act("pack", { requestId: "short", order: second.id }),
  /Insufficient stock/,
);
act("cancel", { requestId: "cancel2", order: second.id, reason: "Test" });
assert.equal(act("me", {}, "member@gmail.com").coins, 100000 - v.price * 2);
for (let i = 0; act("me", {}, "member@gmail.com").coins >= 0; i++)
  act(
    "checkout",
    {
      requestId: "spend" + i,
      lines: [{ variant: v.id, quantity: v.max }],
      address: "Test",
    },
    "member@gmail.com",
  );
const negativeBalance = act("me", {}, "member@gmail.com").coins;
const lastOrder = context.events_().filter((event) => event.type === "ORDER").at(-1);
assert.ok(negativeBalance < 0);
assert.equal(lastOrder.data.coinsAfter, negativeBalance);
assert.equal(act("checkout", { requestId: lastOrder.key }, "member@gmail.com").id, lastOrder.id);
assert.equal(act("me", {}, "member@gmail.com").coins, negativeBalance);
assert.throws(
  () =>
    act(
      "checkout",
      {
        requestId: "insufficient",
        lines: [{ variant: v.id, quantity: v.max }],
        address: "Test",
      },
      "member@gmail.com",
    ),
  /wallet is negative/,
);
act("credit", {
  requestId: "credit1",
  member: "M1",
  reference: "BANK-001",
  amount: -negativeBalance / 100,
});
assert.equal(act("me", {}, "member@gmail.com").coins, 0);
assert.equal(act("me", {}, "member@gmail.com").coinsOverdraftLimit, 100000);
const productTable = data[product]["Products_3.0"];
const priceColumn = productTable[0].indexOf("Price INR");
const idColumn = productTable[0].indexOf("handleId");
const variantRow = productTable.find((row) => row[idColumn] === v.id);
const originalPrice = variantRow[priceColumn];
variantRow[priceColumn] = 1000.01;
const boundaryBasket = {
  requestId: "limit-boundary",
  lines: [{ variant: v.id, quantity: 1 }],
  address: "Test",
};
const eventCount = context.events_().length;
assert.throws(
  () => act("checkout", boundaryBasket, "member@gmail.com"),
  /exceed the 1,000 MFB Coins overdraft limit/,
);
assert.equal(context.events_().length, eventCount);
assert.equal(act("me", {}, "member@gmail.com").coins, 0);
variantRow[priceColumn] = 1000;
const afterTopUp = act("checkout", {
  requestId: "after-top-up",
  lines: [{ variant: v.id, quantity: 1 }],
  address: "Test",
}, "member@gmail.com");
assert.equal(afterTopUp.data.coinsAfter, -100000);
assert.throws(
  () => act("checkout", boundaryBasket, "member@gmail.com"),
  /wallet is negative/,
);
variantRow[priceColumn] = originalPrice;
assert.throws(
  () =>
    act("credit", {
      requestId: "credit2",
      member: "M1",
      reference: "BANK-001",
      amount: 10,
    }),
  /already credited/,
);
assert.throws(
  () =>
    act("receive", {
      requestId: "badunit",
      farm: "F1",
      product: catalog[0].id,
      unit: "L",
      quantity: 1,
    }),
  /unit does not match/,
);
assert.throws(
  () =>
    act("receive", {
      requestId: "farmbad",
      farm: "inactive",
      product: catalog[0].id,
      unit: "kg",
      quantity: 1,
    }),
  /active farm/,
);
act("addFarm", { requestId: "newfarm", name: "Test New Farm" });
act("addFarm", { requestId: "newfarm2", name: "test new farm" });
assert.equal(data[master].FARM.length, 3);
assert.equal(context.normalize_(500, "mL").quantity, 0.5);
assert.equal(
  context.packLines_([{ product: "oil", net: 500, quantity: 2, unit: "mL" }])[0]
    .quantity,
  1,
);
console.log(
  "PASS opening snapshot, access, unit conversion, idempotent receipt/checkout/packing, wallet debit/refund, stock shortage, payment reference, farm duplicate checks",
);

const month = "Orders_" + context.orderMonth_(order.at);
assert.equal(context.orderMonth_("2026-11-30T20:00:00Z"), "2026-12");
assert.equal(data.inventory[month].find((row) => row[0] === order.id)[6], "dispatch");
assert.throws(() => act("bill", { order: second.id, weights: [0.505], requestId: "bill-cancelled" }), /Confirm packing/);
assert.throws(() => act("bill", { order: order.id, weights: [null], requestId: "bill-empty" }), /Invalid quantity/);
assert.throws(() => act("bill", { order: order.id, weights: [0.505], requestId: "bill-member" }, "member@gmail.com"), /Warehouse access/);
const bill = act("bill", { order: order.id, weights: [0.505], requestId: "bill-first" });
act("bill", { order: order.id, weights: [0.509], requestId: "bill-second" });
assert.equal(context.events_().filter((event) => event.type === "BILL").length, 1);
assert.equal(data.inventory[month].find((row) => row[0] === order.id)[9], bill.id);
assert.equal(act("warehouse", {}).orders.find((item) => item.id === order.id).bill.weights[0], 0.505);
data.inventory[month] = [];
context.syncMonthlyOrders();
assert.equal(data.inventory[month].find((row) => row[0] === order.id)[9], bill.id);
console.log("PASS monthly views, IST boundary, rebuild, and staff-only idempotent billing");

data[master]["Members_3.0"][0].push("Location", "Legacy_Membership_ID", "Internal_Notes");
data[master]["Members_3.0"][1].push("Chennai", "LEGACY-1", "skip-me");
const profile = context.customerProfiles_().get("M1");
assert.equal(profile.memberId, "M1");
const customerRows = context.customerViewRows_(profile, context.events_());
assert.equal(customerRows.find((row) => row[0] === "Location")[1], "Chennai");
assert.equal(customerRows.find((row) => row[0] === "Legacy_Membership_ID")[1], "LEGACY-1");
assert.ok(!customerRows.some((row) => row[0] === "MFB_Coins_Balance"));
assert.equal(customerRows.find((row) => row[0] === "Current MFB Coins")[1],
  act("me", {}, "member@gmail.com").coins / 100);
assert.ok(customerRows.some((row) => row[1] === "CANCEL" && row[3] > 0));
assert.ok(customerRows.some((row) => row[1] === "ORDER" && row[3] < 0));
assert.ok(!JSON.stringify(customerRows).includes("skip-me"));
console.log("PASS customer profile mapping and running Coins history");

const applicant = "new-member@gmail.com";
assert.equal(act("me", {}, applicant).signupRequired, true);
act("requestMembership", { requestId: "signup-1", name: "New Member" }, applicant);
act("requestMembership", { requestId: "signup-2", name: "New Member" }, applicant);
assert.equal(act("me", {}, applicant).requested, true);
assert.equal(context.events_().filter((event) => event.type === "MEMBERSHIP_REQUEST").length, 1);
const memberTable = data[master]["Members_3.0"];
const newRecord = {
  Member_ID: "M-NEW", Email: applicant, Active: "Yes", Account_Status: "Active",
  Name: "New Member", MFB_Coins_Balance: 0,
};
memberTable.push(memberTable[0].map((field) => newRecord[field] ?? ""));
props.NEW_MEMBER_ID_TO_ACTIVATE = "M-NEW";
context.activateNewMemberWallet();
context.activateNewMemberWallet();
assert.equal(act("me", {}, applicant).openingReady, true);
assert.equal(act("me", {}, applicant).coins, 0);
assert.equal(context.events_().filter((event) =>
  event.type === "OPENING_COINS" && event.data.member === "M-NEW").length, 1);
console.log("PASS duplicate signup request and approved new member wallet activation");

props.PHONE_LOGIN_ENABLED = "YES";
memberTable[0].push("Mobile_Country_Code", "Mobile_Number");
memberTable[1].push(91, "90000 00001");
const phoneActor = "phone:+919000000001";
assert.equal(act("me", {}, phoneActor).id, act("me", {}, "member@gmail.com").id);
assert.equal(act("me", {}, phoneActor).coins, act("me", {}, "member@gmail.com").coins);
assert.throws(() => act("warehouse", {}, phoneActor), /Warehouse access/);
assert.throws(() => act("me", {}, "phone:+919000000002"), /unique member profile/);
memberTable.at(-1).push("+91", "9000000001");
assert.throws(() => act("me", {}, phoneActor), /unique member profile/);
props.PHONE_LOGIN_ENABLED = "NO";
assert.throws(() => act("me", {}, phoneActor), /unavailable/);
console.log("PASS mobile account matching, duplicate rejection, and staff access separation");

const deliveryHeaders = memberTable[0];
const deliveryRow = memberTable[1];
const oldAddressColumn = deliveryHeaders.indexOf("Address");
const oldAddress = deliveryRow[oldAddressColumn];
for (const row of memberTable) row.splice(oldAddressColumn, 1);
deliveryHeaders.push("Lat_Long", "Address");
deliveryRow.push("11.010000,76.950000", oldAddress);
const delivery = {
  requestId: "address-1", address: "17/1 Test Street",
  coordinates: { lat: 11.123456, lng: 76.987654 },
};
act("saveDeliveryAddress", delivery, "member@gmail.com");
act("saveDeliveryAddress", delivery, "member@gmail.com");
assert.equal(act("me", {}, "member@gmail.com").address, delivery.address);
assert.equal(act("me", {}, "member@gmail.com").coordinates.lat, delivery.coordinates.lat);
const addressChanges = context.events_().filter(event => event.type === "DELIVERY_ADDRESS_CHANGED");
assert.equal(addressChanges.length, 1);
assert.equal(addressChanges[0].data.before.address, oldAddress);
assert.equal(addressChanges[0].data.after.pin, "11.123456,76.987654");
assert.throws(() => act("saveDeliveryAddress", {
  ...delivery, requestId: "invalid-pin", coordinates: { lat: 500, lng: 0 },
}, "member@gmail.com"), /valid delivery pin/);
console.log("PASS delivery address and pin update, history, retry and invalid pin rejection");
