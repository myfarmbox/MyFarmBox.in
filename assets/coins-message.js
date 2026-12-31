"use strict";
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.MFBCoinsMessage=api;})(globalThis,()=>{
 const format=n=>new Intl.NumberFormat('en-IN',{maximumFractionDigits:2}).format(n/100);
 function build({name,amount,coinsAfter,reference}){
  if(!Number.isSafeInteger(amount)||amount<=0)return '';
  const lines=['Hi '+(String(name||'').trim()||'there')+' 🌱','We’ve received your payment of ₹'+format(amount)+' and added '+format(amount)+' MFB Coins to your account.'];
  if(Number.isSafeInteger(coinsAfter))lines.push('Your balance after this payment: '+format(coinsAfter)+' MFB Coins.');
  if(reference)lines.push('Reference: '+reference);
  lines.push('Thank you for being part of MyFarmBox 💚');return lines.join('\n\n');
 }
 function mount(parent,data,open=false){
  const text=build(data);if(!text)return;
  const {el}=MFB,box=el('details',undefined,'coins-message'),summary=el('summary','WhatsApp message'),preview=el('textarea'),copy=el('button','Copy WhatsApp Message'),status=el('p');
  box.open=open;preview.value=text;preview.readOnly=true;preview.rows=8;preview.setAttribute('aria-label','WhatsApp Coins payment message');copy.type='button';status.setAttribute('role','status');
  copy.onclick=async()=>{copy.disabled=true;status.textContent='';try{await navigator.clipboard.writeText(text);status.textContent='Message copied. Paste it into WhatsApp.';}catch{box.open=true;preview.focus();preview.select();status.textContent='Copy unavailable. The message is selected—press and hold, or use Ctrl/Cmd+C to copy.';}finally{copy.disabled=false;}};
  box.append(summary,preview,copy,status);parent.append(box);
 }
 function show(data){const host=document.getElementById('coinsMessage');if(!host)return;host.replaceChildren();host.hidden=!build(data);mount(host,data,true);}
 function clear(){const host=document.getElementById('coinsMessage');if(host){host.replaceChildren();host.hidden=true;}}
 return {build,mount,show,clear};
});
