"use strict";
const $ = (id) => document.getElementById(id);
const { api, mutate, auth, el, money } = MFB;
let warehouse,
  working = false,
  device,
  acceptWeight = false;
function status(message, error = false) {
  $("status").textContent = message;
  $("status").classList.toggle("error", error);
}
function productUnits() {
  const product = warehouse.catalog.find((p) => p.id === $("product").value);
  const choices = new Set();
  for (const v of product?.variants || []) {
    const unit = v.unit === "g" ? "kg" : v.unit === "mL" ? "L" : v.unit;
    choices.add(unit);
    if (unit === "kg") choices.add("g");
    if (unit === "L") choices.add("mL");
  }
  $("unit").replaceChildren(new Option("Choose unit", ""));
  for (const unit of choices) $("unit").add(new Option(unit, unit));
  $("quantity").value = "1";
  acceptWeight = choices.has("kg");
}
function render() {
  const farm = $("farm").value,
    product = $("product").value;
  $("farm").replaceChildren(new Option("Choose a farm", ""));
  for (const item of warehouse.farms)
    $("farm").add(new Option(item.name, item.id));
  $("farm").value = farm;
  $("product").replaceChildren(new Option("Choose a product", ""));
  for (const item of warehouse.catalog)
    $("product").add(new Option(item.name, item.id));
  $("product").value = product;
  $("stocks").replaceChildren();
  for (const item of warehouse.stock) {
    const name =
      warehouse.catalog.find((p) => p.id === item.product)?.name ||
      item.product;
    const row = el("div", undefined, "line");
    row.append(el("b", name), el("span", item.quantity + " " + item.unit));
    $("stocks").append(row);
  }
  if (!warehouse.stock.length)
    $("stocks").append(el("p", "Receive stock to begin."));
  const date = $("delivery").value;
  const dates = [...new Set(warehouse.orders.map(deliveryKey))].sort().reverse();
  $("delivery").replaceChildren(...dates.map((value) =>
    new Option(value === "unscheduled" ? "No delivery date" : value, value)));
  $("delivery").value = dates.includes(date) ? date : dates[0] || "";
  renderOrders();
}
function deliveryKey(order) {
  return order.deliveryDate || "unscheduled";
}
function renderOrders() {
  const orders = warehouse.orders.filter((order) => deliveryKey(order) === $("delivery").value);
  $("demand").replaceChildren(...farmLines(orders).map((line) => el("p", line)));
  $("orders").replaceChildren();
  for (const order of orders.slice().reverse()) {
    const card = el("article");
    card.append(
      el("b", order.name + " · " + order.id.slice(0, 8)),
      el("p", order.state + " · " + money(order.total) + " MFB Coins"),
      el("p", order.address),
    );
    const delivery = order.deliveryProfile;
    if (delivery) {
      const link = (label, href) => {
        const node = el("a", label);
        node.href = href;
        node.target = "_blank";
        node.rel = "noopener noreferrer";
        const row = el("p");
        row.append(node);
        card.append(row);
      };
      if (delivery.coordinates) link("Open delivery pin", "https://www.google.com/maps/search/?api=1&query=" +
        encodeURIComponent(delivery.coordinates.lat + "," + delivery.coordinates.lng));
      if (delivery.landmark) card.append(el("p", delivery.landmark));
      if (delivery.alternateNumber) card.append(el("p", "Alternate phone " + delivery.alternateNumber));
    }
    for (const line of order.lines)
      card.append(
        el("p", line.name + " · " + line.label + " × " + line.quantity),
      );
    for (const [action, label] of order.state === "confirmed"
      ? [
          ["pack", "Confirm packed"],
          ["cancel", "Cancel & refund"],
        ]
      : order.state === "pack"
        ? [["dispatch", "Mark dispatched"]]
        : []) {
      const button = el("button", label, "secondary");
      button.onclick = () =>
        perform(action, {
          order: order.id,
          ...(action === "cancel"
            ? { reason: "Cancelled by warehouse staff" }
            : {}),
        });
      card.append(button);
    }
    if (order.state !== "cancel") {
      const button = el("button", "Print packing slip", "secondary");
      button.onclick = () => printOrder(order);
      card.append(button);
      if (order.state !== "confirmed") {
        const bill = el("button", order.bill ? "Print saved bill" : "Record weights and bill", "secondary");
        bill.onclick = () => order.bill ? printBill(order) : openBill(order);
        card.append(bill);
      }
    }
    $("orders").append(card);
  }
  if (!orders.length)
    $("orders").append(el("p", "Confirmed orders will appear here."));
}
function printDocument(title, lines, thermal = true) {
  const win = window.open("", "_blank");
  if (!win) return status("Allow popups to print.", true);
  const doc = win.document;
  doc.title = title;
  const style = doc.createElement("style");
  style.textContent = thermal
    ? "@page{size:58mm auto;margin:3mm}body{font:12px system-ui;width:48mm;margin:auto}h1{font-size:18px}p{margin:7px 0;overflow-wrap:anywhere}"
    : "@page{size:A4;margin:15mm}body{font:14px system-ui}";
  doc.head.append(style);
  doc.body.append(el("h1", "MyFarmBox"), el("p", title));
  for (const line of lines) doc.body.append(el("p", line));
  win.print();
}
function printOrder(order) {
  printDocument("Packing slip · " + order.id.slice(0, 8), [
    order.name, order.address, "Delivery " + deliveryKey(order),
    ...order.lines.map((line) => line.name + " / " + line.label + " × " + line.quantity),
  ]);
}
function farmLines(orders) {
  const totals = new Map();
  for (const order of orders) {
    if (order.state === "cancel") continue;
    for (const line of order.lines) {
      const unit = { g: "kg", mL: "L" }[line.unit] || line.unit;
      const quantity = line.net * line.quantity / (unit === line.unit ? 1 : 1000);
      const key = line.product + "|" + unit;
      const total = totals.get(key) || { name: line.name, quantity: 0, unit };
      total.quantity += quantity;
      totals.set(key, total);
    }
  }
  return [...totals.values()].sort((a, b) => a.name.localeCompare(b.name)).map(
    (line) => line.name + " · " + Number(line.quantity.toFixed(3)) + " " + line.unit);
}
$("delivery").onchange = renderOrders;
$("farmReport").onclick = () => {
  const date = $("delivery").value;
  const lines = farmLines(warehouse.orders.filter((order) => deliveryKey(order) === date));
  if (!lines.length) return status("No farm demand for this delivery.", true);
  printDocument("Farm consolidation · " + date, lines, false);
};

