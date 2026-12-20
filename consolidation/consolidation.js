'use strict';
(() => {
 const $=id=>document.getElementById(id),{el}=MFB;let source=null,selectedOrders=new Set(),result=null,epoch=0,revision=0,farmDraft=null,farmPending=null,farmBusy=false;
 const extras=new Map();
 let extraProducts=new Map(),catalogLoading=false;
 const itemKey=item=>JSON.stringify([String(item.product),item.unit]);
 const qty=n=>new Intl.NumberFormat('en-IN',{maximumFractionDigits:6}).format(n);
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 for(const id of ['from','to','pickupDate'])$(id).value=today;$('pickupTime').value='17:00';
 function clearMessage(){farmDraft=null;$('saveFarmOrder').disabled=!farmPending;$('message').value='';$('copy').disabled=true;$('printFarm').disabled=true;$('farmPrint').textContent='';$('messageStatus').textContent='';}
 function invalidate(){revision++;extras.clear();source=null;selectedOrders.clear();$('ordersPanel').hidden=true;result=null;drawExtras();$('items').replaceChildren();$('summary').textContent='Dates changed. Consolidate to refresh quantities.';$('all').checked=false;clearMessage();}
 for(const id of ['from','to','delivered'])$(id).onchange=invalidate;
 for(const id of ['farm','farmName','pickupDate','pickupTime'])$(id).oninput=clearMessage;
 async function load(autoDate=false){const current=epoch,version=++revision;result=null;source=null;selectedOrders.clear();$('ordersPanel').hidden=true;drawExtras();clearMessage();$('items').replaceChildren();$('consolidate').disabled=true;$('status').textContent='Loading harvest demand…';try{const data=await MFB.api('farmConsolidation',{from:$('from').value,to:$('to').value,includeDelivered:$('delivered').checked,autoDate});if(current!==epoch||version!==revision)return;result=data;drawExtras();$('from').value=data.from;$('to').value=data.to;$('deliveryHint').textContent=(data.deliveryDates||[]).length?'Pending delivery dates: '+data.deliveryDates.join(', '):'No pending delivery dates.';$('summary').textContent=`${data.orderCount} orders · ${data.items.length} items · ${data.from} to ${data.to}`;$('farmWarning').textContent=data.farmWarning;$('farm').replaceChildren(el('option','Choose farm'));$('farm').firstChild.value='';for(const f of data.farms){const o=el('option',f.name);o.value=f.name;$('farm').append(o);}if(data.selectionVersion!==1||!Array.isArray(data.orders)||data.items.some(i=>!Array.isArray(i.allocations))){source=null;result=data;drawItems();$('status').textContent='Existing totals loaded. Replace FarmConsolidation.gs and deploy a new Apps Script version to enable order selection.';return;}source=data;selectedOrders=new Set(data.orders.filter(o=>!/^(cancelled|canceled)$/i.test(o.status)).map(o=>o.id));drawOrders();recalculate();$('all').checked=false;$('status').textContent=data.orderCount?'Consolidation ready. Select items for a farm.':'No pending orders in this date range. You can still add items for the farm.';}catch(e){if(current===epoch&&version===revision){result=null;source=null;$('ordersPanel').hidden=true;$('summary').textContent='Orders could not be loaded. Try Consolidate again.';$('status').textContent=e.message;}}finally{if(current===epoch)$('consolidate').disabled=false;}}

 function refreshExtraControls(){
  const disabled=!result||Boolean(farmPending)||farmBusy;
  $('farmExtraSearch').disabled=disabled||!extraProducts.size;
  $('farmExtraProducts').disabled=disabled;
  const selected=$('farmExtraResults').querySelector('input:checked');
  $('farmExtraQuantity').disabled=disabled||!selected;
  $('addFarmExtra').disabled=disabled||!selected;
  $('farmExtraList').querySelectorAll('button').forEach(button=>{button.disabled=disabled;});
 }
 function drawExtras(){
  $('farmExtras').hidden=!result;
  const list=$('farmExtraList');
  list.replaceChildren();
  for(const [key,item] of extras){
   const row=el('li'),remove=el('button','Remove');
   remove.type='button';
   remove.setAttribute('aria-label','Remove extra '+item.name+' in '+item.unit);
   remove.onclick=()=>{extras.delete(key);clearMessage();drawExtras();};
   row.append(el('span',item.name+' · '+qty(item.quantity)+' '+item.unit),remove);
   list.append(row);
  }
  refreshExtraControls();
 }
 function drawExtraProducts(){
  const search=$('farmExtraSearch').value.trim().toLowerCase();
  const results=$('farmExtraResults');
  const selected=results.querySelector('input:checked')?.value;
  results.replaceChildren();
  for(const [key,item] of extraProducts){
   const status=item.active?'Active':'Inactive';
   if(search&&!item.name.toLowerCase().includes(search)&&!item.tamil.toLowerCase().includes(search))continue;
   const option=el('label',undefined,'farm-extra-option'),radio=el('input');
   radio.type='radio';
   radio.name='farmExtraProduct';
   radio.value=key;
   radio.setAttribute('aria-label',item.name+' ('+item.unit+') '+status);
   radio.checked=key===selected;
   const badge=el('span',status,'farm-extra-tag'+(item.active?' is-active':''));
   option.append(radio,el('span',item.name+' ('+item.unit+')'),badge);
   results.append(option);
  }
  if(!results.childElementCount)results.append(el('p',search?'No products match your search.':'No products are available to add.'));
  refreshExtraControls();
 }
 $('farmExtraSearch').oninput=drawExtraProducts;
 $('farmExtraResults').onchange=refreshExtraControls;
 $('farmExtras').ontoggle=async()=>{
  if(!$('farmExtras').open||catalogLoading||extraProducts.size||!result||farmPending)return;
  catalogLoading=true;
  const current=epoch;
  const status=$('farmExtraStatus');
  status.textContent='Loading products…';
  try{
   const products=await MFB.api('farmConsolidation',{productPicker:true});
   if(current!==epoch)return;
   if(!Array.isArray(products))throw Error('The farm product list could not be loaded.');
   extraProducts=new Map(products.map(item=>[itemKey(item),item]));
   drawExtraProducts();
   status.textContent='';
  }catch(error){
   if(current===epoch)status.textContent=error.message+' Close and reopen this section to retry.';
  }finally{
   catalogLoading=false;
   refreshExtraControls();
  }
 };
 $('farmExtraForm').onsubmit=event=>{
  event.preventDefault();
  const key=$('farmExtraResults').querySelector('input:checked')?.value,item=extraProducts.get(key);
  const input=$('farmExtraQuantity');
  const quantity=Number(((extras.get(key)?.quantity||0)+input.valueAsNumber).toFixed(6));
  if(!result||farmPending||farmBusy||!item||!input.checkValidity())return;
  if(quantity>1000000){$('farmExtraStatus').textContent='The combined quantity must be at most 1,000,000.';return;}
  extras.set(key,{...item,quantity});
  input.value='';
  clearMessage();
  drawExtras();
  $('farmExtraStatus').textContent=item.name+' added.';
 };
 function drawItems(){ $('items').replaceChildren();for(const item of result.items){const row=el('tr'),cell=el('td'),check=el('input');check.type='checkbox';check.dataset.key=item.key;check.setAttribute('aria-label','Select '+item.name);check.onchange=()=>{$('all').checked=[...$('items').querySelectorAll('input[type=checkbox]')].every(c=>c.checked);clearMessage();};cell.append(check);const qtyCell=el('td'),input=el('input');input.type='number';input.min='0.000001';input.step='0.000001';input.value=item.quantity;input.dataset.quantity=item.key;input.setAttribute('aria-label','Farm order quantity for '+item.name);input.oninput=clearMessage;qtyCell.append(input,el('span',' '+item.unit));row.append(cell,el('td',item.name),qtyCell,el('td',String(item.orderCount)));$('items').append(row);} $('all').checked=false; }
 function recalculate(){clearMessage();result=MFBFarmSelection.select(source,selectedOrders);$('orderSelectionCount').textContent=result.orderCount+' of '+source.orders.length+' orders included';$('summary').textContent=result.orderCount+' orders · '+result.items.length+' items · '+result.from+' to '+result.to;drawItems();}
 function drawOrders(){const box=$('orderChecklist');box.replaceChildren();for(const order of source.orders){const row=el('label',undefined,'farm-order-row'),check=el('input');check.type='checkbox';check.checked=selectedOrders.has(order.id);check.disabled=/^(cancelled|canceled)$/i.test(order.status);const details=el('span');details.append(el('strong',order.id+' · '+order.name),el('small','Delivery '+order.deliveryDate+' · '+order.status));row.append(check,details);check.onchange=()=>{if(check.checked)selectedOrders.add(order.id);else selectedOrders.delete(order.id);recalculate();};box.append(row);}$('ordersPanel').hidden=false;}
 $('selectOrders').onclick=()=>{if(!source)return;selectedOrders=new Set(source.orders.filter(o=>!/^(cancelled|canceled)$/i.test(o.status)).map(o=>o.id));drawOrders();recalculate();};
 $('clearOrders').onclick=()=>{selectedOrders.clear();drawOrders();if(source)recalculate();};
 $('printFarm').onclick=()=>{if(!$('printFarm').disabled)window.MFBTeamPrint?window.MFBTeamPrint.print():window.print();};
 async function login(){++epoch;if(config.mode!=='live'){$('status').textContent='Use the connected service for farm consolidation.';return;}$('work').hidden=false;$('logout').hidden=false;$('googleLogin').hidden=true;await load(true);restoreFarm();}
 $('dates').onsubmit=event=>{event.preventDefault();return load(false);};
 $('all').onchange=()=>{for(const c of $('items').querySelectorAll('input[type=checkbox]'))c.checked=$('all').checked;clearMessage();};
 $('generate').onsubmit=event=>{event.preventDefault();clearMessage();if(!result){$('messageStatus').textContent='Consolidate orders first.';return;}const keys=new Set([...$('items').querySelectorAll('input:checked')].map(c=>c.dataset.key));const ordered=result.items.filter(i=>keys.has(i.key)).map(i=>({...i,quantity:Number([...$('items').querySelectorAll('[data-quantity]')].find(n=>n.dataset.quantity===i.key).value)})),farm=$('farmName').value.trim()||$('farm').value;if(!farm||ordered.some(i=>!Number.isFinite(i.quantity)||i.quantity<=0||Math.abs(i.quantity-Number(i.quantity.toFixed(6)))>1e-9)){
  $('messageStatus').textContent='Choose or enter a farm and use positive quantities with up to six decimal places.';
  return;
 }
 const combined=new Map(ordered.map(item=>[itemKey(item),item]));
 for(const [key,extra] of extras){
  const existing=combined.get(key)?.quantity||0;
  combined.set(key,{...extra,quantity:Number((existing+extra.quantity).toFixed(6))});
 }
 const items=[...combined.values()];
 if(!items.length||items.length>150||items.some(i=>i.quantity>1000000)){
  $('messageStatus').textContent='Choose 1–150 items with combined quantities up to 1,000,000.';
  return;
 }const pickup=new Date($('pickupDate').value+'T'+$('pickupTime').value+':00+05:30');if(!Number.isFinite(pickup.getTime()))return;const date=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:true}).format(pickup);$('message').value='MyFarmBox Harvest List\nFarm: '+farm+'\nPickup: '+date+'\nDelivery dates: '+result.from+' to '+result.to+'\nOrders included: '+result.orderCount+' of '+(source?.orders?.length||result.orderCount)+'\n\n'+items.map(i=>'• '+i.name+' – '+qty(i.quantity)+' '+i.unit).join('\n')+'\n\n— MyFarmBox\n100% Natural Produce\n+91 9429693559 | myfarmbox.in | health@myfarmbox.in';$('copy').disabled=false;$('printFarm').disabled=false;$('farmPrint').textContent=$('message').value;farmDraft={farm,pickupDate:$('pickupDate').value,pickupTime:$('pickupTime').value,items:items.map(i=>({product:String(i.product),unit:i.unit,quantity:i.quantity}))};$('saveFarmOrder').disabled=false;$('farmSaveStatus').textContent='Check quantities, then save this placed farm order to Warehouse.';};

 function farmLock(lock){for(const area of ['dates','generate','items','ordersPanel','farmExtras'])for(const input of $(area).querySelectorAll('input,select,button'))input.disabled=lock;$('all').disabled=lock;if(!lock&&source)drawOrders();refreshExtraControls();}
 function rememberFarm(){try{if(farmPending)sessionStorage.setItem('mfb-farm-order-pending',JSON.stringify(farmPending));else sessionStorage.removeItem('mfb-farm-order-pending');}catch{}}
 $('saveFarmOrder').onclick=async()=>{if(farmBusy||(!farmPending&&!farmDraft))return;if(!farmPending){farmPending={...farmDraft,requestId:crypto.randomUUID()};rememberFarm();}farmBusy=true;farmLock(true);$('saveFarmOrder').disabled=true;$('saveFarmOrder').setAttribute('aria-busy','true');$('discardFarmOrder').hidden=true;$('farmSaveStatus').textContent='Saving farm order…';const current=epoch;try{const saved=await MFB.api('warehouseFarmOrderSave',farmPending);if(current!==epoch)return;farmPending=null;farmDraft=null;extras.clear();drawExtras();rememberFarm();farmLock(false);$('saveFarmOrder').disabled=true;$('saveFarmOrder').textContent='Save farm order to Warehouse';$('farmSaveStatus').textContent='Saved '+saved.reference+'. Open Warehouse → Stocks to receive it. Do not save the same placed order again.';}catch(error){if(current!==epoch)return;$('farmSaveStatus').textContent=error.message+' Check Warehouse history before discarding. Retry uses the same request and cannot save it twice.';$('saveFarmOrder').textContent='Retry same farm order';$('saveFarmOrder').disabled=false;$('discardFarmOrder').hidden=false;}finally{farmBusy=false;refreshExtraControls();$('saveFarmOrder').removeAttribute('aria-busy');}};
 $('discardFarmOrder').onclick=()=>{if(farmBusy||!confirm('Check Warehouse stock history first. Discard this pending farm order request?'))return;farmPending=null;farmDraft=null;rememberFarm();farmLock(false);$('saveFarmOrder').disabled=true;$('saveFarmOrder').textContent='Save farm order to Warehouse';$('discardFarmOrder').hidden=true;$('farmSaveStatus').textContent='Generate a new farm message to prepare another order.';};
 function restoreFarm(){try{farmPending=JSON.parse(sessionStorage.getItem('mfb-farm-order-pending')||'null');}catch{farmPending=null;}if(!farmPending)return;farmLock(true);$('saveFarmOrder').disabled=false;$('saveFarmOrder').textContent='Retry same farm order';$('discardFarmOrder').hidden=false;$('farmSaveStatus').textContent='An earlier farm order save has an uncertain result. Check Warehouse history, or retry the same request.';}
 $('copy').onclick=async()=>{try{await navigator.clipboard.writeText($('message').value);$('messageStatus').textContent='Copied. Paste into the farm’s WhatsApp chat.';}catch{$('message').focus();$('message').select();$('messageStatus').textContent='Select and copy the highlighted message.';}};
 $('logout').onclick=()=>{epoch++;invalidate();farmDraft=null;farmPending=null;farmLock(false);$('farmSaveStatus').textContent='';MFB.signout();$('work').hidden=true;$('logout').hidden=true;$('googleLogin').hidden=false;$('status').textContent='Signed out.';};MFB.auth(login);
})();

