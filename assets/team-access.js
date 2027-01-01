'use strict';
(() => {
 const script=document.currentScript,root=new URL('../',script.src),page=location.pathname.slice(root.pathname.length).split('/')[0];
 const M=window.MFB;let generation=0,current=null;
 const nav=()=>document.querySelector('.team-header nav');
 const status=()=>document.getElementById('status');
 function hideWork(){for(const id of ['work','teamWork']){const n=document.getElementById(id);if(n)n.hidden=true;}for(const dialog of document.querySelectorAll?.('dialog[open]')||[])dialog.close();}
 function announce(data){current=data;window.MFBTeamAccess.current=data;document.dispatchEvent(new CustomEvent('mfb:team-access',{detail:data}));}
 function switchButton(show){let button=document.getElementById('teamAccessSwitch');if(!button){button=document.createElement('button');button.id='teamAccessSwitch';button.type='button';button.textContent='Use another Google account';button.onclick=async()=>{await M.signout();location.reload();};status()?.after(button);}button.hidden=!show;}
 function locked(message,data=null){hideWork();if(nav())nav().hidden=!data?.allowed;const n=status();if(n){n.hidden=false;n.textContent=message;}switchButton(true);announce(data);}
 window.MFBTeamAccess={current:null};hideWork();if(nav())nav().hidden=true;
 if(!M){locked('Team sign-in could not load. Refresh to try again.');return;}
 const originalAuth=M.auth.bind(M),originalSignout=M.signout.bind(M);
 M.signout=(...args)=>{generation++;locked('Signed out. Sign in with an authorised team account.');return originalSignout(...args);};
 M.auth=(callback,onSignout)=>originalAuth(async(...args)=>{
  const request=++generation;hideWork();if(nav())nav().hidden=true;const n=status();if(n)n.textContent='Checking Team Desk access…';let access;
  try{access=await M.api('teamAccess',{workspace:['notifications','emailer'].includes(page)?'team':page==='delivery'?'dashboard':page,fastBoot:page==='packing'});}catch(error){if(request===generation)locked(error.message||'Could not verify Team Desk access. Refresh to try again.');return;}
  if(request!==generation)return;
  if(!access?.allowed||!Array.isArray(access.menus)){locked('This Google account does not have Team Desk access.');return;}
  const permission=['dashboard','delivery'].includes(page)?'packing':page;const allowed=['notifications','emailer'].includes(page)?access.owner===true:page==='team'||access.menus.includes(permission);announce(access);if(nav())nav().hidden=false;
  if(!allowed){locked('Your account does not have access to this workspace. Choose an authorised menu above.',access);return;}
  switchButton(false);await callback(...args);
 },()=>{generation++;locked('Signed out. Sign in with an authorised team account.');onSignout?.();});
})();

