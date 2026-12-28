"use strict";
const $ = id => document.getElementById(id);
const { api, mutate, auth, money, el } = MFB;
const startMemberPending = (...elements) => globalThis.MFBPending?.start?.(...elements) || (() => {});
const isCart = document.body.dataset.page === "cart";
const preciseCoins = value => new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value / 100);
const coins = value => money(value) + " MFB Coins";
const signedCoins = value => (value > 0 ? "+" : value < 0 ? "−" : "") + money(Math.abs(value));
let member = null;
let variants = new Map();
let catalogueReady = false;
let catalogueLoading = true;
let busy = false;
let autoOpenCoins = !isCart && new URL(location.href).searchParams.get("loadCoins") === "1";
const deliveryEditor = isCart ? null : window.createDeliveryEditor?.(loadMember);
const registration = window.createMemberSignup?.(loadMember);
const topupUI = isCart ? null : window.createProfileTopup?.(() => member, loadMember);

const walletDate = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

if (!isCart) {
  function showAccountActivity() {
    const showCoins = ["#wallet", "#coins"].includes(location.hash);
    $("orders").hidden = showCoins;
    $("walletActivity").hidden = !showCoins;
    $("showAccountOrders").toggleAttribute("aria-current", !showCoins);
    $("showAccountCoins").toggleAttribute("aria-current", showCoins);
    (showCoins ? $("showAccountCoins") : $("showAccountOrders")).setAttribute("aria-current", "true");
  }
  for (const tab of [$("showAccountOrders"), $("showAccountCoins")]) {
    tab.addEventListener("click", event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (location.hash !== tab.hash) history.pushState(null, "", tab.hash);
      showAccountActivity();
    });
  }
  window.addEventListener("hashchange", showAccountActivity);
  showAccountActivity();
}

function renderAccountDetails(profile) {
  const contactNumber = String(profile.contactNumber || profile.mobileNumber || "").trim();
  const countryCode = String(profile.countryCode || "").replace(/^\+/, "");
  $("accountContactName").textContent = profile.name || "Not on file";
  $("accountContactPhone").textContent = contactNumber
    ? countryCode && !contactNumber.startsWith("+") ? "+" + countryCode + " " + contactNumber : contactNumber
    : "Not on file";
  $("accountContactAlternate").textContent = profile.alternateNumber || "Not on file";
  $("accountContactEmail").textContent = /^[^\s@]+@[^\s@]+$/.test(profile.email || "") ? profile.email : "Not on file";

  const requestLink = $("requestProfileEdit");
  if (requestLink) {
    const link = new URL(requestLink.href);
    link.searchParams.set("text", [
      "Hi MyFarmBox team, I’d like to update the Gmail address I use to sign in.",
      "Member name — " + (profile.name || "[Your name]"),
      "New Gmail address — [Enter a Gmail address you can sign in to]",
    ].join("\n"));
    requestLink.href = link.href;
  }

  const household = [["accountHousehold", profile.householdSize], ["accountAdults", profile.adults],
    ["accountChildren", profile.children]];
  let hasFamily = false;
  for (const [id, value] of household) {
    const present = value != null && String(value).trim() !== "" &&
      Number.isSafeInteger(Number(value)) && Number(value) >= 0;
    $(id + "Row").hidden = !present;
    $(id).textContent = present ? String(Number(value)) : "";
    hasFamily ||= present;
  }
  $("accountFamilyDetails").hidden = !hasFamily;
  $("accountFamilyEmpty").hidden = hasFamily;
  $("accountBags").textContent = Number.isInteger(profile.bagsWithMember) && profile.bagsWithMember >= 0
    ? String(profile.bagsWithMember) : "Not on file";
  $("accountWaste").textContent = ({ Yes: "Enabled", No: "Off" })[profile.wasteCollection] || "Not on file";
}

