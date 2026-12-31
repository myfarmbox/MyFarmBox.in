'use strict';
(() => {
 const $=id=>document.getElementById(id),{el}=MFB;
 const amount=n=>'₹'+new Intl.NumberFormat('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2}).format(n);
 let requests=[],selected=null,working=false,version=0;
 const date=v=>{if(!v)return 'Not recorded';const d=new Date(v);return Number.isFinite(d.getTime())?new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'}).format(d)+' IST':'Not recorded';};
 const cancellable=r=>['Requested','Awaiting verification'].includes(r.status);
 const pending=['Requested','Awaiting verification','Approval processing'];
 const filters=[['pending','Pending'],['approved','Approved'],['cancelled','Cancelled'],['all','All']];
 function render(){
  const mode=$('filter').value,list=$('requests');list.replaceChildren();
  const groups=[['Pending',requests.filter(r=>pending.includes(r.status))],['Cancelled',requests.filter(r=>r.status==='Cancelled')],['Total requests',requests]];
  $('paymentSummary').replaceChildren(...groups.map(([label,items])=>{const b=el('div',undefined,'payment-summary-item');b.append(el('span',label),el('strong',String(items.length)),el('small',amount(items.reduce((n,r)=>n+(Number(r.amount)||0),0))));return b;}));
  $('paymentTabs').replaceChildren(...filters.map(([value,label])=>{const b=el('button',label,'payment-tab');b.type='button';b.setAttribute('aria-pressed',String(mode===value));b.onclick=()=>{$('filter').value=value;render();};return b;}));
  const visible=requests.filter(r=>mode==='all'||mode==='pending'&&pending.includes(r.status)||mode==='approved'&&['Approved','Verified'].includes(r.status)||mode==='cancelled'&&r.status==='Cancelled');
  for(const r of visible.sort((a,b)=>(Date.parse(b.createdAt)||0)-(Date.parse(a.createdAt)||0))){
   const card=el('article',undefined,'panel payment-card'),head=el('div',undefined,'payment-head'),identity=el('div'),details=el('div',undefined,'payment-details'),actions=el('div',undefined,'payment-card-actions');
   identity.append(el('h2',r.name),el('p',r.memberId));
   head.append(identity,el('span',r.status==='Approved'?'Reconciliation pending':r.status==='Verified'?'Bank reconciled':r.status,'payment-badge '+(r.status==='Cancelled'?'payment-cancelled':r.status==='Verified'?'payment-paid':r.status==='Approved'?'payment-approved':'payment-pending')));
   card.append(head,el('strong',amount(r.amount),'amount'),el('p','Requested on: '+date(r.createdAt),'payment-date'));
   details.append(el('p','Request ID: '+r.id));
   if(r.status==='Cancelled')details.append(el('p','Cancelled on: '+date(r.cancelledAt)),el('p','Cancelled by: '+(r.cancelledBy||'Not recorded')),el('p','Reason: '+(r.cancellationReason||'Not recorded')));
   if(r.paymentReference)details.append(el('p','Merchant reference: '+r.paymentReference));
   if(r.approvedBy)details.append(el('p','Approved by '+r.approvedBy+' · '+date(r.approvedAt)));
   if(r.bankReference)details.append(el('p','Bank reference: '+r.bankReference));
   card.append(details);
   if(cancellable(r)){const b=el('button','Cancel Request','payment-cancel-button');b.type='button';b.onclick=()=>cancelRequest(r);actions.append(b);}
   if(pending.includes(r.status)){const b=el('button',r.status==='Approval processing'?'Finish approval':'Approve & add Coins','button');b.type='button';b.onclick=()=>open(r);actions.append(b);}
   if(['Approved','Verified'].includes(r.status))globalThis.MFBCoinsMessage?.mount(details,{name:r.name,amount:Math.round(r.amount*100),reference:r.id});
   if(actions.childElementCount)card.append(actions);list.append(card);
  }
  if(!visible.length)list.append(el('p',mode==='pending'?'No payments awaiting approval.':'No payments in this view.','history-note'));
 }
 async function cancelRequest(r){
  if(working)return;
  const reason=window.prompt('Cancellation reason for '+r.name+' · '+amount(r.amount),'No matching bank transaction found');
  if(reason===null||!reason.trim())return;
  if(reason.trim().length>300){$('status').textContent='Cancellation reason must be at most 300 characters.';return;}
  if(!window.confirm('Cancel '+r.id+'? No Coins will be added or deducted.'))return;
  working=true;$('logout').disabled=true;$('reload').disabled=true;
  let saved=false;
  try{const result=await MFB.mutate('cancelProfileTopup',{topupId:r.id,reason:reason.trim()});if(result?.status!=='Cancelled')throw Error('Cancellation not confirmed');await load();if(!requests.some(x=>x.id===r.id&&x.status==='Cancelled'&&x.cancelledAt&&x.cancelledBy&&x.cancellationReason))throw Error('Cancellation not verified in payment history. Refresh and check before retrying.');saved=true;$('status').textContent='Request cancelled. Coins balance unchanged.';}
  catch(e){$('status').textContent=saved?'Request cancelled. Refresh to reload the list.':e.message;}
  finally{working=false;$('logout').disabled=false;$('reload').disabled=false;}
 }
 function open(r){if(working)return;selected=r;$('approvalMember').textContent=r.name+' · '+r.memberId;$('approvalRequest').textContent=r.id;$('approvalAmount').textContent=amount(r.amount);$('merchantReference').value=r.paymentReference||'';$('approvalNote').value=r.note||'';$('received').checked=false;$('approvalStatus').textContent='';$('approvalDialog').showModal();}
 async function load(){const request=++version;try{if(config.mode!=='live')throw Error('Use the connected service to approve payments.');const data=await MFB.api('topupApprovals');if(request!==version)return;requests=data.requests;$('work').hidden=false;$('googleLogin').hidden=true;$('logout').hidden=false;render();globalThis.MFBManualCoins?.refresh();$('status').textContent=requests.filter(r=>['Requested','Awaiting verification','Approval processing'].includes(r.status)).length+' requests awaiting approval.';}catch(e){if(request===version)$('status').textContent=e.message;throw e;}}
 $('approvalForm').onsubmit=async event=>{
  event.preventDefault();if(working||!selected)return;if(!$('received').checked){$('approvalStatus').textContent='Confirm receipt before approving.';return;}
  working=true;for(const id of ['approve','cancel','logout','reload'])$(id).disabled=true;$('approvalStatus').textContent='Adding Coins…';
  let saved=false;
  try{const result=await MFB.mutate('approveProfileTopup',{topupId:selected.id,received:true,paymentReference:$('merchantReference').value.trim(),note:$('approvalNote').value.trim()});saved=true;globalThis.MFBCoinsMessage?.show({name:selected.name,amount:Math.round(selected.amount*100),coinsAfter:result?.coinsAfter,reference:selected.id});$('approvalDialog').close();await load();$('status').textContent='Coins added. Bank reconciliation remains pending.';}
  catch(e){if(saved)$('status').textContent='Coins approved. Refresh to reload the list.';else $('approvalStatus').textContent=e.message+' You can retry safely.';}
  finally{working=false;for(const id of ['approve','cancel','logout','reload'])$(id).disabled=false;}
 };
 $('approvalDialog').oncancel=event=>{if(working)event.preventDefault();};
 $('cancel').onclick=()=>$('approvalDialog').close();$('filter').onchange=render;$('reload').onclick=()=>load().catch(()=>{});
 $('logout').onclick=()=>{version++;globalThis.MFBCoinsMessage?.clear();MFB.signout();globalThis.MFBManualCoins?.clear();requests=[];selected=null;$('approvalDialog').close();$('work').hidden=true;$('googleLogin').hidden=false;$('logout').hidden=true;$('requests').replaceChildren();$('status').textContent='Signed out.';};
 MFB.auth(()=>load().catch(()=>{}));
})();
