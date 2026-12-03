"use strict";
const $ = id => document.getElementById(id);
const { api, mutate, auth, money, el } = MFB;
const isCart = document.body.dataset.page === "cart";
const coins = value => money(value) + " MFB Coins";
const signedCoins = value => (value > 0 ? "+" : value < 0 ? "−" : "") + money(Math.abs(value));
let member = null;
let variants = new Map();
let catalogueReady = false;
let busy = false;
const deliveryEditor = isCart ? null : window.createDeliveryEditor?.(loadMember);

const walletDate = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

function renderProfile() {
  const dashboard = $("profileDashboard");
  if (!dashboard) return;
  dashboard.hidden = !member;
  $("signInPanel")?.classList.toggle("is-signed-in", Boolean(member));
  $("googleLogin").hidden = Boolean(member);
  $("memberStatus").hidden = Boolean(member);
  if (!member) return;

  const hour = Number(new Intl.DateTimeFormat("en-GB", {
    hour: "numeric", hourCycle: "h23", timeZone: "Asia/Kolkata",
  }).format(new Date()));
  $("profileGreeting").textContent = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  $("profileName").textContent = member.name?.trim().split(/\s+/)[0] || "Member";
  $("profileCode").textContent = member.memberCode || member.id;
  if ($("bagsWithMember")) $("bagsWithMember").textContent =
    Number.isInteger(member.bagsWithMember) && member.bagsWithMember >= 0
      ? String(member.bagsWithMember) : "—";
  if ($("wasteCollection")) $("wasteCollection").textContent =
    ["Yes", "No"].includes(member.wasteCollection) ? member.wasteCollection : "—";
  $("wallet").textContent = member.openingReady ? signedCoins(member.coins) : "Balance pending";
  $("walletHint").textContent = !member.openingReady ? "Opening balance awaits reconciliation."
    : member.coins < 0 ? `Please load at least ${coins(-member.coins)} to clear your negative balance.`
    : member.coins === 0 ? "Please load Coins before your next order." : "";
  $("walletHint").hidden = !$("walletHint").textContent;

  const activity = member.walletActivity;
  $("walletStats").hidden = !activity || (!activity.lastLoaded && !activity.loadedThisMonth);
  $("walletActivity").hidden = !activity?.recent?.length;
  if (activity) {
    $("lastLoaded").textContent = activity.lastLoaded ? coins(activity.lastLoaded.change) : "No top-ups yet";
    $("lastLoadedDate").textContent = activity.lastLoaded ? walletDate.format(new Date(activity.lastLoaded.at)) : "";
    $("loadedThisMonth").textContent = money(activity.loadedThisMonth);
    const entries = $("walletEntries");
    entries.replaceChildren();
    const labels = { CREDIT: "Verified top-up", ORDER: "Order debit", CANCEL: "Order refund" };
    for (const { type, at, change } of activity.recent) {
      const line = el("div", undefined, "wallet-entry");
      const detail = el("div", labels[type] || type);
      detail.append(el("small", walletDate.format(new Date(at))));
      line.append(detail, el("strong", (change > 0 ? "+" : "") + money(change)));
      entries.append(line);
    }
    if (!entries.children.length) entries.append(el("p", "No wallet activity yet."));
  }
  let topUpUrl;
  try { topUpUrl = new URL(config.coinsLoadUrl, location.href); } catch {}
  const showTopUp = config.mode === "live" && Boolean(config.coinsLoadUrl) && topUpUrl?.protocol === "https:";
  $("walletTopUp").hidden = !showTopUp;
  if (showTopUp) $("walletTopUpLink").href = topUpUrl.href;
}

function render() {
  const wallet = $("wallet");
  wallet.textContent = member?.openingReady ? "Wallet balance " + coins(member.coins) : "";
  if (!isCart) {
    renderProfile();
    deliveryEditor?.show(member);
    MFBHistory.render($("orders"), member?.orders || [], member?.source);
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

let memberLoad = 0;
async function loadMember() {
  const request = ++memberLoad;
  const status = $("memberStatus");
  status.textContent = "Loading your account…";
  try {
    const profile = await api(isCart || config.mode === "demo" ? "me" : "memberProfile");
    if (request !== memberLoad) return;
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
    if (request !== memberLoad) return;
    member = null;
    $("signup").hidden = true;
    $("logout").hidden = false;
    status.textContent = error.message;
  }
  render();
}

$("demoLogin").onclick = loadMember;
$("logout").onclick = () => {
  memberLoad++;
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
