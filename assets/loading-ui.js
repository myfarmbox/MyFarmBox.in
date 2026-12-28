'use strict';
/* Presentation only. Never intercept requests, navigation or transactions. */
(() => {
 function makeTracker(show,hide,delay=200,schedule=setTimeout,cancel=clearTimeout){
  const active=new Map();let timer=null,visible=false;
  function sync(){
   if(active.size){
    if(visible){show([...active.values()]);return;}
    if(timer===null)timer=schedule(()=>{timer=null;if(active.size){visible=true;show([...active.values()]);}},delay);
   }else{
    if(timer!==null){cancel(timer);timer=null;}
    if(visible){visible=false;hide();}
   }
  }
  return {start(action){
   const key=Symbol(action);active.set(key,action);sync();
   return ()=>{if(active.delete(key))sync();};
  },clear(){active.clear();sync();}};
 }
 if(typeof module!=='undefined'&&module.exports)module.exports={makeTracker};
 if(typeof window==='undefined'||typeof document==='undefined')return;
 const root=document.documentElement;
 const tracker=makeTracker(()=>root.setAttribute('data-mfb-progress',''),()=>root.removeAttribute('data-mfb-progress'));
 const bar=document.createElement('div');bar.id='mfbProgress';bar.setAttribute('aria-hidden','true');document.body.append(bar);
 const activity=new Map();
 function reflect(){const values=[...new Set(activity.values())];if(values.length)root.setAttribute('data-mfb-loading-actions',values.join(' '));else root.removeAttribute('data-mfb-loading-actions');}
 function start(action='page'){
  const key=Symbol(action);activity.set(key,action);reflect();const stop=tracker.start(action);
  return ()=>{if(activity.delete(key)){reflect();stop();}};
 }
 window.MFBLoaders={start};
 let stopNavigation=null,navTimeout=null;
 function clearNavigation(){if(navTimeout!==null)clearTimeout(navTimeout);navTimeout=null;stopNavigation?.();stopNavigation=null;}
 document.addEventListener('click',event=>{
  if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  const a=event.target?.closest?.('a[href]');if(!a||a.hasAttribute('download')||(a.target&&a.target!=='_self'))return;
  let url;try{url=new URL(a.href,location.href);}catch{return;}
  if(url.origin!==location.origin||url.protocol!==location.protocol||(url.pathname===location.pathname&&url.search===location.search))return;
  queueMicrotask(()=>{if(event.defaultPrevented)return;clearNavigation();stopNavigation=start('navigation');navTimeout=setTimeout(clearNavigation,8000);});
 },true);
 window.addEventListener('pagehide',clearNavigation);
 window.addEventListener('pageshow',clearNavigation);
})();