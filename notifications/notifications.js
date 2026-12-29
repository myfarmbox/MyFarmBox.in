'use strict';
(() => {
 const $=id=>document.getElementById(id),request=(path,data)=>MFB.notificationRequest('/admin/'+path,data),date=new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit',timeZone:'Asia/Kolkata'});
 let initialized=false,members=0,ready=false,pending=null,sending=false,requestId=crypto.randomUUID(),testId=null;
 const text=(tag,value)=>{const n=document.createElement(tag);n.textContent=value;return n;};
 function content(channel=$('channel').value){return {requestId,title:$('title').value,body:$('message').value,url:$('destination').value,channel,hours:Number($('hours').value),cutoff:$('cutoff').checked};}
 function preview(){
  $('previewTitle').textContent=$('title').value||'A little harvest reminder 🌿';$('previewBody').textContent=$('message').value||'Your message will appear here.';
  $('titleCount').textContent=$('title').value.length+' / 80';$('bodyCount').textContent=$('message').value.length+' / 240';$('hours').disabled=$('cutoff').checked;
  requestId=crypto.randomUUID();testId=null;
 }
 $('composer').addEventListener('input',preview);$('composer').addEventListener('change',preview);
 $('template').onclick=()=>{$('title').value='A little harvest reminder 🌿';$('message').value='Orders close today at 7 PM. Add your favourites so we can plan your harvest.';$('destination').value='/products/';$('cutoff').checked=true;preview();};
 function renderHistory(rows){
  const box=$('history');box.replaceChildren();if(!rows.length){box.append(text('p','Your sent notifications will appear here.'));return;}
  for(const row of rows){const a=document.createElement('article');a.append(text('strong',row.title),text('p',row.body),text('small',date.format(row.created)+' IST · '+(row.channel==='test'?'Test device':row.channel==='both'?'Website + phones':row.channel==='website'?'Website':'Phones')+' · '+(row.expires>Date.now()?'Expires '+date.format(row.expires)+' IST':'Expired / stopped')));
   if(row.total){const counts=text('div',`${row.total} devices · ${row.accepted||0} accepted · ${row.pending||0} pending · ${row.failed||0} failed · ${row.uncertain||0} unconfirmed`);counts.className='counts';a.append(counts);}
   if(row.expires>Date.now()){const stop=text('button','Stop this notification');stop.type='button';stop.className='secondary';stop.onclick=async()=>{stop.disabled=true;try{await request('stop',{id:row.id});await load();}catch(e){$('sendStatus').textContent=e.message;stop.disabled=false;}};a.append(stop);}box.append(a);
  }
 }
 async function load(){
  try{if(!initialized){await request('setup');initialized=true;}const result=await request('status');ready=result.ready;members=result.members;$('subscribers').textContent=String(members);$('serviceState').textContent=ready?'Notification sender ready':'Notification sender awaiting setup';renderHistory(result.history);$('review').disabled=!ready;$('test').disabled=!ready;}
  catch(e){ready=false;$('review').disabled=true;$('test').disabled=true;$('serviceState').textContent='Sender unavailable';$('sendStatus').textContent=e.message;}
 }
 MFB.auth(async()=>{if(window.MFBTeamAccess?.current?.owner!==true)return;$('work').hidden=false;$('googleLogin').hidden=true;$('logout').hidden=false;$('status').textContent='';await load();});
 $('logout').onclick=async()=>{await MFB.signout();location.reload();};$('refresh').onclick=load;
 $('enableTest').onclick=async()=>{const out=$('testStatus');try{await MFBNotifications.enable(true);out.textContent='This device is ready for test notifications.';}catch(e){out.textContent=e.message;}};
 $('test').onclick=async()=>{
  if(!$('composer').reportValidity())return;$('test').disabled=true;
  try{if(!await MFBNotifications.subscribed())throw Error('Enable notifications on this device first.');testId??=crypto.randomUUID();await request('publish',{...content('test'),requestId:testId,...MFBNotifications.device()});$('testStatus').textContent='Test queued for this device. Check your phone or browser notifications.';await load();}catch(e){$('testStatus').textContent=e.message;}finally{$('test').disabled=!ready;}
 };
 $('composer').onsubmit=e=>{
  e.preventDefault();if(!ready||sending)return;pending=content();
  if(pending.channel!=='website'&&!members){$('sendStatus').textContent='No member devices have opted in yet. Choose Website visitors or send a test to your own device.';return;}
  if(pending.cutoff){const now=new Date(Date.now()+330*60000);if(![1,4].includes(now.getUTCDay())||now.getUTCHours()>=19){$('sendStatus').textContent='Today is outside the Monday / Thursday cutoff reminder window. Edit this as a custom update, or send it on the next cutoff day.';return;}}
  $('confirmHeadline').textContent=pending.title;$('confirmBody').textContent=pending.body;$('confirmAudience').textContent=pending.channel==='website'?'This will appear on the website.':pending.channel==='both'?`This will appear on the website and be sent to ${members} opted-in member devices.`:`This will be sent to ${members} opted-in member devices.`;
  $('confirmExpiry').textContent=pending.cutoff?'Expires today at 7 PM IST.':`Active for ${pending.hours} hours.`;$('confirmStatus').textContent='';$('confirmation').showModal();
 };
 $('back').onclick=()=>{if(!sending)$('confirmation').close();};$('confirmation').addEventListener('cancel',e=>{if(sending)e.preventDefault();});
 $('send').onclick=async()=>{
  if(!pending||sending)return;sending=true;$('send').disabled=$('back').disabled=true;$('confirmStatus').textContent='Sending…';
  try{await request('publish',pending);$('confirmation').close();$('sendStatus').textContent=pending.channel==='website'?'Published on the website.': 'Notification queued. See Recent notifications for the send status.';pending=null;requestId=crypto.randomUUID();await load();}
  catch(e){$('confirmStatus').textContent=e.message+' You can retry this same send safely.';}
  finally{sending=false;$('send').disabled=$('back').disabled=false;}
 };
 document.addEventListener('mfb:team-access',e=>{if(!e.detail?.allowed){$('confirmation').close();pending=null;}});
 preview();
})();
