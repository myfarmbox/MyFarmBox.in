"use strict";
window.MFBHistory = (() => {
  const dateFormat = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
  const amount = value => typeof value === "number" && Number.isFinite(value) ? "₹" + MFB.money(value) : "—";
  const date = value => value && Number.isFinite(Date.parse(value)) ? dateFormat.format(new Date(value)) : "Date not recorded";
  const monthFormat = new Intl.DateTimeFormat("en-GB", { year: "numeric", month: "2-digit", timeZone: "Asia/Kolkata" });
  const monthlyNumber = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  function monthlyTotals(orders) {
    const months = new Map();
    for (const order of orders) {
      if (order.billUnderReview || !Number.isSafeInteger(order.billValue)) continue;
      const at = order.billDate || order.at;
      if (!at || !Number.isFinite(Date.parse(at))) continue;
      const parts = monthFormat.formatToParts(new Date(at));
      const year = parts.find(part => part.type === "year").value;
      const month = parts.find(part => part.type === "month").value;
      const key = year + "-" + month;
      months.set(key, (months.get(key) || 0) + order.billValue);
    }
    return [...months].sort(([a], [b]) => a.localeCompare(b));
  }
  function recentWindow(now = new Date()) {
    const parts = monthFormat.formatToParts(now);
    const year = Number(parts.find(part => part.type === "year").value);
    const month = Number(parts.find(part => part.type === "month").value);
    const keys = [2, 1, 0].map(offset => {
      const d = new Date(Date.UTC(year, month - 1 - offset, 1));
      return d.toISOString().slice(0, 7);
    });
    return { keys, start: Date.parse(keys[0] + "-01T00:00:00+05:30"), end: now.getTime() };
  }
  function currentOrder(order, source) {
    return (order.liveOrder || source !== "members_sheet") &&
      /^(confirmed|packed|pack|billed|dispatched|dispatch|processing|pending)$/i.test(String(order.state || ""));
  }
  function renderMonthly(target, orders, window) {
    const totals = new Map(monthlyTotals(orders.filter(order => {
      const at = Date.parse(order.billDate || order.at);
      return Number.isFinite(at) && at <= window.end;
    })));
    const row = MFB.el("div", undefined, "monthly-billing compact-monthly");
    row.title = "Recorded bills for the current month and previous two months. A dash means no recorded bill.";
    row.append(MFB.el("span", "Coins billed", "monthly-billing-label"));
    for (const key of window.keys) {
      const at = new Date(key + "-01T00:00:00Z");
      const label = new Intl.DateTimeFormat("en-GB", { month: "short", year: "2-digit", timeZone: "Asia/Kolkata" }).format(at);
      const item = MFB.el("span", undefined, "monthly-billing-item");
      item.append(MFB.el("span", label + ": "), MFB.el("strong", totals.has(key) ? monthlyNumber.format(totals.get(key) / 100) : "—"));
      row.append(item);
    }
    target.append(row);
  }
  function orderRow(order, index, source) {
    const card = MFB.el("details", undefined, "order compact-order " + (index % 2 ? "order-tone-b" : "order-tone-a"));
    const summary = MFB.el("summary", undefined, "order-summary");
    const shortDate = order.at && Number.isFinite(Date.parse(order.at))
      ? new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" }).format(new Date(order.at)) : "—";
    const state = order.paymentSource === "Orders" ? order.paymentState
      : order.liveOrder || source !== "members_sheet" ? order.state
      : order.paymentState || (order.paymentVerified ? "Paid" : "Verification pending");
    const paid = order.paymentSource === "Orders" ? order.paymentRecordedPaid
      : order.coinsSettled || order.paymentVerified || state === "No amount due";
    const id = MFB.el("strong", order.id, "order-summary-id"); id.title = order.id;
    summary.append(MFB.el("span", shortDate, "order-summary-date"), id,
      MFB.el("span", state || "Pending", "payment-badge " + (paid ? "payment-paid" : "payment-pending")),
      MFB.el("strong", amount(order.billValue == null ? order.total : order.billValue), "order-summary-amount"));
    card.append(summary);
    const body = MFB.el("div", undefined, "order-expanded");
    body.append(MFB.el("p", "Order " + order.id + " · " + date(order.at)));
    if (order.deliveryDate) body.append(MFB.el("p", "Delivery " + date(order.deliveryDate)));
    if (source !== "members_sheet") {
      body.append(MFB.el("p", MFB.money(order.total) + " MFB Coins · " + order.state));
    } else {
      body.append(MFB.el("p", order.paymentState || (order.paymentVerified ? "Paid" : "Verification pending")));
      const figures = MFB.el("dl", undefined, "order-figures");
      const values = [
        ["Order value", amount(order.total)],
        ["Bill value", order.billUnderReview ? "Under review" : amount(order.billValue)],
        ["Difference", amount(order.difference)],
        ["Verified paid", amount(order.verifiedPaid)],
        ["Pending verification", order.billUnderReview ? "Under review" : amount(order.pendingVerification)],
      ];
      if (order.liveOrder || order.paymentSource === "Orders") values.splice(3, 2);
      for(const refund of order.refunds||[]) {
        const names=refund.items.map(item=>{const line=order.lines.find(l=>l.lineId===item.lineId);return (line?.name||'Item')+' · '+item.percent+'% total refund · +'+MFB.money(item.amount)+' Coins';}).join('; ');
        body.append(MFB.el('p','Wallet refund '+new Date(refund.at).toLocaleDateString('en-IN')+': '+names,'history-note'));
      }
      if (order.coinsUsed != null) values.push(["Coins used", MFB.money(order.coinsUsed) + " Coins"]);
      if (order.coinsSnapshot != null) values.push(["Historical Coins balance", MFB.money(order.coinsSnapshot) + " Coins"]);
      for (const [label, value] of values) {
        const pair = MFB.el("div"); pair.append(MFB.el("dt", label), MFB.el("dd", value)); figures.append(pair);
      }
      body.append(figures);
      if (order.billId) body.append(MFB.el("p", "Bill " + order.billId + " · " + date(order.billDate)));
      if (order.paymentSource !== "Orders" && order.paymentVerified) body.append(MFB.el("p", "Bank verified" + (order.paymentVerifiedAt ? " on " + date(order.paymentVerifiedAt) : ""), "history-note"));
      else if (order.paymentSource !== "Orders" && !order.liveOrder && /^paid$/i.test(order.paymentStatus || ""))
        body.append(MFB.el("p", "Recorded as paid; bank matching is pending.", "history-note"));
      if (order.state && order.state !== "Not recorded" && !/^(paid|unpaid|pending)$/i.test(order.state))
        body.append(MFB.el("p", "Order status: " + order.state));
    }
    if (order.lines?.length) {
      const wrap = MFB.el("div", undefined, "order-items-wrap");
      const table = MFB.el("table", undefined, "order-items-table");
      const caption = MFB.el("caption", "Items in this order", "visually-hidden"); table.append(caption);
      const head = MFB.el("thead"), header = MFB.el("tr");
      for (const label of ["Item", "Ordered qty", "Billed qty", "Billed price"]) {
        const th = MFB.el("th", label); th.setAttribute("scope", "col"); header.append(th);
      }
      head.append(header); table.append(head);
      const items = MFB.el("tbody");
      const quantity = value => typeof value === "number" && Number.isFinite(value)
        ? new Intl.NumberFormat("en-IN", { maximumFractionDigits: 6 }).format(value) : "—";
      for (const line of order.lines) {
        const row = MFB.el("tr");
        row.append(MFB.el("td", line.name), MFB.el("td", quantity(line.quantity) + (line.label ? " " + line.label : "")),
          MFB.el("td", line.actual === 0 ? "Skipped" : line.actual == null ? "—" : quantity(line.actual) + (line.label ? " " + line.label : "")),
          MFB.el("td", amount(line.billedValue)));
        items.append(row);
      }
      table.append(items); wrap.append(table); body.append(wrap);
    } else if (order.historical) {
      body.append(MFB.el("p", "Item details were not included in this imported order.", "history-note"));
    }
    card.append(body);
    return card;
  }
  function render(target, orders, source, now = new Date()) {
    let visible = 20;
    const window = recentWindow(now);
    const sorted = [...orders].sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0));
    const current = sorted.filter(order => currentOrder(order, source));
    const past = sorted.filter(order => !currentOrder(order, source));
    function draw() {
      target.replaceChildren();
      if (source === "members_sheet") renderMonthly(target, orders, window);
      target.append(MFB.el("h3", "Current orders", "order-group-title"));
      if (!current.length) target.append(MFB.el("p", "No current orders.", "history-note"));
      current.forEach((order, index) => target.append(orderRow(order, index, source)));
      target.append(MFB.el("h3", "Past orders", "order-group-title"),
        MFB.el("p", "All past orders · Tap an order for details.", "history-note"));
      if (!past.length) target.append(MFB.el("p", "No past orders yet.", "history-note"));
      past.slice(0, visible).forEach((order, index) => target.append(orderRow(order, index, source)));
      if (past.length > visible) {
        const more = MFB.el("button", "Show more orders", "button"); more.type = "button";
        more.onclick = () => { visible += 20; draw(); }; target.append(more);
      }
    }
    draw();
  }
  return { render, amount, date, monthlyTotals, recentWindow, currentOrder };
})();
