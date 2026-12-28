'use strict';
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.MFBBankSummary=api;})(globalThis,()=>{
 const eligible=r=>['Available','Already credited','Confirm member'].includes(r.status);
 const matches=(r,o)=>eligible(r)&&o.canRecord&&(!r.member||r.member===o.member)&&Number.isSafeInteger(r.amount)&&Number.isSafeInteger(o.payment?.due)&&Math.abs(r.amount-o.payment.due)<=100;
 function transactionDate(value){if(typeof value!=='string')return '';if(/^\d{4}-\d{2}-\d{2}$/.test(value))return value;const d=new Date(value);if(!Number.isFinite(d.getTime()))return '';const fields=Object.fromEntries(new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(d).map(x=>[x.type,x.value]));return fields.year+'-'+fields.month+'-'+fields.day;}
 function summarize(receipts,orders){
  const dates=receipts.map(r=>transactionDate(r.date)).filter(Boolean).sort();
  const captured=receipts.filter(r=>r.status==='Captured').length,available=receipts.filter(eligible).length;
  const suggestions=new Map();for(const o of orders){const n=receipts.filter(r=>matches(r,o)).length;if(n)suggestions.set(o.id,n);}
  return {total:receipts.length,captured,available,review:receipts.length-captured-available,conflicts:receipts.filter(r=>r.status==='Conflict').length,first:dates[0]||'',last:dates.at(-1)||'',suggestions};
 }
 return {summarize,matches};
});