function renderProfile() {
  const dashboard = $("profileDashboard");
  if (!dashboard) return;
  dashboard.hidden = !member;
  $("signInPanel")?.classList.toggle("is-signed-in", Boolean(member));
  $("googleLogin").hidden = Boolean(member);
  $("memberStatus").hidden = Boolean(member);
  topupUI?.sync(member);
  if (!member) return;

  renderAccountDetails(member);
  const firstName = member.name?.trim().split(/\s+/)[0];
  $("profileName").textContent = firstName ? "Hello, " + firstName + "!" : "Hello!";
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
  $("walletStats").hidden = !activity;
  if (activity) {
    $("lastLoaded").textContent = activity.lastLoaded ? coins(activity.lastLoaded.change) : "No top-ups yet";
    $("lastLoadedDate").textContent = activity.lastLoaded ? MFBHistory.date(activity.lastLoaded.at) : "";
    $("lastLoadedDate").hidden = !activity.lastLoaded;
    $("loadedThisMonth").textContent = Number.isFinite(activity.loadedThisMonth)
      ? coins(activity.loadedThisMonth) : "—";
  }
  if (member.historyPending) {
    $("walletEntries").replaceChildren(el("p", "Loading your Coins transactions…", "history-note mfb-history-pending"));
  } else {
    MFBHistory.renderWallet($("walletEntries"), activity);
  }
  $("walletTopUp").hidden = config.mode !== "live" || !member.topupEnabled || !topupUI;
}

