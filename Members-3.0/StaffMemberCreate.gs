// Additive module for the LIVE Members 3.0 project. See STAFF-MEMBER-CREATE.md.
// Route staffMemberCreateBoot/staffMemberCreate here before teamAccessRequireAction_.
function staffMemberCreateAccess_(email) {
  if (!email || typeof teamAccessFor_ !== 'function') throw Error('Team member access is unavailable.');
  const access = teamAccessFor_(email);
  if (!access.allowed || !(access.owner || (access.menus || []).includes('members')))
    throw Error('Members workspace access is required.');
  return String(email).trim().toLowerCase();
}
function staffMemberCreateBook_() {
  const props = properties_();
  if (!yes_(props.getProperty('SHEET_ORDER_FLOW_ENABLED'))) throw Error('The current member ledger service must be enabled.');
  const id = props.getProperty('MEMBER_PROFILE_SHEET_ID');
  if (!id) throw Error('Member profile workbook is not configured.');
  const book = SpreadsheetApp.openById(id);
  if (!book.getSheetByName('Members_3.0') || !book.getSheetByName('Coins_Ledger')) throw Error('Member and Coins ledger tabs are required.');
  return book;
}
function staffMemberCreateTable_(sheet, required, headersOnly) {
  const values = headersOnly ? sheet.getRange(1,1,1,sheet.getLastColumn()).getValues() : sheet.getDataRange().getValues(), headers = values[0].map(String);
  for (const key of required) if (headers.filter(h => h === key).length !== 1) throw Error('Check column ' + key + ' in ' + sheet.getName());
  return { sheet, headers, rows: values.slice(1).map((values, i) => ({ row: i + 2, values, data: Object.fromEntries(headers.map((h, j) => [h, values[j]])) })) };
}
function staffMemberCreatePhone_(phone, country, optional) {
  const text = String(phone || '').trim();
  if (!text && optional) return '';
  if (!text || /[^\d\s()+.-]/.test(text)) throw Error('Enter a valid phone number.');
  let digits = text.replace(/\D/g, '');
  const prefix = country.slice(1);
  if (text.startsWith('+')) {
    if (!digits.startsWith(prefix)) throw Error('Phone number and country code do not match.');
    digits = digits.slice(prefix.length);
  } else if (country === '+91' && digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  if (country === '+91' ? !/^[6-9]\d{9}$/.test(digits) : !/^\d{6,14}$/.test(digits)) throw Error('Enter a valid phone number for the selected country.');
  const full = country + digits;
  if (!/^\+[1-9]\d{7,14}$/.test(full)) throw Error('Enter a valid international phone number.');
  return full;
}
function staffMemberCreateFields_(data) {
  const text = (key, max, required) => {
    const value = String(data[key] || '').trim();
    if ((required && !value) || value.length > max || /\x00/.test(value)) throw Error('Check ' + key + '.');
    return value;
  };
  const countryCode = text('countryCode', 5, true);
  if (!/^\+[1-9]\d{0,3}$/.test(countryCode)) throw Error('Check country code.');
  const email = text('email', 254, false).toLowerCase();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw Error('Check the Google account email.');
  const phone = staffMemberCreatePhone_(data.phone, countryCode, false);
  const alternateNumber = staffMemberCreatePhone_(data.alternateNumber, countryCode, true);
  if (alternateNumber && alternateNumber === phone) throw Error('Alternate phone must differ from the primary phone.');
  const mapLink = text('mapLink', 500, false);
  if (mapLink && !/^https:\/\/(?:maps\.app\.goo\.gl\/|(?:www\.)?google\.[a-z.]+\/maps(?:\/|\?))/i.test(mapLink)) throw Error('Enter a Google Maps link.');
  let coordinates = null;
  if (data.coordinates != null) {
    const { lat, lng } = data.coordinates;
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) throw Error('Check delivery coordinates.');
    coordinates = { lat, lng };
  }
  if (data.wasteCollection !== true && data.wasteCollection !== false) throw Error('Choose whether waste collection is required.');
  return { name: text('name', 120, true), email, countryCode, phone, alternateNumber,
    address: text('address', 800, true), deliveryNote: text('deliveryNote', 300, false), mapLink, coordinates,
    wasteCollection: data.wasteCollection, notes: text('notes', 500, false) };
}
function staffMemberCreateSafe_(value) { return typeof value === 'string' && /^[=+@-]/.test(value) ? "'" + value : value; }
function staffMemberCreateColumn_(index) { let result = ''; for (let n = index + 1; n; n = Math.floor((n - 1) / 26)) result = String.fromCharCode(65 + (n - 1) % 26) + result; return result; }
function staffMemberCreateWrite_(table, row, data) {
  if (row > table.sheet.getMaxRows()) table.sheet.insertRowsAfter(table.sheet.getMaxRows(), row - table.sheet.getMaxRows());
  table.sheet.getRange(row, 1, 1, table.headers.length).setValues([table.headers.map(key => staffMemberCreateSafe_(data[key] ?? ''))]);
}
function staffMemberCreateAction_(action, data, email) {
  const actor = staffMemberCreateAccess_(email), book = staffMemberCreateBook_();
  const memberKeys = ['Member_ID','Name','Email','Mobile_Country_Code','Mobile_Number','Active','Account_Status','Address','Lat_Long','MFB_Coins_Balance','Jute_Bag_Balance','Waste_Collection','Created_At','Updated_At','Internal_Notes','Alternate_Number','Location','Delivery_Note'];
  const ledgerKeys = ['Transaction_ID','Member_ID','Transaction_Type','Coins_Change','Status','Created_At','Reference_ID','Reason','Source','Created_By','Idempotency_Key'];
  if (action === 'staffMemberCreateBoot') {
    staffMemberCreateTable_(book.getSheetByName('Members_3.0'), memberKeys, true);
    staffMemberCreateTable_(book.getSheetByName('Coins_Ledger'), ledgerKeys, true);
    return { enabled: true, actor, active: true, openingCoins: 0 };
  }
  if (action !== 'staffMemberCreate') throw Error('Unknown member creation action.');
  let fields, key;
  try {
    fields = staffMemberCreateFields_(data);
    key = String(data.requestId || '');
    if (!/^[a-zA-Z0-9-]{20,100}$/.test(key)) throw Error('Refresh the member form before saving.');
  } catch (error) { return { created: false, retryRequired: false, error: error.message }; }
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  let started = false;
  try {
    if (typeof requestClearRows_ === 'function') requestClearRows_();
    const members = staffMemberCreateTable_(book.getSheetByName('Members_3.0'), memberKeys);
    const ledger = staffMemberCreateTable_(book.getSheetByName('Coins_Ledger'), ledgerKeys);
    const logKeys = ['Request_ID','Actor','Member_ID','Created_At','Payload','Status'];
    let logSheet = book.getSheetByName('Team_Member_Creations');
    if (!logSheet) { logSheet = book.insertSheet('Team_Member_Creations'); logSheet.getRange(1,1,1,logKeys.length).setValues([logKeys]); logSheet.setFrozenRows(1); }
    const log = staffMemberCreateTable_(logSheet, logKeys), fingerprint = JSON.stringify(fields);
    let plan = log.rows.find(r => String(r.data.Request_ID) === key);
    if (plan && (plan.data.Actor !== actor || plan.data.Payload !== fingerprint)) throw Error('This request belongs to different member details.');
    if (plan) started = true;
    const resultFor = id => ({ created: true, id, name: fields.name, email: fields.email, phone: fields.phone, active: true, coins: 0 });
    if (plan?.data.Status === 'Completed') return resultFor(String(plan.data.Member_ID));
    const ownId = plan ? String(plan.data.Member_ID) : '';
    const existing = members.rows.find(r => String(r.data.Member_ID) !== ownId && (
      (fields.email && String(r.data.Email || '').trim().toLowerCase() === fields.email) ||
      mobileForMember_(r.data) === fields.phone));
    if (existing) return { created: false, retryRequired: started, existingMemberId: String(existing.data.Member_ID), error: 'A member already uses this email or phone: ' + String(existing.data.Member_ID) + '. Open the existing member instead.' };
    if (!plan) {
      const numbers = [...members.rows.map(r=>r.data.Member_ID),...log.rows.map(r=>r.data.Member_ID)].map(id=>/^MFBIN-(\d+)$/.exec(String(id))).filter(Boolean).map(m=>Number(m[1]));
      const id = 'MFBIN-' + String(Math.max(0,...numbers) + 1).padStart(6,'0');
      plan = { row: logSheet.getLastRow() + 1, data: { Request_ID:key, Actor:actor, Member_ID:id, Created_At:new Date().toISOString(), Payload:fingerprint, Status:'Pending' } };
      started = true; staffMemberCreateWrite_(log,plan.row,plan.data); SpreadsheetApp.flush();
    }
    const id = String(plan.data.Member_ID), matches = members.rows.filter(r=>String(r.data.Member_ID)===id);
    if (matches.length > 1) throw Error('Duplicate member IDs need review.');
    const saved = matches[0];
    if (saved && (String(saved.data.Email||'').trim().toLowerCase()!==fields.email || mobileForMember_(saved.data)!==fields.phone)) throw Error('The reserved member ID has changed. Check the member record.');
    const now = new Date().toISOString(), row = saved?.row || members.sheet.getLastRow()+1;
    const record = { Member_ID:id, Name:fields.name, Email:fields.email, Mobile_Country_Code:fields.countryCode,
      Mobile_Number:fields.phone.slice(fields.countryCode.length), Active:'NO', Account_Status:'Creating',
      Address:fields.address, Lat_Long:fields.coordinates?fields.coordinates.lat+','+fields.coordinates.lng:'',
      Alternate_Number:fields.alternateNumber, Location:fields.mapLink, Delivery_Note:fields.deliveryNote,
      Jute_Bag_Balance:0, Waste_Collection:fields.wasteCollection?'YES':'NO', Profile_Completion:fields.email&&fields.coordinates?'Complete':'Incomplete',
      Created_At:plan.data.Created_At, Updated_At:now, Internal_Notes:fields.notes, Balance_Source_Snapshot:0, Opening_Balance_Status:'Posted' };
    if (saved) {
      const stable=['Name','Address','Lat_Long','Alternate_Number','Location','Delivery_Note','Jute_Bag_Balance','Waste_Collection','Internal_Notes','Created_At'];
      if(stable.some(key=>String(saved.data[key]??'')!==String(record[key]??'')))throw Error('Member details changed after the earlier attempt. Check the record before retrying.');
    }
    if (!saved) { staffMemberCreateWrite_(members,row,record); SpreadsheetApp.flush(); }
    const openingKey = 'team-member-opening:' + key;
    const postings = ledger.rows.filter(r=>String(r.data.Idempotency_Key)===openingKey);
    if (postings.length > 1 || postings.some(r=>r.data.Member_ID!==id || Number(r.data.Coins_Change)!==0 || r.data.Transaction_Type!=='Opening Balance' || r.data.Status!=='Posted')) throw Error('The opening ledger entry needs review.');
    if (!postings.length) {
      if (ledger.rows.some(r=>r.data.Member_ID===id)) throw Error('This member already has ledger entries. Check before retrying.');
      staffMemberCreateWrite_(ledger,ledger.sheet.getLastRow()+1,{Transaction_ID:Utilities.getUuid(),Member_ID:id,Transaction_Type:'Opening Balance',Coins_Change:0,Status:'Posted',Created_At:now,Reference_ID:key,Reason:'New member created by team; zero opening',Source:'Team Desk',Created_By:actor,Idempotency_Key:openingKey});
      SpreadsheetApp.flush();
    }
    record.Active='YES'; record.Account_Status='Active';
    staffMemberCreateWrite_(members,row,record);
    const column = key => "'Coins_Ledger'!$"+staffMemberCreateColumn_(ledger.headers.indexOf(key))+':$'+staffMemberCreateColumn_(ledger.headers.indexOf(key));
    const memberCell='$'+staffMemberCreateColumn_(members.headers.indexOf('Member_ID'))+row;
    members.sheet.getRange(row,members.headers.indexOf('MFB_Coins_Balance')+1).setFormula('=IF(COUNTIFS('+column('Member_ID')+','+memberCell+','+column('Transaction_Type')+',"Opening Balance",'+column('Status')+',"Posted")=0,"",SUMIFS('+column('Coins_Change')+','+column('Member_ID')+','+memberCell+','+column('Status')+',"Posted"))');
    SpreadsheetApp.flush();
    plan.data.Status='Completed'; staffMemberCreateWrite_(log,plan.row,plan.data); SpreadsheetApp.flush();
    if (typeof requestClearRows_ === 'function') requestClearRows_();
    return resultFor(id);
  } catch(error) { return { created:false, retryRequired:started, error:started?'Creation needs checking. Retry this same request. '+error.message:error.message }; }
  finally { lock.releaseLock(); }
}
