'use strict';
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.MFBBankSummary=api;})(globalThis,()=>{
 const eligible=r=>['Available','Already credited','Confirm member'].includes(r.status);
 const usable=(r,o)=>eligible(r)&&o.canRecord&&(!r.member||r.member===o.member)&&Number.isSafeInteger(r.amount)&&r.amount>0&&Number.isSafeInteger(o.payment?.due)&&o.payment.due>0;
 const DEFAULT_RANGE=500;
 const within=(value,target,tolerance)=>Number.isSafeInteger(value)&&Number.isSafeInteger(target)&&Number.isSafeInteger(tolerance)&&tolerance>=0&&Math.abs(value-target)<=tolerance;
 const matches=(r,o,tolerance=DEFAULT_RANGE)=>usable(r,o)&&within(r.amount,o.payment.due,tolerance);
 function parseAmount(value){const s=String(value??'').trim();if(!/^\d{1,8}(?:\.\d{1,2})?$/.test(s))return null;const [whole,frac='']=s.split('.');return Number(whole)*100+Number(frac.padEnd(2,'0'));}
 const closest=(rows,target,amount)=>rows.slice().sort((a,b)=>Math.abs(amount(a)-target)-Math.abs(amount(b)-target));
 function findAmounts(receipts,orders,target,tolerance,receipt=null,basis='due'){
  const valid=Number.isSafeInteger(target)&&target>0&&Number.isSafeInteger(tolerance)&&tolerance>=0;
  if(!valid)return {receipts:[],bills:[]};const amount=o=>basis==='total'?o.billTotal:o.payment?.due;
  return {receipts:closest(receipts.filter(r=>eligible(r)&&r.amount>0&&within(r.amount,target,tolerance)),target,r=>r.amount),bills:closest(orders.filter(o=>o.canRecord&&o.payment?.due>0&&(!receipt||usable(receipt,o))&&within(amount(o),target,tolerance)),target,amount)};
 }
 const name=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/\s+/g,' ');
 // Only exact full names or an existing member association count as identity evidence.
 function identity(r,o,orders=[]){
  if(!usable(r,o))return 0;
  if(r.member)return r.member===o.member?2:0;
  const n=name(o.name);if(!n||!n.includes(' ')||name(r.payer)!==n)return 0;
  if(!o.member||orders.some(other=>name(other.name)===n&&other.member!==o.member))return 0;
  return 1;
 }
 const suggested=(r,o,orders,tolerance=DEFAULT_RANGE)=>matches(r,o,tolerance)||identity(r,o,orders)>0;
 function recommend(receipts,o,orders){
  const strong=receipts.filter(r=>identity(r,o,orders)>0);
  // Never choose among competing receipts, or choose on amount alone, or bypass QR review.
  if(strong.length!==1)return null;const r=strong[0];
  if(r.amount!==o.payment.due||r.requiresManualConfirmation||r.status==='Confirm member'||!String(r.reference||'').trim()||!r.id)return null;
  if(orders.some(other=>other.id!==o.id&&identity(r,other,orders)>0&&other.payment.due===r.amount))return null;
  return r;
 }
 function paymentPreview(selected,o){
  const due=o.payment.due,coins=o.currentCoins;
  if(!Number.isSafeInteger(due)||due<=0||!Number.isSafeInteger(coins)||selected.length<1||selected.length>20||selected.some(r=>!usable(r,o)))return null;
  const ids=selected.map(r=>r.id),refs=selected.map(r=>String(r.reference||'').trim()).filter(Boolean),linked=selected.map(r=>r.linkedTransactionId).filter(Boolean);
  if(new Set(ids).size!==ids.length||new Set(refs).size!==refs.length||new Set(linked).size!==linked.length)return null;
  const total=selected.reduce((n,r)=>n+r.amount,0),credit=selected.filter(r=>!r.linkedTransactionId).reduce((n,r)=>n+r.amount,0);
  if(!Number.isSafeInteger(total)||!Number.isSafeInteger(coins+credit))return null;
  const applied=Math.min(total,due),remaining=due-applied,excess=Math.max(0,total-due);
  return {total,credit,applied,remaining,excess,coinsAfter:coins+credit,status:remaining?'Part paid':'Paid'};
 }

 function transactionDate(value){if(typeof value!=='string')return '';if(/^\d{4}-\d{2}-\d{2}$/.test(value))return value;const d=new Date(value);if(!Number.isFinite(d.getTime()))return '';const fields=Object.fromEntries(new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(d).map(x=>[x.type,x.value]));return fields.year+'-'+fields.month+'-'+fields.day;}
 function summarize(receipts,orders,tolerance=DEFAULT_RANGE){
  const dates=receipts.map(r=>transactionDate(r.date)).filter(Boolean).sort();
  const captured=receipts.filter(r=>r.status==='Captured').length,available=receipts.filter(eligible).length;
  const suggestions=new Map(),quick=new Map();for(const o of orders){const n=receipts.filter(r=>suggested(r,o,orders,tolerance)).length;if(n)suggestions.set(o.id,n);const r=recommend(receipts,o,orders);if(r)quick.set(o.id,r.id);}
  return {total:receipts.length,captured,available,review:receipts.length-captured-available,conflicts:receipts.filter(r=>r.status==='Conflict').length,first:dates[0]||'',last:dates.at(-1)||'',suggestions,quick};
 }
 return {summarize,matches,usable,identity,suggested,recommend,paymentPreview,transactionDate,parseAmount,within,closest,findAmounts,DEFAULT_RANGE,eligible};
});
