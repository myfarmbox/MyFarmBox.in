"use strict";
const $ = (id) => document.getElementById(id);
const { api, mutate, auth, money, el } = MFB;
let catalog = [],
  member = null,
  busy = false;
let cart = JSON.parse(localStorage.getItem("mfb-staging-basket") || "{}");
function status(id, message, error = false) {
  $(id).textContent = message;
  $(id).classList.toggle("error", error);
}
function total() {
  return Object.entries(cart).reduce((sum, [id, q]) => {
    const v = catalog.flatMap((p) => p.variants).find((v) => v.id === id);
    return sum + (v?.price || 0) * q;
  }, 0);
}
function renderCart() {
  $("cart").replaceChildren();
  for (const [id, quantity] of Object.entries(cart)) {
    const product = catalog.find((p) => p.variants.some((v) => v.id === id));
    const variant = product?.variants.find((v) => v.id === id);
    if (!variant) {
      delete cart[id];
      continue;
    }
    const line = el("div", undefined, "line");
    const text = el("div", product.name);
    text.append(el("small", variant.label + " × " + quantity));
    const buttons = el("div");
    const remove = el("button", "−");
    remove.type = "button";
    remove.setAttribute(
      "aria-label",
      "Remove one " + product.name + " " + variant.label,
    );
    remove.onclick = () => {
      cart[id]--;
      if (cart[id] <= 0) delete cart[id];
      renderCart();
    };
    buttons.append(el("span", money(variant.price * quantity)), remove);
    line.append(text, buttons);
    $("cart").append(line);
  }
  if (!$("cart").children.length)
    $("cart").append(el("p", "Choose some produce to begin."));
  const orderTotal = total();
  $("total").textContent = money(orderTotal) + " MFB Coins";
  const wallet = $("walletSummary");
  wallet.textContent = "";
  if (member?.openingReady) {
    wallet.textContent = "Wallet balance " + money(member.coins) + " MFB Coins.";
    if (member.coins < 0) {
      wallet.textContent += " Load at least " + money(-member.coins) +
        " Coins before placing another order.";
    } else if (orderTotal - member.coins > member.coinsOverdraftLimit) {
      const topUp = orderTotal - member.coins - member.coinsOverdraftLimit;
      wallet.textContent += " This order exceeds the " + money(member.coinsOverdraftLimit) +
        " Coins overdraft limit. Load at least " + money(topUp) + " Coins or reduce your basket.";
    } else if (orderTotal > member.coins) {
      wallet.textContent += " This order will leave a shortfall of " +
        money(orderTotal - member.coins) + " Coins.";
    }
  }
  $("count").textContent = Object.values(cart).reduce((a, b) => a + b, 0);
  $("checkout").disabled = busy || !member || !member.openingReady || !total();
  localStorage.setItem("mfb-staging-basket", JSON.stringify(cart));
}
function renderProducts() {
  $("products").replaceChildren();
  const query = $("search").value.trim().toLowerCase();
  for (const product of catalog.filter((p) =>
    [p.name, p.tamil, p.category].join(" ").toLowerCase().includes(query),
  )) {
    const card = el("article", undefined, "product");
    card.append(
      el("div", product.name.slice(0, 2), "icon"),
      el("h3", product.name),
      el("p", product.tamil || product.category),
    );
    const select = el("select");
    select.setAttribute("aria-label", product.name + " pack size");
    for (const variant of product.variants)
      select.add(new Option(variant.label, variant.id));
    const price = el(
      "span",
      money(product.variants[0].price) + " MFB Coins",
      "price",
    );
    select.onchange = () =>
      (price.textContent =
        money(product.variants.find((v) => v.id === select.value).price) +
        " MFB Coins");
    const add = el("button", "Add +", "button");
    add.onclick = () => {
      const variant = product.variants.find((v) => v.id === select.value);
      const quantity = (cart[variant.id] || 0) + 1;
      if (quantity > variant.max) {
        status(
          "catalogStatus",
          "Maximum quantity reached for this pack.",
          true,
        );
        return;
      }
      cart[variant.id] = quantity;
      renderCart();
    };
    card.append(select, price, add);
    $("products").append(card);
  }
  if (!$("products").children.length)
    $("products").append(el("p", "No products match your search."));
}
async function loadMember() {
  try {
    member = await api("me");
    $("signup").hidden = true;
    if (member.signupRequired) {
      $("orders").replaceChildren();
      $("logout").hidden = false;
      $("signup").hidden = member.requested;
      status("memberStatus", member.requested
        ? "Membership request received. Your account is awaiting approval."
        : "Request a MyFarmBox membership to place an order.");
      member = null;
      renderCart();
      return;
    }
    if (member.staff) {
      member = null;
      status(
        "memberStatus",
        "Staff account connected. Open the warehouse desk.",
      );
      renderCart();
      return;
    }
    status(
      "memberStatus",
      member.name +
        " · " +
        money(member.coins) +
        " MFB Coins" +
        (member.openingReady ? "" : " · Opening balance awaits reconciliation"),
    );
    $("address").value = member.address || $("address").value;
    $("logout").hidden = false;
    $("demoLogin").hidden = true;
    $("orders").replaceChildren();
    for (const order of member.orders.slice().reverse()) {
      const card = el("article");
      card.append(
        el("b", "Order " + order.id.slice(0, 8)),
        el(
          "p",
          money(order.total) +
            " MFB Coins · " +
            order.state +
            (order.deliveryDate ? " · Delivery " + order.deliveryDate : ""),
        ),
      );
      for (const line of order.lines)
        card.append(
          el("small", line.name + " · " + line.label + " × " + line.quantity),
        );
      $("orders").append(card);
    }
    renderCart();
  } catch (error) {
    member = null;
    status("memberStatus", error.message, true);
    renderCart();
  }
}
$("search").oninput = renderProducts;
$("demoLogin").onclick = loadMember;
$("signup").onsubmit = async (event) => {
  event.preventDefault();
  const button = $("signup").querySelector("button");
  button.disabled = true;
  try {
    await mutate("requestMembership", { name: $("signupName").value.trim() });
    $("signupName").value = "";
    await loadMember();
  } catch (error) {
    status("memberStatus", error.message, true);
  } finally {
    button.disabled = false;
  }
};
$("logout").onclick = () => {
  $("signup").hidden = true;
  MFB.signout();
  member = null;
  $("orders").replaceChildren();
  $("address").value = "";
  $("logout").hidden = true;
  $("demoLogin").hidden = config.mode !== "demo";
  status("memberStatus", "Signed out.");
  renderCart();
};
$("checkout").onclick = async () => {
  if (busy) return;
  const address = $("address").value.trim();
  if (!address) {
    status("checkoutStatus", "Enter your delivery address.", true);
    return;
  }
  busy = true;
  renderCart();
  try {
    const order = await mutate("checkout", {
      address,
      lines: Object.entries(cart).map(([variant, quantity]) => ({
        variant,
        quantity,
      })),
    });
    cart = {};
    status("checkoutStatus", "Order " + order.id.slice(0, 8) + " confirmed.");
    const coinsAfter = order.data?.coinsAfter ?? order.coinsAfter;
    if (coinsAfter < 0) {
      $("negativeWalletMessage").textContent =
        "Your MFB Coins wallet is negative. Please load at least " +
        money(-coinsAfter) + " MFB Coins before your next purchase.";
      $("negativeWallet").showModal();
    }
    await loadMember();
  } catch (error) {
    status(
      "checkoutStatus",
      error.message + " Retry the same basket if the connection failed.",
      true,
    );
  } finally {
    busy = false;
    renderCart();
  }
};
(async () => {
  try {
    catalog = await api("catalog");
    renderProducts();
    renderCart();
    status(
      "catalogStatus",
      config.mode === "demo"
        ? "Sample catalogue and prices for staging review."
        : "Catalogue loaded from the product master.",
    );
  } catch (error) {
    status("catalogStatus", error.message, true);
  }
  auth(loadMember);
})();
