const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const MEMBER=['Member_ID','Auth_User_ID','Name','Email','Mobile_Country_Code','Mobile_Number','Active','Account_Status','Profile_Completion','Waste_Collection','Jute_Bag_Balance','MFB_Coins_Balance','Location','Lat_Long','Address','Landmark_Photo_URL','Delivery_Slot','Delivery_Note','Created_At','Last_Login_At','Updated_At','Internal_Notes','Balance_Source_Snapshot','Opening_Balance_Status','Alternate_Number'];
const LEDGER=['Transaction_ID','Member_ID','Order_ID','Transaction_Type','Coins_Change','Status','Created_At','Reference_ID','Reason','Source','Created_By','Reverses_Transaction_ID','Idempotency_Key'];
function setup({allowed=true,failLedger=false,failCompleted=false}={}){
 const sheets=new Map(),formulas=new Map(),writes=[];let locked=false,uuid=0;
 function makeSheet(name,headers){
  const data=[headers.slice()];
  const sheet={getName:()=>name,getLastColumn:()=>headers.length,getLastRow:()=>data.length,getMaxRows:()=>1000,insertRowsAfter(){},setFrozenRows(){},getDataRange(){return this.getRange(1,1,data.length,headers.length);},
   getRange(row,column,height=1,width=1){return {getValues:()=>Array.from({length:height},(_,i)=>Array.from({length:width},(_,j)=>data[row+i-1]?.[column+j-1]??'')),
    setValues(values){
     if(name==='Coins_Ledger'&&row>1&&failLedger){failLedger=false;throw Error('Simulated ledger write failure');}
     if(name==='Team_Member_Creations'&&values[0][5]==='Completed'&&failCompleted){failCompleted=false;throw Error('Simulated journal completion failure');}
     writes.push({name,row,values:structuredClone(values)});
     values.forEach((values,i)=>{while(data.length<row+i)data.push([]);values.forEach((value,j)=>{data[row+i-1][column+j-1]=typeof value==='string'&&value.startsWith("'")?value.slice(1):value;});});
    },setFormula(formula){formulas.set(name+':'+row+':'+column,formula);data[row-1][column-1]=0;}};},data};
  sheets.set(name,sheet);return sheet;
 }
 const members=makeSheet('Members_3.0',MEMBER),ledger=makeSheet('Coins_Ledger',LEDGER);
 members.data.push(MEMBER.map(k=>({Member_ID:'MFBIN-000001',Name:'Existing member',Email:'existing@gmail.com',Mobile_Country_Code:'+91',Mobile_Number:'9000000001',Active:'YES',Account_Status:'Active',MFB_Coins_Balance:1250}[k]??'')));
 const original=structuredClone(members.data[1]);
 const book={getSheetByName:name=>sheets.get(name),insertSheet:name=>makeSheet(name,[])};
 // New journal's header write determines its live width, like Google Sheets.
 const originalInsert=book.insertSheet;book.insertSheet=name=>{const sheet=originalInsert(name);sheet.getLastColumn=()=>sheet.data[0].length;sheet.getDataRange=()=>sheet.getRange(1,1,sheet.data.length,sheet.data[0].length);return sheet;};
 const properties={MEMBER_PROFILE_SHEET_ID:'members-book',SHEET_ORDER_FLOW_ENABLED:'TRUE'};
 const ctx=vm.createContext({console,Date,Map,Set,JSON,Math,Number,String,Object,Array,Error,SpreadsheetApp:{openById:id=>{assert.equal(id,'members-book');return book;},flush(){}},properties_:()=>({getProperty:key=>properties[key]}),yes_:v=>/^(true|yes|1)$/i.test(String(v)),teamAccessFor_:()=>({allowed,menus:allowed?['members']:[]}),LockService:{getScriptLock:()=>({waitLock(){assert.equal(locked,false);locked=true;},releaseLock(){locked=false;}})},Utilities:{getUuid:()=> 'uuid-'+(++uuid)},mobileForMember_:row=>{const phone=String(row.Mobile_Number||'').replace(/[\s()-]/g,'');return phone.startsWith('+')?phone:'+'+String(row.Mobile_Country_Code||'').replace(/^\+/,'')+phone;}});
 vm.runInContext(fs.readFileSync(__dirname+'/StaffMemberCreate.gs','utf8'),ctx);
 const action=(name,payload)=>JSON.parse(JSON.stringify(ctx.staffMemberCreateAction_(name,payload,'staff@gmail.com')));
 return {action,members,ledger,sheets,writes,formulas,original,properties};
}
const draft={requestId:'00000000-1111-4222-8333-444444444444',name:'New family',email:'NEW@gmail.com',countryCode:'+91',phone:'9000000002',alternateNumber:'',address:'Example delivery address',deliveryNote:'Gate 2',mapLink:'',coordinates:{lat:11,lng:77},wasteCollection:false,notes:''};
const app=setup();const boot=app.action('staffMemberCreateBoot',{});assert.equal(boot.active,true);assert.equal(boot.openingCoins,0);assert.equal(app.writes.length,0);
const created=app.action('staffMemberCreate',draft);assert.equal(created.created,true);assert.equal(created.id,'MFBIN-000002');assert.equal(created.coins,0);assert.equal(app.members.data.length,3);assert.equal(app.ledger.data.length,2);
assert.equal(app.members.data[2][MEMBER.indexOf('Active')],'YES');assert.equal(app.ledger.data[1][LEDGER.indexOf('Coins_Change')],0);assert.equal(app.ledger.data[1][LEDGER.indexOf('Status')],'Posted');assert.equal(app.members.data[2][MEMBER.indexOf('Email')],'new@gmail.com');assert.deepEqual(app.members.data[1],app.original);
assert([...app.formulas.values()][0].includes('SUMIFS'));assert([...app.formulas.values()][0].includes("'Coins_Ledger'!$E:$E"));
assert.equal(app.action('staffMemberCreate',draft).id,created.id);assert.equal(app.members.data.length,3);assert.equal(app.ledger.data.length,2);
assert.equal(app.action('staffMemberCreate',{...draft,requestId:'11111111-1111-4222-8333-444444444444'}).created,false);assert.equal(app.members.data.length,3);
assert.equal(app.action('staffMemberCreate',{...draft,name:'Changed details'}).created,false);
const denied=setup({allowed:false});assert.throws(()=>denied.action('staffMemberCreate',draft),/Members workspace/);assert.equal(denied.writes.length,0);
const invalid=setup();assert.equal(invalid.action('staffMemberCreate',{...draft,phone:'123'}).created,false);assert.equal(invalid.writes.length,0);
assert.equal(invalid.action('staffMemberCreate',{...draft,coordinates:{lat:100,lng:77}}).created,false);
assert.equal(invalid.action('staffMemberCreate',{...draft,email:'invalid-email'}).created,false);
const duplicate=setup();assert.equal(duplicate.action('staffMemberCreate',{...draft,email:'EXISTING@gmail.com'}).existingMemberId,'MFBIN-000001');assert.equal(duplicate.ledger.data.length,1);
const samePhone=setup();assert.equal(samePhone.action('staffMemberCreate',{...draft,phone:'+91 90000 00001'}).existingMemberId,'MFBIN-000001');
for(const failure of ['failLedger','failCompleted']){
 const retry=setup({[failure]:true});const first=retry.action('staffMemberCreate',draft);assert.equal(first.created,false);assert.equal(first.retryRequired,true);
 if(failure==='failLedger')assert.equal(retry.members.data[2][MEMBER.indexOf('Active')],'NO');
 const result=retry.action('staffMemberCreate',draft);assert.equal(result.created,true);assert.equal(result.id,'MFBIN-000002');assert.equal(retry.members.data.length,3);assert.equal(retry.ledger.data.length,2);
}
const changed=setup({failLedger:true});changed.action('staffMemberCreate',draft);changed.members.data[2][MEMBER.indexOf('Address')]='Updated independently';assert.equal(changed.action('staffMemberCreate',draft).created,false);assert.equal(changed.members.data[2][MEMBER.indexOf('Address')],'Updated independently');
const injection=setup();assert.equal(injection.action('staffMemberCreate',{...draft,name:'=SUM(1,2)',email:''}).created,true);const write=injection.writes.find(w=>w.name==='Members_3.0');assert.equal(write.values[0][MEMBER.indexOf('Name')],"'=SUM(1,2)");
console.log('Manual member service checks passed: permissions, zero ledger, IDs, duplicates, validation, retries, formula safety and existing member preservation.');
