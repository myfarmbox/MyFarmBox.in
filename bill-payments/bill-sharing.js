'use strict';
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.MFBBillSharing=api;})(globalThis,()=>{
 const number=n=>new Intl.NumberFormat('en-IN',{maximumFractionDigits:6}).format(n);
 const money=n=>'₹'+new Intl.NumberFormat('en-IN',{maximumFractionDigits:2}).format(n/100);
 const quantity=(n,unit)=>typeof n==='number'&&Number.isFinite(n)&&n>=0?number(n)+' '+unit:'Not recorded';
 function build(order){
  const d=order?.sharing;
  if(!d||!Number.isSafeInteger(d.orderTotal)||!Number.isSafeInteger(d.billTotal)||d.orderTotal<0||d.billTotal<0||!Array.isArray(d.items)||!d.items.length)throw Error('Bill details are unavailable. Refresh Bill Payments and try again.');
  const lines=['Hi '+(String(order.name||'').trim()||'there')+' 🌱','Here are your MyFarmBox bill details.','Order: '+order.id+(order.deliveryDate?'\nDelivery: '+order.deliveryDate:'')+(d.version>1?'\nBill revision: '+d.version:'')];
  for(const item of d.items){
   const details=[item.label,item.preparation&&item.preparation!=='None'&&!String(item.label||'').toLowerCase().includes(item.preparation.toLowerCase())?item.preparation:''].filter(Boolean);
   const title=item.name+(details.length?' · '+details.join(' · '):'')+(item.addOn?' · Add-on':'');
   const parts=[title,'Ordered: '+quantity(item.ordered,item.unit)+' · Packed: '+quantity(item.packed,item.unit)];
   if(item.billed!==item.packed)parts.push('Billed quantity: '+quantity(item.billed,item.unit));
   if(item.skipped)parts.push('Skipped / not supplied');
   if(Number.isSafeInteger(item.value)&&item.value>=0)parts.push('Item value: '+money(item.value));
   lines.push(parts.join('\n'));
  }
  lines.push('Order value: '+money(d.orderTotal)+'\nFinal bill value: '+money(d.billTotal));
  if(Number.isSafeInteger(d.refundTotal)&&d.refundTotal>0)lines.push('Returns credited: '+money(d.refundTotal)+'\nAfter returns: '+money(d.billTotal-d.refundTotal));
  lines.push('Thank you for being part of MyFarmBox 💚');return lines.join('\n\n');
 }
 let selected=null;
 function open(order){
  const $=id=>document.getElementById(id),dialog=$('billShareDialog'),preview=$('billShareMessage'),copy=$('copyBillShare'),status=$('billShareStatus');
  selected=order.id;$('billShareOrder').textContent=order.name+' · '+order.id;preview.value='';status.textContent='';copy.disabled=true;
  try{preview.value=build(order);copy.disabled=false;}catch(e){status.textContent=e.message;}
  $('closeBillShare').onclick=()=>dialog.close();
  copy.onclick=async()=>{if(copy.disabled||selected!==order.id)return;const text=preview.value;copy.disabled=true;try{await navigator.clipboard.writeText(text);status.textContent='Bill details copied. Paste them into WhatsApp.';}catch{preview.focus();preview.select();status.textContent='Copy unavailable. The message is selected—press and hold, or use Ctrl/Cmd+C to copy.';}finally{copy.disabled=false;}};
  dialog.showModal();
 }
 function clear(){selected=null;const $=id=>document.getElementById(id),dialog=$('billShareDialog');if(dialog?.open)dialog.close();if($('billShareMessage'))$('billShareMessage').value='';if($('billShareOrder'))$('billShareOrder').textContent='';if($('billShareStatus'))$('billShareStatus').textContent='';}
 return {build,open,clear};
});
