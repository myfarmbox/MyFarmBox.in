'use strict';
(()=>{
 const root=new URL('../',document.currentScript.src),$=id=>document.getElementById(id);
 MFB.auth(()=>{
  const access=window.MFBTeamAccess?.current;if(!access?.allowed)return;
  for(const card of document.querySelectorAll('.team-card')){const target=new URL(card.href),menu=target.pathname.slice(root.pathname.length).split('/')[0];card.hidden=!access.menus.includes(menu);}
  $('teamWork').hidden=false;$('googleLogin').hidden=true;$('logout').hidden=false;$('status').textContent='Choose an authorised workspace.';
 });
 $('logout').onclick=async()=>{await MFB.signout();location.reload();};
})();
