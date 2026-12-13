'use strict';
(()=>{
 const $=id=>document.getElementById(id),{el}=MFB;
 let snapshot=null,loading=false,generation=0,timer=null,wake=null,authorised=false;
 const dateLabel=value=>new Intl.DateTimeFormat('en-IN',{weekday:'long',day:'numeric',month:'short',timeZone:'Asia/Kolkata'}).format(new Date(value+'T12:00:00+05:30'));
 const dateShort=value=>new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',timeZone:'Asia/Kolkata'}).format(new Date(value+'T12:00:00+05:30'));
 const rupees=n=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2}).format(n/100);
 const apps=[['packing','Packing & billing'],['warehouse','Warehouse'],['bill-payments','Bill payments'],['phone-orders','Phone orders'],['availability','Availability'],['preparation','Preparation'],['consolidation','Farm consolidation'],['payments','Coins payments']];
 function clock(){const now=new Date();$('clock').textContent=new Intl.DateTimeFormat('en-IN',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Kolkata'}).format(now);$('today').textContent=new Intl.DateTimeFormat('en-IN',{weekday:'short',day:'numeric',month:'short',timeZone:'Asia/Kolkata'}).format(now);}
 function state(text,stale=false){$('connection').textContent=text;$('connection').classList.toggle('stale',stale);}
 function render(){
  const selected=snapshot.cycles.find(c=>c.date===$('cycle').value),g=selected||{orders:0,awaitingPacking:0,awaitingBill:0,ready:0,outForDelivery:0,delivered:0,estimatedValue:0,billedValue:0,billedOrders:0,deliveryIssues:0,completionPendingSync:0};
  $('deliveryTitle').textContent=selected?dateLabel(g.date):'No orders yet';$('deliverySubtitle').textContent=selected?g.orders+' orders · '+(g.orders-g.delivered)+' awaiting delivery':'Confirmed orders will appear here.';
  $('cycleLabel').textContent=selected&&g.date<snapshot.today?'PAST DELIVERY CYCLE':'DELIVERY CYCLE';$('estimatedValue').textContent=rupees(g.estimatedValue);$('billValue').textContent='Final bills '+rupees(g.billedValue)+' · '+g.billedOrders+' of '+g.orders+' orders billed';
  for(const id of ['awaitingPacking','awaitingBill','ready','delivered'])$(id).textContent=String(g[id]);$('totalOrders').textContent=String(g.orders);
  $('outForDelivery').textContent=snapshot.deliveryAvailable?String(g.outForDelivery):'—';$('roadCaption').textContent=snapshot.deliveryAvailable?'Delivery Console':'Connection unavailable';
  const warnings=[];if(snapshot.overdue)warnings.push(snapshot.overdue+' past-due orders still awaiting delivery');if(snapshot.undated)warnings.push(snapshot.undated+' orders need a delivery date');if(g.deliveryIssues)warnings.push(g.deliveryIssues+' delivery issues in this cycle');if(g.completionPendingSync)warnings.push(g.completionPendingSync+' completed deliveries awaiting Orders sync');
  $('attention').hidden=!warnings.length;$('attention').textContent=warnings.join(' · ');$('deliveryWarning').hidden=!snapshot.deliveryWarning;$('deliveryWarning').textContent=snapshot.deliveryWarning||'';
  $('history').replaceChildren();const history=snapshot.cycles.filter(c=>c.date<snapshot.today).slice(-5).reverse();$('historyEmpty').hidden=Boolean(history.length);
  for(const h of history){const row=el('tr'),date=el('td'),button=el('button',dateShort(h.date));button.type='button';button.setAttribute('aria-label','View delivery cycle '+h.date);button.onclick=()=>{$('cycle').value=h.date;render();};date.append(button);const billed=el('td',rupees(h.billedValue));if(h.billedOrders<h.orders)billed.append(el('small',h.billedOrders+'/'+h.orders+' billed'));row.append(date,el('td',String(h.orders)),el('td',h.delivered+'/'+h.orders),billed);$('history').append(row);}
  $('lastUpdated').textContent='Updated '+new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',second:'2-digit',timeZone:'Asia/Kolkata'}).format(new Date(snapshot.generatedAt))+' IST';
 }
 function shortcuts(){const menus=globalThis.MFBTeamAccess?.current?.menus||[];$('shortcuts').replaceChildren();for(const [path,label]of apps){if(!menus.includes(path))continue;const link=el('a',label);link.href='../'+path+'/';$('shortcuts').append(link);}if(snapshot?.deliveryConsoleUrl){const link=el('a','Delivery Console');link.href=snapshot.deliveryConsoleUrl;link.target='_blank';link.rel='noopener noreferrer';$('shortcuts').append(link);}}
 async function releaseWake(){if(wake){const old=wake;wake=null;await old.release().catch(()=>{});}}
 function clear(){authorised=false;generation++;snapshot=null;loading=false;clearInterval(timer);timer=null;$('work').hidden=true;$('refresh').disabled=false;$('cycle').replaceChildren();$('history').replaceChildren();$('shortcuts').replaceChildren();$('stayAwake').checked=false;releaseWake();}
 async function refresh(){
  if(loading||document.hidden)return;loading=true;const version=generation;$('refresh').disabled=true;$('status').textContent='Updating operations…';
  try{
   const data=await MFB.api('operationsDashboard');if(version!==generation)return;
   if(!data||!Array.isArray(data.cycles)||!data.today||!Number.isFinite(Date.parse(data.generatedAt)))throw Error('The Dashboard backend returned an incomplete response. Deploy the Dashboard fix.');
   snapshot=data;const previous=$('cycle').value;$('cycle').replaceChildren(...snapshot.cycles.map(c=>new Option(dateLabel(c.date),c.date)));$('cycle').value=snapshot.cycles.some(c=>c.date===previous)?previous:snapshot.defaultDate||'';$('cycle').disabled=!snapshot.cycles.length;
   render();shortcuts();$('work').hidden=false;$('googleLogin').hidden=true;$('logout').hidden=false;$('status').textContent='';state('Up to date');
  }catch(error){
   if(version!==generation)return;
   if(/access|authori[sz]|sign.?in|token|session|permission|expired/i.test(error.message)){clear();$('status').textContent=error.message+' Sign in again with an authorised account.';}
   else{const message=/Missing or invalid text field|operationsDashboard_ is not defined|OperationsDashboard.gs/i.test(error.message)?'Dashboard backend needs updating. Install Code.gs and OperationsDashboard.gs from the Dashboard fix package, then deploy a new version of the existing web app.':error.message+' Use Refresh to try again.';$('status').textContent=message;state(snapshot?'Update failed · showing last received data':'Dashboard not loaded',true);}
  }finally{if(version===generation){loading=false;$('refresh').disabled=false;}}
 }
 async function acquireWake(){
  if(!$('stayAwake').checked||document.hidden||!snapshot||wake)return;
  try{const version=generation,lock=await navigator.wakeLock.request('screen');if(version!==generation||!snapshot||!$('stayAwake').checked){await lock.release();return;}wake=lock;lock.addEventListener('release',()=>{if(wake===lock)wake=null;});}
  catch{$('stayAwake').checked=false;$('status').textContent='The screen could not be kept awake. Check your tablet display settings.';}
 }
 $('stayAwake').disabled=!navigator.wakeLock;$('stayAwake').parentElement.title=navigator.wakeLock?'Keep this screen on while the dashboard is visible':'Wake lock is unavailable in this browser';
 $('stayAwake').onchange=()=>{$('stayAwake').checked?acquireWake():releaseWake();};
 $('fullscreen').hidden=!document.documentElement.requestFullscreen;
 $('fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{$('status').textContent='Full-screen mode is unavailable. Open the dashboard from its home-screen icon.';}};
 document.addEventListener('fullscreenchange',()=>{$('fullscreen').textContent=document.fullscreenElement?'Exit full screen':'Full screen';});
 $('refresh').onclick=refresh;$('cycle').onchange=()=>{if(snapshot)render();};
 $('logout').onclick=()=>{clear();MFB.signout();$('logout').hidden=true;$('googleLogin').hidden=false;$('status').textContent='Signed out.';};
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){acquireWake();if(authorised&&(!snapshot||Date.now()-new Date(snapshot.generatedAt).getTime()>=60000))refresh();}});
 window.addEventListener('offline',()=>state('Offline · showing last received data',true));window.addEventListener('online',()=>{if(authorised)refresh();});
 if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js',{scope:'./'}).catch(()=>{});
 clock();setInterval(clock,1000);
 MFB.auth(async()=>{generation++;authorised=true;clearInterval(timer);timer=setInterval(()=>{if(authorised&&!document.hidden&&navigator.onLine!==false)refresh();},60000);await refresh();},clear);
})();
