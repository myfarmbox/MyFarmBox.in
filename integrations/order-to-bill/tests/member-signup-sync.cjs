const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const memberHeaders=['Member_ID','Name','Email','Mobile_Country_Code','Mobile_Number','Active','Account_Status','Address','Lat_Long','MFB_Coins_Balance','Created_At','Last_Login_At','Updated_At'];
const ledgerHeaders=['Transaction_ID','Member_ID','Order_ID','Transaction_Type','Coins_Change','Status','Created_At','Reference_ID','Reason','Source','Created_By','Reverses_Transaction_ID','Idempotency_Key'];
const db={'Members_3.0':[memberHeaders,['MFBIN-000249','Existing','existing@example.com',91,'9876543210','YES','Active','Home','11,77','=KEEP_WALLET_FORMULA','2026-01-01T00:00:00Z','','']],Coins_Ledger:[ledgerHeaders]};
let capacity=2,grew=false,failActivation=false,locked=false,lockCount=0,clock=Date.parse('2027-01-01T13:00:00Z');
const RealDate=Date;
class Clock extends RealDate{constructor(...args){super(...(args.length?args:[clock]));}static now(){return clock;}}
const objects=tab=>db[tab].slice(1).map(r=>Object.fromEntries(db[tab][0].map((h,i)=>[h,r[i]??''])));
const sheet=tab=>({getLastRow:()=>db[tab].length,getLastColumn:()=>db[tab][0].length,
 getDataRange:()=>({getValues:()=>db[tab].map(r=>r.slice())}),
 getRange:(r,c,n,w)=>({getValues:()=>Array.from({length:n},(_,i)=>Array.from({length:w},(_,j)=>db[tab][r+i-1]?.[c+j-1]??'')),
 setValues:values=>{assert.ok(locked,'member metadata writes must hold the script lock');values.forEach((row,i)=>row.forEach((value,j)=>{db[tab][r+i-1]??=[];db[tab][r+i-1][c+j-1]=value;}));}})});
