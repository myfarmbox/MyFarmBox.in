"use strict";
(()=>{const $=id=>document.getElementById(id),{el}=MFB;let products=[],drafts=[],current=null,busy=false,dirty=false,category='all',savedPayload='';
const changes=()=>current?.payload.changes||[];
function categoryName(p){return String(p.collection||p.category||'Uncategorised').trim()||'Uncategorised';}
function categoryKey(p){return categoryName(p).toLowerCase();}
function categoryMenu(){const names=new Map();for(const p of products)names.set(categoryKey(p),categoryName(p));if(category!=='all'&&!names.has(category))category='all';$('categories').replaceChildren();for(const [key,label] of [['all','All categories'],...names]){const option=el('option',label);option.value=key;$('categories').append(option);}$('categories').value=category;}
const effective=(p,key)=>Boolean(p.active&&p[key]&&p[key==='in'?'inListed':'sgListed']!==false);
const selected=p=>changes().find(c=>c.id===p.id)||{...p,in:effective(p,'in'),sg:effective(p,'sg')};
function say(t){$('editorStatus').textContent=t;}
function renderCounts(){
 const groups=new Map(),total={name:'Total',count:0,inActive:0,inInactive:0,sgActive:0,sgInactive:0};
 for(const p of products){const key=categoryKey(p);if(!groups.has(key))groups.set(key,{name:categoryName(p),count:0,inActive:0,inInactive:0,sgActive:0,sgInactive:0});
  for(const row of [groups.get(key),total]){row.count++;for(const market of ['in','sg']){const active=Boolean(p.active&&p[market]&&p[market==='in'?'inListed':'sgListed']!==false);row[market+(active?'Active':'Inactive')]++;}}
 }
 function cell(row,key){const td=el('td'),active=el('span',String(row[key+'Active']),'count-active'),inactive=el('span',String(row[key+'Inactive']),'count-inactive');active.setAttribute('aria-label',row[key+'Active']+' active');inactive.setAttribute('aria-label',row[key+'Inactive']+' inactive');td.append(active,el('span',' / '),inactive);return td;}
 function tr(row,key){const item=el('tr',undefined,key===category?'selected-collection':'');const label=el('th',row.name);label.setAttribute('scope','row');item.append(label,el('td',String(row.count)),cell(row,'in'),cell(row,'sg'));return item;}
 $('countsBody').replaceChildren(...[...groups].map(([key,row])=>tr(row,key)));$('countsTotal').replaceChildren(tr(total,'total'));
 $('countsHeading').textContent='Saved availability · '+total.count+' products';
}
function render(){if(!current)return;renderCounts();$('editor').hidden=false;const frozen=busy||current.status!=='Draft';
 $('draftState').textContent=current.status+' · '+changes().length+' pending product changes'+(dirty?' · Unsaved':'');
 $('save').disabled=frozen||!changes().length;$('submit').disabled=busy||!changes().length||!['Draft','Applying'].includes(current.status);
 $('submit').textContent=current.status==='Applying'?'Check & finish update':dirty?'Save & submit':'Submit & update sheet';
 const q=$('search').value.trim().toLowerCase(),market=$('market').value;$('products').replaceChildren();let count=0,previousCategory='';
 for(const p of products){const c=selected(p),changed=changes().some(x=>x.id===p.id);if(category!=='all'&&categoryKey(p)!==category)continue;
  if(q&&!p.name.toLowerCase().includes(q)&&!p.id.toLowerCase().includes(q)||market==='changed'&&!changed||market==='in'&&!(c.in&&p.active&&p.inListed!==false)||market==='sg'&&!(c.sg&&p.active&&p.sgListed!==false))continue;
  count++;if(previousCategory!==categoryKey(p)){previousCategory=categoryKey(p);$('products').append(el('h2',categoryName(p),'availability-category-heading'));}
  const box=el('article',undefined,'availability-product'+(changed?' changed':'')),name=el('div',undefined,'availability-name');
  name.append(el('h3',p.name),el('small',p.id+(changed?' · Pending':'')));box.append(name);
  const switches=el('div',undefined,'market-switches');
  for(const [key,label] of [['in','IN'],['sg','SG']]){
   const listed=p[key==='in'?'inListed':'sgListed']!==false,usable=p.active;
   const group=el('fieldset',undefined,'market-status'),legend=el('legend',label);
   group.append(legend);const currentOn=effective(p,key);
   group.append(el('span','Current: '+(currentOn?'Active':'Inactive'),'current-state '+(currentOn?'is-active':'is-inactive')));
   const options=el('div',undefined,'radio-options');
   for(const [value,text] of [[true,'Active'],[false,'Inactive']]){
    const line=el('label',undefined,'status-option '+(value?'active-option':'inactive-option'));
    const input=el('input');input.type='radio';input.name='status-'+p.id+'-'+key;input.value=value?'active':'inactive';input.checked=Boolean(c[key])===value;
    input.disabled=frozen||!usable;input.setAttribute('aria-label',p.name+' '+label+' '+text);
    input.onchange=()=>{if(!input.checked)return;const change={id:p.id,in:c.in,sg:c.sg,editIn:false,editSg:false,beforeListing:changed?c.beforeListing:p.beforeListing,beforeEnabled:changed?c.beforeEnabled:{in:p.in,sg:p.sg},before:changed?c.before:p.before};change[key]=value;change.editIn=change.in!==effective(p,'in');change.editSg=change.sg!==effective(p,'sg');current.payload.changes=changes().filter(x=>x.id!==p.id);if(change.editIn||change.editSg)current.payload.changes.push(change);dirty=JSON.stringify(current.payload)!==savedPayload;render();};
    line.append(input,el('span',text));options.append(line);
   }
   group.append(options);if(!listed)group.append(el('small','Active will also enable this market listing.','market-unavailable'));if(!usable)group.append(el('small',!listed?'Not listed':'Globally inactive','market-unavailable'));switches.append(group);
  }
  box.append(switches);$('products').append(box);
 }
 $('productCount').textContent=count+' products shown';if(!count)$('products').append(el('p','No matching products.'));
}

function resume(d){if(busy)return;if(dirty&&!confirm('Discard unsaved changes?'))return;current=JSON.parse(JSON.stringify(d));dirty=false;savedPayload=JSON.stringify(current.payload);say(d.status==='Applied'?'Applied to master. Refresh the storefronts to check visibility.':'');render();}
async function boot(){try{const result=await MFB.api('teamAvailabilityBoot');if(result.availabilityVersion!==3)throw new Error('Availability backend is outdated. Deploy the updated TeamAvailability.gs to the existing web app used by Cloudflare.');products=result.products.sort((a,b)=>categoryKey(a).localeCompare(categoryKey(b))||a.name.localeCompare(b.name));categoryMenu();drafts=result.drafts;$('drafts').replaceChildren();for(const d of drafts){const b=el('button',d.payload.changes.length+' products · '+d.status+' · '+d.at.slice(0,16));b.onclick=()=>resume(d);$('drafts').append(b);}if(!drafts.length)$('drafts').append(el('p','No saved product updates.'));$('work').hidden=false;$('googleLogin').hidden=true;$('logout').hidden=false;$('status').textContent='Current status is shown below. Select changes, then save or submit.';if(!current){current={id:'PRODUCT-'+crypto.randomUUID(),version:0,status:'Draft',payload:{schema:'availability-v3',changes:[]}};savedPayload=JSON.stringify(current.payload);}render();return true;}catch(e){$('status').textContent=e.message;return false;}}
$('newDraft').onclick=()=>resume({id:'PRODUCT-'+crypto.randomUUID(),version:0,status:'Draft',payload:{schema:'availability-v3',changes:[]}});
$('categories').onchange=()=>{category=$('categories').value;render();};$('search').oninput=render;$('market').onchange=render;
$('save').onclick=async()=>{if(busy)return;busy=true;render();try{const result=await MFB.api('teamAvailabilitySave',{id:current.id,version:current.version,payload:current.payload});current={...current,...result};dirty=false;savedPayload=JSON.stringify(current.payload);say('Draft saved only. To change the sheet, choose Submit & update sheet and confirm.');await boot();}catch(e){say(e.message);}finally{busy=false;render();}};
$('submit').onclick=async()=>{if(dirty||!current.version){await $('save').onclick();if(dirty||!current.version||busy)return;}$('reviewItems').replaceChildren();for(const c of changes())$('reviewItems').append(el('p',(products.find(p=>p.id===c.id)?.name||c.id)+(c.editIn?' · IN '+(c.in?'Active (enable listing)':'Inactive'):'')+(c.editSg?' · SG '+(c.sg?'Active (enable listing)':'Inactive'):'')));$('review').showModal();};$('cancelReview').onclick=()=>$('review').close();
$('confirmSubmit').onclick=async()=>{if(busy)return;$('review').close();busy=true;render();try{const result=await MFB.api('teamAvailabilitySubmit',{id:current.id,version:current.version});current={...current,...result};if(result.verified!==true)throw new Error('The backend did not confirm the sheet write. Refresh before retrying.');current=null;dirty=false;savedPayload='';const refreshed=await boot();say(refreshed?'Verified: Products_3.0 updated in Available_IN (P) / Available_SG (T). Current statuses and totals have been refreshed.':'Verified: Products_3.0 updated in Available_IN (P) / Available_SG (T). Refresh to reload current statuses.');}catch(e){say(e.message+' Refresh saved updates before retrying.');await boot();}finally{busy=false;render();}};
$('refresh').onclick=async()=>{await boot();render();};$('demoLogin').onclick=boot;$('logout').onclick=()=>{if(busy)return;MFB.signout();location.reload();};MFB.auth(boot);
})();