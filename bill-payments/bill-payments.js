'use strict';
(()=>{
 const $=id=>document.getElementById(id),{el,money}=MFB;
 let orders=[],busy=false,generation=0;
 const rupees=n=>'₹'+money(n),coins=n=>n===null?'Needs reconciliation':(n>0?'+':'')+money(n);
 function controls(disabled){busy=disabled;document.querySelectorAll('#work input,#work select,#work button,#logout').forEach(n=>n.disabled=disabled||n.dataset.locked==='true');}
 function clear(){globalThis.MFBBillSharing?.clear();globalThis.MFBCoinsMessage?.clear();globalThis.MFBBankStatements?.clear();generation++;orders=[];$('bills').replaceChildren();$('work').hidden=true;}
 function render(){
  globalThis.MFBBankStatements?.beginInline();$('bills').replaceChildren();const query=$('search').value.trim().toLowerCase(),filter=$('paymentFilter').value,date=$('delivery').value;
  const visible=orders.filter(o=>(!query||(o.id+' '+o.name).toLowerCase().includes(query))&&(!date||o.deliveryDate===date)&&(filter==='all'||filter==='pending'&&o.canRecord||filter==='part'&&o.payment.status==='Part paid'||filter==='paid'&&o.payment.status.startsWith('Paid')));
  $('count').textContent=visible.length+' bills shown';$('empty').hidden=visible.length>0;
  for(const o of visible){
   const tr=el('tr'),identity=el('td'),bill=el('td'),matches=el('td'),entry=el('td');
   identity.append(el('strong',o.name),el('p',o.id),el('small','Delivery '+o.deliveryDate),el('small',o.payment.status));
   const share=el('button','Share Bill Details','bill-share-button');share.type='button';share.onclick=()=>{if(!busy)globalThis.MFBBillSharing?.open(o);};identity.append(share);
   bill.dataset.label='Bill amount';bill.append(el('strong',rupees(o.billTotal)));if(o.payment.paid>0)bill.append(el('small','Applied '+rupees(o.payment.paid)),el('small','Remaining '+rupees(o.payment.due)));
   matches.dataset.label='Matching bank payments';entry.dataset.label='Confirm payment';
   if(o.canRecord){
    const form=el('form'),amount=el('input'),preview=el('p',undefined,'coin-preview'),details=el('details'),summary=el('summary','Payment details'),fields=el('div',undefined,'receipt-fields'),method=el('select'),reference=el('input'),note=el('input'),verified=el('input'),save=el('button','Confirm payment received'),message=el('p',undefined,'payment-message');
    form.noValidate=true;amount.type='number';amount.min='0.01';amount.max='99999999.99';amount.step='0.01';amount.required=true;amount.className='amount-input';amount.value=(o.payment.due/100).toFixed(2);amount.setAttribute('aria-label','Amount received for '+o.id);
    function update(){const cents=Math.round(Number(amount.value)*100);preview.textContent=Number.isFinite(cents)&&cents>0?'Coins after payment: '+coins(o.currentCoins+cents)+(cents>o.payment.due?' · Extra '+rupees(cents-o.payment.due)+' stays in Coins.':''):'';}
    amount.oninput=update;update();for(const value of ['UPI','Bank transfer','Cash'])method.append(new Option(value,value));
    reference.required=true;reference.minLength=6;reference.maxLength=80;reference.autocomplete='off';note.maxLength=300;verified.type='checkbox';verified.required=true;save.type='submit';message.setAttribute('role','status');
    for(const [name,input]of [['Payment method',method],['Transaction reference',reference],['Note (optional)',note]]){const label=el('label',name);label.append(input);fields.append(label);}
    const confirmation=el('label',undefined,'receipt-confirm');confirmation.append(verified,el('span','I verified this money was received and has not already been credited.'));fields.append(confirmation);
    method.onchange=()=>{reference.required=method.value!=='Cash';reference.parentElement.hidden=method.value==='Cash';};
    details.append(summary,fields);form.append(amount,preview,details,save,message);const manual=el('details',undefined,'reconcile-manual');manual.append(el('summary','Manual payment'),form);entry.append(manual);
    save.onclick=()=>{details.open=true;};
    form.onsubmit=async event=>{
     event.preventDefault();if(busy)return;details.open=true;if(!form.reportValidity())return;
     const version=generation,data={order:o.id,billVersion:o.billVersion,billTotal:o.billTotal,expectedCoins:o.currentCoins,amount:amount.value,method:method.value,reference:reference.value,note:note.value,verified:verified.checked};
     controls(true);message.textContent='Recording payment…';let saved=false;
     try{const result=await MFB.mutate('recordBillPayment',data);saved=true;if(version!==generation)return;globalThis.MFBCoinsMessage?.show({name:o.name,amount:Math.round(Number(data.amount)*100),coinsAfter:result.data?.coinsAfter,reference:o.id});await load();$('status').textContent='Payment recorded for '+o.id+'. Current Coins: '+coins(result.data.coinsAfter)+'.';}
     catch(error){if(saved||version===generation)$('status').textContent=saved?'Payment saved. Refresh to load the updated balances.':error.message+' Refresh the list before retrying.';}
     finally{controls(false);}
    };
   }else entry.append(el('p',o.currentCoins===null?'Reconcile opening Coins before receiving a payment here.':o.payment.status.startsWith('Paid')?'Payment already recorded.':'No payment to collect.'));
   const coinHistory=el('details',undefined,'reconcile-history');coinHistory.append(el('summary','Coins balance'),el('p',coins(o.currentCoins),o.currentCoins<0?'negative-coins':''));entry.append(coinHistory);if(o.payment.receipts?.length){const history=el('details'),summary=el('summary','Receipts');history.append(summary);for(const p of o.payment.receipts)history.append(el('p',rupees(p.amount)+' · '+p.method+' · '+p.reference+' · '+new Date(p.at).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'}),'receipt-history'));entry.append(history);}
   if(o.canRecord){const action=el('div',undefined,'reconcile-action');entry.prepend(action);globalThis.MFBBankStatements?.mountInline(o,matches,action);}else matches.append(el('span','—','reconcile-muted'));
   tr.append(identity,bill,matches,entry);$('bills').append(tr);
  }
  globalThis.MFBBankStatements?.decorate();
 }
 async function load(){const version=++generation;$('status').textContent='Loading bill payments…';const data=await MFB.api('billPaymentsBoot');if(version!==generation)return;orders=data.orders;const saved=$('delivery').value,dates=[...new Set(orders.map(o=>o.deliveryDate))].sort().reverse();$('delivery').replaceChildren(new Option('All dates',''),...dates.map(d=>new Option(d,d)));$('delivery').value=dates.includes(saved)?saved:'';$('work').hidden=false;$('googleLogin').hidden=true;$('logout').hidden=false;render();$('status').textContent=orders.length+' finalised bills loaded.';void globalThis.MFBBankStatements?.refreshSummary(orders);}
 for(const id of ['search','delivery','paymentFilter'])$(id).addEventListener(id==='search'?'input':'change',()=>{if(!busy)render();});
 $('reload').onclick=async()=>{if(busy)return;controls(true);try{await load();}catch(e){$('status').textContent=e.message;}finally{controls(false);}};
 $('logout').onclick=()=>{if(busy)return;clear();MFB.signout();$('logout').hidden=true;$('googleLogin').hidden=false;};
 globalThis.MFBBankStatements?.configure(load,()=>busy,controls);
 MFB.auth(()=>load().catch(e=>$('status').textContent=e.message),clear);
})();
