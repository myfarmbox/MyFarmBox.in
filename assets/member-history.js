"use strict";
window.MFBHistory = (() => {
  const dateFormat = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
  const amount = value => typeof value === "number" && Number.isFinite(value) ? "₹" + MFB.money(value) : "—";
  const date = value => value && Number.isFinite(Date.parse(value)) ? dateFormat.format(new Date(value)) : "Date not recorded";
  function render(target, orders, source) {
    let visible = 20;
    const ordered = source === "members_sheet" ? orders : [...orders].reverse();
    function draw() {
      target.replaceChildren();
      if (source === "members_sheet") {
        target.append(MFB.el("p", "Difference = bill − order. Check Coins activity for any debit or refund.", "history-note"));
        target.append(MFB.el("p", "Payment statuses are imported records; bank verification is pending.", "history-note"));
      }
      if (!ordered.length) target.append(MFB.el("p", "No matched orders to show yet."));
      for (const order of ordered.slice(0, visible)) {
        const card = MFB.el("article", undefined, "order");
        const heading = MFB.el("div", undefined, "order-heading");
        heading.append(MFB.el("strong", "Order " + order.id), MFB.el("span", date(order.at)));
        card.append(heading);
        if (source !== "members_sheet") {
          card.append(MFB.el("p", MFB.money(order.total) + " MFB Coins · " + order.state +
            (order.deliveryDate ? " · Delivery " + order.deliveryDate : "")));
        } else {
          const figures = MFB.el("dl", undefined, "order-figures");
          const values = [
            ["Order value", amount(order.total)],
            ["Bill value", order.billUnderReview ? "Under review" : amount(order.billValue)],
            ["Difference", amount(order.difference)],
            ["Coins used", order.coinsUsed === null ? "Not recorded" : MFB.money(order.coinsUsed) + " Coins"],
            ["Historical Coins balance", order.coinsSnapshot === null ? "Not recorded" : MFB.money(order.coinsSnapshot) + " Coins"],
          ];
          for (const [label, value] of values) {
            const pair = MFB.el("div");
            pair.append(MFB.el("dt", label), MFB.el("dd", value));
            figures.append(pair);
          }
          card.append(figures);
          if (order.billId) card.append(MFB.el("p", "Bill " + order.billId + " · " + date(order.billDate)));
          card.append(MFB.el("p", "Payment (recorded): " + order.paymentStatus));
          if (order.state && order.state !== "Not recorded") card.append(MFB.el("p", "Order status: " + order.state));
        }
        for (const line of order.lines || []) card.append(MFB.el("div", line.name + " · " + line.label + " × " + line.quantity));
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
  return { render, amount, date };
})();
