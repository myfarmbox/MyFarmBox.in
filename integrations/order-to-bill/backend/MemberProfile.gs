// Read-only account view. Transaction processing remains in Code.gs.
function configureMemberProfile() {
  properties_().setProperty("MEMBER_PROFILE_SHEET_ID", "1LV2VwqV66XF4HavDbS5vhRB65J5cJ4F7CrdR22UdyxU");
}

function profileAmount_(value) {
  if (value === "" || value === null || value === undefined || typeof value === "boolean") return null;
  const number = Number(value);
  return Number.isFinite(number) ? Math.round(number * 100) : null;
}

function profileDate_(value) {
  if (!value) return "";
  if (value instanceof Date) return Number.isFinite(value.getTime()) ? value.toISOString() : "";
  const text = String(value).trim();
  // Shopify manual-order rows use M/D/YYYY; avoid browser-dependent parsing.
  const slash = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  if (slash) {
    const month = Number(slash[1]), day = Number(slash[2]), year = Number(slash[3]);
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCMonth() === month - 1 && date.getUTCDate() === day
      ? date.toISOString() : "";
  }
  return /^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(text) && Number.isFinite(Date.parse(text)) ? text : "";
}

function sheetMemberProfile_(email) {
  const id = properties_().getProperty("MEMBER_PROFILE_SHEET_ID");
  if (!id) throw new Error("Member profile connection awaits setup");
  const phone = email.startsWith("phone:");
  if (phone && !yes_(properties_().getProperty("PHONE_LOGIN_ENABLED")))
    throw new Error("Mobile sign-in is unavailable");
  // Identity comes only from the authenticated proxy. Never match private history by name.
  const matches = rows_(id, "Members_3.0").filter(row => phone
    ? mobileForMember_(row) === email.slice(6)
    : String(row.Email || "").trim().toLowerCase() === email);
  if (matches.length !== 1) throw new Error("Your email or mobile must match one member. Please contact MyFarmBox.");
  const member = matches[0];
  const status = String(member.Account_Status || "").trim().toLowerCase();
  if (!yes_(member.Active) || (status && status !== "active")) throw new Error("An active membership is required");
  const memberId = text_(member.Member_ID, 100);
  const ledger = rows_(id, "Coins_Ledger").filter(row => row.Member_ID === memberId && row.Status === "Posted");
  const balance = profileAmount_(member.MFB_Coins_Balance);
  const openingReady = balance !== null && ledger.some(row => row.Transaction_Type === "Opening Balance");
  const orders = rows_(id, "Orders").filter(row => row.Member_ID === memberId);
  const ownIds = new Set(orders.map(row => String(row.Order_ID)));
  const bills = rows_(id, "Bills").filter(row => ownIds.has(String(row.Matched_Order_ID)) ||
    String(row.Candidate_Order_IDs || "").split(/,\s*/).some(orderId => ownIds.has(orderId)));
  const conflicts = new Set(bills.filter(row => row.Match_Status === "Review - existing bill differs")
    .flatMap(row => String(row.Candidate_Order_IDs || "").split(/,\s*/)));
  const billMap = new Map(bills.filter(row => row.Match_Status === "Matched")
    .map(row => [String(row.Matched_Order_ID), row]));
  const activity = ledger.map(row => ({
    type: String(row.Transaction_Type || "Transaction"),
    at: profileDate_(row.Created_At), change: profileAmount_(row.Coins_Change),
  })).filter(row => row.at && row.change !== null).sort((a, b) => a.at.localeCompare(b.at));
  const topUps = activity.filter(row => /^(top[ -]?up|credit|coins load|payment)$/i.test(row.type) && row.change > 0);
  const month = Utilities.formatDate(new Date(), "Asia/Kolkata", "yyyy-MM");
  return {
    id: memberId, memberCode: memberId, name: String(member.Name || "Member"), email,
    staff: false, source: "members_sheet", canEditDelivery: false,
    address: String(member.Address || ""), coordinates: parseMemberPin_(member.Lat_Long),
    landmark: String(member.Delivery_Note || ""), alternateNumber: String(member.Alternate_Number || ""),
    coins: openingReady ? balance : null, openingReady,
    walletActivity: {
      lastLoaded: topUps.length ? topUps[topUps.length - 1] : null,
      loadedThisMonth: topUps.filter(row => Utilities.formatDate(new Date(row.at), "Asia/Kolkata", "yyyy-MM") === month)
        .reduce((sum, row) => sum + row.change, 0),
      recent: activity.filter(row => row.type !== "Opening Balance").slice(-8).reverse(),
      entries: activity.slice().reverse(),
    },
    orders: orders.map(row => {
      const orderId = String(row.Order_ID), matchedBill = billMap.get(orderId);
      const ordered = profileAmount_(row.Order_Value_INR);
      const billUnderReview = conflicts.has(orderId) && !matchedBill;
      const billed = billUnderReview ? null : profileAmount_(row.Bill_Value_INR);
      return {
        id: orderId, at: profileDate_(row.Created_At), total: ordered,
        billValue: billed, difference: ordered !== null && billed !== null ? billed - ordered : null,
        billUnderReview, billId: matchedBill ? String(matchedBill.Bill_ID) : "",
        billDate: matchedBill ? profileDate_(matchedBill.Bill_Date) : "",
        paymentStatus: String(row.Payment_Status || "Not recorded"),
        state: String(row.Order_Status || "Not recorded"),
        coinsSnapshot: profileAmount_(row.Coins_Balance_Snapshot),
        coinsUsed: profileAmount_(row.Coins_Used_INR), lines: [], historical: true,
      };
    }).sort((a, b) => b.at.localeCompare(a.at) || a.id.localeCompare(b.id)),
  };
}
