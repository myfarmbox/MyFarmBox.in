'use strict';
(()=>{
 const $=id=>document.getElementById(id),{el}=MFB,fmt=n=>new Intl.NumberFormat('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2}).format(n/100);
 const draftStorage='mfb-manual-coins-request:v1';
 const draftKey=()=>{let key=sessionStorage.getItem(draftStorage);if(!key){key=crypto.randomUUID();sessionStorage.setItem(draftStorage,key);}return key;};
 let members=[],busy=false,searchVersion=0,loadVersion=0;
 const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 function preview(){const m=members.find(m=>m.id===$('manualMember').value),n=Number($('manualAmount').value),known=m&&m.coins!==null;
  $('manualBalance').textContent=!m?'Select a member.':known?'Current Coins: '+fmt(m.coins):'Opening balance needs reconciliation. Contact the owner before loading Coins.';
  $('manualAfter').textContent=known&&Number.isInteger(n)&&n>=500&&n<=10000?'Coins after payment: '+fmt(m.coins+n*100):'';$('manualSave').disabled=busy||!known;
  $('manualRefGroup').hidden=$('manualMethod').value!=='UPI';
 }
 function renderHistory(receipts){$('manualRecords').replaceChildren();$('manualHistory').hidden=!receipts.length;
  for(const r of receipts){const card=el('article',undefined,'panel payment-card'),left=el('div'),right=el('div');left.append(el('h3',r.name+' · '+r.member),el('p',r.id),el('p',r.day+' · '+(r.method==='Cash'?'Cash received':'Physical QR — see Coins request for bank matching')),el('p',r.posted?'Coins added':'Save interrupted — finish this receipt before recording another payment'));
   if(r.reference)left.append(el('p','Reference: '+r.reference));right.append(el('strong','₹'+fmt(r.amount*100),'amount'));
   if(!r.posted){const b=el('button','Finish saved receipt','button');b.type='button';b.onclick=async()=>{if(busy)return;busy=true;b.disabled=true;try{await MFB.api('finishManualCoins',{receipt:r.id});if(sessionStorage.getItem(draftStorage)===r.requestKey){sessionStorage.removeItem(draftStorage);$('manualDialog').close();}await refresh();$('status').textContent='Saved receipt completed.';}catch(e){$('status').textContent=e.message;}finally{busy=false;b.disabled=false;}};right.append(b);}
   if(r.posted)globalThis.MFBCoinsMessage?.mount(left,{name:r.name,amount:Math.round(r.amount*100),reference:r.id});
   card.append(left,right);$('manualRecords').append(card);
  }
 }
 async function refresh(){const v=++loadVersion;try{const data=await MFB.api('manualCoinsBoot');if(v!==loadVersion||$('work').hidden)return;renderHistory(data.receipts);const key=sessionStorage.getItem(draftStorage),saved=key&&data.receipts.find(r=>r.requestKey===key&&r.posted);if(saved){sessionStorage.removeItem(draftStorage);$('manualDialog').close();$('status').textContent='Previous payment already saved: '+saved.id+'. Do not enter it again.';return true;}return false;}catch(e){/* Existing approvals remain usable during installation. */}}
 async function search(){const v=++searchVersion;$('manualStatus').textContent='Finding members…';try{const data=await MFB.api('manualCoinsBoot',{query:$('manualQuery').value.trim()});if(v!==searchVersion)return;members=data.members;$('manualMember').replaceChildren(el('option','Choose member'));$('manualMember').children[0].value='';for(const m of members){const o=el('option',m.name+' · '+m.id+(m.phone?' · '+m.phone:''));o.value=m.id;$('manualMember').append(o);}$('manualStatus').textContent=data.more?'Showing 30 members. Narrow your search.':members.length?'Choose the correct member.':'No matching active member.';preview();}catch(e){if(v===searchVersion)$('manualStatus').textContent=e.message;}}
 function controls(disabled){for(const id of ['manualSave','manualCancel','manualSearch','manualMember','manualAmount','manualMethod','manualDate','manualReference','manualNote','manualQuery','manualConfirmed','logout','reload','manualOpen'])$(id).disabled=disabled;}
 $('manualOpen').onclick=()=>{if(busy)return;members=[];$('manualMember').replaceChildren();$('manualQuery').value='';$('manualAmount').value='';$('manualMethod').value='Cash';$('manualDate').value=today();$('manualDate').max=today();$('manualReference').value='';$('manualNote').value='';$('manualConfirmed').checked=false;$('manualStatus').textContent='';preview();$('manualDialog').showModal();search();};
 $('manualSearch').onclick=()=>{if(!busy)search();};$('manualQuery').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();if(!busy)search();}};
 for(const id of ['manualMember','manualAmount','manualMethod'])$(id).onchange=preview;$('manualAmount').oninput=preview;
 $('manualForm').onsubmit=async e=>{e.preventDefault();if(busy)return;const m=members.find(m=>m.id===$('manualMember').value);if(!m||m.coins===null){$('manualStatus').textContent='Select a member with an established opening balance.';return;}if(!$('manualConfirmed').checked){$('manualStatus').textContent='Confirm receipt and check that it was not already credited.';return;}
  const data={memberId:m.id,amount:$('manualAmount').value.trim(),method:$('manualMethod').value,receivedOn:$('manualDate').value,reference:$('manualMethod').value==='UPI'?$('manualReference').value.trim():'',note:$('manualNote').value.trim(),received:true,expectedCoins:m.coins};
  busy=true;controls(true);$('manualStatus').textContent='Recording payment…';
  try{const result=await MFB.api('recordManualCoins',{...data,requestId:draftKey()});sessionStorage.removeItem(draftStorage);globalThis.MFBCoinsMessage?.show({name:m.name,amount:result.amount,coinsAfter:result.coinsAfter,reference:result.id});$('manualDialog').close();await $('reload').onclick();$('status').textContent='₹'+fmt(result.amount)+' added. Current Coins: '+fmt(result.coinsAfter)+'. '+result.reconciliation+'.';}
  catch(error){const completed=await refresh();if(!completed)$('manualStatus').textContent=error.message+' Retry with the same details if the save was interrupted.';}
  finally{busy=false;controls(false);preview();}
 };
 $('manualCancel').onclick=()=>{if(!busy){searchVersion++;$('manualDialog').close();}};$('manualDialog').oncancel=e=>{if(busy)e.preventDefault();else searchVersion++;};
 globalThis.MFBManualCoins={refresh,clear(){searchVersion++;loadVersion++;members=[];$('manualDialog').close();$('manualHistory').hidden=true;$('manualRecords').replaceChildren();}};
})();
