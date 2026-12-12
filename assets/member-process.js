'use strict';
(()=>{
 if(document.querySelector('.team-header'))return;
 const state=window.MFBMemberProcessState||(window.MFBMemberProcessState={requests:new Map(),render:null});
 const labels={page:'Loading…',signin:'Signing you in…',catalog:'Loading the harvest…',memberAccess:'Loading your account…',memberProfile:'Loading your account…',cartProfile:'Checking your basket…',checkout:'Confirming your order…',registerMember:'Creating your account…',saveMemberDetails:'Saving your details…',saveDeliveryAddress:'Saving your address…',createProfileTopup:'Preparing your Coins payment…',notifyProfileTopup:'Recording your payment update…',profileTopupStatus:'Checking your Coins payment…',memberWhatsAppConsent:'Updating your WhatsApp preference…'};
 const style=document.createElement('style');style.textContent=`
 #mfbMemberProcess{position:fixed;top:max(14px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:2147483646;display:flex;align-items:center;gap:10px;width:max-content;max-width:calc(100vw - 32px);padding:11px 17px;box-sizing:border-box;border:1px solid #dce5d6;border-radius:999px;background:#fffef9;color:#254b34;box-shadow:0 5px 22px #254b3426;font:500 14px/1.4 system-ui,sans-serif;pointer-events:none}
 #mfbMemberProcess[hidden]{display:none!important}#mfbMemberProcess .member-process-spin{width:17px;height:17px;flex:0 0 17px;border:2px solid #dce7d6;border-top-color:#315c3f;border-radius:50%;animation:mfb-member-spin .8s linear infinite}#mfbMemberProcess .member-process-label{overflow-wrap:anywhere}
 @keyframes mfb-member-spin{to{transform:rotate(360deg)}}@media(prefers-reduced-motion:reduce){#mfbMemberProcess .member-process-spin{animation:none;border-right-color:#315c3f}}
 `;document.head.append(style);
 const host=document.createElement('div');host.id='mfbMemberProcess';host.hidden=true;host.setAttribute('role','status');host.setAttribute('aria-live','polite');host.setAttribute('aria-atomic','true');const spinner=document.createElement('span');spinner.className='member-process-spin';spinner.setAttribute('aria-hidden','true');const label=document.createElement('span');label.className='member-process-label';host.append(spinner,label);
 let timer,observer;
 function place(){const parent=document.querySelector('dialog[open]')||document.body;if(host.parentNode!==parent)parent.append(host);}
 function render(){clearTimeout(timer);const active=[...state.requests.values()];if(!active.length){host.hidden=true;host.setAttribute('aria-busy','false');observer?.disconnect();return;}
  place();const current=active.slice().reverse().find(r=>r.saving)||active[active.length-1];label.textContent=labels[current.action]||(current.saving?'Saving your changes…':'Loading…');host.hidden=false;host.setAttribute('aria-busy','true');
  if(!observer&&typeof MutationObserver==='function')observer=new MutationObserver(()=>{if(state.requests.size)place();});observer?.observe(document.body,{subtree:true,attributes:true,attributeFilter:['open']});
  timer=setTimeout(()=>{if(state.requests.size)label.textContent=current.action==='checkout'?'Still confirming your order…':'Still working…';},12000);
 }
 state.render=render;render();
})();