const props={MEMBER_PROFILE_SHEET_ID:'private-book',MEMBER_SIGNUP_ENABLED:'YES',PHONE_LOGIN_ENABLED:'YES'};
const ctx=vm.createContext({Date:Clock,console,COINS_OVERDRAFT_LIMIT:100000,flowTableCache_:null,
 properties_:()=>({getProperty:k=>props[k],setProperty:(k,v)=>props[k]=v}),
 flowBook_:()=>({getSheetByName:sheet}),flowHeaders_:s=>s.getRange(1,1,1,s.getLastColumn()).getValues()[0],
 rows_:(id,tab)=>{assert.equal(id,'private-book');return objects(tab);},staff_:identity=>identity==='staff@example.com',yes_:value=>value==='YES',
 mobileForMember_:r=>'+'+String(r.Mobile_Country_Code).replace(/^\+/,'')+r.Mobile_Number,
 text_:(v)=>{if(!v)throw Error('Required');return String(v);},profileAmount_:v=>Number(v)*100,
 requestClearRows_:()=>{},flowBalance_:()=>0,
 sheetMemberProfile_:identity=>{const matches=objects('Members_3.0').filter(r=>identity===r.Email||identity==='phone:+'+r.Mobile_Country_Code+r.Mobile_Number);if(matches.length!==1||matches[0].Active!=='YES')throw Error('Inactive or duplicate member');return {id:matches[0].Member_ID};},
 flowPut_:(tab,keyField,key,fields)=>{assert.ok(locked);if(tab==='Coins_Ledger'&&fields.Status==='Posted'&&failActivation){failActivation=false;throw Error('Activation interrupted');}const h=db[tab][0],found=db[tab].findIndex((r,i)=>i>0&&r[h.indexOf(keyField)]===key),dest=found<0?db[tab].length:found;if(tab==='Members_3.0'&&dest+1>capacity){capacity=dest+1;grew=true;}db[tab][dest]??=h.map(()=>'');for(const [field,value]of Object.entries(fields))db[tab][dest][h.indexOf(field)]=value;},
 LockService:{getScriptLock:()=>({waitLock(){assert.equal(locked,false,'no nested locks');locked=true;lockCount++;},releaseLock(){locked=false;}})},SpreadsheetApp:{flush(){}}
});
vm.runInContext(fs.readFileSync(__dirname+'/../backend/MemberSignup.gs','utf8'),ctx);
const call=(action,data={},identity='existing@example.com')=>ctx.memberSignupAction_(action,data,identity);
const signup={requestId:'signup-test-0001',name:'New member',countryCode:'+91',phone:'9876543211',address:'Full address',coordinates:{lat:11,lng:77}};
const originalBalance=db['Members_3.0'][1][9];
call('memberAccess');
assert.equal(objects('Members_3.0')[0].Last_Login_At,new Clock().toISOString());
assert.equal(db['Members_3.0'][1][9],originalBalance,'login preserves wallet formulas');
assert.equal(objects('Members_3.0')[0].Created_At,'2026-01-01T00:00:00Z');
assert.equal(objects('Members_3.0')[0].Updated_At,'','login does not claim profile changed');
const before=JSON.stringify(db),beforeLocks=lockCount;
assert.equal(call('memberAccess',{},'unknown@example.com').signupRequired,true);
assert.equal(call('memberAccess',{},'staff@example.com').staff,true);
assert.equal(JSON.stringify(db),before,'unregistered and staff logins cannot create memberships');
assert.equal(lockCount,beforeLocks);
assert.throws(()=>call('registerMember',signup,'staff@example.com'),/member account/);
db['Members_3.0'][1][5]='NO';assert.throws(()=>call('memberAccess'),/Inactive/);db['Members_3.0'][1][5]='YES';
assert.equal(call('registerMember',signup,'new@example.com').memberId,'MFBIN-000250');
assert.equal(grew,true,'a full sheet grows for the next signup');
let member=objects('Members_3.0')[1];
assert.equal(member.Created_At,new Clock().toISOString());assert.equal(member.Last_Login_At,member.Created_At);assert.equal(member.Updated_At,member.Created_At);
assert.equal(objects('Coins_Ledger')[0].Status,'Posted');assert.equal(objects('Coins_Ledger')[0].Coins_Change,0);
const originalCreated=member.Created_At,walletFormula=member.MFB_Coins_Balance;
clock+=60000;call('registerMember',signup,'new@example.com');
member=objects('Members_3.0')[1];assert.equal(member.Created_At,originalCreated);assert.equal(member.Last_Login_At,new Clock().toISOString());assert.equal(member.MFB_Coins_Balance,walletFormula);
assert.equal(db.Coins_Ledger.length,2,'retry does not duplicate opening entry');
// A committed opening can be retried if the response or metadata update was interrupted.
db['Members_3.0'][2][10]='';call('registerMember',signup,'new@example.com');assert.equal(objects('Members_3.0')[1].Created_At,originalCreated);
failActivation=true;const retry={...signup,requestId:'signup-retry-0001',phone:'9876543212'};
assert.throws(()=>call('registerMember',retry,'retry@example.com'),/Activation interrupted/);
const pending=objects('Coins_Ledger')[1].Created_At;
assert.equal(call('memberAccess',{},'retry@example.com').signupRequired,true);
assert.equal(objects('Members_3.0')[2].Last_Login_At,'','incomplete signup is not recorded as active login');
clock+=60000;call('registerMember',retry,'retry@example.com');
assert.equal(objects('Members_3.0')[2].Created_At,pending,'recovery uses original registration time');
assert.equal(objects('Members_3.0')[2].Last_Login_At,new Clock().toISOString());
const snapshot=JSON.stringify(db);
assert.throws(()=>ctx.memberSignupStamp_('MFBIN-000250','existing@example.com',null,false),/identity mismatch/);
assert.equal(JSON.stringify(db),snapshot);assert.equal(locked,false);
console.log('PASS signup dates, login updates, formula preservation, full-sheet growth, zero opening, safe retries, interrupted activation and identity checks');