function render() {
  $("signInPanel")?.classList.toggle("is-signed-in", Boolean(member));
  $("googleLogin").hidden = Boolean(member);
  const wallet = $("wallet");
  wallet.textContent = member?.openingReady ? "Wallet balance " + coins(member.coins) : "";
  if (!isCart) {
    renderProfile();
    deliveryEditor?.show(member);
    const orderEntries = $("orderEntries");
    if (member?.historyPending) {
      orderEntries.replaceChildren(el("p", "Loading your order history…", "history-note mfb-history-pending"));
    } else {
      MFBHistory.render(orderEntries, member?.orders || [], member?.source);
      if (member?.historyError) {
        for (const [target, label] of [[orderEntries, "order history"], [$("walletEntries"), "Coins transactions"]]) {
          const retry = el("button", "Retry", "account-secondary");
          retry.type = "button";
          retry.onclick = () => loadMemberHistory(memberLoad, member.id);
          target.append(el("p", "Could not load your " + label + ".", "history-note"), retry);
        }
      }
    }
    return;
  }

  const lines = MFBBasket.read();
  const target = $("lines");
  let total = 0;
  const packTotals=new Map();for(const l of lines)packTotals.set(l.variant,(packTotals.get(l.variant)||0)+l.quantity);
  let valid = catalogueReady && lines.length > 0;
  let hasUnavailableItems = false;
  let hasItemSelectionsToFix = false;
  target.replaceChildren();
  for (const [index, line] of lines.entries()) {
    const item = variants.get(line.variant);
    const inRange = item && packTotals.get(line.variant) >= item.min && packTotals.get(line.variant) <= item.max;
    const unavailable = catalogueReady && !item;
    hasUnavailableItems ||= unavailable;
    let quote=null,prepError='';try{if(item)quote=MFBPreparation.quote(item,line.quantity,line.preparation,item.preparation);}catch(error){prepError=error.message;valid=false;}
    hasItemSelectionsToFix ||= Boolean(item && (!inRange || prepError));
    valid = valid && Boolean(inRange);
    total += quote?.total||0;
    const row = el("div", undefined, "cart-line");
    const info = el("div", undefined, "cart-item-info");
    info.append(el("strong",item?.name || line.variant,"cart-item-name"));
    if (unavailable) info.append(el("span", "Unavailable", "cart-unavailable-tag"));
    else info.append(el("small", item ? item.label + " · " + line.quantity + (line.quantity===1?" pack":" packs") : catalogueLoading?"Checking availability":"Availability could not be checked","cart-item-detail"));
    if (item && !inRange) {
      const quantityHint = item.min === item.max
        ? `Choose exactly ${item.min} ${item.min === 1 ? "pack" : "packs"} in total for this pack size.`
        : `Choose ${item.min} to ${item.max} packs in total for this pack size.`;
      info.append(el("small", quantityHint, "preparation-breakdown"));
    }
    if(item){
      let selectedPreparation='';try{selectedPreparation=MFBPreparation.displayName(line.preparation);}catch{}
      if(selectedPreparation&&selectedPreparation!=='Whole')info.append(el('small','Preparation: '+selectedPreparation,'preparation-selected'));
      if(quote?.preparation)info.append(el('small','Includes '+preciseCoins(quote.preparation)+' Coins preparation','preparation-breakdown'));
      if(prepError)info.append(el('small','Remove this item and choose it again from Products to update preparation.','preparation-breakdown'));
    }
    const amount=el("div",undefined,"cart-line-coins");
    amount.append(el("strong",quote?preciseCoins(quote.total):"—"),el("small","Coins"));
    amount.setAttribute("aria-label",quote?coins(quote.total):"Amount unavailable");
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
    const controls=el("div",undefined,"cart-line-controls");
    controls.append(quantity,remove);
    row.append(info, amount, controls);
    target.append(row);
  }
  if (!lines.length) {
    const empty = el("div", undefined, "empty-basket");
    empty.append(el("span", "A fresh start", "eyebrow"), el("h3", "Your basket is waiting."), el("p", "Explore this week’s harvest and choose what your family needs.")); target.append(empty);
  }
  if ($("cartItemCount")) $("cartItemCount").textContent = lines.reduce((sum, line) => sum + line.quantity, 0) + " items";
  if ($("cartCheckoutFields")) $("cartCheckoutFields").hidden = !lines.length;
  if ($("cartWalletHint")) $("cartWalletHint").textContent = "";
  if ($("cartLoadCoins")) $("cartLoadCoins").hidden = !member?.openingReady || (member.coins > 0 && total <= member.coins);
  wallet.classList.toggle("is-negative", Boolean(member?.openingReady && member.coins < 0));
  wallet.textContent = member?.openingReady ? (member.coins > 0 ? "+" : member.coins < 0 ? "−" : "") + preciseCoins(Math.abs(member.coins)) : member ? "Balance pending" : "Sign in to view";
  $("total").textContent = catalogueReady ? coins(total) : "—";
  if ($("cartListTotal")) $("cartListTotal").textContent = catalogueReady ? coins(total) : "—";
  if ($("cartListTotalRow")) $("cartListTotalRow").hidden = !lines.length;
  const orderingGrace = Date.now() >= Date.parse('2026-12-11T00:00:00+05:30') && Date.now() < Date.parse('2027-02-01T00:00:00+05:30');
  if (member?.openingReady && orderingGrace && total > member.coins) {
    if ($('cartWalletHint')) $('cartWalletHint').textContent = 'You can place orders with a negative balance through 31 January 2027. Please load Coins to settle your balance.';
  } else if (member?.openingReady && member.coins < 0) {
    if ($("cartWalletHint")) $("cartWalletHint").textContent = "Load " + preciseCoins(-member.coins) + " Coins to clear your balance.";
    valid = false;
  } else if (member?.openingReady && total > member.coins) {
    const shortfall = total - member.coins;
    const required = shortfall - member.coinsOverdraftLimit;
    if ($("cartWalletHint")) $("cartWalletHint").textContent = required > 0
      ? ". Load at least " + coins(required) + " or reduce your cart to stay within the overdraft limit."
      : ". This order leaves a shortfall of " + coins(shortfall) + ".";
    if (required > 0) valid = false;
  }
  const itemWarning = $("cartItemWarning");
  const warning = hasUnavailableItems
    ? "Some items are unavailable for this delivery. Please remove the items marked Unavailable to continue."
    : hasItemSelectionsToFix
      ? "Please update the quantities or preparation options flagged in your cart to continue."
      : "";
  if (itemWarning && itemWarning.textContent !== warning) itemWarning.textContent = warning;
  $("quickBuy").disabled = busy || !member?.openingReady || !valid;
  $("address").disabled = busy;
  $("logout").disabled = busy;
}

let memberLoad = 0;
async function loadMember() {
  const request = ++memberLoad;
  const status = $("memberStatus");
  status.textContent = "Loading your account…";
  const finish = startMemberPending(status);
  try {
    const profile = await api(config.mode === "demo" ? "me" : "memberAccess", { cart: isCart,summaryOnly: true });
    if (request !== memberLoad) return;
    member = profile.staff || profile.signupRequired ? null : profile;
    $("logout").hidden = false;
    $("demoLogin").hidden = true;
    registration?.show(profile);
    if (profile.staff) status.textContent = "Staff account. Open the warehouse desk to manage orders.";
    else if (profile.signupRequired) status.textContent = profile.signupEnabled ? "Complete your details to start shopping." : "New memberships are awaiting setup.";
    else {
      status.textContent = profile.name + (profile.openingReady ? "" : " · Opening balance awaits reconciliation");
      if (isCart && !$("address").value) $("address").value = profile.address || "";
    }
  } catch (error) {
    if (request !== memberLoad) return;
    member = null;
    registration?.show(null);
    $("logout").hidden = false;
    status.textContent = error.message;
  } finally {
    finish();
  }
  render();
  if(!isCart&&member?.historyPending)loadMemberHistory(request,member.id);
  if (config.mode === "live" && !autoOpenCoins) window.MFBWelcome?.member(member);
  if (autoOpenCoins && member?.topupEnabled && topupUI) { autoOpenCoins = false; $("walletTopUpLink").click(); }
}

