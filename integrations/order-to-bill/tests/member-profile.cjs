const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const root = __dirname + '/..';
const table = objects => {
  const headers = [...new Set(objects.flatMap(Object.keys))];
  return [headers, ...objects.map(o => headers.map(k => o[k] ?? ''))];
};
const members = [
  {Member_ID:'M1',Name:'Test One',Email:'one@gmail.com',Active:'YES',MFB_Coins_Balance:96.37,Mobile_Country_Code:'+91',Mobile_Number:'9000000001'},
  {Member_ID:'M2',Name:'Test Two',Email:'two@gmail.com',Active:'YES',MFB_Coins_Balance:''},
  {Member_ID:'M3',Name:'Inactive',Email:'inactive@gmail.com',Active:'NO',MFB_Coins_Balance:0},
];
const orders = [
  {Order_ID:'ORDER-1',Member_ID:'M1',Created_At:'2026-06-02T15:00:00Z',Order_Value_INR:100,Bill_Value_INR:110,Payment_Status:'PENDING',Coins_Used_INR:'',Coins_Balance_Snapshot:0},
  {Order_ID:'ORDER-2',Member_ID:'M1',Created_At:'6/3/2026',Order_Value_INR:75,Bill_Value_INR:'',Payment_Status:'PAID'},
  {Order_ID:'ORDER-3',Member_ID:'M1',Created_At:'2026-07-01',Order_Value_INR:50,Bill_Value_INR:60},
  {Order_ID:'OTHER-PRIVATE',Member_ID:'M2',Created_At:'2026-07-01',Order_Value_INR:999,Bill_Value_INR:999},
];
const data = {
  'Members_3.0': members,
  Orders: orders,
  Coins_Ledger: [
    {Member_ID:'M1',Status:'Posted',Transaction_Type:'Opening Balance',Coins_Change:96.37,Created_At:'2026-12-03'},
    {Member_ID:'M2',Status:'Pending',Transaction_Type:'Opening Balance',Coins_Change:0,Created_At:'2026-12-03'},
    {Member_ID:'M1',Status:'Pending',Transaction_Type:'Top-up',Coins_Change:999,Created_At:'2026-12-03'},
  ],
  Bills: [
    {Bill_ID:'BILL-1',Match_Status:'Matched',Matched_Order_ID:'ORDER-1',Bill_Date:'2026-06-03'},
    {Bill_ID:'BILL-3',Match_Status:'Review - existing bill differs',Candidate_Order_IDs:'ORDER-3'},
    {Bill_ID:'PRIVATE-BILL',Match_Status:'Matched',Matched_Order_ID:'OTHER-PRIVATE',Bill_Date:'2026-07-01'},
  ],
};
const props = {MEMBER_PROFILE_SHEET_ID:'fixture',PHONE_LOGIN_ENABLED:'YES'};
const context = vm.createContext({console,Date,PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k]})},
  Utilities:{formatDate:d=>d.toISOString().slice(0,7)},
  SpreadsheetApp:{openById:id=>{assert.equal(id,'fixture');return {getSheetByName:name=>({getDataRange:()=>({getValues:()=>table(data[name])})})};}},
});
vm.runInContext(fs.readFileSync(root+'/backend/Code.gs','utf8'),context);
vm.runInContext(fs.readFileSync(root+'/backend/MemberProfile.gs','utf8'),context);
const profile = context.action_('memberProfile',{},'one@gmail.com');
assert.equal(profile.id,'M1');
assert.equal(profile.coins,9637);
assert.equal(profile.openingReady,true);
assert.equal(profile.orders.length,3);
assert.ok(profile.orders.every(o=>o.id!=='OTHER-PRIVATE'));
const first=profile.orders.find(o=>o.id==='ORDER-1');
assert.equal(first.billValue,11000);
assert.equal(first.difference,1000);
assert.equal(first.coinsUsed,null);
assert.equal(first.coinsSnapshot,0);
assert.equal(first.paymentStatus,'PENDING');
assert.equal(first.billId,'BILL-1');
const unbilled=profile.orders.find(o=>o.id==='ORDER-2');
assert.equal(unbilled.billValue,null);
assert.equal(unbilled.difference,null);
assert.equal(unbilled.at,'2026-06-03T00:00:00.000Z');
assert.equal(unbilled.paymentStatus,'PAID');
assert.equal(profile.orders[0].billUnderReview,true);
assert.equal(profile.orders[0].billValue,null);
assert.equal(profile.walletActivity.recent.length,0);
assert.equal(profile.walletActivity.entries.length,1);
assert.equal(profile.walletActivity.entries[0].change,9637);
for(let i=1;i<=10;i++) data.Coins_Ledger.push({
  Member_ID:'M1',Status:'Posted',Transaction_Type:'Top-up',Coins_Change:i,
  Created_At:'2026-12-'+String(i+3).padStart(2,'0'),
});
const loaded=context.action_('memberProfile',{},'one@gmail.com').walletActivity;
assert.equal(loaded.entries.length,11);
assert.equal(loaded.recent.length,8);
assert.equal(loaded.lastLoaded.change,1000);
const pending=context.action_('memberProfile',{},'two@gmail.com');
assert.equal(pending.coins,null);
assert.equal(pending.openingReady,false);
members[1].MFB_Coins_Balance=0;
assert.equal(context.sheetMemberProfile_('two@gmail.com').openingReady,false);
data.Coins_Ledger[1].Status='Posted';
assert.equal(context.sheetMemberProfile_('two@gmail.com').coins,0);
assert.throws(()=>context.action_('memberProfile',{},''),/Sign in first/);
assert.throws(()=>context.sheetMemberProfile_('unknown@gmail.com'),/match one member/);
assert.throws(()=>context.sheetMemberProfile_('inactive@gmail.com'),/active membership/);
assert.equal(context.sheetMemberProfile_('phone:+919000000001').id,'M1');
members.push({...members[0],Member_ID:'M4'});
assert.throws(()=>context.sheetMemberProfile_('one@gmail.com'),/match one member/);
assert.throws(()=>context.sheetMemberProfile_('phone:+919000000001'),/match one member/);
members.pop();
props.PHONE_LOGIN_ENABLED='NO';
assert.throws(()=>context.sheetMemberProfile_('phone:+919000000001'),/unavailable/);
assert.equal(context.profileDate_('not a date'),'');
assert.equal(context.profileDate_('2/31/2026'),'');
assert.equal(context.profileAmount_(''),null);
assert.equal(context.profileAmount_(-1000),-100000);
console.log('PASS private member history, cents, blank/zero, conflicting bills, pending balances and unique authentication');

