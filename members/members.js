"use strict";
(() => {
 const $=id=>document.getElementById(id),{el}=MFB;
 let searchVersion=0,profileVersion=0,selected='',signedOut=false,listQuery='',listOffset=0,listMore=false,listFilters=null;
 const money=n=>typeof n==='number'&&Number.isFinite(n)?(n>0?'+':n<0?'−':'')+new Intl.NumberFormat('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2}).format(Math.abs(n)/100):'Not established';
 const date=s=>s&&Number.isFinite(Date.parse(s))?new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeZone:'Asia/Kolkata'}).format(new Date(s)):'—';
 function detail(root,title,values){const box=el('section',undefined,'member-detail');box.append(el('h3',title));values.forEach(v=>box.append(el('p',v)));root.append(box);}
 async function open(id){
  window.MFBCoinsReminder?.close();const version=++profileVersion;selected=id;$('profile').replaceChildren(el('p','Loading member…'));
  document.querySelectorAll('.member-result').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.id===id)));
  try{
   const m=await MFB.api('staffMemberProfile',{memberId:id});if(signedOut||version!==profileVersion)return;
   const root=$('profile');root.replaceChildren(el('p','TEAM VIEW · READ ONLY','readonly'),el('h2',m.name),el('p',m.id+' · '+(m.active?'Active':'Inactive')+(m.accountStatus?' · '+m.accountStatus:'')));
   const metrics=el('div',undefined,'member-metrics');[['MFB Coins',m.openingReady?money(m.coins):'Not established'],['Bags with member',m.bagsWithMember??'Not recorded'],['Waste collection',m.wasteCollection??'Not recorded']].forEach(([label,value])=>{const box=el('div');box.append(el('span',label),el('strong',String(value)));metrics.append(box);});root.append(metrics);
   detail(root,'Contact & delivery',[m.memberEmail||'Email not recorded',m.phone||'Phone not recorded',m.alternateNumber?'Alternate: '+m.alternateNumber:'Alternate number not recorded',m.address||'Address not recorded',m.landmark?'Landmark: '+m.landmark:'Landmark not recorded']);
   if(m.coordinates){const a=el('a','Open delivery pin in Google Maps');a.href='https://www.google.com/maps?q='+encodeURIComponent(m.coordinates.lat+','+m.coordinates.lng);a.target='_blank';a.rel='noopener noreferrer';root.append(a);}
   detail(root,'WhatsApp updates',[m.whatsapp?.enabled?'Opted in for the saved contact number':'Not opted in for the saved contact number']);
   window.MFBCoinsReminder?.render(root,m,()=>!signedOut&&selected===id&&version===profileVersion);
   const history=el('div');root.append(history);MFBHistory.render(history,m.orders||[],m.source);
   const block=el('details');block.append(el('summary','Coins transactions ('+(m.transactions||[]).length+')'));const wrap=el('div',undefined,'table-scroll'),table=el('table'),head=el('thead'),tr=el('tr');['Date','Type / reference','Order','Coins change'].forEach(t=>tr.append(el('th',t)));head.append(tr);table.append(head);const body=el('tbody');
   (m.transactions||[]).forEach(t=>{const row=el('tr');row.append(el('td',date(t.at)),el('td',t.type+(t.reference?' · '+t.reference:'')+(t.reason?' · '+t.reason:'')),el('td',t.order||'—'),el('td',money(t.change)));body.append(row);});table.append(body);wrap.append(table);block.append(wrap);root.append(block);
  }catch(e){if(!signedOut&&version===profileVersion)$('profile').replaceChildren(el('p',e.message));}
 }
 function renderList(result){
  listOffset=result.offset||0;listMore=Boolean(result.more);const total=result.total??result.members.length;
  $('searchStatus').textContent=total?((listOffset+1)+'–'+(listOffset+result.members.length)+' of '+total+' members'+(listQuery?' matching your search.':'.')):'No members match these filters.';
  $('results').replaceChildren();
  $('cycleNote').textContent=result.completedCycles?.length?'Last 3 completed delivery dates: '+result.completedCycles.map(date).join(' · ')+'. Orders since '+date(result.activitySince)+' count as recent, including new orders. Cancelled orders are excluded. Members with missing order dates are excluded from the no-recent-orders filter.':'';
  for(const m of result.members){const b=el('button',undefined,'member-result');b.type='button';b.dataset.id=m.id;b.setAttribute('aria-pressed',String(selected===m.id));b.append(el('strong',m.name),el('small',m.id+' · '+(m.active?'Active':'Inactive')),el('small',m.phone||'Phone not recorded'),el('small','Coins: '+money(m.coins)+' · Bags: '+(m.bags??'Not recorded')),el('small',m.purchaseState==='never'?'Never ordered':m.lastOrder?'Last order: '+date(m.lastOrder):'Order date not recorded'));b.onclick=()=>open(m.id);$('results').append(b);}
  $('previousMembers').disabled=listOffset===0;$('nextMembers').disabled=!listMore;
 }
 function filters(){return {active:$('filterActive').checked,inactive:$('filterInactive').checked,bags:$('filterBags').value,balance:$('filterBalance').value,activity:$('filterActivity').value};}
 async function list(query='',offset=0,initial=false,preservedFilters=null){
  const version=++searchVersion;listQuery=query;listFilters=preservedFilters||filters();
  $('searchStatus').textContent=query?'Searching…':'Loading members…';$('previousMembers').disabled=true;$('nextMembers').disabled=true;$('results').replaceChildren();
  try{const result=await MFB.api('staffMemberSearch',{query,browse:true,offset,filters:listFilters});if(signedOut||version!==searchVersion)return;
   renderList(result);
   if(initial){$('work').hidden=false;$('googleLogin').hidden=true;$('logout').hidden=false;$('status').textContent='Select a member, search, or add a new member.';}
  }catch(e){if(!signedOut&&version===searchVersion){$('searchStatus').textContent=e.message;if(initial){$('work').hidden=true;$('status').textContent=e.message;}}}
 }
 function search(event){event?.preventDefault();const query=$('search').value.trim();if(query.length===1){$('searchStatus').textContent='Type at least 2 characters, or clear the search to see all members.';return;}return list(query);}
 async function load(){signedOut=false;$('status').textContent='Loading team member list…';await list('',0,true);}
 $('searchForm').onsubmit=search;$('demoLogin').onclick=load;
 $('showAll').onclick=()=>{$('search').value='';list('');};
 $('search').addEventListener('search',()=>{if(!$('search').value.trim())list('');});
 $('previousMembers').onclick=()=>list(listQuery,Math.max(0,listOffset-30),false,listFilters);
 $('nextMembers').onclick=()=>{if(listMore)list(listQuery,listOffset+30,false,listFilters);};
 for(const id of ['filterActive','filterInactive','filterBags','filterBalance','filterActivity'])$(id).onchange=()=>list(listQuery);
 $('resetFilters').onclick=()=>{$('filterActive').checked=true;$('filterInactive').checked=false;$('filterBags').value='name';$('filterBalance').value='all';$('filterActivity').value='all';$('search').value='';list('');};
 $('logout').onclick=()=>{window.MFBCoinsReminder?.close();signedOut=true;searchVersion++;profileVersion++;selected='';$('work').hidden=true;$('results').replaceChildren();$('profile').replaceChildren();$('search').value='';MFB.signout();location.reload();};
 document.addEventListener('mfb:member-created',event=>{if(signedOut)return;list('',0,false);open(event.detail.id);});
 MFB.auth(load);
})();
