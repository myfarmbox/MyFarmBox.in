'use strict';
(() => {
 const API_URL='https://script.google.com/macros/s/AKfycbx-a1zFVlIO916j_8X17Nkd_Km_FrtZE3J92N0rg4pU-skghBXSrfyyRpK3U4efrCNT/exec?action=getProducts';
 const CACHE_KEY='mfb_in_products_cache_v1';
 function harvestType(p){const t=String(p.harvestType||p.Harvest_Type||'').trim().toLowerCase();return /^essentials?$/.test(t)?'Essential':t==='seasonal'?'Seasonal':'';}
 function bounds(v){const min=Math.max(1,Math.ceil(Number(v.minQty)||1)),max=Math.min(99,Math.floor(Number(v.maxQty)||99));return {min,max};}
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
 if(typeof module!=='undefined')module.exports={harvestType,bounds,addition,variantLabel,cartQuantityLabel};
 if(typeof document==='undefined')return;
 const $=id=>document.getElementById(id),grid=$('grid'),template=$('card-template');let products=[],category='All',type='All',search='',updates=[],timer;
 const number=n=>new Intl.NumberFormat('en-IN',{maximumFractionDigits:2}).format(n);
 function available(p){return Array.isArray(p.variants)&&p.variants.some(v=>v.available&&typeof v.variantId==='string'&&Number.isFinite(Number(v.price))&&bounds(v).max>=bounds(v).min);}
 function filtered(){return products.filter(p=>(category==='All'||p.collection===category)&&(type==='All'||harvestType(p)===type)&&[p.name,p.tanglish,p.collection].join(' ').toLowerCase().includes(search));}
 function quantities(){return new Map(MFBBasket.read().map(l=>[l.variant,l.quantity]));}
 function refresh(){const q=quantities();updates.forEach(f=>f(q));MFBBasket.refresh();}
 function toast(text){$('toast').textContent=text;$('toast').hidden=false;clearTimeout(timer);timer=setTimeout(()=>$('toast').hidden=true,3000);}
 function button(text,active,handler){const b=document.createElement('button');b.type='button';b.textContent=text;b.className=active?'active':'';b.setAttribute('aria-pressed',String(active));b.onclick=handler;return b;}
 function controls(){
  $('filters').replaceChildren();for(const name of ['All',...new Set(products.map(p=>p.collection).filter(Boolean))])$('filters').append(button(name,category===name,()=>{category=name;controls();render();}));
  $('harvestTabs').replaceChildren();for(const name of ['All','Essential','Seasonal']){const b=button(name,type===name,()=>{type=name;controls();render();});b.disabled=name!=='All'&&!products.some(p=>harvestType(p)===name);b.title=b.disabled?'Awaiting product classification in the master sheet':'';$('harvestTabs').append(b);}
 }
 function render(){
  grid.replaceChildren();updates=[];const shown=filtered();$('categoryTitle').textContent=category==='All'?'All produce':category;$('visibleCount').textContent=shown.length+' items';$('productCount').textContent=products.length+' products available';$('status').textContent=shown.length?'':'No products match. Try another category or search.';
  for(const p of shown){const node=template.content.cloneNode(true),variants=p.variants.filter(v=>v.available&&typeof v.variantId==='string'&&Number.isFinite(Number(v.price))&&bounds(v).max>=bounds(v).min);let selected=variants[0];
   const image=node.querySelector('img'),imageBox=node.querySelector('.image'),options=node.querySelector('.options'),input=node.querySelector('.quantity'),add=node.querySelector('.add'),minus=node.querySelector('.minus'),plus=node.querySelector('.plus'),inCart=node.querySelector('.in-cart'),price=node.querySelector('.price');
   node.querySelector('h3').textContent=p.name;node.querySelector('.collection').textContent=p.collection||'Fresh harvest';node.querySelector('.tanglish').textContent=p.tanglish||'';image.alt=p.name;
   function setImage(){const src=selected.imageUrl||p.imageUrl||'';imageBox.classList.toggle('no-image',!src);if(src)image.src=src;else image.removeAttribute('src');}image.onerror=()=>imageBox.classList.add('no-image');
   function update(q){const count=q.get(selected.variantId)||0,{min,max}=bounds(selected),remaining=max-count;const other=variants.reduce((sum,v)=>sum+(v.variantId===selected.variantId?0:(q.get(v.variantId)||0)),0);inCart.textContent=count?cartQuantityLabel(selected,count):other?`Other sizes: ${other} ${other===1?'pack':'packs'} in cart`:'Not in cart';inCart.classList.toggle('is-empty',!count&&!other);price.textContent=number(Number(selected.price))+' MFB Coins';add.disabled=remaining<1;add.textContent=remaining<1?'Maximum added':'Add to Cart';input.max=String(Math.max(1,remaining));input.min=String(count?1:min);minus.disabled=Number(input.value)<=Number(input.min);plus.disabled=Number(input.value)>=remaining;}
   function select(v){selected=v;input.value=String(bounds(v).min);for(const b of options.children){const active=b.dataset.variant===v.variantId;b.classList.toggle('selected',active);b.setAttribute('aria-pressed',String(active));}setImage();update(quantities());}
   for(const v of variants){const b=button(variantLabel(v),false,()=>select(v));b.dataset.variant=v.variantId;options.append(b);}select(selected);updates.push(update);
   minus.onclick=()=>{input.value=String(Math.max(Number(input.min),Number(input.value)-1));update(quantities());};plus.onclick=()=>{input.value=String(Math.min(Number(input.max),Number(input.value)+1));update(quantities());};input.oninput=()=>update(quantities());
   add.onclick=()=>{try{const basket=MFBBasket.read(),line=basket.find(l=>l.variant===selected.variantId),next=addition(line?.quantity||0,Number(input.value),selected);if(line)line.quantity=next;else basket.push({variant:selected.variantId,quantity:next});MFBBasket.write(basket);refresh();toast(p.name+' added · '+next+' packs in cart');}catch(e){toast(e.message);}};
   grid.append(node);
  }refresh();
 }
 function apply(data){if(!data?.ok||!Array.isArray(data.products))return false;products=data.products.filter(available);if(category!=='All'&&!products.some(p=>p.collection===category))category='All';if(type!=='All'&&!products.some(p=>harvestType(p)===type))type='All';controls();render();return true;}
 $('search').oninput=()=>{search=$('search').value.trim().toLowerCase();render();};window.addEventListener('pageshow',refresh);window.addEventListener('storage',refresh);
 async function load(){try{const cached=JSON.parse(localStorage.getItem(CACHE_KEY)||'null');if(cached)apply(cached);else apply(await fetch('../data/products.json',{cache:'force-cache'}).then(r=>r.json()));}catch{}try{const data=await fetch(API_URL).then(r=>r.json());if(!apply(data))throw Error('Invalid products');try{localStorage.setItem(CACHE_KEY,JSON.stringify(data));}catch{}}catch{if(!products.length)$('status').textContent='We could not load the harvest. Please refresh and try again.';else $('status').textContent='Showing saved products. Availability and prices are checked again at checkout.';}}
 load();
})();
