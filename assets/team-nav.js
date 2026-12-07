"use strict";
(() => {
 const script=document.currentScript;
 const root=new URL('../',script.src);
 const pages=[['team','Team Desk'],['members','Members'],['phone-orders','Phone orders'],['availability','Availability'],['packing','Packing & billing'],['payments','Coins payments'],['consolidation','Farm consolidation']];
 const nav=document.querySelector('.team-header nav');if(!nav)return;
 const logout=nav.querySelector('#logout');
 const items=pages.map(([path,label])=>{const a=document.createElement('a');a.href=new URL(path+'/',root).href;a.textContent=label;
  const current=location.pathname.replace(/index\.html$/,'').replace(/\/$/,'');
  if(current===new URL(a.href).pathname.replace(/\/$/,''))a.setAttribute('aria-current','page');
  return a;});
 nav.replaceChildren(...items,...(logout?[logout]:[]));
})();
