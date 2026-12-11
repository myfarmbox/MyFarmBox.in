'use strict';
(()=>{
 const client=window.MFB_CONFIG?.googleClientId||'323354268212-uk3ql0ahsvbh9fq0j4arcdmodvgkiavn.apps.googleusercontent.com';
 const key='mfb-member-session:v1:'+client;
 const ns='http://www.w3.org/2000/svg';
 function signedIn(){try{const value=localStorage.getItem(key)||'',parts=value.split('.');if(parts.length!==3||parts[0]!=='mfbs1')return false;const p=JSON.parse(atob(parts[1].replace(/-/g,'+').replace(/_/g,'/')));return p.aud===client&&Number(p.exp)>Date.now()/1000;}catch{return false;}}
 function shape(name,attrs){const node=document.createElementNS(ns,name);for(const [k,v]of Object.entries(attrs))node.setAttribute(k,v);return node;}
 function update(){
  const active=signedIn();
  for(const link of document.querySelectorAll('header nav a[href]')){
   let url;try{url=new URL(link.href,location.href);}catch{continue;}
   if(url.origin!==location.origin||!/^\/account\/(?:index\.html)?$/.test(url.pathname))continue;
   link.classList.add('mfb-account-status');link.classList.toggle('is-signed-in',active);
   link.dataset.loginState=active?'signed-in':'signed-out';link.setAttribute('aria-label',active?'My Account — logged in':'Sign in to MyFarmBox');link.title=active?'My Account — logged in':'Sign in to MyFarmBox';
   const icon=shape('svg',{viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.7','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',focusable:'false'});
   icon.append(shape('circle',{cx:'9',cy:'7',r:'3'}),shape('path',{d:'M3 20v-2a6 6 0 0 1 11-3'}));
   if(active)icon.append(shape('circle',{cx:'18',cy:'17',r:'5'}),shape('path',{d:'m15.5 17 1.7 1.7 3.2-3.4'}));
   else icon.append(shape('path',{d:'M15 17h7m-3-3 3 3-3 3'}));
   const label=document.createElement('span');label.className='mfb-account-status-label';label.textContent=active?'Logged in':'Sign in';link.replaceChildren(icon,label);
  }
 }
 update();window.addEventListener('storage',e=>{if(e.key===key||e.key===null)update();});window.addEventListener('pageshow',update);window.addEventListener('focus',update);window.addEventListener('mfb-member-session-change',update);setInterval(update,60000);
})();
