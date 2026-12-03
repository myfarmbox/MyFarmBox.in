'use strict';
(() => {
  const $=id=>document.getElementById(id),{el,money}=MFB;
  let orders=[],billPayment=null,selected=null,working=false,draft=[],loadVersion=0;
  const status=(text,desk=false)=>$(desk?'deskStatus':'status').textContent=text;
  const amount=n=>money(n)+' Coins';
  function busy(value){working=value;$('logout').disabled=value;document.querySelectorAll('#work button,#orderDialog button,#orderDialog input').forEach(b=>b.disabled=value);}
  function render(){
    const saved=$('delivery').value,dates=[...new Set(orders.map(o=>o.deliveryDate))].sort().reverse();
    $('delivery').replaceChildren(new Option('All dates',''),...dates.map(d=>new Option(d,d)));$('delivery').value=dates.includes(saved)?saved:'';
    const list=$('orderList');list.replaceChildren();
    const visible=orders.filter(o=>(!$('delivery').value||o.deliveryDate===$('delivery').value)&&(!$('state').value||o.state===$('state').value));
    for(const o of visible){
      const card=el('article',undefined,'order-card');card.append(el('h2',o.name+' · '+o.state),el('p',o.id),el('p','Delivery '+o.deliveryDate+' · '+amount(o.bill?o.bill.total:o.total)));
      const button=el('button','Open order','button');button.onclick=()=>open(o);card.append(button);list.append(card);
    }
    if(!visible.length)list.append(el('p','No orders for this selection.'));
  }
  function open(order){
    selected=order;draft=order.lines.map(l=>{const p=order.packed?.find(p=>p.lineId===l.lineId);return {lineId:l.lineId,actual:p?p.actual:null,skipped:p?p.skipped:false};});
    $('orderTitle').textContent=order.name+' · '+order.state;$('orderInfo').textContent=order.id+' · Delivery '+order.deliveryDate+' · '+order.address;
    $('itemList').replaceChildren();status('',true);
    order.lines.forEach((l,i)=>{
      const row=el('div',undefined,'pack-item');row.append(el('strong',l.name),el('small','Ordered '+l.ordered+' '+l.unit+' · '+amount(l.value)));
      const label=el('label','Actual '+l.unit),input=el('input');input.type='number';input.dataset.line=i;input.min='0.001';input.max='1000000';input.step=['pcs','bunch'].includes(l.unit)?'1':'0.001';input.value=draft[i].actual??'';
      input.setAttribute('aria-label','Actual '+l.name+' in '+l.unit);input.disabled=order.state!=='Confirmed'||draft[i].skipped;
      label.append(input);row.append(label);
      const skipLabel=el('label'),skip=el('input');skip.type='checkbox';skip.checked=draft[i].skipped;skip.disabled=order.state!=='Confirmed';skipLabel.append(skip,el('span','Skip item'));row.append(skipLabel);
      input.oninput=()=>{draft[i].actual=input.value===''?null:input.valueAsNumber;summary();};
      skip.onchange=()=>{draft[i].skipped=skip.checked;input.disabled=skip.checked;if(skip.checked){draft[i].actual=0;input.value='0';}else{draft[i].actual=null;input.value='';}summary();};
      $('itemList').append(row);
    });
    $('savePacked').hidden=order.state!=='Confirmed';$('finalizeBill').hidden=order.state!=='Packed'||Boolean(order.bill);$('markDelivered').hidden=order.state!=='Packed'||!order.bill;$('printBill').hidden=!order.bill;
    $('billQrOption').hidden=!order.bill||order.bill.total<=0;$('includePaymentQr').checked=false;
    summary();if(!$('orderDialog').open)$('orderDialog').showModal();
  }
  function summary(){
    const complete=draft.every((p,i)=>p.skipped||(Number.isFinite(p.actual)&&p.actual>0&&(!['pcs','bunch'].includes(selected.lines[i].unit)||Number.isInteger(p.actual))));
    const actual=draft.reduce((sum,p,i)=>sum+(p.skipped?0:Number.isFinite(p.actual)?Math.round(selected.lines[i].price*p.actual/selected.lines[i].net):0),0);
    const delta=actual-selected.total;
    $('billSummary').textContent='Estimated '+amount(selected.total)+(complete?' · Actual '+amount(actual)+' · '+(delta>0?'Additional debit '+amount(delta):delta<0?'Refund '+amount(-delta):'No Coins adjustment'):' · Enter each actual quantity or select Skip item.');
    $('savePacked').disabled=!complete||working;
  }
  async function load(){
    const request=++loadVersion;
    try{if(config.mode!=='live')throw Error('This desk requires the connected Sheets service.');const data=await MFB.api('packingOrders');if(request!==loadVersion)return;orders=data.orders;billPayment=data.billPayment||null;$('work').hidden=false;$('logout').hidden=false;$('googleLogin').hidden=true;render();status(orders.length+' orders loaded.');}
    catch(e){status(e.message);throw e;}
  }
  async function save(action,data){
    if(working)return;busy(true);status('Saving…',true);
    try{await MFB.mutate(action,data);const id=selected.id;await load();open(orders.find(o=>o.id===id));status(action==='packOrder'?'Packed. Review the quantities, then finalise the bill.':action==='markOrderDelivered'?'Order marked Delivered.':'Bill saved and Coins adjusted. The order stays Packed until delivery.',true);}
    catch(e){status(e.message+' You can retry safely.',true);}
    finally{busy(false);if(selected){document.querySelectorAll('#itemList input').forEach(input=>input.disabled=selected.state!=='Confirmed'||(input.type==='number'&&draft[Number(input.dataset.line)]?.skipped));summary();}}
  }
  $('savePacked').onclick=()=>save('packOrder',{order:selected.id,lines:draft});
  $('markDelivered').onclick=()=>save('markOrderDelivered',{order:selected.id});
  $('finalizeBill').onclick=()=>save('finalizeOrderBill',{order:selected.id});
  $('closeOrder').onclick=()=>$('orderDialog').close();$('delivery').onchange=render;$('state').onchange=render;$('reload').onclick=()=>load().catch(()=>{});
  $('logout').onclick=()=>{loadVersion++;MFB.signout();orders=[];billPayment=null;selected=null;draft=[];$('orderDialog').close();$('work').hidden=true;$('googleLogin').hidden=false;$('logout').hidden=true;status('Signed out.');};
  async function print(bill){
    if(!selected||bill&&!selected.bill)return;
    try {
      let paymentQr;
      if(bill&&$('includePaymentQr').checked) {
        const link=MFBReceipt.paymentLink(selected,billPayment);
        if(typeof window.QRCode!=='function')throw new Error('QR generator could not load. Please refresh.');
        const holder=document.createElement('div');
        new window.QRCode(holder,{text:link,width:384,height:384,colorDark:'#000000',colorLight:'#ffffff',correctLevel:window.QRCode.CorrectLevel.M});
        const canvas=holder.querySelector('canvas'),img=holder.querySelector('img');
        paymentQr=canvas?canvas.toDataURL('image/png'):img?.src;
        if(!paymentQr?.startsWith('data:image/'))throw new Error('Could not generate the payment QR.');
      }
      const win=window.open('','_blank');if(!win)return status('Allow popups to print.',true);
      MFBReceipt.render(win.document,selected,{bill,logoUrl:new URL('../assets/myfarmbox-logo.webp',location.href).href,paymentQr});
      await Promise.all([...win.document.images].map(image=>image.complete?Promise.resolve():new Promise(resolve=>{image.onload=resolve;image.onerror=resolve;setTimeout(resolve,4000);})));
      if(paymentQr&&!win.document.querySelector('.payment-qr')?.naturalWidth)throw new Error('Payment QR did not load. Please print again.');
      if(win.document.fonts?.ready)await win.document.fonts.ready;
      if(!win.closed){win.focus();win.print();}
    } catch(e){status('Could not prepare the receipt. '+e.message,true);}
  }
  $('printSlip').onclick=()=>print(false);$('printBill').onclick=()=>print(true);
  MFB.auth(()=>load().catch(()=>{}));
})();
