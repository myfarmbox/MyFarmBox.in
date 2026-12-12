'use strict';
(()=>{
 const root=new URL('../',document.currentScript.src),$=id=>document.getElementById(id);
 MFB.auth(()=>{
  const access=window.MFBTeamAccess?.current;if(!access?.allowed)return;
  const grid=document.querySelector('.team-cards');if(grid&&access.menus.includes('finance')&&!grid.querySelector('[data-finance-card]')){const card=MFB.el('a',undefined,'team-card');card.href=new URL('finance/',root).href;card.setAttribute('data-finance-card','');card.append(MFB.el('h2','Finance overview'),MFB.el('p','View billed sales, recorded receipts, outstanding bills and reconciliation gaps.'),MFB.el('span','Open finance overview →','team-open'));grid.append(card);}
  for(const card of document.querySelectorAll('.team-card')){const target=new URL(card.href),menu=target.pathname.slice(root.pathname.length).split('/')[0];card.hidden=!access.menus.includes(menu);}
  $('teamWork').hidden=false;$('googleLogin').hidden=true;$('logout').hidden=false;$('status').textContent='Choose an authorised workspace.';
 });
 $('logout').onclick=async()=>{await MFB.signout();location.reload();};
})();
