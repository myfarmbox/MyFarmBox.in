'use strict';
(() => {
 const $=id=>document.getElementById(id),{el}=MFB;
 const amount=n=>'₹'+new Intl.NumberFormat('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2}).format(n);
 let requests=[],selected=null,working=false,version=0;
 function render(){
  const mode=$('filter').value,list=$('requests');list.replaceChildren();
  const pending=['Requested','Awaiting verification','Approval processing'];
  const visible=requests.filter(r=>mode==='all'||mode==='pending'&&pending.includes(r.status)||mode==='approved'&&r.status==='Approved');
  for(const r of visible){
   const card=el('article',undefined,'panel payment-card'),left=el('div'),right=el('div');left.append(el('h2',r.name+' · '+r.memberId),el('p',r.id));
   left.append(el('span',r.status==='Approved'?'Coins added · bank reconciliation pending':r.status==='Verified'?'Bank reconciled':r.status,'payment-badge '+(r.status==='Verified'?'payment-paid':r.status==='Approved'?'payment-approved':'payment-pending')));
   if(r.paymentReference)left.append(el('p','Merchant reference: '+r.paymentReference));
   if(r.approvedBy)left.append(el('p','Approved by '+r.approvedBy+' · '+new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'}).format(new Date(r.approvedAt))));
   if(r.bankReference)left.append(el('p','Bank reference: '+r.bankReference));
   right.append(el('strong',amount(r.amount),'amount'));
   if(pending.includes(r.status)){const b=el('button',r.status==='Approval processing'?'Finish approval':'Approve & add Coins','button');b.type='button';b.onclick=()=>open(r);right.append(b);}
   card.append(left,right);list.append(card);
  }
  if(!visible.length)list.append(el('p',mode==='pending'?'No payments awaiting approval.':'No payments in this view.','history-note'));
 }
 function open(r){selected=r;$('approvalMember').textContent=r.name+' · '+r.memberId;$('approvalRequest').textContent=r.id;$('approvalAmount').textContent=amount(r.amount);$('merchantReference').value=r.paymentReference||'';$('approvalNote').value=r.note||'';$('received').checked=false;$('approvalStatus').textContent='';$('approvalDialog').showModal();}
 async function load(){const request=++version;try{if(config.mode!=='live')throw Error('Use the connected service to approve payments.');const data=await MFB.api('topupApprovals');if(request!==version)return;requests=data.requests;$('work').hidden=false;$('googleLogin').hidden=true;$('logout').hidden=false;render();globalThis.MFBManualCoins?.refresh();$('status').textContent=requests.filter(r=>['Requested','Awaiting verification','Approval processing'].includes(r.status)).length+' requests awaiting approval.';}catch(e){if(request===version)$('status').textContent=e.message;throw e;}}
 $('approvalForm').onsubmit=async event=>{
  event.preventDefault();if(working||!selected)return;if(!$('received').checked){$('approvalStatus').textContent='Confirm receipt before approving.';return;}
  working=true;for(const id of ['approve','cancel','logout','reload'])$(id).disabled=true;$('approvalStatus').textContent='Adding Coins…';
  let saved=false;
  try{await MFB.mutate('approveProfileTopup',{topupId:selected.id,received:true,paymentReference:$('merchantReference').value.trim(),note:$('approvalNote').value.trim()});saved=true;$('approvalDialog').close();await load();$('status').textContent='Coins added. Bank reconciliation remains pending.';}
  catch(e){if(saved)$('status').textContent='Coins approved. Refresh to reload the list.';else $('approvalStatus').textContent=e.message+' You can retry safely.';}
  finally{working=false;for(const id of ['approve','cancel','logout','reload'])$(id).disabled=false;}
 };
 $('approvalDialog').oncancel=event=>{if(working)event.preventDefault();};
 $('cancel').onclick=()=>$('approvalDialog').close();$('filter').onchange=render;$('reload').onclick=()=>load().catch(()=>{});
 $('logout').onclick=()=>{version++;MFB.signout();globalThis.MFBManualCoins?.clear();requests=[];selected=null;$('approvalDialog').close();$('work').hidden=true;$('googleLogin').hidden=false;$('logout').hidden=true;$('requests').replaceChildren();$('status').textContent='Signed out.';};
 MFB.auth(()=>load().catch(()=>{}));
})();
