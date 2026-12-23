'use strict';
(() => {
 const button=document.getElementById('installTeamDesk'),help=document.getElementById('teamInstallHelp');
 if(!button||!help)return;
 const standalone=window.matchMedia?.('(display-mode: standalone)');
 let pending=null,confirmed=false,busy=false;
 const installed=()=>confirmed||standalone?.matches||navigator.standalone===true;
 function update(){button.hidden=Boolean(installed());if(installed()){help.hidden=true;button.setAttribute('aria-expanded','false');}}
 function showHelp(){help.hidden=false;button.setAttribute('aria-expanded','true');}
 window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();pending=event;update();});
 window.addEventListener('appinstalled',()=>{confirmed=true;pending=null;update();});
 standalone?.addEventListener?.('change',update);
 button.onclick=async()=>{
  if(busy||installed())return;
  if(!pending){showHelp();return;}
  const prompt=pending;pending=null;busy=true;button.disabled=true;
  try{
   await prompt.prompt();
   const choice=await prompt.userChoice;
   if(choice?.outcome!=='accepted')showHelp();
  }catch{showHelp();}
  finally{busy=false;button.disabled=false;update();}
 };
 document.getElementById('closeTeamInstallHelp').onclick=()=>{help.hidden=true;button.setAttribute('aria-expanded','false');button.focus();};
 update();
})();
