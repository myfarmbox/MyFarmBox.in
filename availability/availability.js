"use strict";
(()=>{const $=id=>document.getElementById(id),{el}=MFB;let products=[],drafts=[],current=null,busy=false,dirty=false,category='all',savedPayload='';
const changes=()=>current?.payload.changes||[];
function categoryKey(p){return String(p.category||'Uncategorised').trim().toLowerCase();}
function categoryMenu(){const names=new Map();for(const p of products)names.set(categoryKey(p),p.category||'Uncategorised');if(category!=='all'&&!names.has(category))category='all';$('categories').replaceChildren();for(const [key,label] of [['all','All categories'],...names]){const option=el('option',label);option.value=key;$('categories').append(option);}$('categories').value=category;}
const selected=p=>changes().find(c=>c.id===p.id)||p;
function say(t){$('editorStatus').textContent=t;}
function render(){if(!current)return;$('editor').hidden=false;const frozen=busy||current.status!=='Draft';
 $('draftState').textContent=current.status+' · '+changes().length+' pending product changes'+(dirty?' · Unsaved':'');
 $('save').disabled=frozen||!changes().length;$('submit').disabled=busy||!changes().length||!['Draft','Applying'].includes(current.status);
 $('submit').textContent=current.status==='Applying'?'Check & finish update':dirty?'Save & submit':'Review & apply';
 const q=$('search').value.trim().toLowerCase(),market=$('market').value;$('products').replaceChildren();let count=0,previousCategory='';
 for(const p of products){const c=selected(p),changed=changes().some(x=>x.id===p.id);if(category!=='all'&&categoryKey(p)!==category)continue;
  if(q&&!p.name.toLowerCase().includes(q)&&!p.id.toLowerCase().includes(q)||market==='changed'&&!changed||market==='in'&&!(c.in&&p.active&&p.inListed!==false)||market==='sg'&&!(c.sg&&p.active&&p.sgListed!==false))continue;
  count++;if(previousCategory!==categoryKey(p)){previousCategory=categoryKey(p);$('products').append(el('h2',p.category||'Uncategorised','availability-category-heading'));}
  const box=el('article',undefined,'availability-product'+(changed?' changed':'')),name=el('div',undefined,'availability-name');
  name.append(el('h3',p.name),el('small',p.id+(changed?' · Pending':'')));box.append(name);
  const switches=el('div',undefined,'market-switches');
  for(const [key,label] of [['in','IN'],['sg','SG']]){
   const listed=p[key==='in'?'inListed':'sgListed']!==false,usable=p.active&&listed;
   const group=el('fieldset',undefined,'market-status'),legend=el('legend',label);
   group.append(legend);const currentOn=Boolean(usable&&p[key]);
   group.append(el('span','Current: '+(currentOn?'Active':'Inactive'),'current-state '+(currentOn?'is-active':'is-inactive')));
   const options=el('div',undefined,'radio-options');
   for(const [value,text] of [[true,'Active'],[false,'Inactive']]){
    const line=el('label',undefined,'status-option '+(value?'active-option':'inactive-option'));
    const input=el('input');input.type='radio';input.name='status-'+p.id+'-'+key;input.value=value?'active':'inactive';input.checked=Boolean(usable&&c[key])===value;
    input.disabled=frozen||!usable;input.setAttribute('aria-label',p.name+' '+label+' '+text);
    input.onchange=()=>{if(!input.checked)return;const change={id:p.id,in:c.in,sg:c.sg,beforeEnabled:changed?c.beforeEnabled:{in:p.in,sg:p.sg},before:changed?c.before:p.before};change[key]=value;current.payload.changes=changes().filter(x=>x.id!==p.id);if(change.in!==p.in||change.sg!==p.sg)current.payload.changes.push(change);dirty=JSON.stringify(current.payload)!==savedPayload;render();};
    line.append(input,el('span',text));options.append(line);
   }
   group.append(options);if(!usable)group.append(el('small',!listed?'Not listed':'Globally inactive','market-unavailable'));switches.append(group);
  }
  box.append(switches);$('products').append(box);
 }
 $('productCount').textContent=count+' products shown';if(!count)$('products').append(el('p','No matching products.'));
}

function resume(d){if(busy)return;if(dirty&&!confirm('Discard unsaved changes?'))return;current=JSON.parse(JSON.stringify(d));dirty=false;savedPayload=JSON.stringify(current.payload);say(d.status==='Applied'?'Applied to master. Refresh the storefronts to check visibility.':'');render();}
async function boot(){try{const result=await MFB.api('teamAvailabilityBoot');products=result.products.sort((a,b)=>categoryKey(a).localeCompare(categoryKey(b))||a.name.localeCompare(b.name));categoryMenu();drafts=result.drafts;$('drafts').replaceChildren();for(const d of drafts){const b=el('button',d.payload.changes.length+' products · '+d.status+' · '+d.at.slice(0,16));b.onclick=()=>resume(d);$('drafts').append(b);}if(!drafts.length)$('drafts').append(el('p','No saved product updates.'));$('work').hidden=false;$('googleLogin').hidden=true;$('logout').hidden=false;$('status').textContent='Current status is shown below. Select changes, then save or submit.';if(!current){current={id:'PRODUCT-'+crypto.randomUUID(),version:0,status:'Draft',payload:{schema:'availability-v2',changes:[]}};savedPayload=JSON.stringify(current.payload);}render();}catch(e){$('status').textContent=e.message;}}
$('newDraft').onclick=()=>resume({id:'PRODUCT-'+crypto.randomUUID(),version:0,status:'Draft',payload:{schema:'availability-v2',changes:[]}});
$('categories').onchange=()=>{category=$('categories').value;render();};$('search').oninput=render;$('market').onchange=render;
$('save').onclick=async()=>{if(busy)return;busy=true;render();try{const result=await MFB.api('teamAvailabilitySave',{id:current.id,version:current.version,payload:current.payload});current={...current,...result};dirty=false;savedPayload=JSON.stringify(current.payload);say('Saved for later. Product master unchanged.');await boot();}catch(e){say(e.message);}finally{busy=false;render();}};
$('submit').onclick=async()=>{if(dirty||!current.version){await $('save').onclick();if(dirty||!current.version||busy)return;}$('reviewItems').replaceChildren();for(const c of changes())$('reviewItems').append(el('p',(products.find(p=>p.id===c.id)?.name||c.id)+' · India '+(c.in?'ON':'OFF')+' · Singapore '+(c.sg?'ON':'OFF')));$('review').showModal();};$('cancelReview').onclick=()=>$('review').close();
$('confirmSubmit').onclick=async()=>{if(busy)return;$('review').close();busy=true;render();try{const result=await MFB.api('teamAvailabilitySubmit',{id:current.id,version:current.version});current={...current,...result};say('Applied to the master. Check IN and SG storefront visibility after refresh.');await boot();}catch(e){say(e.message+' Refresh saved updates before retrying.');await boot();}finally{busy=false;render();}};
$('refresh').onclick=async()=>{await boot();render();};$('demoLogin').onclick=boot;$('logout').onclick=()=>{if(busy)return;MFB.signout();location.reload();};MFB.auth(boot);
})();