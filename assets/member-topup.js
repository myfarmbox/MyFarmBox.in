"use strict";
window.createProfileTopup = (getMember, refreshAccount) => {
  const $ = id => document.getElementById(id);
  const dialog = $("coinsLoadDialog"), status = $("topupStatus");
  const whatsappLink = $("topupWhatsApp");
  let payment = null, memberId = "", version = 0, working = false;
  let whatsappMessage = "";
  const buttons = ["createTopup", "notifyTopup", "checkTopup", "changeTopup", "newTopup"];
  function busy(value) { working = value; for (const id of buttons) $(id).disabled = value; }
  function current(id, request) { return getMember()?.id === id && version === request; }
  function clear() {
    payment = null; version++;
    $("coinsLoadTitle").textContent = "Load MFB Coins";
    $("topupPayment").hidden = true; $("topupAmountForm").hidden = false;
    $("newTopup").hidden = true;
    $("topupNotifyForm").hidden = false; $("topupPaymentReference").value = "";
    $("topupQr").replaceChildren(); $("topupUpiLink").removeAttribute("href");
    whatsappMessage = "";
    if (whatsappLink) { whatsappLink.hidden = true; whatsappLink.removeAttribute("href"); }
    status.textContent = ""; busy(false);
  }
  function updateWhatsApp() {
    if (!whatsappLink) return;
    const member = getMember();
    const number = String(window.MFB_CONFIG?.topupWhatsAppNumber || "").replace(/\D/g, "");
    const ready = payment && member?.id === memberId && /^[1-9]\d{7,14}$/.test(number) &&
      ["Awaiting verification", "Verify payment"].includes(payment.status);
    whatsappLink.hidden = !ready;
    if (!ready) { whatsappLink.removeAttribute("href"); whatsappMessage = ""; return; }
    const amount = Number(payment.amount).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const reference = $("topupPaymentReference").value.trim();
    whatsappMessage = "Hello MyFarmBox,\nI have paid ₹" + amount + " to load " + MFB.money(payment.amount * 100) + " MFB Coins.\n" +
      "Request ID: " + payment.id + "\nMember: " + (member.name || "Member") + " (" + member.id + ")" +
      (reference ? "\nUPI transaction reference: " + reference : "") +
      "\nPlease verify my payment and add the Coins. Thank you.";
    whatsappLink.href = "https://wa.me/" + number + "?text=" + encodeURIComponent(whatsappMessage);
  }
  function renderPayment(next) {
    if (!next || !/^MFBLOAD-[A-Z0-9]+$/.test(next.id) || !Number.isInteger(next.amount) ||
        next.amount < 500 || next.amount > 10000 || !String(next.upiLink).startsWith("upi://pay?"))
      throw new Error("Payment details are unavailable. Please try again.");
    const uri = new URL(next.upiLink);
    if (uri.searchParams.get("pa") !== next.upiId || Number(uri.searchParams.get("am")) !== next.amount)
      throw new Error("Payment details do not match the selected amount.");
    payment = next;
    $("topupAmountForm").hidden = true; $("topupPayment").hidden = false;
    $("topupPaymentAmount").textContent = MFB.money(next.amount * 100);
    $("topupRequestId").textContent = "Request " + next.id;
    $("topupUpiLink").href = next.upiLink;
    $("topupUpiId").textContent = next.upiId;
    $("topupPaymentReference").value = next.paymentReference || "";
    const notified = ["Awaiting verification", "Verify payment", "Approval processing", "Approved", "Verified"].includes(next.status);
    $("coinsLoadTitle").textContent = (next.credited || next.status === "Verified") ? "Coins added" : notified ? "Payment submitted" : "Load MFB Coins";
    $("topupPaymentDetails").hidden = notified;
    $("topupRequestId").hidden = notified;
    $("changeTopup").hidden = notified;
    $("newTopup").hidden = !notified;
    $("topupVerificationNote").hidden = notified;
    $("checkTopup").hidden = next.credited || next.status === "Verified";
    $("topupQr").replaceChildren();
    $("topupQr").hidden = notified;
    $("saveTopupQr").hidden = notified;
    if (window.QRCode && !notified) {
      new window.QRCode($("topupQr"), { text: next.upiLink, width: 220, height: 220,
        colorDark: "#000000", colorLight: "#ffffff", correctLevel: window.QRCode.CorrectLevel.M });
    }
    $("topupNotifyForm").hidden = notified;
    $("topupUpiLink").hidden = notified;
    status.textContent = next.credited || next.status === "Verified" ? "Your Coins have been added."
      : notified ? "We’ll add your Coins once your payment is verified." : "";
    updateWhatsApp();
  }
  if (whatsappLink) whatsappLink.onclick = event => {
    updateWhatsApp();
    if (!whatsappMessage) { event.preventDefault(); return; }
    // Do not await clipboard permission: the member's click must open WhatsApp directly.
    navigator.clipboard?.writeText(whatsappMessage).catch(() => {});
  };
  $("topupPaymentReference").oninput = updateWhatsApp;
  $("walletTopUpLink").onclick = () => {
    const member = getMember();
    if (!member?.topupEnabled) return;
    if (working) return;
    if (memberId !== member.id || (payment?.credited || payment?.status === "Verified")) { clear(); memberId = member.id; }
    if (!dialog.open) dialog.showModal();
  };
  $("closeCoinsLoad").onclick = () => dialog.close();
  document.querySelectorAll("[data-topup-amount]").forEach(button => {
    button.onclick = () => { if (!working) $("topupAmount").value = button.dataset.topupAmount; };
  });
  $("topupAmountForm").onsubmit = async event => {
    event.preventDefault();
    if (working || !getMember()?.topupEnabled) return;
    const amount = Number($("topupAmount").value), id = getMember().id, request = ++version;
    if (!Number.isInteger(amount) || amount < 500 || amount > 10000) { status.textContent = "Choose a whole-rupee amount from ₹500 to ₹10,000."; return; }
    busy(true); status.textContent = "Preparing your payment…";
    const finish = MFBPending.start(status, $("createTopup"));
    try {
      const result = await MFB.mutate("createProfileTopup", { amount });
      if (!current(id, request)) return;
      if (result.amount !== amount) throw new Error("Payment amount changed. Please try again.");
      renderPayment(result);
    } catch (error) { if (current(id, request)) status.textContent = error.message; }
    finally { finish(); if (current(id, request)) busy(false); }
  };
  $("topupNotifyForm").onsubmit = async event => {
    event.preventDefault();
    if (working || !payment || !getMember()) return;
    const id = getMember().id, request = ++version;
    busy(true); status.textContent = "Submitting for verification…";
    const finish = MFBPending.start(status, $("notifyTopup"));
    try {
      const result = await MFB.mutate("notifyProfileTopup", { topupId: payment.id,
        paymentReference: $("topupPaymentReference").value.trim() });
      if (current(id, request)) renderPayment(result);
    } catch (error) { if (current(id, request)) status.textContent = error.message; }
    finally { finish(); if (current(id, request)) busy(false); }
  };
  $("checkTopup").onclick = async () => {
    if (working || !payment || !getMember()) return;
    const id = getMember().id, request = ++version;
    busy(true); status.textContent = "Checking payment…";
    const finish = MFBPending.start(status, $("checkTopup"));
    try {
      const result = await MFB.api("profileTopupStatus", { topupId: payment.id });
      if (!current(id, request)) return;
      finish();
      renderPayment(result);
      if (result.credited || result.status === "Verified") await refreshAccount();
    } catch (error) { if (current(id, request)) status.textContent = error.message; }
    finally { finish(); if (current(id, request)) busy(false); }
  };
  $("newTopup").onclick = () => { if (!working) clear(); };
  $("changeTopup").onclick = () => { if (!working) clear(); };
  $("copyTopupUpi").onclick = async () => {
    if (!payment) return;
    try { await navigator.clipboard.writeText(payment.upiId); status.textContent = "UPI ID copied."; }
    catch { status.textContent = "Copy the UPI ID shown above."; }
  };
  $("saveTopupQr").onclick = () => {
    const canvas = $("topupQr").querySelector("canvas"), img = $("topupQr").querySelector("img");
    const src = canvas ? canvas.toDataURL("image/png") : img?.src;
    if (!src || !payment) return;
    const link = document.createElement("a"); link.href = src; link.download = payment.id + "-QR.png";
    document.body.appendChild(link); link.click(); link.remove();
  };
  return { sync(member) {
    if (!member || (memberId && member.id !== memberId)) { clear(); dialog.close(); memberId = ""; }
    $("walletTopUp").hidden = !member?.topupEnabled;
  } };
};
