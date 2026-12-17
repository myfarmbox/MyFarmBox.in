'use strict';
(() => {
  const DAY=86400000,KEY='mfb.cutoff-reminder-prompts.v1';
  function clean(value){const s=value&&typeof value==='object'?value:{};return {shown:Math.min(2,Math.max(0,Math.floor(Number(s.shown)||0))),lastShown:Math.max(0,Number(s.lastShown)||0),days:Array.isArray(s.days)?[...new Set(s.days.filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d)))].slice(-30):[]};}
  function visit(value,now){const s=clean(value),today=new Date(now).toISOString().slice(0,10);if(!s.days.includes(today))s.days.push(today);s.days=s.days.slice(-30);return s;}
  function eligible(value,{now,installed,ready,permission,subscribed,storage=true}){const s=clean(value);return storage&&installed&&ready&&!subscribed&&permission!=='denied'&&s.shown<2&&(s.shown===0||(now-s.lastShown>=7*DAY&&s.days.length>=3));}
  const policy={clean,visit,eligible};
  if(typeof module!=='undefined'&&module.exports){module.exports=policy;return;}
  if(window.__mfbReminderOptin)return;window.__mfbReminderOptin=true;
  const installed=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
  const make=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;};
  let state=clean(),storage=true,service=window.MFBCutoffPush,ready=false,subscribed=false,busy=false;
  try{state=visit(JSON.parse(localStorage.getItem(KEY)||'null'),Date.now());localStorage.setItem(KEY,JSON.stringify(state));}catch{storage=false;}
  const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(state));return true;}catch{storage=false;return false;}};
  const supported=()=>isSecureContext&&'Notification' in window&&'PushManager' in window&&'serviceWorker' in navigator;
  let panel,enable,disable,note,ask;
  if(document.body.dataset.page==='account'){
    panel=make('details',undefined,'mfb-reminder-settings account-preference');
    enable=make('button','Enable reminders');enable.type='button';enable.hidden=true;
    disable=make('button','Turn off reminders');disable.type='button';disable.hidden=true;
    note=make('p','Phone reminders are coming soon. The website cutoff banner is already available.');note.setAttribute('role','status');
    const summary=make('summary','Harvest reminders');
    summary.append(make('span','Coming soon','mfb-reminder-state'));
    panel.append(summary,note,enable,disable);
    document.getElementById('harvestReminderPreference')?.append(panel);
  }
  function settings(){
    if(!panel)return;
    const denied=supported()&&Notification.permission==='denied';
    enable.hidden=!ready||subscribed;disable.hidden=!ready||!subscribed;enable.disabled=busy||denied;disable.disabled=busy;
    if(!ready)return;
    panel.querySelector('.mfb-reminder-state').textContent=subscribed?'On':'Off';
    note.textContent=denied?'Notifications are blocked on this device. Allow MyFarmBox notifications in your phone or browser settings.':subscribed?'Harvest reminders are enabled on this device.':'Get a reminder before harvest orders close. You can turn this off at any time.';
  }
  async function start(output){
    if(busy||!ready)return;
    if(!supported()){output.textContent='Open MyFarmBox from its Home Screen icon on a supported phone to enable reminders.';return;}
    if(Notification.permission==='denied'){settings();output.textContent='Notifications are blocked. Allow MyFarmBox notifications in your phone or browser settings.';return;}
    busy=true;settings();
    try{
      // Request permission directly from the member's tap, before asynchronous registration work.
      const permission=Notification.permission==='granted'?'granted':await Notification.requestPermission();
      if(permission!=='granted'){ask?.remove();settings();return;}
      output.textContent='Setting up reminders…';
      await service.enable();
      subscribed=await service.isSubscribed();
      if(!subscribed)throw Error('Subscription was not confirmed');
      ask?.remove();state.shown=2;save();settings();output.textContent='Harvest reminders are enabled on this device.';
    }catch{output.textContent='Reminders could not be enabled. Please try again later. Your orders and Coins are unchanged.';}
    finally{busy=false;if(enable)enable.disabled=Notification.permission==='denied';if(disable)disable.disabled=false;}
  }
  if(enable)enable.onclick=()=>start(note);
  if(disable)disable.onclick=async()=>{
    if(busy)return;busy=true;settings();
    try{await service.disable();subscribed=await service.isSubscribed();if(subscribed)throw Error('Still subscribed');state.shown=2;save();settings();note.textContent='Harvest reminders are off on this device.';}
    catch{note.textContent='Could not confirm reminders are off. Please try again.';}
    finally{busy=false;enable.disabled=false;disable.disabled=false;}
  };
  function offer(){
    if(document.hidden||document.querySelector('dialog[open]')||/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName)||location.pathname.startsWith('/cart/'))return;
    if(!eligible(state,{now:Date.now(),installed:installed(),ready,permission:Notification.permission,subscribed,storage}))return;
    try{state=clean(JSON.parse(localStorage.getItem(KEY)||'null'));}catch{return;}
    state=visit(state,Date.now());
    if(!eligible(state,{now:Date.now(),installed:installed(),ready,permission:Notification.permission,subscribed,storage}))return;
    state.shown++;state.lastShown=Date.now();if(!save())return;
    ask=make('aside',undefined,'mfb-reminder-offer');ask.setAttribute('aria-label','Enable harvest reminders');
    const output=make('p','Get a reminder on Mondays and Thursdays at 5 PM IST.');output.setAttribute('role','status');
    const yes=make('button','Enable reminders'),later=make('button','Not now');yes.type=later.type='button';
    yes.onclick=()=>start(output);later.onclick=()=>ask.remove();
    ask.append(make('strong','A reminder before harvest orders close?'),output,yes,later);document.querySelector('main')?.prepend(ask);
  }
  async function init(){
    // No permission prompts until a deployed push service explicitly confirms readiness.
    if(!service||!['isReady','isSubscribed','enable','disable'].every(k=>typeof service[k]==='function'))return;
    try{ready=supported()&&await service.isReady()===true;if(!ready)return;subscribed=await service.isSubscribed();settings();setTimeout(offer,15000);}catch{ready=false;}
  }
  init();
})();
