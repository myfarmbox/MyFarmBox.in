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
  function pagedRows(target, rows, pageSize, makeRow, buttonLabel) {
    const list = MFB.el("div");
    target.append(list);
    let visible = 0;
    const more = MFB.el("button", buttonLabel, "account-secondary");
    more.type = "button";
    function appendPage(focusNew) {
      const next = rows.slice(visible, visible + pageSize).map((row, index) => makeRow(row, visible + index));
      list.append(...next);
      visible += next.length;
      more.hidden = visible >= rows.length;
      if (focusNew && next.length) {
        const summary = next[0].querySelector?.("summary");
        if (!summary) next[0].tabIndex = -1;
        (summary || next[0]).focus?.();
      }
    }
    appendPage(false);
    if (!more.hidden) {
      more.onclick = () => appendPage(true);
      target.append(more);
    }
  }

  const newestFirst = (a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0);
  function render(target, orders, source, now = new Date()) {
    target.replaceChildren();
    if (!orders.length) {
      target.append(MFB.el("p", "No orders yet.", "history-note"));
      return;
    }
    const sorted = [...orders].sort(newestFirst);
    const current = sorted.filter(order => currentOrder(order, source));
    const featured = current.length ? current : sorted.slice(0, 1);
    const past = current.length ? sorted.filter(order => !currentOrder(order, source)) : sorted.slice(1);
    target.append(MFB.el("h3", current.length > 1 ? "Current orders" : current.length ? "Current order" : "Latest order", "order-group-title"));
    featured.forEach((order, index) => target.append(orderRow(order, index, source)));
    if (past.length) {
      target.append(MFB.el("h3", "Past orders", "order-group-title"));
      pagedRows(target, past, 5, (order, index) => orderRow(order, index, source), "Load more orders");
    }
    if (source === "members_sheet" && monthlyTotals(orders).length) {
      const billing = MFB.el("details", undefined, "account-billing");
      billing.append(MFB.el("summary", "Monthly billed Coins"));
      renderMonthly(billing, orders, recentWindow(now));
      target.append(billing);
    }
  }

  function renderWallet(target, activity) {
    target.replaceChildren();
    if (!activity) {
      target.append(MFB.el("p", "Coins transactions are currently unavailable.", "history-note"));
      return;
    }
    const complete = Array.isArray(activity.entries);
    const rows = [...(complete ? activity.entries : activity.recent || [])]
      .filter(entry => Number.isSafeInteger(entry.change)).sort(newestFirst);
    if (!complete) target.append(MFB.el("p", "Showing recent Coins transactions.", "history-note"));
    if (!rows.length) {
      target.append(MFB.el("p", "No Coins transactions to show.", "history-note"));
      return;
    }
    const labels = {
      CREDIT: "Verified top-up", ORDER: "Order debit", CANCEL: "Order refund",
      OPENING_COINS: "Opening balance", TOP_UP: "Coins top-up", COINS_LOAD: "Coins top-up",
      REFUND: "Refund", ADJUSTMENT: "Adjustment",
    };
    pagedRows(target, rows, 12, ({ type, at, change }) => {
      const key = String(type || "").toUpperCase().replace(/[^A-Z0-9]+/g, "_");
      const row = MFB.el("div", undefined, "wallet-entry");
      const detail = MFB.el("div", labels[key] || type || "Coins transaction");
      detail.append(MFB.el("small", date(at)));
      const sign = change > 0 ? "+" : change < 0 ? "−" : "";
      row.append(detail, MFB.el("strong", sign + MFB.money(Math.abs(change)) + " Coins",
        change < 0 ? "wallet-debit" : "wallet-credit"));
      return row;
    }, "Load more transactions");
  }
  return { render, renderWallet, amount, date, monthlyTotals, recentWindow, currentOrder };
})();
