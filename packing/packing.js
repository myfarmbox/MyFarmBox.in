'use strict';
(() => {
  const $=id=>document.getElementById(id),{el,money}=MFB;
  let orders=[],selected=null,working=false,draft=[],loadVersion=0;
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
    $('savePacked').hidden=order.state!=='Confirmed';$('finalizeBill').hidden=order.state!=='Packed';$('printBill').hidden=!order.bill;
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
    try{if(config.mode!=='live')throw Error('This desk requires the connected Sheets service.');const data=await MFB.api('packingOrders');if(request!==loadVersion)return;orders=data.orders;$('work').hidden=false;$('logout').hidden=false;$('googleLogin').hidden=true;render();status(orders.length+' orders loaded.');}
    catch(e){status(e.message);throw e;}
  }
  async function save(action,data){
    if(working)return;busy(true);status('Saving…',true);
    try{await MFB.mutate(action,data);const id=selected.id;await load();open(orders.find(o=>o.id===id));status(action==='packOrder'?'Packed. Review the quantities, then finalise the bill.':'Bill saved and Coins adjusted.',true);}
    catch(e){status(e.message+' You can retry safely.',true);}
    finally{busy(false);if(selected){document.querySelectorAll('#itemList input').forEach(input=>input.disabled=selected.state!=='Confirmed'||(input.type==='number'&&draft[Number(input.dataset.line)]?.skipped));summary();}}
  }
  $('savePacked').onclick=()=>save('packOrder',{order:selected.id,lines:draft});
  $('finalizeBill').onclick=()=>save('finalizeOrderBill',{order:selected.id});
  $('closeOrder').onclick=()=>$('orderDialog').close();$('delivery').onchange=render;$('state').onchange=render;$('reload').onclick=()=>load().catch(()=>{});
  $('logout').onclick=()=>{loadVersion++;MFB.signout();orders=[];selected=null;draft=[];$('orderDialog').close();$('work').hidden=true;$('googleLogin').hidden=false;$('logout').hidden=true;status('Signed out.');};
  function print(bill){
    if(!selected||bill&&!selected.bill)return;
    const win=window.open('','_blank');if(!win)return status('Allow popups to print.',true);
    const doc=win.document;doc.title=bill?'Order bill':'Packing slip';const style=doc.createElement('style');style.textContent='@page{size:58mm auto;margin:3mm}body{font:12px system-ui;width:48mm;margin:auto}h1{font-size:18px}p{overflow-wrap:anywhere}';doc.head.append(style);
    const add=(tag,text)=>{const node=doc.createElement(tag);node.textContent=text;doc.body.append(node);};
    add('h1','MyFarmBox');add('p',bill?'Order bill '+selected.bill.id:'Packing slip');add('p',selected.id);add('p',selected.name);add('p',selected.address);add('p','Delivery '+selected.deliveryDate);
    for(const l of selected.lines){const p=selected.packed?.find(p=>p.lineId===l.lineId);add('p',l.name+' · '+(p?p.skipped?'Skipped':p.actual+' '+l.unit:l.ordered+' '+l.unit)+(bill?' · '+amount(p.value):''));}
    if(bill){add('p','Total '+amount(selected.bill.total));add('p','Settled through MFB Coins. Check the member wallet for any negative balance.');}
    win.print();
  }
  $('printSlip').onclick=()=>print(false);$('printBill').onclick=()=>print(true);
  MFB.auth(()=>load().catch(()=>{}));
})();
