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
  function renderMonthly(target, orders) {
    const totals = monthlyTotals(orders);
    if (!totals.length) return;
    const section = MFB.el("section", undefined, "monthly-billing");
    section.append(MFB.el("h3", "Coins billed monthly"));
    const years = [...new Set(totals.map(([key]) => key.slice(0, 4)))].reverse();
    for (const year of years) {
      const row = MFB.el("div", undefined, "monthly-billing-row");
      row.append(MFB.el("span", year, "monthly-billing-year"));
      for (const [key, cents] of totals.filter(([key]) => key.startsWith(year))) {
        const month = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "Asia/Kolkata" })
          .format(new Date(key + "-01T00:00:00Z"));
        const item = MFB.el("span", undefined, "monthly-billing-item");
        item.append(MFB.el("span", month + ": "), MFB.el("strong", monthlyNumber.format(cents / 100)));
        row.append(item);
      }
      section.append(row);
    }
    section.append(MFB.el("p", "Recorded bills only. Uses bill date where available; otherwise order date.", "history-note"));
    target.append(section);
  }
  function render(target, orders, source) {
    let visible = 20;
    const ordered = source === "members_sheet" ? orders : [...orders].reverse();
    function draw() {
      target.replaceChildren();
      if (source === "members_sheet") {
        renderMonthly(target, orders);
        if (orders.some(order => !order.liveOrder && !order.paymentVerified))
          target.append(MFB.el("p", "Pending amounts await bank matching. Your Coins balance is shown separately above.", "history-note"));
      }
      if (!ordered.length) target.append(MFB.el("p", "No matched orders to show yet."));
      for (const [index, order] of ordered.slice(0, visible).entries()) {
        const card = MFB.el("article", undefined, "order " + (index % 2 ? "order-tone-b" : "order-tone-a"));
        const heading = MFB.el("div", undefined, "order-heading");
        heading.append(MFB.el("strong", "Order " + order.id), MFB.el("span", date(order.at)));
        card.append(heading);
        if (source !== "members_sheet") {
          card.append(MFB.el("p", MFB.money(order.total) + " MFB Coins · " + order.state +
            (order.deliveryDate ? " · Delivery " + order.deliveryDate : "")));
        } else {
          const state = order.paymentState || (order.paymentVerified ? "Paid" : "Verification pending");
          const paid = state === "Paid" || state === "No amount due" || order.coinsSettled;
          card.append(MFB.el("span", state, "payment-badge " + (paid ? "payment-paid" : "payment-pending")));
          const figures = MFB.el("dl", undefined, "order-figures");
          const values = [
            ["Order value", amount(order.total)],
            ["Bill value", order.billUnderReview ? "Under review" : amount(order.billValue)],
            ["Difference", amount(order.difference)],
            ["Verified paid", amount(order.verifiedPaid)],
            ["Pending verification", order.billUnderReview ? "Under review" : amount(order.pendingVerification)],
          ];
          if (order.liveOrder) values.splice(3, 2);
          if (order.coinsUsed != null) values.push(["Coins used", MFB.money(order.coinsUsed) + " Coins"]);
          if (order.coinsSnapshot != null) values.push(["Historical Coins balance", MFB.money(order.coinsSnapshot) + " Coins"]);
          for (const [label, value] of values) {
            const pair = MFB.el("div");
            pair.append(MFB.el("dt", label), MFB.el("dd", value));
            figures.append(pair);
          }
          card.append(figures);
          if (order.billId) card.append(MFB.el("p", "Bill " + order.billId + " · " + date(order.billDate)));
          if (order.paymentVerified) card.append(MFB.el("p", "Bank verified" +
            (order.paymentVerifiedAt ? " on " + date(order.paymentVerifiedAt) : ""), "history-note"));
          else if (/^paid$/i.test(order.paymentStatus))
            card.append(MFB.el("p", "Recorded as paid; bank matching is pending.", "history-note"));
          if (order.state && order.state !== "Not recorded" && !/^(paid|unpaid|pending)$/i.test(order.state) &&
              order.state.toLowerCase() !== order.paymentStatus.toLowerCase())
            card.append(MFB.el("p", "Order status: " + order.state));
        }
        for (const line of order.lines || []) card.append(MFB.el("div", line.name + " · Ordered " + line.quantity + " " + line.label + (line.actual == null ? "" : line.actual === 0 ? " · Skipped" : " · Packed " + line.actual + " " + line.label)));
        target.append(card);
      }
      if (ordered.length > visible) {
        const more = MFB.el("button", "Show more orders", "button");
        more.type = "button";
        more.onclick = () => { visible += 20; draw(); };
        target.append(more);
      }
    }
    draw();
  }
  return { render, amount, date, monthlyTotals };
})();