async function loadMemberHistory(request,id){
  if(request!==memberLoad||member?.id!==id)return;
  member.historyPending=true;member.historyError=false;render();
  try{
    const full=await api('memberProfile');
    if(request!==memberLoad||member?.id!==id||full.id!==id)return;
    member=full;
  }catch(error){if(request!==memberLoad||member?.id!==id)return;member={...member,historyPending:false,historyError:true};}
  if(request===memberLoad&&member?.id===id)render();
}

$("demoLogin").onclick = loadMember;
function clearMemberSession() {
  memberLoad++;
  member = null;
  registration?.show(null);
  $("logout").hidden = true;
  $("demoLogin").hidden = config.mode !== "demo";
  $("memberStatus").textContent = "Signed out.";
  if (isCart) $("address").value = "";
  render();
}
$("logout").onclick = async () => {
  const button = $("logout");
  button.disabled = true;
  const finish = startMemberPending(button);
  try {
    await MFB.signout();
    clearMemberSession();
  } catch {
    const status = $("memberStatus");
    status.hidden = false;
    status.textContent = "Sign-out could not finish. Please try again.";
  } finally {
    finish();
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
    window.dispatchEvent(new CustomEvent("mfb-usage-action", { detail: "checkout_started" }));
    status.textContent = "Placing your order…";
    const finish = startMemberPending(status, $("quickBuy"));
    render();
    try {
      const basket=MFBBasket.read(),quote=basket.reduce((sum,l)=>sum+MFBPreparation.quote(variants.get(l.variant),l.quantity,l.preparation,variants.get(l.variant).preparation).total,0);
      const order = await mutate("checkout", { address, lines: basket, quote });
      window.dispatchEvent(new CustomEvent("mfb-usage-action", { detail: "checkout_completed" }));
      MFBBasket.write([]);
      const result = order.data || order;
      finish();
      status.textContent = "Order " + order.id + " confirmed.";
      $("confirmationDetails").textContent = order.id;
      $("confirmationDelivery").textContent = result.deliveryDate ? (window.MFBDeliverySchedule?.formatDeliveryDate(result.deliveryDate) || walletDate.format(new Date(result.deliveryDate + "T12:00:00+05:30"))) : "To be confirmed";
      $("confirmationTotal").textContent = preciseCoins(result.total) + " Coins";
      $("confirmationBalance").textContent = (result.coinsAfter > 0 ? "+" : result.coinsAfter < 0 ? "−" : "") + preciseCoins(Math.abs(result.coinsAfter));
      $("confirmationHint").textContent = result.coinsAfter < 0
        ? "Load " + preciseCoins(-result.coinsAfter) + " Coins to settle your balance. Final weights are adjusted after packing."
        : "We’ll adjust your Coins for final weights and any skipped items after packing.";
      $("confirmationLoadCoins").hidden = result.coinsAfter > 0;
      $("confirmation").showModal();
      await loadMember();
    } catch (error) {
      status.textContent = error.message;
    } finally {
      finish();
      busy = false;
      render();
    }
  };
  async function loadCatalogue() {
    const loading = $("cartLoading");
    loading.hidden = false;
    const finish = startMemberPending(loading);
    try {
      const catalog = await api("catalog");
      variants = new Map(catalog.flatMap(product => product.variants.map(variant =>
        [variant.id, { ...variant, name: product.name, preparation:product.preparation }])));
      catalogueReady = true;
    } catch (error) {
      status.textContent = error.message;
    } finally {
      finish();
      catalogueLoading = false;
      loading.hidden = true;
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
  auth(loadMember, clearMemberSession);
}