let billing, weightDraft, latestKg, scaleReadAt, selectedAt, cameraStream, cameraRequest = 0;
function openBill(order) {
  billing = order;
  weightDraft = order.lines.map(() => null);
  $("billOrder").textContent = order.name + " · " + order.id.slice(0, 8);
  $("billLine").replaceChildren(...order.lines.map((line, index) =>
    new Option(line.name + " / " + line.label + " × " + line.quantity, index)));
  $("billDesk").hidden = false;
  billLineChanged();
  $("billDesk").scrollIntoView({ block: "start" });
}
function billLineChanged() {
  selectedAt = Date.now();
  const index = Number($("billLine").value);
  const line = billing.lines[index];
  $("billTarget").textContent = "Ordered " + line.label + " × " + line.quantity;
  $("weighed").hidden = !["g", "kg"].includes(line.unit);
  $("billWeight").value = weightDraft[index] ?? "";
  $("billScale").textContent = "Tare the scale, then weigh the selected item.";
}
function closeCamera() {
  cameraRequest++;
  cameraStream?.getTracks().forEach((track) => track.stop());
  cameraStream = undefined;
  $("preview").srcObject = null;
  $("preview").hidden = true;
  $("camera").textContent = "Open camera";
}
$("camera").onclick = async () => {
  if (cameraStream) return closeCamera();
  const request = ++cameraRequest;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
    if (request !== cameraRequest || !billing) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    cameraStream = stream;
    $("preview").srcObject = stream;
    $("preview").hidden = false;
    $("camera").textContent = "Close camera";
  } catch {
    if (request === cameraRequest) status("Camera unavailable. Confirm the item by sight.", true);
  }
};
function closeBill() {
  closeCamera();
  billing = undefined;
  $("billDesk").hidden = true;
}
$("closeBill").onclick = closeBill;
window.addEventListener("pagehide", closeCamera);
$("billLine").onchange = billLineChanged;
$("billWeight").oninput = () => {
  weightDraft[Number($("billLine").value)] = $("billWeight").valueAsNumber;
};
$("useScale").onclick = () => {
  if (!device?.gatt?.connected || !latestKg || scaleReadAt < selectedAt || Date.now() - scaleReadAt > 10000)
    return status("Connect the scale and take a fresh reading for this item.", true);
  $("billWeight").value = latestKg.toFixed(3);
  $("billWeight").oninput();
  $("billScale").textContent = $("billWeight").value + " kg captured. Check against the display.";
};
$("saveBill").onclick = async () => {
  if (!billing || working) return;
  const invalid = billing.lines.findIndex((line, index) =>
    ["g", "kg"].includes(line.unit) &&
    (!Number.isFinite(weightDraft[index]) || weightDraft[index] < 0.001));
  if (invalid !== -1) {
    $("billLine").value = invalid;
    billLineChanged();
    return status("Enter the measured weight for the selected line.", true);
  }
  if (await perform("bill", { order: billing.id, weights: weightDraft })) closeBill();
};
function printBill(order) {
  printDocument("Order bill · " + order.bill.id, [
    order.name, "Order " + order.id,
    ...order.lines.map((line, index) => {
      const kg = order.bill.weights[index];
      return line.name + " / " + line.label + " × " + line.quantity +
        (kg === null ? "" : " · actual " + kg + " kg") +
        " · " + money(line.price * line.quantity) + " Coins";
    }),
    "Order total · " + money(order.total) + " MFB Coins",
  ]);
}
async function load() {
  try {
    warehouse = await api("warehouse");
    $("work").hidden = false;
    $("demoLogin").hidden = true;
    render();
    status(
      config.mode === "demo"
        ? "Sample warehouse connected to this browser’s sample store."
        : "Warehouse connected to shared Sheets.",
    );
  } catch (error) {
    status(error.message, true);
  }
}
async function perform(action, data) {
  if (working) return;
  working = true;
  document.querySelectorAll("#work button").forEach((b) => (b.disabled = true));
  let saved = false;
  try {
    await mutate(action, data);
    saved = true;
    if (action === "receive") {
      $("quantity").value = "";
      acceptWeight = false;
    }
    warehouse = await api("warehouse");
    render();
    status(action === "bill" ? "Bill saved. Select Print saved bill on the order." : "Saved. Shared balances refreshed.");
    return true;
  } catch (error) {
    status(saved ? "Saved successfully. Reload to refresh balances." : error.message, true);
    return saved;
  } finally {
    working = false;
    document
      .querySelectorAll("#work button")
      .forEach((b) => (b.disabled = false));
  }
}
$("demoLogin").onclick = load;
$("product").onchange = productUnits;
$("quantity").oninput = () => {
  acceptWeight = false;
};
$("receive").onsubmit = (event) => {
  event.preventDefault();
  perform("receive", {
    farm: $("farm").value,
    product: $("product").value,
    quantity: Number($("quantity").value),
    unit: $("unit").value,
  });
};
$("addFarm").onclick = () => {
  const name = $("farmName").value.trim();
  if (!name) {
    status("Enter a farm name.", true);
    return;
  }
  perform("addFarm", { name });
};
$("credit").onsubmit = (event) => {
  event.preventDefault();
  perform("credit", {
    member: $("memberId").value.trim(),
    amount: Number($("amount").value),
    reference: $("reference").value.trim(),
  });
};
$("connect").onclick = async () => {
  if (!navigator.bluetooth) {
    status("Open this HTTPS app in Chrome on Android for Bluetooth.", true);
    return;
  }
  if (device?.gatt?.connected) {
    device.gatt.disconnect();
    return;
  }
  try {
    device = await navigator.bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: [0x181d],
    });
    const server = await device.gatt.connect();
    const service = await server.getPrimaryService(0x181d);
    const characteristic = await service.getCharacteristic(0x2a9d);
    characteristic.addEventListener("characteristicvaluechanged", (event) => {
      const v = event.target.value;
      if (v.byteLength < 3) return;
      const raw = v.getUint16(1, true);
      if (raw === 65535 || raw === 0) { latestKg = undefined; return; }
      const kg = v.getUint8(0) & 1 ? raw * 0.01 * 0.45359237 : raw * 0.005;
      latestKg = kg;
      scaleReadAt = Date.now();
      if (billing) {
        $("billScale").textContent = "Scale reading · " + kg.toFixed(3) + " kg";
      }
      if (!acceptWeight || billing) return;
      if (![...$("unit").options].some((o) => o.value === "kg")) return;
      $("quantity").value = kg.toFixed(3);
      $("unit").value = "kg";
      $("scaleStatus").textContent =
        "From scale · " + kg.toFixed(3) + " kg. Confirm against the display.";
    });
    await characteristic.startNotifications();
    $("connect").textContent = "Disconnect scale";
    $("scaleStatus").textContent =
      "Connected. Select a product and tare the crate.";
    device.addEventListener(
      "gattserverdisconnected",
      () => {
        latestKg = undefined;
        $("connect").textContent = "Connect Bluetooth scale";
        $("scaleStatus").textContent =
          "Disconnected. Enter weight manually or reconnect.";
      },
      { once: true },
    );
  } catch {
    device?.gatt?.disconnect();
    status(
      "Could not read the standard weight service. Use manual entry and send the scale model for its protocol.",
      true,
    );
  }
};
auth(load);
