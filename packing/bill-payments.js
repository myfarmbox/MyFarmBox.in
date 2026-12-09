/* Receipts credit Coins once through the server journal. */
'use strict';
(()=>{
 let allowed=false,posting=false,generation=0;
 const root=document.getElementById('billPayments'),{el,money}=MFB;
 function clear(){generation++;allowed=false;root.replaceChildren();root.hidden=true;}
 function open(order,refresh,isWorking){
  const current=++generation;root.replaceChildren();root.hidden=!order.bill;if(!order.bill)return;
  const payment=order.payment;
  root.append(el('h3','Bill payments'));
  if(!payment){root.append(el('p','Install and deploy the Bill payments backend update to record payments.'));return;}
  root.append(el('p',payment.status+' · Received ₹'+money(payment.paid)+' · Remaining ₹'+money(payment.due)));
  for(const p of payment.receipts||[])root.append(el('p','₹'+money(p.amount)+' · '+p.method+' · '+p.reference+' · '+new Date(p.at).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'}),'history-note'));
  if(!allowed){root.append(el('p','Coins & payments permission is required to record a receipt.','history-note'));return;}
  if(payment.due<=0)return;
  const details=el('details'),title=el('summary','Record payment');details.append(title);
  const form=el('form'),amount=el('input'),method=el('select'),reference=el('input'),note=el('input'),verified=el('input'),save=el('button','Record payment & credit Coins'),message=el('p');
  amount.type='number';amount.min='0.01';amount.max=(payment.due/100).toFixed(2);amount.step='0.01';amount.value=amount.max;amount.required=true;
  for(const value of ['UPI','Bank transfer','Cash'])method.append(new Option(value,value));
  reference.required=true;reference.minLength=6;reference.maxLength=80;reference.autocomplete='off';note.maxLength=300;verified.type='checkbox';verified.required=true;save.type='submit';message.setAttribute('role','status');
  for(const [name,input]of [['Amount received (₹)',amount],['Payment method',method],['UPI / bank transaction reference',reference],['Note (optional)',note]]){const label=el('label',name);label.append(input);form.append(label);}
  const confirmation=el('label');confirmation.append(verified,el('span','I verified this money was received. It has not already been added through Coins payments.'));form.append(confirmation,el('p','This credits the member wallet and links the receipt to this bill. It does not charge the bill again.','history-note'),message,save);details.append(form);root.append(details);
  method.onchange=()=>{reference.required=method.value!=='Cash';reference.disabled=method.value==='Cash';reference.parentElement.hidden=method.value==='Cash';};
  form.onsubmit=async event=>{
   event.preventDefault();if(posting||isWorking()||!form.reportValidity())return;
   posting=true;save.disabled=true;message.textContent='Recording payment…';
   const data={order:order.id,billVersion:order.bill.version||1,billTotal:order.bill.total,amount:amount.value,method:method.value,reference:reference.value,note:note.value,verified:verified.checked};
   form.querySelectorAll('input,select').forEach(e=>e.disabled=true);
   try{await MFB.mutate('recordBillPayment',data);if(current!==generation)return;message.textContent='Payment saved. Refreshing…';await refresh();}
   catch(error){if(current===generation){message.textContent=error.message+' Refresh the order before changing a receipt you may already have saved.';form.querySelectorAll('input,select').forEach(e=>e.disabled=false);method.onchange();}}
   finally{posting=false;if(current===generation)save.disabled=false;}
  };
 }
 window.MFBBillPayments={configure(value){allowed=value;},open,clear};
})();
