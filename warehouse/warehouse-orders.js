'use strict';
(()=>{
 const $=id=>document.getElementById(id),{el}=MFB,money=n=>new Intl.NumberFormat('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2}).format(n/100);
 const storageKey='mfb-warehouse-cancel-v1';let rows=[],busy=false,version=0,pending=null;
 try{pending=JSON.parse(sessionStorage.getItem(storageKey)||'null');}catch{}
 function notice(s){$('ordersStatus').textContent=s;}
 function draw(){
  const q=$('ordersSearch').value.trim().toLowerCase(),list=rows.filter(o=>(o.id+' '+o.name).toLowerCase().includes(q)),body=$('warehouseOrderRows');body.replaceChildren();
  $('ordersTotal').textContent=list.length+' orders · '+money(list.reduce((n,o)=>n+o.total,0))+' MFB Coins ordered'+(q?' (filtered)':'');
  for(const o of list){const tr=el('tr');for(const text of [o.id,o.name,MFBWarehouseShare.day(o.deliveryDate),money(o.total),o.cancellation?'Cancelled':o.billed?'Billed · '+o.state:o.state])tr.append(el('td',text));
   const action=el('td');if(o.cancelBlock)action.append(el('small',o.cancelBlock));else{const button=el('button','Cancel order');button.type='button';button.disabled=busy||!!pending;button.onclick=()=>open(o);action.append(button);}tr.append(action);
   if(o.cancellation){action.append(el('p',o.cancellation.reason),el('small','Coins returned: '+money(o.cancellation.amount)));}body.append(tr);
  }
 }
 async function load(){if(busy)return;const token=++version;$('ordersLoad').disabled=true;notice('Loading orders…');try{
  const d=await MFB.api('warehouseOrders',{from:$('ordersFrom').value,to:$('ordersTo').value});if(token!==version)return;if(d.warehouseOrdersVersion!==1)throw Error('Install the Warehouse Orders backend and deploy a new version.');rows=d.orders;draw();notice(rows.length?'Orders loaded. Cancelled orders are kept here for audit.':'No orders for these delivery dates.');
 }catch(e){if(token===version){rows=[];draw();notice(e.message+' If this update is not deployed yet, follow INSTALL.txt in the package.');}}finally{if(token===version)$('ordersLoad').disabled=false;}}
 function tab(){document.body.dataset.warehouseTab='orders';$('workList').hidden=true;$('stocksPanel').hidden=true;$('ordersPanel').hidden=false;$('reportBrand').hidden=true;$('reportEnd').hidden=true;document.querySelector('.print-options').hidden=true;for(const id of ['workTab','stocksTab','ordersTab'])$(id).setAttribute('aria-selected',String(id==='ordersTab'));load();}
 function open(o){$('cancelOrderFeedback').textContent='';$('cancelOrderId').textContent=o.id+' · '+o.name;$('cancelOrderInfo').textContent='Return '+money(o.total)+' MFB Coins to the member wallet. This removes the order from warehouse work and farm demand. Check any farm order already sent.';$('cancelOrderReason').value='';$('cancelOrderAgree').checked=false;$('cancelOrderForm').dataset.order=o.id;$('cancelOrderSave').textContent='Confirm cancellation';$('cancelOrderClose').hidden=false;$('cancelOrderReason').disabled=false;$('cancelOrderAgree').disabled=false;$('cancelOrderDialog').showModal();$('cancelOrderReason').focus();}
 function restore(){if(!pending)return;const o=rows.find(o=>o.id===pending.order);$('cancelOrderId').textContent=pending.order;$('cancelOrderInfo').textContent='A cancellation request is awaiting confirmation. Retry the same request to check or finish it; Coins cannot be returned twice.';$('cancelOrderReason').value=pending.reason;$('cancelOrderAgree').checked=true;$('cancelOrderReason').disabled=true;$('cancelOrderAgree').disabled=true;$('cancelOrderSave').textContent='Check / retry cancellation';$('cancelOrderClose').hidden=false;if(!$('cancelOrderDialog').open)$('cancelOrderDialog').showModal();}
 $('ordersTab').addEventListener('click',tab);$('ordersSearch').oninput=draw;$('ordersDates').onsubmit=e=>{e.preventDefault();load();};
 const range=MFBWarehousePrint.warehouseRange();$('ordersFrom').value=range.from;$('ordersTo').value=range.to;
 $('ordersCurrent').onclick=()=>{const r=MFBWarehousePrint.warehouseRange();$('ordersFrom').value=r.from;$('ordersTo').value=r.to;load();};
 for(const id of ['ordersFrom','ordersTo'])$(id).onchange=()=>{version++;rows=[];draw();notice('Load orders for these dates.');};
 $('cancelOrderClose').onclick=()=>$('cancelOrderDialog').close();$('ordersRetry').onclick=restore;if(pending){$('ordersRetry').hidden=false;}
 $('cancelOrderDialog').addEventListener('cancel',e=>{if(busy)e.preventDefault();});
 $('cancelOrderForm').onsubmit=async e=>{e.preventDefault();if(busy||!$('cancelOrderAgree').checked)return;
  if(!pending){pending={order:$('cancelOrderForm').dataset.order,reason:$('cancelOrderReason').value.trim(),requestId:crypto.randomUUID()};sessionStorage.setItem(storageKey,JSON.stringify(pending));}
  busy=true;$('cancelOrderSave').disabled=true;$('cancelOrderClose').disabled=true;$('cancelOrderReason').disabled=true;draw();$('cancelOrderFeedback').textContent='Recording cancellation…';
  try{const r=await MFB.api('cancelWarehouseOrder',pending);if(!r.cancelled||r.id!==pending.order)throw Error('Cancellation response needs checking');
   sessionStorage.removeItem(storageKey);pending=null;$('ordersRetry').hidden=true;$('cancelOrderDialog').close();notice('Cancelled. Coins returned once; member and team emails will be sent by the email queue.');
   // Remove stale work totals immediately; returning to Work list will reload.
   $('groups').replaceChildren();$('orderRoster').replaceChildren();$('groupSummary').replaceChildren();$('summary').textContent='Orders changed — reload the work list.';$('print').disabled=true;$('copyWhatsApp').disabled=true;document.dispatchEvent(new CustomEvent('warehouse-orders-changed'));
  }catch(e){$('cancelOrderFeedback').textContent=e.message+' The request is preserved. Retry this same request to check or finish it.';$('cancelOrderSave').textContent='Check / retry cancellation';$('ordersRetry').hidden=false;}
  finally{busy=false;$('cancelOrderSave').disabled=false;$('cancelOrderClose').disabled=false;draw();if(!pending)await load();}
 };
 document.querySelector('#logout').addEventListener('click',()=>{version++;rows=[];draw();$('cancelOrderDialog').close();});
})();
