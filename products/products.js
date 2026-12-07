'use strict';
(() => {
 const API_URL='https://script.google.com/macros/s/AKfycbx-a1zFVlIO916j_8X17Nkd_Km_FrtZE3J92N0rg4pU-skghBXSrfyyRpK3U4efrCNT/exec?action=getProducts';
 let preparationCatalog={}; let groups={};try{groups=JSON.parse(localStorage.getItem('mfb-harvest-groups-v1')||'{}')||{};}catch{}
 const CACHE_KEY='mfb_in_products_cache_v1';
 function resolveImage(value,pageUrl){
  const path=String(value||'').trim();if(!path)return '';
  try{const url=new URL(path,path.startsWith('../')||path.startsWith('./')?pageUrl:new URL('../',pageUrl));return ['https:','http:'].includes(url.protocol)?url.href:'';}catch{return '';}
 }
 function categoryNames(products){
  const available=[...new Set(products.map(p=>p.collection).filter(Boolean))],preferred=['Greens','Fruits','Vegetables','Grocery','Snacks'];
  return [...preferred.filter(name=>available.includes(name)),...available.filter(name=>!preferred.includes(name)).sort((a,b)=>a.localeCompare(b)),'All'];
 }
 function harvestType(p){const t=String(p.harvestType||p.Harvest_Type||p.harvestGroup||p.Harvest_Group||'').trim().toLowerCase();return /^(essentials?|everyday essentials)$/.test(t)?'Essential':/^(seasonal|seasonal picks)$/.test(t)?'Seasonal':'';}
 function bounds(v){const min=Math.max(1,Math.ceil(Number(v.minQty??v.minQuantity)||1)),max=Math.min(99,Math.floor(Number(v.maxQty??v.maxQuantity)||99));return {min,max};}
 function addition(existing,requested,v){const {min,max}=bounds(v);if(!Number.isInteger(requested)||requested<1||existing+requested>max||existing+requested<min)throw Error(`Choose whole packs. Total in cart must be ${min}–${max}.`);return existing+requested;}
 function variantLabel(v){return [v.option1Value||(v.netQty?`${v.netQty} ${v.uom||''}`:v.variantId),v.option2Value].filter(Boolean).join(' · ');}
 function cartQuantityLabel(v,count){
  if(!count)return 'Not in cart';
  let total=Number(v.netQty)*count,unit=String(v.uom||'').trim();
  if(!Number.isFinite(total)||total<=0||!unit)return `In cart: ${count} ${count===1?'pack':'packs'}`;
  if(unit.toLowerCase()==='g'&&total>=1000){total/=1000;unit='kg';}
  if(unit.toLowerCase()==='ml'&&total>=1000){total/=1000;unit='L';}
  return `In cart: ${count} ${count===1?'pack':'packs'} · ${new Intl.NumberFormat('en-IN',{maximumFractionDigits:3}).format(total)} ${unit}`;
 }
 if(typeof module!=='undefined')module.exports={harvestType,bounds,addition,variantLabel,cartQuantityLabel,resolveImage,categoryNames};
 if(typeof document==='undefined')return;
 const prepPicker=window.createProductPreparationPicker(document,MFBPreparation);
 const $=id=>document.getElementById(id),grid=$('grid'),template=$('card-template');let products=[],category='All',type='All',search='',updates=[],timer;
 const number=n=>new Intl.NumberFormat('en-IN',{maximumFractionDigits:2}).format(n);
 function available(p){return Array.isArray(p.variants)&&p.variants.some(v=>v.available&&typeof v.variantId==='string'&&Number.isFinite(Number(v.price))&&bounds(v).max>=bounds(v).min);}
 function filtered(){return products.filter(p=>(category==='All'||p.collection===category)&&(type==='All'||harvestType(p)===type)&&[p.name,p.tanglish,p.collection].join(' ').toLowerCase().includes(search));}
 function quantities(){const q=new Map();for(const l of MFBBasket.read())q.set(l.variant,(q.get(l.variant)||0)+l.quantity);return q;}
 function refresh(){const q=quantities();$('floatingCart').hidden=MFBBasket.read().reduce((sum,line)=>sum+line.quantity,0)===0;updates.forEach(f=>f(q));MFBBasket.refresh();}
 function pulseCart(){
  try{if(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;const cart=$('floatingCart');cart.getAnimations?.().forEach(animation=>animation.cancel());cart.animate?.([{transform:'scale(1)'},{transform:'scale(1.1)',offset:.25},{transform:'scale(1)',offset:.5},{transform:'scale(1.06)',offset:.7},{transform:'scale(1)'}],{duration:520,easing:'ease-out'});}catch{}
 }
 function toast(text){$('toast').textContent=text;$('toast').hidden=false;clearTimeout(timer);timer=setTimeout(()=>$('toast').hidden=true,3000);}
 function button(text,active,handler){const b=document.createElement('button');b.type='button';b.textContent=text;b.className=active?'active':'';b.setAttribute('aria-pressed',String(active));b.onclick=handler;return b;}
 function controls(){
  $('filters').replaceChildren();for(const name of categoryNames(products))$('filters').append(button(name,category===name,()=>{category=name;if(!/^vegetables$/i.test(category))type='All';controls();render();}));
  $('harvestTabs').hidden=!/^vegetables$/i.test(category);$('harvestTabs').replaceChildren();for(const name of ['All','Essential','Seasonal']){const b=button(name,type===name,()=>{if(!/^vegetables$/i.test(category))return;type=name;controls();render();});b.disabled=name!=='All'&&!products.some(p=>/^vegetables$/i.test(p.collection)&&harvestType(p)===name);b.title=b.disabled?'Awaiting product classification in the master sheet':'';$('harvestTabs').append(b);}
 }
 function render(){
  prepPicker.close();grid.replaceChildren();updates=[];const shown=filtered();$('categoryTitle').textContent=category==='All'?'All produce':category;$('visibleCount').textContent=shown.length+' items';$('productCount').textContent=products.length+' products available';$('status').textContent=shown.length?'':'No products match. Try another category or search.';
  for(const p of shown){const node=template.content.cloneNode(true),variants=p.variants.filter(v=>v.available&&typeof v.variantId==='string'&&Number.isFinite(Number(v.price))&&bounds(v).max>=bounds(v).min);let selected=variants[0],preparation={peeled:false,chopped:false};
   const prepBox=node.querySelector('.preparation-slot');
   const image=node.querySelector('img'),imageBox=node.querySelector('.image'),options=node.querySelector('.options'),add=node.querySelector('.add'),inCart=node.querySelector('.in-cart'),price=node.querySelector('.price');
   node.querySelector('h3').textContent=p.name;node.querySelector('.collection').textContent=p.collection||'Fresh harvest';node.querySelector('.tanglish').textContent=p.tanglish||'';image.alt=p.name;
   function setImage(){const src=resolveImage(selected.imageUrl||p.imageUrl,document.baseURI||location.href);imageBox.classList.toggle('no-image',!src);if(src)image.src=src;else image.removeAttribute('src');}image.onerror=()=>imageBox.classList.add('no-image');image.onload=()=>imageBox.classList.toggle('no-image',false);
   function update(q){const count=q.get(selected.variantId)||0,{min,max}=bounds(selected),remaining=max-count;const other=variants.reduce((sum,v)=>sum+(v.variantId===selected.variantId?0:(q.get(v.variantId)||0)),0);inCart.textContent=count?cartQuantityLabel(selected,count):other?`Other sizes: ${other} ${other===1?'pack':'packs'} in cart`:'Not in cart';inCart.classList.toggle('is-empty',!count&&!other);inCart.hidden=!count&&!other;const v={price:Math.round(Number(selected.price)*100),net:Number(selected.netQty),unit:selected.uom};const quote=MFBPreparation.quote(v,1,preparation,preparationCatalog[p.handleId]);price.textContent=number(quote.total/100)+' MFB Coins';const rupees=document.createElement('small');rupees.className='rupee-value';rupees.textContent='= ₹'+number(quote.total/100);price.append(rupees);if(quote.preparation){const breakdown=document.createElement('small');breakdown.className='preparation-breakdown';breakdown.textContent=number(quote.produce/100)+' + '+number(quote.preparation/100)+' = '+number(quote.total/100)+' Coins\n₹'+number(quote.produce/100)+' + ₹'+number(quote.preparation/100)+' = ₹'+number(quote.total/100);breakdown.setAttribute('aria-label','Produce '+number(quote.produce/100)+' plus preparation '+number(quote.preparation/100)+' equals '+number(quote.total/100)+' MFB Coins');price.append(breakdown);}add.disabled=remaining<1;add.textContent=remaining<1?'Maximum added':'Add to Cart';}
   function select(v){selected=v;preparation={peeled:false,chopped:false};prepBox.replaceChildren(prepPicker.control({price:Math.round(Number(v.price)*100),net:Number(v.netQty),unit:v.uom},preparationCatalog[p.handleId],preparation,value=>{preparation=value;update(quantities());},p.name,variantLabel(v)));for(const b of options.children){const active=b.dataset.variant===v.variantId;b.classList.toggle('selected',active);b.setAttribute('aria-pressed',String(active));}setImage();update(quantities());}
   for(const v of variants){const b=button(variantLabel(v),false,()=>select(v));b.dataset.variant=v.variantId;options.append(b);}select(selected);updates.push(update);
   add.onclick=()=>{try{const basket=MFBBasket.read(),all=quantities().get(selected.variantId)||0,line=basket.find(l=>l.variant===selected.variantId&&MFBPreparation.key(l.preparation)===MFBPreparation.key(preparation)),increment=all?1:bounds(selected).min,next=addition(all,increment,selected);if(line)line.quantity+=increment;else basket.push({variant:selected.variantId,quantity:increment,preparation:MFBPreparation.choice(preparation)});MFBBasket.write(basket);refresh();pulseCart();toast(p.name+' added · '+next+' packs in cart');}catch(e){toast(e.message);}};
   grid.append(node);
  }refresh();
 }
 function apply(data){if(!data?.ok||!Array.isArray(data.products))return false;$('status').removeAttribute('data-mfb-pending');products=data.products.filter(available).map(p=>{const id=String(p.handleId||'');return Object.prototype.hasOwnProperty.call(groups,id)?{...p,harvestType:groups[id]}:p;});if(category!=='All'&&!products.some(p=>p.collection===category))category='All';if(type!=='All'&&!products.some(p=>harvestType(p)===type))type='All';controls();render();return true;}
 $('search').oninput=()=>{search=$('search').value.trim().toLowerCase();render();};window.addEventListener('pageshow',refresh);window.addEventListener('storage',refresh);
 async function load(){try{const cached=JSON.parse(localStorage.getItem(CACHE_KEY)||'null');if(cached)apply(cached);else apply(await fetch('../data/products.json',{cache:'force-cache'}).then(r=>r.json()));}catch{}try{const data=await fetch(API_URL).then(r=>r.json());if(!apply(data))throw Error('Invalid products');try{localStorage.setItem(CACHE_KEY,JSON.stringify(data));}catch{}}catch{if(!products.length)$('status').textContent='We could not load the harvest. Please refresh and try again.';else $('status').textContent='Showing saved products. Availability and prices are checked again at checkout.';}finally{$('status').removeAttribute('data-mfb-pending');}}
 async function loadGroups(){
  const url=window.MFB_CONFIG?.apiUrl;if(!url)return;
  try{
   const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'catalog',data:{}})}),data=await response.json();
   if(!data.ok||!Array.isArray(data.result))throw Error('Could not load vegetable groups');
   preparationCatalog=Object.fromEntries(data.result.map(p=>[String(p.id),p.preparation]));
   groups=Object.fromEntries(data.result.map(p=>[String(p.id),String(p.harvestType||'')]));
   try{localStorage.setItem('mfb-harvest-groups-v1',JSON.stringify(groups));}catch{}
   if(products.length)apply({ok:true,products});
  }catch{if(category.toLowerCase()==='vegetables')$('status').textContent='Vegetable groups could not refresh. Please try again.';}
 }
 load();loadGroups();
})();
