'use strict';
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.MFBBankSummary=api;})(globalThis,()=>{
 const eligible=r=>['Available','Already credited','Confirm member'].includes(r.status);
 const usable=(r,o)=>eligible(r)&&o.canRecord&&(!r.member||r.member===o.member)&&Number.isSafeInteger(r.amount)&&r.amount>0&&Number.isSafeInteger(o.payment?.due)&&o.payment.due>0;
 const matches=(r,o)=>usable(r,o)&&Math.abs(r.amount-o.payment.due)<=100;
 const name=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/\s+/g,' ');
 // Only exact full names or an existing member association count as identity evidence.
 function identity(r,o,orders=[]){
  if(!usable(r,o))return 0;
  if(r.member)return r.member===o.member?2:0;
  const n=name(o.name);if(!n||!n.includes(' ')||name(r.payer)!==n)return 0;
  if(!o.member||orders.some(other=>name(other.name)===n&&other.member!==o.member))return 0;
  return 1;
 }
 const suggested=(r,o,orders)=>matches(r,o)||identity(r,o,orders)>0;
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
 function summarize(receipts,orders){
  const dates=receipts.map(r=>transactionDate(r.date)).filter(Boolean).sort();
  const captured=receipts.filter(r=>r.status==='Captured').length,available=receipts.filter(eligible).length;
  const suggestions=new Map(),quick=new Map();for(const o of orders){const n=receipts.filter(r=>suggested(r,o,orders)).length;if(n)suggestions.set(o.id,n);const r=recommend(receipts,o,orders);if(r)quick.set(o.id,r.id);}
  return {total:receipts.length,captured,available,review:receipts.length-captured-available,conflicts:receipts.filter(r=>r.status==='Conflict').length,first:dates[0]||'',last:dates.at(-1)||'',suggestions,quick};
 }
 return {summarize,matches,usable,identity,suggested,recommend,paymentPreview,transactionDate};
});
