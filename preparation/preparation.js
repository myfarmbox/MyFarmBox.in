'use strict';
(()=>{
 const $=id=>document.getElementById(id),{el}=MFB;let products=[],working=false;
 function render(){
  const states=[];const q=$('search').value.trim().toLowerCase(),collection=$('collection').value,shown=products.filter(p=>(!collection||p.category===collection)&&(`${p.name} ${p.id}`).toLowerCase().includes(q));
  $('counts').textContent=shown.length+' products shown · '+products.filter(p=>p.preparation.peeled||p.preparation.chopped).length+' enabled in total';$('products').replaceChildren();
  for(const p of shown){
   const card=el('article',undefined,'prep-card');card.append(el('h2',p.name),el('small',p.category+' · '+p.id));
   const fields=el('div',undefined,'prep-fields'),mode=el('select');for(const value of ['None','Skin Peeled','Skin Peeled, Chopped']){const o=el('option',value);o.value=value;mode.append(o);}mode.value=p.preparation.chopped?'Skin Peeled, Chopped':p.preparation.peeled?'Skin Peeled':'None';
   const peel=el('input'),chop=el('input');for(const input of [peel,chop]){input.type='number';input.min='0';input.max='100000';input.step='0.01';}
   peel.value=String((p.preparation.peelRate||0)/100);chop.value=String((p.preparation.chopRate||0)/100);
   for(const [text,input] of [['Offer preparation',mode],['Skin Peeled · ₹/kg',peel],['Chopped · ₹/kg',chop]]){const label=el('label',text);label.append(input);fields.append(label);}card.append(fields);
   const save=el('button','Save product settings'),note=el('span',p.preparation.error||'','save-note');note.setAttribute('role','status');card.append(save,note);
   function state(){peel.disabled=working||mode.value==='None';chop.disabled=working||mode.value!=='Skin Peeled, Chopped';mode.disabled=save.disabled=working;}
   mode.onchange=state;states.push(state);state();
   save.onclick=async()=>{
    if(working)return;const a=Number(peel.value),b=Number(chop.value),enabled=mode.value!=='None',chopped=mode.value==='Skin Peeled, Chopped';
    if(!Number.isFinite(a)||!Number.isFinite(b)||a<0||b<0||a>100000||b>100000||(enabled&&a<=0)||(chopped&&b<=a)||Math.abs(a*100-Math.round(a*100))>1e-6||Math.abs(b*100-Math.round(b*100))>1e-6){note.textContent='Use rates with up to 2 decimals. Chopped must be higher than peeling.';return;}
    working=true;document.querySelectorAll('#work button,#work input,#work select').forEach(n=>n.disabled=true);note.textContent='Saving to Products_3.0…';
    try{const result=await MFB.api('teamAvailabilitySave',{mode:'preparation',id:p.id,before:p.before,options:mode.value,peelRate:a,chopRate:b});p.preparation=result.preparation;p.before=result.before;note.textContent='Saved in Products_3.0. Applies to new orders.';$('counts').textContent=shown.length+' products shown · '+products.filter(p=>p.preparation.peeled||p.preparation.chopped).length+' enabled in total';}
    catch(error){note.textContent=error.message;}
    finally{working=false;document.querySelectorAll('#work button,#work input,#work select').forEach(n=>n.disabled=false);states.forEach(f=>f());}
   };$('products').append(card);
  }
 }
 async function boot(){if(working)return;try{$('status').textContent='Loading preparation settings…';const result=await MFB.api('teamAvailabilityBoot',{mode:'preparation'});if(result.preparationVersion!==1)throw Error('Deploy the preparation backend update first.');products=result.products;const selected=$('collection').value;$('collection').replaceChildren(new Option('All collections',''),...[...new Set(products.map(p=>p.category))].sort().map(v=>new Option(v,v)));$('collection').value=selected;$('work').hidden=false;$('googleLogin').hidden=true;$('logout').hidden=false;$('status').textContent='Choose products and save their service rates.';render();}catch(error){$('status').textContent=error.message;}}
 $('search').oninput=render;$('collection').onchange=render;$('refresh').onclick=boot;$('demoLogin').onclick=boot;$('logout').onclick=()=>{if(working)return;MFB.signout();location.reload();};MFB.auth(boot);
})();
