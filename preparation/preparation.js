'use strict';
(()=>{
 const $=id=>document.getElementById(id),{el}=MFB;let products=[],working=false;
 const active=p=>p.options!=='None'&&(p.inEnabled||p.sgEnabled);
 function counts(shown){$('counts').textContent=shown.length+' products shown · IN '+products.filter(p=>active(p)&&p.inEnabled).length+' enabled · SG '+products.filter(p=>active(p)&&p.sgEnabled).length+' enabled';}
 function render(){
  const states=[],q=$('search').value.trim().toLowerCase(),collection=$('collection').value,shown=products.filter(p=>(!collection||p.category===collection)&&(`${p.name} ${p.id}`).toLowerCase().includes(q));counts(shown);$('products').replaceChildren();
  for(const p of shown){
   const card=el('article',undefined,'prep-card');card.append(el('h2',p.name),el('small',p.category+' · '+p.id));
   const mode=el('input');mode.type='checkbox';mode.checked=p.enabled??p.options!=='None';mode.setAttribute('aria-label',p.name+' Enable preparation');const modeLabel=el('label','Enable preparation','market-toggle');modeLabel.append(mode);card.append(modeLabel);
   const controls=[];
   for(const [market,currency,config,enabled] of [['IN','₹',p.preparation,p.inEnabled],['SG','S$',p.preparationSG,p.sgEnabled]]){
    const field=el('fieldset',undefined,'prep-market'),legend=el('legend',market==='IN'?'India · INR':'Singapore · SGD'),switchLabel=el('label',undefined,'market-toggle'),toggle=el('input');toggle.type='checkbox';toggle.checked=Boolean(enabled);toggle.setAttribute('aria-label',market+' preparation available');switchLabel.append(toggle,el('span','Preparation available'));
    const grid=el('div',undefined,'prep-fields'),peel=el('input'),chop=el('input');for(const input of [peel,chop]){input.type='number';input.inputMode='decimal';input.min='0';input.max='100000';input.step='0.01';}
    peel.value=String((config?.peelRate||0)/100);chop.value=String((config?.chopRate||0)/100);
    for(const [text,input] of [['Skin Peeled · '+currency+'/kg',peel],['Chopped · '+currency+'/kg',chop]]){const label=el('label',text);input.setAttribute('aria-label',p.name+' '+market+' '+text);label.append(input);grid.append(label);}field.append(legend,switchLabel,grid);card.append(field);controls.push({market,toggle,peel,chop});
   }
   const cuts=[];
   if(Array.isArray(p.cutStylesIN)){
    const field=el('fieldset',undefined,'prep-market');
    field.append(el('legend','India cut styles'));
    for(const [value,title] of [['shredded','Shredded'],['diced','Diced (Cubes)']]){
     const input=el('input'),label=el('label',undefined,'market-toggle');
     input.type='checkbox';input.checked=p.cutStylesIN.includes(value);
     label.append(input,el('span',title));field.append(label);cuts.push({value,input});
    }
    field.append(el('p','Both use the India Chop fee. Clear both to offer the standard Chop option.','prep-edit-hint'));
    card.append(field);
   }
   const save=el('button','Save product settings'),note=el('span','','save-note');note.setAttribute('role','status');card.append(el('p','0 = option unavailable. Positive rates enable the option when preparation and the market are checked. Switching off retains your rates.','prep-edit-hint'),save,note);
   function state(){mode.disabled=save.disabled=working;for(const c of controls){c.toggle.disabled=working;c.peel.disabled=working;c.chop.disabled=working;}}
   mode.onchange=state;controls.forEach(c=>c.toggle.onchange=state);states.push(state);state();
   save.onclick=async()=>{
    if(working)return;const a=controls[0],b=controls[1];
    for(const c of controls){const x=Number(c.peel.value),y=Number(c.chop.value);if([x,y].some(v=>!Number.isFinite(v)||v<0||v>100000||Math.abs(v*100-Math.round(v*100))>1e-6)||(c.toggle.checked&&mode.checked&&x>0&&y>0&&y<=x)){note.textContent=c.market+': enter rates with up to 2 decimals. Chopped must be higher than peeling.';return;}}
    working=true;document.querySelectorAll('#work button,#work input,#work select').forEach(n=>n.disabled=true);note.textContent='Saving to Products_3.0…';
    try{const result=await MFB.api('teamAvailabilitySave',{mode:'preparation',id:p.id,before:p.before,enabled:mode.checked,inEnabled:a.toggle.checked,sgEnabled:b.toggle.checked,peelRate:Number(a.peel.value),chopRate:Number(a.chop.value),peelRateSG:Number(b.peel.value),chopRateSG:Number(b.chop.value),...(cuts.length?{cutStylesIN:cuts.filter(c=>c.input.checked).map(c=>c.value)}:{})});Object.assign(p,result);note.textContent=mode.checked?'Saved. Positive-price options are enabled for the selected markets. Refresh Products to see changes.':'Saved. Preparation is off; your rates have been retained.';counts(shown);}
    catch(error){note.textContent=error.message;}
    finally{working=false;document.querySelectorAll('#work button,#work input,#work select').forEach(n=>n.disabled=false);states.forEach(f=>f());}
   };$('products').append(card);
  }
 }
 async function boot(){if(working)return;try{$('status').textContent='Loading preparation settings…';const result=await MFB.api('teamAvailabilityBoot',{mode:'preparation'});if(result.preparationVersion!==3)throw Error('Deploy the updated preparation backend first.');products=result.products;const selected=$('collection').value;$('collection').replaceChildren(new Option('All collections',''),...[...new Set(products.map(p=>p.category))].sort().map(v=>new Option(v,v)));$('collection').value=selected;$('work').hidden=false;$('googleLogin').hidden=true;$('logout').hidden=false;$('status').textContent='Enable preparation, enter rates, then choose IN / SG. A rate of 0 hides that option.';render();}catch(error){$('status').textContent=error.message;}}
 $('search').oninput=render;$('collection').onchange=render;$('refresh').onclick=boot;$('demoLogin').onclick=boot;$('logout').onclick=()=>{if(working)return;MFB.signout();location.reload();};MFB.auth(boot);
})();
