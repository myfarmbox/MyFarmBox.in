/* MyFarmBox welcome: local-only, no tracking requests or third-party library. */
"use strict";
(() => {
 if(window.MFBWelcome)return;
 const key='mfb-welcome-v1',script=document.currentScript;
 const mode=script?.dataset.mfbWelcome||'member';
 const motion=window.matchMedia?.('(prefers-reduced-motion: reduce)');
 let running=false,layer=null,timer=null;
 const day=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const allowed=()=>!document.hidden&&!motion?.matches&&!document.querySelector('dialog[open]')&&typeof Element.prototype.animate==='function';
 function cleanup(){if(timer)clearTimeout(timer);timer=null;layer?.remove();layer=null;running=false;}
 function burst(){
  if(running||!allowed())return false;
  running=true;layer=document.createElement('div');layer.setAttribute('aria-hidden','true');
  Object.assign(layer.style,{position:'fixed',inset:'0',overflow:'hidden',pointerEvents:'none',zIndex:'1000',contain:'strict'});
  const colours=['#438d35','#285c3d','#91b76c','#c5a34b'];
  try{
   document.body.append(layer);
   for(let i=0;i<26;i++){
    const piece=document.createElement('span'),x=(Math.random()-.5)*Math.min(innerWidth*.8,620),angle=(Math.random()-.5)*540;
    Object.assign(piece.style,{position:'absolute',top:'15%',left:'50%',width:(4+Math.random()*4)+'px',height:(5+Math.random()*5)+'px',borderRadius:i%3?'1px':'50%',background:colours[i%colours.length],opacity:'0',willChange:'transform,opacity'});
    layer.append(piece);
    piece.animate([{transform:'translate(0,0) rotate(0deg)',opacity:0},{transform:`translate(${x*.5}px,-45px) rotate(${angle*.4}deg)`,opacity:.85,offset:.25},{transform:`translate(${x}px,180px) rotate(${angle}deg)`,opacity:0}],{duration:1400+Math.random()*300,delay:Math.random()*100,easing:'cubic-bezier(.18,.65,.4,1)',fill:'forwards'});
   }
   timer=setTimeout(cleanup,1900);return true;
  }catch{cleanup();return false;}
 }
 async function welcome(member=false){
  if(!allowed()||running)return;
  const run=()=>{
   if(!allowed()||running)return;
   try{
    const raw=localStorage.getItem(key),state=raw?JSON.parse(raw):{},today=day();
    if(!state||typeof state!=='object'||Array.isArray(state))return;
    if(member?state.day===today:state.seen===true)return;
    // Save before starting, so refresh/navigation cannot repeat the welcome.
    localStorage.setItem(key,JSON.stringify({seen:true,day:today}));
    burst();
   }catch{/* Storage unavailable: skip rather than repeat on each page. */}
  };
  try{if(navigator.locks?.request)await navigator.locks.request(key,run);else run();}catch{}
 }
 window.MFBWelcome={member(profile){if(profile&&profile.id&&!profile.staff&&!profile.signupRequired)void welcome(true);}};
 motion?.addEventListener?.('change',event=>{if(event.matches)cleanup();});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)cleanup();});
 window.addEventListener('pagehide',cleanup);
 if(mode==='visitor'){
  const start=()=>{if(!document.hidden)void welcome(false);};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)start();});
 }
})();