class Node {
  constructor(tag,text,cls){this.tag=tag;this.textContent=text;this.className=cls;this.children=[];}
  append(...nodes){this.children.push(...nodes);}
  setAttribute(){}
  replaceChildren(...nodes){this.children=nodes;}
}
const ui=vm.createContext({window:{},Intl,Date,MFB:{money:n=>String(n/100),el:(...args)=>new Node(...args)}});
vm.runInContext(fs.readFileSync(root+'/../../assets/member-history.js','utf8'),ui);
const target=new Node('div');
const ordersIn = Array.from({length:25},(_,i)=>({...first, id:'ORDER-'+i, lines:[]}));
const count=(node,tag)=>Number(node.tag===tag)+node.children.reduce((sum,child)=>sum+count(child,tag),0);
ui.window.MFBHistory.render(target,ordersIn,'members_sheet');
assert.equal(target.children[0].textContent,'Latest order');
assert.equal(count(target,'details'),7); // Latest order, five past rows, and the billed Coins summary.
const more=target.children.find(node=>node.tag==='button');
more.onclick();
assert.equal(count(target,'details'),12);
ordersIn[2].liveOrder=true;
ordersIn[2].state='confirmed';
ui.window.MFBHistory.render(target,ordersIn,'members_sheet');
assert.equal(target.children[0].textContent,'Current order');
assert.equal(target.children[1].children[0].children[1].textContent,'ORDER-2');
const transactions=new Node('div');
const entries=Array.from({length:15},(_,i)=>({type:i%2?'ORDER':'CREDIT',change:(i%2?-100:100),at:new Date(Date.UTC(2026,11,i+1)).toISOString()}));
ui.window.MFBHistory.renderWallet(transactions,{entries,recent:[]});
assert.equal(transactions.children[0].children.length,12);
assert.equal(transactions.children[0].children[0].children[1].textContent,'+1 Coins');
transactions.children[1].onclick();
assert.equal(transactions.children[0].children.length,15);
ui.window.MFBHistory.renderWallet(transactions,{recent:[entries[1]]});
assert.match(transactions.children[0].textContent,/recent/);
assert.equal(transactions.children[1].children[0].children[1].textContent,'−1 Coins');
assert.equal(ui.window.MFBHistory.amount(0),'₹0');
assert.equal(ui.window.MFBHistory.amount(null),'—');
assert.equal(ui.window.MFBHistory.date('bad'),'Date not recorded');
console.log('PASS history rendering, pagination and missing amount/date states');
