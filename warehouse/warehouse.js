'use strict';
(()=>{
 const $=id=>document.getElementById(id),{el}=MFB,{day,select,packLine}=MFBWarehouseShare;
 let version=0,message='',source=null,selected=new Set(),includeDelivered=false,catalog=null,printBusy=false;
 let defaultRange=MFBWarehousePrint.warehouseRange();$('from').value=defaultRange.from;$('to').value=defaultRange.to;
 function applyPrintSection(){
  const section=$('printSection').value||'all';
  for(const slip of $('warehouseSlips').querySelectorAll('[data-slip]')){
   slip.hidden=section!=='all'&&slip.dataset.slip!==section;
   slip.classList.toggle('slip-single',section!=='all');
  }
  const option=$('printSection').querySelector('option[value="'+section+'"]');
  $('print').textContent=section==='all'?'Print list':'Print '+(option?.textContent||'section');
 }
 $('printSection').onchange=applyPrintSection;
 function dateLabel(){const cycle=$('from').value===defaultRange.from&&$('to').value===defaultRange.to;$('dateRangeLabel').textContent=day($('from').value)+(cycle?' · 8:30 pm IST internal close':'')+' → '+day($('to').value)+' delivery';}
 dateLabel();$('changeDates').onclick=()=>{const open=$('dateFields').hidden;$('dateFields').hidden=!open;$('changeDates').setAttribute('aria-expanded',String(open));};$('resetDates').onclick=()=>{defaultRange=MFBWarehousePrint.warehouseRange();$('from').value=defaultRange.from;$('to').value=defaultRange.to;dateLabel();load();};
 function resetCopy(){message='';$('copyWhatsApp').disabled=true;$('copyStatus').textContent='';$('copyFallback').hidden=true;$('whatsappMessage').value='';}
 function clear(){version++;$('printSection').disabled=true;document.body.dataset.slipPrintReady='false';$('warehouseSlips').replaceChildren();$('reportBrand').hidden=true;$('consolidatedAt').textContent='';$('groupSummary').replaceChildren();$('groupSummary').hidden=true;source=null;selected.clear();resetCopy();$('orderRoster').replaceChildren();$('orderRoster').hidden=true;$('groups').replaceChildren();$('summary').textContent='Load the work list for these dates.';$('print').disabled=true;}
 for(const id of ['from','to','delivered'])$(id).onchange=()=>{clear();dateLabel();};
 function draw(){
  resetCopy();const d=select(source,selected);d.generatedAt=new Date().toISOString();$('consolidatedAt').textContent='Consolidated on: '+MFBWarehouseShare.timestamp(d.generatedAt);$('reportBrand').hidden=['stocks','orders'].includes(document.body.dataset.warehouseTab);document.body.dataset.reportActor=d.preparedBy||'';const days=[...new Set(d.orders.map(o=>o.deliveryDate))].sort();
  $('summary').textContent='Consolidation from '+day(d.from)+' to '+day(d.to)+'\nDelivery: '+(days.length?days.map(day).join('; '):'No orders selected')+'\nTotal orders: '+d.orderCount+' selected of '+source.orderCount+(includeDelivered?' · Includes delivered orders':'');
  $('rosterTitle').textContent='Orders included · '+d.orderCount;
  $('selectAllOrders').checked=source.orders.length>0&&selected.size===source.orders.length;$('selectAllOrders').indeterminate=selected.size>0&&selected.size<source.orders.length;
  for(const row of $('orderRoster').querySelectorAll('[data-order]')){const checked=selected.has(row.dataset.order);row.classList.toggle('excluded-order',!checked);row.querySelector('input').checked=checked;}
  const overview=$('groupSummary');overview.replaceChildren(el('h2','Group totals'));for(const group of d.groups){const row=el('div',undefined,'group-summary-row');row.append(el('span',group.name),el('strong',MFBWarehouseShare.groupTotal(group)));overview.append(row);}overview.hidden=false;
  $('groups').replaceChildren();
  for(const group of d.groups){const card=el('section',undefined,'panel');card.classList.toggle('empty-group',!group.items.length);const groupHeading=el('h2',undefined,'group-total');groupHeading.append(el('span',group.name),el('span','| '+MFBWarehouseShare.groupTotal(group)));card.append(groupHeading);if(!group.items.length)card.append(el('p','No work for this group.'));
   for(const item of group.items){const row=el('div',undefined,'work-row'),heading=el('div',undefined,'product-total');heading.append(el('strong',item.name),el('strong',new Intl.NumberFormat('en-IN',{maximumFractionDigits:6}).format(item.quantity)+' '+item.unit));row.append(heading);for(const pack of item.breakdown)row.append(el('p',packLine(pack)));row.append(el('small',item.orderIds.join(', ')));card.append(row);}$('groups').append(card);
  }
  message=MFBWarehouseShare.message(d,includeDelivered);$('print').disabled=$('copyWhatsApp').disabled=!d.orderCount;
  $('status').textContent=d.orderCount?'Work list updated for selected orders.':'No orders selected. Tick an order to include it.';
  $('warehouseSlips').replaceChildren();
  document.body.dataset.slipPrintReady='false';
  $('printSection').disabled=!d.orderCount;
  if(d.orderCount)try{$('warehouseSlips').innerHTML=MFBWarehouseSlips.html(d,catalog||[],includeDelivered);document.body.dataset.slipPrintReady='true';applyPrintSection();}catch(error){$('printSection').disabled=true;$('print').textContent='Print list';$('status').textContent='Work list ready to print using the standard layout. '+error.message;}

 }
 function roster(){const box=$('orderRoster');box.replaceChildren();const title=el('h2');title.id='rosterTitle';box.append(title);const allLabel=el('label',undefined,'order-selection-control'),all=el('input');all.id='selectAllOrders';all.type='checkbox';allLabel.append(all,el('span','Select all orders'));box.append(allLabel,el('p','Uncheck orders to exclude them from this list only. Reloading starts with all orders selected.','order-selection-control'));
  all.onchange=()=>{version++;selected=new Set(all.checked?source.orders.map(o=>o.id):[]);draw();};
  for(const order of source.orders){const row=el('div',undefined,'roster-row');row.dataset.order=order.id;const label=el('label'),check=el('input');check.type='checkbox';check.checked=true;label.append(check,el('strong',order.id+' · '+order.name));row.append(label,el('small',day(order.deliveryDate)));check.onchange=()=>{version++;if(check.checked)selected.add(order.id);else selected.delete(order.id);draw();};box.append(row);}box.hidden=false;
 }
 async function load(autoDate=false){clear();const request=version,delivered=$('delivered').checked;$('load').disabled=true;$('status').textContent='Loading warehouse demand…';try{
  const d=await MFB.api('warehouseConsolidation',{from:$('from').value,to:$('to').value,includeDelivered:delivered,autoDate});if(request!==version)return;
  if(d.warehouseVersion!==2||!Array.isArray(d.orders))throw Error('Deploy the updated Warehouse.gs in Members 3.0, then reload this list.');
  source=d;includeDelivered=delivered;selected=new Set(d.orders.map(o=>o.id));$('from').value=d.from;$('to').value=d.to;dateLabel();roster();draw();
  // Category enrichment is optional and must never delay the work list or printing.
  if(!catalog)MFB.api('catalog').then(products=>{if(request!==version||source!==d||!Array.isArray(products))return;catalog=products;if(!printBusy)draw();}).catch(()=>{});
 }catch(e){if(request===version){source=null;$('status').textContent=e.message;}}finally{$('load').disabled=false;}}
 $('copyWhatsApp').onclick=async()=>{if(!message)return;const request=version,text=message;try{await navigator.clipboard.writeText(text);if(request!==version)return;$('copyStatus').textContent='Copied. Paste into your team’s WhatsApp chat.';$('copyFallback').hidden=true;}catch{if(request!==version)return;$('copyFallback').hidden=false;$('whatsappMessage').value=text;$('whatsappMessage').focus();$('whatsappMessage').select();$('copyStatus').textContent='Automatic copy is unavailable. Select and copy the message below.';}};
 document.addEventListener('warehouse-orders-changed',()=>{clear();});$('workTab').addEventListener('click',()=>{if(!source)load();});
 $('dates').onsubmit=e=>{e.preventDefault();load();};$('print').onclick=async()=>{
  if(!source||!selected.size||$('print').disabled||printBusy)return;
  const current=version;printBusy=true;
  try{
   // Finish loading every repeated logo before opening Android's print service.
   await Promise.race([Promise.allSettled([...$('warehouseSlips').querySelectorAll('img')].map(img=>Promise.resolve().then(()=>img.decode?.()))),new Promise(resolve=>setTimeout(resolve,1500))]);
   if(current!==version)return;
   window.MFBTeamPrint?window.MFBTeamPrint.print():window.print();
  }catch(error){$('status').textContent='Print could not start. Reload and try again. '+error.message;}
  finally{printBusy=false;}
 };$('logout').onclick=()=>{clear();MFB.signout();$('work').hidden=true;$('googleLogin').hidden=false;$('logout').hidden=true;};MFB.auth(()=>{$('work').hidden=false;$('googleLogin').hidden=true;$('logout').hidden=false;return load();});
})();

