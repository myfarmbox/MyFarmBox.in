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
  let state=clean(),storage=true,service,ready=false,subscribed=false,busy=false;
  try{state=visit(JSON.parse(localStorage.getItem(KEY)||'null'),Date.now());localStorage.setItem(KEY,JSON.stringify(state));}catch{storage=false;}
  const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(state));return true;}catch{storage=false;return false;}};
  const scriptUrl=document.currentScript.src;
  const supported=()=>isSecureContext&&'Notification' in window&&'PushManager' in window&&'serviceWorker' in navigator;
  let panel,enable,disable,note,ask;
  if(document.body.dataset.page==='account'){
    panel=make('section',undefined,'mfb-reminder-settings');panel.setAttribute('aria-label','Harvest reminder settings');
    enable=make('button','Enable reminders');enable.type='button';enable.hidden=true;
    disable=make('button','Turn off reminders');disable.type='button';disable.hidden=true;
    note=make('p','Phone reminders are coming soon. The website cutoff banner is already available.');note.setAttribute('role','status');
    panel.append(make('h2','Harvest reminders'),make('p','Optional phone reminders on Mondays and Thursdays from 5 PM IST.'),note,enable,disable);
    document.querySelector('main')?.append(panel);
  }
  function settings(){
    if(!panel)return;
    const denied=supported()&&Notification.permission==='denied';
    enable.hidden=!ready||subscribed;disable.hidden=!ready||!subscribed;enable.disabled=busy||denied;disable.disabled=busy;
    panel.querySelector('small')?.remove();
    if(!ready)return;
    if(subscribed&&service.testCode){
      const test=make('small','Device test code: '+service.testCode);
      test.style.overflowWrap='anywhere';
      panel.append(test);
    }
    note.textContent=denied?'Notifications are blocked on this device. Allow MyFarmBox notifications in your phone or browser settings.':subscribed?'Harvest reminders are enabled on this device.':'Get a reminder before harvest orders close. You can turn this off at any time.';
  }
  async function start(output){
    if(busy||!ready)return;
    if(!supported()){output.textContent='Open MyFarmBox from its Home Screen icon on a supported phone to enable reminders.';return;}
    if(Notification.permission==='denied'){settings();output.textContent='Notifications are blocked. Allow MyFarmBox notifications in your phone or browser settings.';return;}
    busy=true;settings();
    try{
      // The subscription call requests permission directly from the member's tap.
      const enabling=service.enable();
      output.textContent='Setting up reminders…';
      await enabling;
      subscribed=await service.isSubscribed();
      if(!subscribed)throw Error('Subscription was not confirmed');
      ask?.remove();if(!service.pilot){state.shown=2;save();}settings();output.textContent='Harvest reminders are enabled on this device.';
    }catch{
      if(Notification.permission==='denied'){
        ask?.remove();settings();
        output.textContent='Notifications are blocked. Allow MyFarmBox notifications in your phone or browser settings.';
      }else{
        output.textContent='Reminders could not be enabled. Please try again.';
      }
    }
    finally{busy=false;if(enable)enable.disabled=Notification.permission==='denied';if(disable)disable.disabled=false;}
  }
  if(enable)enable.onclick=()=>start(note);
  if(disable)disable.onclick=async()=>{
    if(busy)return;busy=true;settings();
    try{await service.disable();subscribed=await service.isSubscribed();if(subscribed)throw Error('Still subscribed');if(!service.pilot){state.shown=2;save();}settings();note.textContent='Harvest reminders are off on this device.';}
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
    const output=make('p','Get a reminder on Mondays and Thursdays from 5 PM IST.');output.setAttribute('role','status');
    const yes=make('button','Enable reminders'),later=make('button','Not now');yes.type=later.type='button';
    yes.onclick=()=>start(output);later.onclick=()=>ask.remove();
    ask.append(make('strong','A reminder before harvest orders close?'),output,yes,later);document.querySelector('main')?.prepend(ask);
  }
  function showPilotEntry(){
    if(!panel||!service.pilotAvailable)return;
    const details=make('details');
    const summary=make('summary','Team notification test');
    const label=make('label','Pilot access code ');
    const code=make('input');code.type='password';code.autocomplete='off';
    const unlock=make('button','Unlock test settings');unlock.type='button';
    label.append(code);details.append(summary,label,unlock);panel.append(details);
    unlock.onclick=async()=>{
      unlock.disabled=true;
      try{
        ready=await service.isReady(code.value.trim())===true;
        if(!ready){
          note.textContent='Check the pilot code. If it is correct, close MyFarmBox fully and open it again to load the update.';
          return;
        }
        subscribed=await service.isSubscribed();
        details.remove();settings();
      }catch{
        ready=false;note.textContent='The test settings could not be opened. Please try again.';
      }finally{unlock.disabled=false;}
    };
  }
  async function init(){
    // No permission prompts until a deployed push service explicitly confirms readiness.
    if(!supported()||!installed()){
      if(note)note.textContent='Open MyFarmBox from your Home Screen to set up phone reminders.';
      return;
    }
    try{service=(await import(new URL('cutoff-push.js?v=1',scriptUrl))).default;}catch{return;}
    if(!service||!['isReady','isSubscribed','enable','disable'].every(k=>typeof service[k]==='function'))return;
    try{
      ready=await service.isReady()===true;
      if(!ready){showPilotEntry();return;}
      subscribed=await service.isSubscribed();
      settings();
      setTimeout(offer,15000);
    }catch{ready=false;}
  }
  init();
})();
