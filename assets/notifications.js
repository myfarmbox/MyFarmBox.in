'use strict';
(() => {
 const endpoint='https://myfarmbox-notifications.myfarmbox.workers.dev',storage='mfb-push-device.v1';
 let configuration,device;
 try{device=JSON.parse(localStorage.getItem(storage)||'null');}catch{}
 const supported=()=>isSecureContext&&'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
 const installed=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
 async function publicInfo(){const r=await fetch(endpoint+'/public',{cache:'no-store'});if(!r.ok)throw Error('Notification service unavailable');return r.json();}
 async function deviceRequest(path){if(!device)return {active:false};const r=await fetch(endpoint+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(device),cache:'no-store'});const v=await r.json();if(!r.ok)throw Error(v.error);return v;}
 async function enable(staff=false){
  if(!window.MFB?.notificationRequest)throw Error('Open My Account and sign in to enable phone notifications.');
  if(!supported())throw Error('This browser does not support phone notifications.');
  const ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  if(ios&&!installed())throw Error('Add MyFarmBox to your Home Screen, then open it there to enable notifications.');
  // Must run directly from a tap, before network or service-worker registration.
  const permission=Notification.permission==='granted'?'granted':await Notification.requestPermission();
  if(permission!=='granted')throw Error('Allow notifications to receive phone reminders.');
  configuration=await publicInfo();if(!configuration.ready)throw Error('Phone notifications are awaiting setup.');
  const registration=await navigator.serviceWorker.register('/member-app-sw.js',{scope:'/'});
  await navigator.serviceWorker.ready;
  let subscription=await registration.pushManager.getSubscription();
  const key=Uint8Array.from(atob(configuration.publicKey.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
  if(!subscription)subscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
  const pending={deviceId:device?.deviceId||'',deviceKey:device?.deviceKey||crypto.randomUUID()};
  // Persist the capability before registering so a lost response can be retried safely.
  localStorage.setItem(storage,JSON.stringify(pending));device=pending;
  const result=await MFB.notificationRequest(staff?'/admin/subscribe':'/subscribe',{subscription:subscription.toJSON(),deviceKey:pending.deviceKey});
  device={deviceId:result.deviceId,deviceKey:pending.deviceKey};localStorage.setItem(storage,JSON.stringify(device));return result;
 }
 async function subscribed(){
  if(!supported()||Notification.permission!=='granted'||!device?.deviceId)return false;
  const r=await navigator.serviceWorker.getRegistration('/');if(!await r?.pushManager.getSubscription())return false;
  return (await deviceRequest('/device/status')).active===true;
 }
 window.MFBNotifications={enable,subscribed,device:()=>device};
 window.MFBCutoffPush={
  async isReady(){configuration=await publicInfo();return configuration.ready===true&&supported()&&!!window.MFB?.notificationRequest;},
  isSubscribed:subscribed, enable:()=>enable(false),
  async disable(){await deviceRequest('/device/disable');const r=await navigator.serviceWorker.getRegistration('/');const sub=await r?.pushManager.getSubscription();if(sub&&!await sub.unsubscribe())throw Error('Could not unsubscribe this browser.');},
 };
 const main=document.querySelector('main');if(!main||document.body.dataset.page==='notifications')return;
 const container=document.createElement('section');container.className='mfb-announcements';container.setAttribute('aria-label','MyFarmBox announcements');container.hidden=true;main.prepend(container);
 async function refresh(){
  if(document.hidden||!navigator.onLine)return;
  try{
   const info=await publicInfo();configuration=info;container.replaceChildren();
   for(const message of info.announcements||[]){
    if(!['/','/products/','/account/','/community/'].includes(message.url)||message.expires<=Date.now())continue;
    let dismissed=false;try{dismissed=sessionStorage.getItem('mfb-notice:'+message.id)==='1';}catch{}if(dismissed)continue;
    const article=document.createElement('article'),title=document.createElement('strong'),body=document.createElement('p'),link=document.createElement('a'),close=document.createElement('button');
    title.textContent=message.title;body.textContent=message.body;link.textContent=message.url==='/products/'?'Choose your harvest →':'View details →';link.href=message.url;
    close.textContent='×';close.type='button';close.setAttribute('aria-label','Dismiss '+message.title);close.onclick=()=>{article.remove();container.hidden=!container.children.length;try{sessionStorage.setItem('mfb-notice:'+message.id,'1');}catch{}};
    article.append(title,body,link,close);container.append(article);setTimeout(()=>{article.remove();container.hidden=!container.children.length;},Math.min(2147483647,message.expires-Date.now()));
   }
   container.hidden=!container.children.length;
  }catch{/* Announcements never block browsing, checkout or account loading. */}
 }
 const start=()=>{void refresh();setInterval(refresh,60000);};
 if(document.readyState==='complete')start();else window.addEventListener('load',start,{once:true});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refresh();});
})();
