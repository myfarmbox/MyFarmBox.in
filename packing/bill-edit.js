'use strict';
(() => {
 const $=id=>document.getElementById(id),money=n=>'₹'+MFB.money(n);
 let settings={},order=null,onSaved=null,rows=[],saving=false,pending=null,generation=0;
 const editDialog=$('billEditDialog'),pinDialog=$('billPinDialog');
 function confirmation(show){$('billEditConfirm').hidden=!show;$('billEditWorkspace').hidden=show;$('reviewBillEdit').hidden=show;if(show)$('billEditReason').focus();}
 $('reviewBillEdit').onclick=()=>{if(!$('reviewBillEdit').disabled)confirmation(true);};$('backBillEdit').onclick=()=>confirmation(false);
 function clear(){generation++;order=null;onSaved=null;rows=[];pending=null;for(const id of ['billEditPin','newBillPin','confirmBillPin'])$(id).value='';if(editDialog.open)editDialog.close();if(pinDialog.open)pinDialog.close();}
 function configure(value){settings=value||{};$('configureBillPin').hidden=!settings.owner;$('configureBillPin').textContent=settings.configured?'Reset Super Admin PIN':'Set Super Admin PIN';}
 function open(value,callback){clear();order=value;onSaved=callback;const canEdit=Boolean(order.bill)&&['Packed','Delivered'].includes(order.state);$('editFinalBill').hidden=!canEdit;$('editBillHint').hidden=!canEdit;$('editFinalBill').disabled=!settings.configured||Boolean(order.refunds?.length);$('editBillHint').textContent=order.refunds?.length?'This bill has return refunds. Ask the owner to reconcile them before editing.':!settings.configured?'The owner needs to set the Super Admin PIN first.':'Super Admin PIN required to save corrections. Bill revision '+(order.bill?.version||1)+'.';}
 function preview(){
  let total=0,valid=true,changed=false,large=false;
  for(const row of rows){const qty=row.skip.checked?0:row.qty.valueAsNumber,integer=['pcs','bunch'].includes(row.source.unit);if(!Number.isFinite(qty)||(!row.skip.checked&&!row.qty.checkValidity())||(integer&&!Number.isInteger(qty))||qty>1000000){valid=false;row.value.textContent='Check quantity';continue;}const value=MFBPreparation.actual(row.source,qty).value;total+=value;row.value.textContent=money(value);if(row.added||qty!==row.previousQty||row.skip.checked!==row.previousSkipped)changed=true;if(qty>Math.max(row.source.ordered,row.source.net)*10)large=true;}
  $('billEditLargeLabel').hidden=!large;const delta=order.bill.total-total;
  $('billEditTotals').textContent=valid?'Previous bill: '+money(order.bill.total)+'\nCorrected bill: '+money(total)+'\n'+(delta>0?'Credit back: '+money(delta):delta<0?'Additional deduction: '+money(-delta):'No Coins adjustment'):'Enter a valid quantity for every item, or select Skip.';
  $('reviewBillEdit').disabled=saving||!valid||!changed;$('saveBillEdit').disabled=saving||!valid||!changed||(large&&!$('billEditLarge').checked);
 }
 $('editFinalBill').onclick=()=>{
  if(!order?.bill||saving)return;$('billEditOrder').textContent=order.bill.id+' · '+order.name;$('billEditLines').replaceChildren();$('billEditReason').value='';$('billEditPin').value='';$('billEditLarge').checked=false;$('billEditStatus').textContent='';pending=null;rows=[];confirmation(false);
  for(const billed of order.bill.lines){
   const source=order.lines.find(line=>line.lineId===billed.lineId);
   if(!source)continue;
   const packed=order.packed?.find(line=>line.lineId===source.lineId);
   const previousSkipped=Boolean(billed.skipped??packed?.skipped);
   const savedQty=billed.actual??packed?.actual;
   const previousQty=previousSkipped?0:savedQty===''||savedQty==null?null:Number(savedQty);
   const box=MFB.el('div',undefined,'pack-item bill-edit-item');
   box.append(MFB.el('strong',source.name));
   if(Number.isFinite(previousQty))box.append(MFB.el('small','Billed '+previousQty+' '+source.unit));
   const label=MFB.el('label','Actual '+source.unit),qty=MFB.el('input');
   const integer=['pcs','bunch'].includes(source.unit);
   qty.type='number';
   qty.min=integer?'1':'0.000001';
   qty.step=integer?'1':'any';
   qty.max='1000000';
   qty.value=Number.isFinite(previousQty)?String(previousQty):'';
   qty.disabled=previousSkipped;
   label.append(qty);
   const skipLabel=MFB.el('label'),skip=MFB.el('input');
   skip.type='checkbox';
   skip.checked=previousSkipped;
   skipLabel.append(skip,MFB.el('span','Skip item'));
   const value=MFB.el('output');
   box.append(value,label,skipLabel);
   $('billEditLines').append(box);
   rows.push({source,previousQty,previousSkipped,qty,skip,value});
   qty.oninput=preview;
   skip.onchange=()=>{qty.disabled=skip.checked;preview();};
  }
  const add=MFB.el('button','+ Add New Item');add.type='button';$('billEditLines').append(add);add.onclick=async()=>{const g=generation;add.disabled=true;try{const catalog=(await MFB.api('packingOrders',{staffCatalog:true})).catalog||[];if(g!==generation||!editDialog.open)return;const box=MFB.el('div',undefined,'pack-item bill-edit-item'),search=MFB.el('input'),select=MFB.el('select'),choose=MFB.el('button','Add selected product');search.type='search';search.placeholder='Search products';choose.type='button';const options=catalog.flatMap(p=>(p.variants||[]).map(v=>({p,v})));let matches=[];function filter(){matches=options.filter(({p,v})=>(p.name+' '+(v.label||'')).toLowerCase().includes(search.value.toLowerCase())).slice(0,100);select.replaceChildren(...matches.map(({p,v},i)=>{const o=MFB.el('option',p.name+' · '+(v.label||'')+' · '+money(v.price)+(v.status&&v.status!=='Active'?' · ['+v.status+']':''));o.value=String(i);return o;}));}search.oninput=filter;filter();box.append(search,select,choose);add.before(box);choose.onclick=()=>{const item=matches[Number(select.value)];if(!item)return;const {p,v}=item,net=v.net/(['g','mL'].includes(v.unit)?1000:1),unit={g:'kg',mL:'L'}[v.unit]||v.unit;const source={name:p.name,variant:v.id,price:v.price,net,unit,ordered:0,preparationRate:0,preparation:'None'},qty=MFB.el('input'),skip=MFB.el('input'),value=MFB.el('output'),remove=MFB.el('button','Remove new item');qty.type='number';qty.min=['pcs','bunch'].includes(unit)?'1':'0.000001';qty.step=['pcs','bunch'].includes(unit)?'1':'any';qty.max='1000000';qty.value=String(net);remove.type='button';skip.type='checkbox';const row={source,qty,skip,value,added:true,previousQty:0,previousSkipped:false};rows.push(row);box.replaceChildren(MFB.el('strong',p.name+' · New item'),MFB.el('small',money(v.price)+' / '+net+' '+unit),qty,value,remove);qty.oninput=preview;remove.onclick=()=>{rows=rows.filter(r=>r!==row);box.remove();preview();};preview();};}catch(e){$('billEditStatus').textContent=e.message;}finally{add.disabled=false;}};
  editDialog.showModal();preview();
 };
 editDialog.addEventListener('close',()=>{$('billEditPin').value='';});
 pinDialog.addEventListener('close',()=>{$('newBillPin').value='';$('confirmBillPin').value='';});
 $('billEditLarge').onchange=preview;
 $('cancelBillEdit').onclick=()=>{if(!saving){$('billEditPin').value='';pending=null;editDialog.close();}};
 editDialog.addEventListener('cancel',e=>{if(saving)e.preventDefault();else{$('billEditPin').value='';pending=null;}});
 $('billEditForm').onsubmit=async e=>{
  e.preventDefault();if(saving||!order||$('billEditConfirm').hidden)return;
  const data={order:order.id,version:order.bill.version||1,previousTotal:order.bill.total,reason:$('billEditReason').value.trim(),confirmLarge:$('billEditLarge').checked,additions:rows.filter(r=>r.added).map(r=>({variant:r.source.variant,price:r.source.price,net:r.source.net,unit:r.source.unit,actual:r.qty.valueAsNumber})),lines:rows.filter(r=>!r.added).map(r=>({lineId:r.source.lineId,actual:r.skip.checked?0:r.qty.valueAsNumber,skipped:r.skip.checked}))};
  if(data.reason.length<3){$('billEditStatus').textContent='Enter a correction reason.';return;}
  const pin=$('billEditPin').value;$('billEditPin').value='';if(!/^\d{6,12}$/.test(pin)){$('billEditStatus').textContent='Enter the 6–12 digit Super Admin PIN.';return;}
  const signature=JSON.stringify(data);if(pending?.signature!==signature)pending={signature,id:crypto.randomUUID()};const requestId=pending.id,request=++generation;
  saving=true;editDialog.querySelectorAll('input,textarea,button').forEach(n=>n.disabled=true);$('billEditStatus').textContent='Saving corrected bill…';
  try{
   // Never use MFB.mutate here: it persists request data in sessionStorage.
   await MFB.api('correctFinalBill',{...data,requestId,pin});
   if(request!==generation)return;pending=null;editDialog.close();await onSaved?.();
  }catch(error){if(request===generation)$('billEditStatus').textContent=error.message+' Re-enter the PIN to retry.';}
  finally{saving=false;editDialog.querySelectorAll('input,textarea,button').forEach(n=>n.disabled=false);rows.forEach(r=>r.qty.disabled=r.skip.checked);if(order&&rows.length)preview();}
 };
 $('configureBillPin').onclick=()=>{if(!settings.owner||saving)return;$('newBillPin').value='';$('confirmBillPin').value='';$('billPinStatus').textContent='';pinDialog.showModal();};
 $('cancelBillPin').onclick=()=>{if(!saving){$('newBillPin').value='';$('confirmBillPin').value='';pinDialog.close();}};
 pinDialog.addEventListener('cancel',e=>{if(saving)e.preventDefault();else{$('newBillPin').value='';$('confirmBillPin').value='';}});
 $('billPinForm').onsubmit=async e=>{
  e.preventDefault();if(saving)return;const pin=$('newBillPin').value,confirmPin=$('confirmBillPin').value;
  if(!/^\d{6,12}$/.test(pin)||pin!==confirmPin){$('billPinStatus').textContent='Enter the same 6–12 digit PIN twice.';return;}
  $('newBillPin').value='';$('confirmBillPin').value='';saving=true;const request=++generation;pinDialog.querySelectorAll('button,input').forEach(n=>n.disabled=true);
  try{await MFB.api('configureBillEditPin',{pin,confirmPin});if(request!==generation)return;configure({...settings,configured:true});pinDialog.close();if(order)open(order,onSaved);}
  catch(error){if(request===generation)$('billPinStatus').textContent=error.message;}
  finally{saving=false;pinDialog.querySelectorAll('button,input').forEach(n=>n.disabled=false);}
 };
 globalThis.MFBBillEdit={configure,open,clear};
})();
