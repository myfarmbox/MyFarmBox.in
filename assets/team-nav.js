'use strict';
(() => {
 const root=new URL('../',document.currentScript.src),nav=document.querySelector('.team-header nav');if(!nav)return;
 const logout=nav.querySelector('#logout');
 const pages=[['team','Team Desk'],['notifications','Notifications'],['emailer','Emailer'],['dashboard','Dashboard'],['members','Members'],['phone-orders','Phone orders'],['availability','Availability'],['preparation','Preparation'],['packing','Packing & billing'],['payments','Coins payments'],['bill-payments','Bill payments'],['finance','Finance overview'],['consolidation','Farm consolidation'],['warehouse','Warehouse']];
 function render(access){
  // Keep the hidden logout node in the DOM so workspace scripts can bind it before sign-in.
  nav.replaceChildren(...(logout?[logout]:[]));nav.hidden=!access?.allowed;if(!access?.allowed)return;
  for(const [path,label] of pages){const permission=path==='dashboard'?'packing':path;if(['notifications','emailer'].includes(path)?!access.owner:path!=='team'&&!access.menus.includes(permission))continue;const a=document.createElement('a');a.href=new URL(path+'/',root).href;a.textContent=label;if(location.pathname.replace(/index\.html$/,'').replace(/\/$/,'')===new URL(a.href).pathname.replace(/\/$/,''))a.setAttribute('aria-current','page');nav.append(a);}
  if(access.owner&&access.setupUrl){const a=document.createElement('a');a.href=access.setupUrl;a.textContent='Setup team access';a.target='_blank';a.rel='noopener noreferrer';nav.append(a);}
  if(logout)nav.append(logout);
 }
 document.addEventListener('mfb:team-access',event=>render(event.detail));render(window.MFBTeamAccess?.current);
})();

