'use strict';
(() => {
  const $=id=>document.getElementById(id),{el,money}=MFB;
  const desktop=globalThis.matchMedia?.('(min-width:1100px)');
  let catalogReady=false,catalogPromise=null,dateInitialized=false;
  let catalog=[],orders=[],billPayment=null,selected=null,working=false,draft=[],loadVersion=0;
  const status=(text,desk=false)=>$(desk?'deskStatus':'status').textContent=text;
  const amount=n=>money(n)+' Coins';
  function busy(value){working=value;$('logout').disabled=value;document.querySelectorAll('#work button,#orderDialog button,#orderDialog input').forEach(b=>b.disabled=value||b.dataset?.locked==='true');}
  function render(){
    const saved=$('delivery').value,available=orders.filter(o=>!/^cancelled$|^canceled$/i.test(o.state)),dates=[...new Set(available.map(o=>o.deliveryDate).filter(Boolean))].sort().reverse();
    $('delivery').replaceChildren(new Option('All dates',''),...dates.map(d=>new Option(d,d)));
    $('delivery').value=dateInitialized?(dates.includes(saved)?saved:''):MFBPackingCycle.defaultDate(dates);dateInitialized=true;
    const date=$('delivery').value,scope=MFBPackingCycle.visibleOrders(orders,{date});
    const list=$('orderList');list.replaceChildren();$('deliveredList').replaceChildren();
    const query=($('orderSearch')?.value||'').trim().toLowerCase();
    for(const state of ['Confirmed','Opened','Packed','Delivered']) if($('count'+state)) $('count'+state).textContent=scope.filter(o=>o.state===state).length;
    const visible=MFBPackingCycle.visibleOrders(orders,{date,state:$('state').value,query}).sort((a,b)=>String(a.deliveryDate||'').localeCompare(String(b.deliveryDate||''))||(a.packingNumber||0)-(b.packingNumber||0)),active=visible.filter(o=>o.state!=='Delivered'),delivered=visible.filter(o=>o.state==='Delivered');
    const position=o=>o.packingNumber?'Pack '+o.packingNumber:'Manual bill';
    for(const o of active){
      const card=el('article',undefined,'order-card stage-'+o.state.toLowerCase()+(oldOrder(o)?' order-archive':'')+(selected?.id===o.id?' is-selected':''));card.append(el('h2',position(o)+' · '+o.name+' · '+o.state),el('p',o.id,'order-number'),el('p','Delivery '+o.deliveryDate+' · '+amount(o.bill?o.bill.total:o.total),'order-card-meta'));
      const button=el('button',selected?.id===o.id?'Selected order':'Open order','order-open');button.disabled=working;button.onclick=()=>begin(o);card.append(button);list.append(card);
    }
    if(!active.length&&$('state').value!=='Delivered')list.append(el('p','No pending orders for this selection.'));
    $('deliveredCard').hidden=!delivered.length;$('deliveredHeading').textContent='Delivered · '+delivered.length;
    if($('state').value==='Delivered')$('deliveredCard').open=true;
    for(const o of delivered){
      const row=el('div',undefined,'delivered-order-row'+(selected?.id===o.id?' is-selected':'')),label=[position(o),o.name,o.id,...(!date?[o.deliveryDate]:[]),amount(o.bill?o.bill.total:o.total)].join(' · '),text=el('span',label);text.title=label;
      const view=el('button','View');view.type='button';view.disabled=working;view.setAttribute('aria-label','View delivered '+o.id+' for '+o.name);view.onclick=()=>begin(o);row.append(text,view);$('deliveredList').append(row);
    }
    $('packingCycleNote').textContent=(date?'Packing for '+date:'All delivery dates')+' · Packing numbers restart at 1 for each delivery date.';
  }
  function oldOrder(order){const today=new Date(Date.now()+330*60000);today.setUTCHours(0,0,0,0);const cutoff=new Date(today.getTime()-6*86400000).toISOString().slice(0,10);return !order.deliveryDate||order.deliveryDate<cutoff;}
  async function begin(order){if(working)return;if(order.state==='Confirmed'){busy(true);try{await MFB.mutate('openOrder',{order:order.id});await load();order=orders.find(o=>o.id===order.id);}catch(e){status(e.message);return;}finally{busy(false);}}open(order);}
  function editable(){return selected&&['Confirmed','Opened'].includes(selected.state);}
  function open(order){
    selected=order;render();if($('selectionEmpty'))$('selectionEmpty').hidden=true;draft=order.lines.map(l=>{const p=(order.packed||order.draft)?.find(p=>p.lineId===l.lineId);return {lineId:l.lineId,actual:p?p.actual:null,skipped:p?p.skipped:false,addOn:p?.addOn??l.addOn??false};});
    $('orderTitle').textContent=(order.packingNumber?'Pack '+order.packingNumber+' · ':'')+order.name+' · '+order.state;$('orderInfo').textContent=order.id+' · Delivery '+order.deliveryDate+' · '+order.address+(order.orderChannel==='Phone'?' · Phone order':'')+(order.staffNote?' · Team note: '+order.staffNote:'');
    $('itemList').replaceChildren();status('',true);
    order.lines.forEach((l,i)=>{
      const details=MFBReceipt.lineDetails?MFBReceipt.lineDetails(l):[l.label,l.preparation&&l.preparation!=='None'?l.preparation:''].filter(Boolean);const row=el('div',undefined,'pack-item');row.append(el('strong',l.name));if(details.length)row.append(el('span',details.join(' · '),'pack-variant-label'));row.append(el('small','Ordered '+l.ordered+' '+l.unit+' · '+amount(l.value)));
      const label=el('label','Actual '+l.unit),input=el('input');input.type='number';input.dataset.line=i;input.min='0.001';input.max='1000000';input.step=['pcs','bunch'].includes(l.unit)?'1':'0.001';input.value=draft[i].actual??'';
      input.setAttribute('aria-label','Actual '+l.name+(details.length?' · '+details.join(' · '):'')+' in '+l.unit);input.disabled=!['Confirmed','Opened'].includes(order.state)||draft[i].skipped;
      label.append(input);row.append(label);
      const skipLabel=el('label'),skip=el('input');skip.type='checkbox';skip.checked=draft[i].skipped;skip.disabled=!['Confirmed','Opened'].includes(order.state);skipLabel.append(skip,el('span','Skip / remove item'));const addOnLabel=el('label'),addOn=el('input');addOn.type='checkbox';addOn.checked=draft[i].addOn;addOn.disabled=!['Confirmed','Opened'].includes(order.state);addOnLabel.append(addOn,el('span','Add-on'));const options=el('div');options.style.cssText='display:flex;flex-wrap:wrap;gap:16px';options.append(skipLabel,addOnLabel);row.append(options);addOn.onchange=()=>{draft[i].addOn=addOn.checked;summary();};
      input.oninput=()=>{draft[i].actual=input.value===''?null:input.valueAsNumber;summary();};
      skip.onchange=()=>{draft[i].skipped=skip.checked;input.disabled=skip.checked;if(skip.checked){draft[i].actual=0;input.value='0';}else{draft[i].actual=null;input.value='';}summary();};
      $('itemList').append(row);
    });
    $('savePacked').hidden=!['Confirmed','Opened'].includes(order.state);$('finalizeBill').hidden=order.state!=='Packed'||Boolean(order.bill);$('markDelivered').hidden=order.state!=='Packed'||!order.bill;$('printBill').hidden=!order.bill;
    extraTools(order);
    globalThis.MFBBillEdit?.open(order,async()=>{const id=order.id;await load();open(orders.find(o=>o.id===id));status('Corrected bill saved and Coins adjusted. Print the revised bill.',true);});
    $('cancelFinalBill').hidden=!order.bill||!['Packed','Delivered'].includes(order.state);
    $('cancelFinalBill').onclick=()=>MFBCancelBill.open(order,async()=>{await load();$('orderDialog').close();status('Bill cancelled and Coins reversed.',true);});
    $('printBill').hidden=!order.bill||order.state==='Cancelled';
    $('billQrOption').hidden=order.state==='Cancelled'||!order.bill||order.bill.total<=0||order.payment?.due===0;$('includePaymentQr').checked=false;
    if($('previewKind')) {$('previewKind').value=order.bill?'bill':'slip';$('previewKind').querySelector('option[value="bill"]').disabled=!order.bill;}
    if($('previewPanel'))$('previewPanel').open=Boolean(desktop?.matches);
    summary();if(!$('orderDialog').open){if(desktop?.matches)$('orderDialog').show();else $('orderDialog').showModal();}
  }
  function summary(){
    const complete=draft.every((p,i)=>p.skipped||(Number.isFinite(p.actual)&&p.actual>0&&(!['pcs','bunch'].includes(selected.lines[i].unit)||Number.isInteger(p.actual))));
    const actual=draft.reduce((sum,p,i)=>sum+(p.skipped?0:Number.isFinite(p.actual)?MFBPreparation.actual(selected.lines[i],p.actual).value:0),0);
    const delta=actual-selected.total;
    $('billSummary').textContent='Estimated '+amount(selected.total)+(complete?' · Actual '+amount(actual)+' · '+(delta>0?'Additional debit '+amount(delta):delta<0?'Refund '+amount(-delta):'No Coins adjustment'):' · Enter each actual quantity or select Skip item.');
    $('savePacked').disabled=!complete||working;
    renderReceiptPreview();
  }
  async function load(background=false){
    const request=++loadVersion;
    try{if(config.mode!=='live')throw Error('This desk requires the connected Sheets service.');const boot=globalThis.MFBTeamAccess?.current;const data=boot?.initialPacking||await MFB.api('packingOrders',{omitCatalog:true},{background});if(boot?.initialPacking)delete boot.initialPacking;if(request!==loadVersion)return;if(!data.catalogOmitted){catalog=data.catalog||[];catalogReady=true;}orders=MFBPackingCycle.numbered(data.orders);billPayment=data.billPayment||null;globalThis.MFBBillEdit?.configure(data.billEdit);$('work').hidden=false;$('logout').hidden=false;$('googleLogin').hidden=true;render();status(orders.length+' orders loaded.');}
    catch(e){status(e.message);throw e;}
  }
  async function save(action,data){
    if(working)return;busy(true);status('Saving…',true);
    try{await MFB.mutate(action,data);const id=selected.id;await load();open(orders.find(o=>o.id===id));status(action==='saveOrderProgress'?'Progress saved. You can reopen this order.':action==='refundOrderItems'?'Refund credited to the MFB Coins wallet.':action==='packOrder'?'Packed. Review the quantities, then finalise the bill.':action==='markOrderDelivered'?'Order marked Delivered.':'Bill saved and Coins adjusted. The order stays Packed until delivery.',true);}
    catch(e){status(e.message+' You can retry safely.',true);}
    finally{busy(false);if(selected){document.querySelectorAll('#itemList input').forEach(input=>input.disabled=!editable()||(input.type==='number'&&draft[Number(input.dataset.line)]?.skipped));summary();}}
  }
  desktop?.addEventListener?.('change',()=>{
    const dialog=$('orderDialog');if(!dialog.open)return;
    dialog.close();if(desktop.matches)dialog.show();else dialog.showModal();
    if($('previewPanel'))$('previewPanel').open=desktop.matches;
  });
  function extraTools(order){
    $('saveProgress').hidden=!editable();$('draftTools').hidden=!editable();$('refundTools').hidden=order.state!=='Delivered'||!order.bill;
    $('addItemSearch').value='';$('addVariant').value='';$('selectedAddItem').textContent='';$('addItemResults').replaceChildren();$('addDraftItem').disabled=true;$('addQuantity').value='';$('addQuantityLabel').textContent='Actual quantity';$('addSearchHint').textContent='Type the first 3 characters of the product name.';
    const renderAddSearch=()=>{
      const query=$('addItemSearch').value.trim().toLocaleLowerCase();
      $('addVariant').value='';$('selectedAddItem').textContent='';$('addDraftItem').disabled=true;$('addItemResults').replaceChildren();
      if(query.length<3){$('addSearchHint').textContent='Type at least 3 characters to search.';return;}
      const matches=catalog.filter(product=>String(product.name||'').trim().toLocaleLowerCase().startsWith(query));
      let count=0;
      for(const product of matches)for(const variant of product.variants){
        count++;const button=el('button',product.name+' · '+variant.label+' · '+amount(variant.price)+(variant.status&&variant.status!=='Active'?' · ['+variant.status+']':''),'add-item-result');button.type='button';
        button.onclick=()=>{if(working||!editable())return;try{const measure=MFBPackingAddedQuantity.settings(variant);$('addVariant').value=variant.id;$('selectedAddItem').textContent='Selected: '+product.name+' · '+variant.label+' · Enter the actual '+measure.unit+' being packed.';$('addQuantityLabel').textContent='Actual quantity ('+measure.unit+')';$('addQuantity').min=measure.min;$('addQuantity').step=measure.step;$('addQuantity').max='1000000';$('addQuantity').value=String(measure.value);$('addDraftItem').disabled=false;}catch(error){$('addSearchHint').textContent=error.message;}};
        $('addItemResults').append(button);
      }
      $('addSearchHint').textContent=count?count+' matching pack options. Select one below.':'No products start with “'+$('addItemSearch').value.trim()+'”.';
    };
    $('addItemSearch').oninput=async()=>{
      const query=$('addItemSearch').value.trim().toLocaleLowerCase();
      if(query.length<3){renderAddSearch();return;}
      if(!catalogReady){
        $('addSearchHint').textContent='Loading products…';
        try{catalogPromise=catalogPromise||MFB.api('packingOrders',{staffCatalog:true}).then(value=>{catalog=value.catalog||[];catalogReady=true;}).finally(()=>{catalogPromise=null;});await catalogPromise;}
        catch(error){$('addSearchHint').textContent='Products could not load. Type again to retry.';return;}
      }
      if($('addItemSearch').value.trim().toLocaleLowerCase()===query)renderAddSearch();
    };
    $('refundItems').replaceChildren();const selections=[];
    for(const billed of order.state==='Delivered'?(order.bill?.lines||[]):[]){
      const line=order.lines.find(l=>l.lineId===billed.lineId),prior=(order.refunds||[]).flatMap(r=>r.items).filter(i=>i.lineId===billed.lineId).reduce((sum,i)=>sum+i.amount,0);
      if(!line||billed.value<=0)continue;
      const previousPercent=Math.max(0,...(order.refunds||[]).flatMap(r=>r.items).filter(i=>i.lineId===billed.lineId).map(i=>i.percent));
      const row=el('div',undefined,'refund-item'),label=el('label'),check=el('input');check.type='checkbox';check.disabled=previousPercent===100;check.dataset.locked=String(previousPercent===100);
      label.append(check,el('strong',line.name+' · billed '+amount(billed.value)));row.append(label,el('p','Already refunded: '+amount(prior)));
      const controls=el('div',undefined,'refund-controls');controls.hidden=true;const minus=el('button','−'),range=el('input'),plus=el('button','+'),output=el('output');range.type='range';range.min=String(previousPercent);range.max='100';range.step='25';range.value=String(previousPercent);range.setAttribute('aria-label',line.name+' total refund percentage');
      const marks=el('p','0% · 25% · 50% · 75% · 100%','history-note');controls.append(minus,range,plus,output,marks);row.append(controls);$('refundItems').append(row);
      const item={lineId:billed.lineId,check,range,billed,prior,output};selections.push(item);
      function update(){output.textContent=range.value+'% · Additional refund '+amount(Math.round(billed.value*Number(range.value)/100)-prior);let total=0;for(const i of selections)if(i.check.checked)total+=Math.round(i.billed.value*Number(i.range.value)/100)-i.prior;$('refundSummary').textContent='Credit to member wallet: '+amount(total);$('confirmRefund').disabled=total<=0||working;}
      check.onchange=()=>{controls.hidden=!check.checked;update();};range.oninput=update;minus.onclick=()=>{range.value=String(Math.max(previousPercent,Number(range.value)-25));update();};plus.onclick=()=>{range.value=String(Math.min(100,Number(range.value)+25));update();};update();
    }
    $('confirmRefund').disabled=true;$('refundSummary').textContent='Select an item to preview its refund.';
    $('confirmRefund').onclick=()=>save('refundOrderItems',{order:selected.id,items:selections.filter(i=>i.check.checked).map(i=>({lineId:i.lineId,percent:Number(i.range.value)}))});
  }
  $('saveProgress').onclick=()=>save('saveOrderProgress',{order:selected.id,lines:draft});
  $('addDraftItem').onclick=()=>{if(!editable()||working)return;const variant=catalog.flatMap(p=>p.variants).find(v=>v.id===$('addVariant').value);if(!variant){$('addSearchHint').textContent='Search and select a product and pack first.';return;}try{const addition=MFBPackingAddedQuantity.request(variant,$('addQuantity').value);save('saveOrderProgress',{order:selected.id,lines:draft,additions:[addition]});}catch(error){$('addSearchHint').textContent=error.message;status(error.message,true);}};
  $('savePacked').onclick=()=>save('packOrder',{order:selected.id,lines:draft});
  $('markDelivered').onclick=()=>save('markOrderDelivered',{order:selected.id});
  $('finalizeBill').onclick=()=>save('finalizeOrderBill',{order:selected.id});
  $('closeOrder').onclick=()=>{globalThis.MFBBillEdit?.clear();$('orderDialog').close();selected=null;draft=[];if($('selectionEmpty'))$('selectionEmpty').hidden=false;render();};$('delivery').onchange=render;$('state').onchange=render;$('reload').onclick=()=>load().catch(()=>{});
  if($('orderSearch'))$('orderSearch').oninput=render;
  if($('previewKind'))$('previewKind').onchange=renderReceiptPreview;
  if($('receiptPreview'))$('receiptPreview').onload=renderReceiptPreview;
  $('includePaymentQr').onchange=renderReceiptPreview;
  $('logout').onclick=()=>{globalThis.MFBBillEdit?.clear();loadVersion++;MFB.signout();catalogReady=false;dateInitialized=false;catalog=[];orders=[];billPayment=null;selected=null;draft=[];$('orderDialog').close();$('work').hidden=true;$('googleLogin').hidden=false;$('logout').hidden=true;status('Signed out.');};
  function makePaymentQr(bill){
    if(!bill||!$('includePaymentQr').checked)return undefined;
    const link=MFBReceipt.paymentLink(selected,billPayment);
    if(typeof window.QRCode!=='function')throw new Error('QR generator could not load. Please refresh.');
    const holder=document.createElement('div');
    new window.QRCode(holder,{text:link,width:384,height:384,colorDark:'#000000',colorLight:'#ffffff',correctLevel:window.QRCode.CorrectLevel.M});
    const canvas=holder.querySelector('canvas'),img=holder.querySelector('img');
    const image=canvas?canvas.toDataURL('image/png'):img?.src;
    if(!image?.startsWith('data:image/'))throw new Error('Could not generate the payment QR.');
    return image;
  }
  function renderReceiptPreview(){
    const frame=$('receiptPreview');if(!selected||!frame?.contentDocument)return;
    const doc=frame.contentDocument;if(!doc.body)return;
    const bill=$('previewKind').value==='bill'&&Boolean(selected.bill);
    try {
      const preview={...selected,draft,packed:['Confirmed','Opened'].includes(selected.state)?draft.map((p,i)=>({...p,actual:p.skipped?0:p.actual,value:p.skipped?0:Number.isFinite(p.actual)?MFBPreparation.actual(selected.lines[i],p.actual).value:0})):selected.packed};
      // Do not imply an unmeasured item has been packed.
      if(['Confirmed','Opened'].includes(selected.state))preview.packed=preview.packed.filter(p=>p.skipped||Number.isFinite(p.actual));
      doc.head.replaceChildren();
      MFBReceipt.render(doc,preview,{bill,logoUrl:new URL('../assets/myfarmbox-logo.webp',location.href).href,paymentQr:makePaymentQr(bill)});
      const style=doc.createElement('style');style.textContent='body{padding:16px 0;margin:auto}';doc.head.append(style);
      if($('previewStatus'))$('previewStatus').textContent=bill?'Saved final bill':'Packing slip preview';
    }catch(e){doc.body.replaceChildren();if($('previewStatus'))$('previewStatus').textContent=e.message;}
  }
  let receiptPrintBusy=false;
  async function print(bill){
    if(!selected||bill&&!selected.bill||receiptPrintBusy)return;
    receiptPrintBusy=true;
    let root,style;
    try {
      const paymentQr=makePaymentQr(bill),order=!bill&&editable()?{...selected,draft}:selected;
      const doc=document.implementation.createHTMLDocument('');
      MFBReceipt.render(doc,order,{bill,logoUrl:new URL('../assets/myfarmbox-logo.webp',location.href).href,paymentQr});
      root=document.createElement('section');root.id='mfbReceiptPrintRoot';root.hidden=true;
      root.append(...Array.from(doc.body.childNodes));document.body.append(root);
      style=document.createElement('style');
      style.textContent='@media print {'+MFBReceipt.css.replace(/@media print\s*\{[^}]*\}\s*tr\s*\{[^}]*\}\s*\}/,'')+' body > :not(#mfbReceiptPrintRoot){display:none!important} html,body{width:48mm!important;min-width:0!important;margin:0 auto!important;padding:0!important;overflow:visible!important;height:auto!important} #mfbReceiptPrintRoot{display:block!important;width:48mm!important;margin:0!important;padding:0!important;position:static!important;visibility:visible!important} #mfbReceiptPrintRoot *{visibility:visible!important} }';
      document.head.append(style);
      await Promise.all([...root.querySelectorAll('img')].map(img=>img.complete?Promise.resolve():new Promise(resolve=>{img.addEventListener('load',resolve,{once:true});img.addEventListener('error',resolve,{once:true});setTimeout(resolve,4000);})));
      const logo=root.querySelector('.logo');if(logo&&!logo.naturalWidth)logo.remove();
      if(paymentQr&&!root.querySelector('.payment-qr')?.naturalWidth)throw Error('Payment QR did not load. Please print again.');
      const cleanup=()=>{root?.remove();style?.remove();receiptPrintBusy=false;};
      window.addEventListener('afterprint',cleanup,{once:true});
      window.MFBTeamPrint?window.MFBTeamPrint.print():window.print();
      // Keep the print DOM available for Android's asynchronous print service.
      setTimeout(cleanup,120000);
    }catch(e){root?.remove();style?.remove();receiptPrintBusy=false;status('Could not prepare the receipt. '+e.message,true);}
  }
  $('printSlip').onclick=()=>print(false);$('printBill').onclick=()=>print(true);
  document.addEventListener?.('mfb:manual-bill-saved',()=>load(true).catch(()=>{}));
  MFB.auth(()=>load().catch(()=>{}));
})();



