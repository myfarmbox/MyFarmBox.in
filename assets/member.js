"use strict";
const $ = id => document.getElementById(id);
const { api, mutate, auth, money, el } = MFB;
const isCart = document.body.dataset.page === "cart";
const coins = value => money(value) + " MFB Coins";
let member = null;
let variants = new Map();
let catalogueReady = false;
let busy = false;
const deliveryEditor = isCart ? null : window.createDeliveryEditor?.(loadMember);

function render() {
  const wallet = $("wallet");
  wallet.textContent = member?.openingReady ? "Wallet balance " + coins(member.coins) : "";
  if (!isCart) {
    deliveryEditor?.show(member);
    $("orders").replaceChildren();
    for (const order of [...(member?.orders || [])].reverse()) {
      const card = el("article", undefined, "order");
      card.append(el("strong", "Order " + order.id.slice(0, 8)));
      card.append(el("div", coins(order.total) + " · " + order.state +
        (order.deliveryDate ? " · Delivery " + order.deliveryDate : "")));
      for (const line of order.lines) card.append(el("div", line.name + " · " + line.label + " × " + line.quantity));
      $("orders").append(card);
    }
    if (member && !$("orders").children.length) $("orders").append(el("p", "No orders yet."));
    return;
  }

  const lines = MFBBasket.read();
  const target = $("lines");
  let total = 0;
  let valid = catalogueReady && lines.length > 0;
  target.replaceChildren();
  for (const [index, line] of lines.entries()) {
    const item = variants.get(line.variant);
    const inRange = item && line.quantity >= item.min && line.quantity <= item.max;
    valid = valid && Boolean(inRange);
    total += item ? item.price * line.quantity : 0;
    const row = el("div", undefined, "cart-line");
    const info = el("div", item?.name || line.variant);
    info.append(el("small", item ? item.label + " · " + coins(item.price * line.quantity) :
      catalogueReady ? "Currently unavailable" : "Checking availability"));
    const quantity = el("input");
    quantity.type = "number";
    quantity.min = item?.min || 1;
    quantity.max = item?.max || 99;
    quantity.value = line.quantity;
    quantity.disabled = !item || busy;
    quantity.setAttribute("aria-label", "Quantity for " + (item?.name || line.variant));
    quantity.onchange = () => {
      const value = quantity.valueAsNumber;
      if (Number.isInteger(value) && value >= item.min && value <= item.max) {
        line.quantity = value;
        MFBBasket.write(lines);
      }
      render();
    };
    const remove = el("button", "Remove");
    remove.type = "button";
    remove.disabled = busy;
    remove.onclick = () => {
      lines.splice(index, 1);
      MFBBasket.write(lines);
      render();
    };
    row.append(info, quantity, remove);
    target.append(row);
  }
  if (!lines.length) target.append(el("p", "Your cart is empty."));
  $("total").textContent = catalogueReady ? coins(total) : "—";
  if (member?.openingReady && member.coins < 0) {
    wallet.textContent += ". Load at least " + coins(-member.coins) + " before ordering again.";
    valid = false;
  } else if (member?.openingReady && total > member.coins) {
    const shortfall = total - member.coins;
    const required = shortfall - member.coinsOverdraftLimit;
    wallet.textContent += required > 0
      ? ". Load at least " + coins(required) + " or reduce your cart to stay within the overdraft limit."
      : ". This order leaves a shortfall of " + coins(shortfall) + ".";
    if (required > 0) valid = false;
  }
  $("quickBuy").disabled = busy || !member?.openingReady || !valid;
  $("address").disabled = busy;
  $("logout").disabled = busy;
}

async function loadMember() {
  const status = $("memberStatus");
  try {
    const profile = await api("me");
    member = profile.staff || profile.signupRequired ? null : profile;
    $("logout").hidden = false;
    $("demoLogin").hidden = true;
    $("signup").hidden = !profile.signupRequired || profile.requested;
    if (profile.staff) status.textContent = "Staff account. Open the warehouse desk to manage orders.";
    else if (profile.signupRequired) status.textContent = profile.requested
      ? "Membership request received. Your account is awaiting approval."
      : "Request a MyFarmBox membership to place an order.";
    else {
      status.textContent = profile.name + (profile.openingReady ? "" : " · Opening balance awaits reconciliation");
      if (isCart && !$("address").value) $("address").value = profile.address || "";
    }
  } catch (error) {
    member = null;
    $("signup").hidden = true;
    $("logout").hidden = false;
    status.textContent = error.message;
  }
  render();
}

$("demoLogin").onclick = loadMember;
$("logout").onclick = () => {
  MFB.signout();
  member = null;
  $("signup").hidden = true;
  $("logout").hidden = true;
  $("demoLogin").hidden = config.mode !== "demo";
  $("memberStatus").textContent = "Signed out.";
  if (isCart) $("address").value = "";
  render();
};
$("signup").onsubmit = async event => {
  event.preventDefault();
  const button = $("signup").querySelector("button");
  button.disabled = true;
  try {
    await mutate("requestMembership", { name: $("signupName").value.trim() });
    $("signupName").value = "";
    await loadMember();
  } catch (error) {
    $("memberStatus").textContent = error.message;
  } finally {
    button.disabled = false;
  }
};

if (isCart) {
  const status = $("checkoutStatus");
  $("quickBuy").onclick = async () => {
    if (busy || !member?.openingReady) return;
    const address = $("address").value.trim();
    if (!address) {
      status.textContent = "Enter your delivery address.";
      $("address").focus();
      return;
    }
    busy = true;
    status.textContent = "Placing your order…";
    render();
    try {
      const order = await mutate("checkout", { address, lines: MFBBasket.read() });
      MFBBasket.write([]);
      const result = order.data || order;
      status.textContent = "Order " + order.id.slice(0, 8) + " confirmed.";
      $("confirmationDetails").textContent = status.textContent
        + (result.deliveryDate ? " Delivery " + result.deliveryDate + "." : "")
        + (result.coinsAfter < 0
          ? " Your wallet is negative. Load at least " + coins(-result.coinsAfter) + " before your next order."
          : "");
      $("confirmation").showModal();
      await loadMember();
    } catch (error) {
      status.textContent = error.message;
    } finally {
      busy = false;
      render();
    }
  };
  async function loadCatalogue() {
    try {
      const catalog = await api("catalog");
      variants = new Map(catalog.flatMap(product => product.variants.map(variant =>
        [variant.id, { ...variant, name: product.name }])));
      catalogueReady = true;
    } catch (error) {
      status.textContent = error.message;
    }
    render();
  }
  loadCatalogue();
  window.addEventListener("pageshow", render);
  window.addEventListener("storage", render);
}
render();
if (config.mode !== "demo" && (!config.apiUrl || !config.googleClientId)) {
  $("demoLogin").hidden = true;
  $("stage").textContent = "Member checkout is awaiting setup.";
} else {
  auth(loadMember);
  window.enableMemberMobileLogin?.(loadMember);
}
