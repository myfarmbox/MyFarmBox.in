// New member registration uses authenticated Google/phone identity from the proxy.
function setupMemberSignup() {
  const required=['Member_ID','Name','Email','Mobile_Country_Code','Mobile_Number','Active','Account_Status','MFB_Coins_Balance','Address','Lat_Long'];
  const sheet=flowBook_().getSheetByName('Members_3.0'),headers=flowHeaders_(sheet);
  if(required.some(h=>!headers.includes(h)))throw new Error('Members_3.0 registration headers need attention');
  properties_().setProperty('MEMBER_SIGNUP_ENABLED','YES');
}
function signupIdentityRows_(identity,rows) {
  if(identity.startsWith('phone:')) {
    if(!yes_(properties_().getProperty('PHONE_LOGIN_ENABLED')))throw new Error('Mobile sign-in is unavailable');
    return rows.filter(row=>mobileForMember_(row)===identity.slice(6));
  }
  return rows.filter(row=>String(row.Email||'').trim().toLowerCase()===identity);
}
// Touch only metadata cells: rewriting a full member row replaces its Coins formula.
// Identity is supplied by the authenticated proxy, never by the signup form.
function memberSignupStamp_(memberId,identity,createdAt,alreadyLocked) {
  const lock=alreadyLocked?null:LockService.getScriptLock();
  if(lock)lock.waitLock(20000);
  try {
    const sheet=flowBook_().getSheetByName('Members_3.0');
    const values=sheet.getDataRange().getValues(),headers=values[0].map(String);
    const matches=values.slice(1).map((row,i)=>({row,index:i+2}))
      .filter(entry=>String(entry.row[headers.indexOf('Member_ID')])===String(memberId));
    if(matches.length!==1)throw Error('Member metadata needs a unique member row');
    const match=matches[0],member=Object.fromEntries(headers.map((h,i)=>[h,match.row[i]]));
    if(signupIdentityRows_(identity,[member]).length!==1||!yes_(member.Active))throw Error('Member metadata identity mismatch');
    const now=new Date().toISOString(),fields={Last_Login_At:now};
    if(createdAt){fields.Created_At=createdAt;fields.Updated_At=now;}
    for(const [field,value] of Object.entries(fields)) {
      const col=headers.indexOf(field);
      if(col<0||(field==='Created_At'&&match.row[col]!==''&&match.row[col]!=null))continue;
      sheet.getRange(match.index,col+1,1,1).setValues([[value]]);
    }
    SpreadsheetApp.flush();
    requestClearRows_();
  } finally {if(lock)lock.releaseLock();}
}
function memberSignupAction_(action,data,email) {
  if(staff_(email)) {
    if(action==='memberAccess')return {staff:true,email};
    throw new Error('Use a member account to sign up');
  }
  const lock=action==='memberAccess'?null:LockService.getScriptLock();if(lock)lock.waitLock(20000);
  try {
    const id=properties_().getProperty('MEMBER_PROFILE_SHEET_ID');
    let members=rows_(id,'Members_3.0'),matches=signupIdentityRows_(email,members);
    if(matches.length>1)throw new Error('Your login matches multiple members. Please contact MyFarmBox.');
    if(action==='memberAccess') {
      const pending=matches.length&&rows_(id,'Coins_Ledger').some(row=>row.Member_ID===matches[0].Member_ID&&row.Reference_ID==='SIGNUP:'+email&&row.Source==='Website signup'&&row.Status==='Pending');
      if(!matches.length||pending)return {signupRequired:true,signupEnabled:yes_(properties_().getProperty('MEMBER_SIGNUP_ENABLED')),email:email.startsWith('phone:')?'':email,phone:email.startsWith('phone:')?email.slice(6):''};
      const profile=sheetMemberProfile_(email,{summaryOnly:data.summaryOnly===true});
      memberSignupStamp_(profile.id,email,null,false);
      return data.cart?{...profile,coins:flowBalance_(profile.id),coinsOverdraftLimit:COINS_OVERDRAFT_LIMIT}:profile;
    }
    if(action!=='registerMember')throw new Error('Unknown signup action');
    if(!yes_(properties_().getProperty('MEMBER_SIGNUP_ENABLED')))throw new Error('New member signup is awaiting setup');
    const key=text_(data.requestId,100);
    if(!/^[A-Za-z0-9-]{8,100}$/.test(key))throw new Error('Invalid signup request ID');
    const ledger=rows_(id,'Coins_Ledger');
    const ref='SIGNUP:'+email;
    const attempts=ledger.filter(row=>row.Reference_ID===ref&&row.Source==='Website signup'&&row.Transaction_Type==='Opening Balance');
    if(attempts.length>1)throw new Error('Signup is awaiting reconciliation');
    const intent=attempts[0];
    if(matches.length&&(!intent||intent.Status==='Posted')) {
      const profile=sheetMemberProfile_(email);
      memberSignupStamp_(profile.id,email,intent&&intent.Created_At,true);
      if(data.whatsappOptIn===true)memberWhatsAppRecord_(matches[0],true,email,'Signup');
      return profile;
    }
    const name=text_(data.name,120),address=text_(data.address,1500),country=text_(data.countryCode,5),national=text_(data.phone,25);
    if(!/^\+[1-9]\d{0,3}$/.test(country)||!/^[0-9 ()-]+$/.test(national))throw new Error('Enter a country code and valid phone number');
    const number=national.replace(/\D/g,''),phone=country+number;
    if(!/^\+[1-9]\d{9,14}$/.test(phone)||(country==='+91'&&!/^[6-9]\d{9}$/.test(number)))throw new Error('Enter a valid mobile number with its country code');
    if(email.startsWith('phone:')&&phone!==email.slice(6))throw new Error('Use the mobile number you signed in with');
    const pin=data.coordinates;
    if(!pin||typeof pin.lat!=='number'||typeof pin.lng!=='number'||!Number.isFinite(pin.lat)||!Number.isFinite(pin.lng)||Math.abs(pin.lat)>90||Math.abs(pin.lng)>180)
      throw new Error('Choose your delivery pin on the map');
    const memberId=intent?String(intent.Member_ID):'MFBIN-'+String(Math.max(0,...members.map(r=>/^MFBIN-(\d+)$/.exec(String(r.Member_ID))).filter(Boolean).map(m=>Number(m[1])),
      ...ledger.map(r=>/^MFBIN-(\d+)$/.exec(String(r.Member_ID))).filter(Boolean).map(m=>Number(m[1])))+1).padStart(6,'0');
    if(members.some(row=>mobileForMember_(row)===phone&&row.Member_ID!==memberId))throw new Error('This phone is already linked to a membership. Please contact MyFarmBox to link your login.');
    if(matches.length&&matches[0].Member_ID!==memberId)throw new Error('Signup member does not match this login');
    flowTableCache_=null;
    const transactionId='OPEN-'+memberId;
    const createdAt=intent?intent.Created_At:new Date().toISOString();
    if(!intent) {
      if(flowBook_().getSheetByName('Coins_Ledger').getLastRow()>=2000)throw new Error('New member setup needs more ledger capacity');
      flowPut_('Coins_Ledger','Transaction_ID',transactionId,{Transaction_ID:transactionId,Member_ID:memberId,Order_ID:'',Transaction_Type:'Opening Balance',Coins_Change:0,Status:'Pending',
        Created_At:createdAt,Reference_ID:ref,Reason:'New website member; zero opening balance',Source:'Website signup',Created_By:email,Reverses_Transaction_ID:'',Idempotency_Key:'signup:'+email});
    } else if(intent.Transaction_ID!==transactionId||profileAmount_(intent.Coins_Change)!==0||intent.Status!=='Pending')throw new Error('Signup opening balance needs attention');
    const fields={Member_ID:memberId,Name:name,Email:email.startsWith('phone:')?'':email,Mobile_Country_Code:Number(country.slice(1)),Mobile_Number:number,Active:'YES',Account_Status:'Active',
      Address:address,Lat_Long:pin.lat.toFixed(6)+','+pin.lng.toFixed(6),MFB_Coins_Balance:''};
    const memberSheet=flowBook_().getSheetByName('Members_3.0'),headers=flowHeaders_(memberSheet);
    if(!matches.length) {if(headers.includes('Jute_Bag_Balance'))fields.Jute_Bag_Balance=0;if(headers.includes('Waste_Collection'))fields.Waste_Collection='NO';}
    flowPut_('Members_3.0','Member_ID',memberId,fields);
    members=rows_(id,'Members_3.0');
    const row=memberSheet.getDataRange().getValues().findIndex((r,i)=>i>0&&r[headers.indexOf('Member_ID')]===memberId)+1;
    if(row<2)throw new Error('New member row could not be found');
    const memberCol=headers.indexOf('Member_ID')+1;
    // Column letter handles future layouts beyond Z.
    let column='',n=memberCol;while(n){n--;column=String.fromCharCode(65+n%26)+column;n=Math.floor(n/26);}
    const cell=column+row;
    memberSheet.getRange(row,headers.indexOf('MFB_Coins_Balance')+1,1,1).setValues([['=IF(COUNTIFS(Coins_Ledger!$B$2:$B$2000,'+cell+',Coins_Ledger!$D$2:$D$2000,"Opening Balance",Coins_Ledger!$F$2:$F$2000,"Posted")=0,"",SUMIFS(Coins_Ledger!$E$2:$E$2000,Coins_Ledger!$B$2:$B$2000,'+cell+',Coins_Ledger!$F$2:$F$2000,"Posted"))']]);
    flowPut_('Coins_Ledger','Transaction_ID',transactionId,{Status:'Posted'});
    SpreadsheetApp.flush();
    memberSignupStamp_(memberId,email,createdAt,true);
    if(data.whatsappOptIn===true)memberWhatsAppRecord_(rows_(id,'Members_3.0').find(r=>r.Member_ID===memberId),true,email,'Signup');
    return {registered:true,memberId};
  } finally {if(lock)lock.releaseLock();}
}
