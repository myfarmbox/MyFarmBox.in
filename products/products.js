const API_URL = 'https://script.google.com/macros/s/AKfycbx-a1zFVlIO916j_8X17Nkd_Km_FrtZE3J92N0rg4pU-skghBXSrfyyRpK3U4efrCNT/exec?action=getProducts';
const STATIC_URL = '../data/products.json';
const CACHE_KEY = 'mfb_in_products_cache_v1';
const grid = document.querySelector('#grid'); const status = document.querySelector('#status'); const filters = document.querySelector('#filters'); const template = document.querySelector('#card-template'); let products = []; let category = 'All';
const rupee = value => new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2}).format(value || 0);
function groupOptions(variants){return variants.reduce((groups,v)=>{if(v.option1Name){(groups[v.option1Name]??=[]).push(v)}return groups},{});}
let cartLabels = [];
function refreshCartLabels() {
  const quantities = new Map(MFBBasket.read().map(line => [line.variant, line.quantity]));
  for (const refresh of cartLabels) refresh(quantities);
}
window.addEventListener('pageshow', refreshCartLabels);
window.addEventListener('storage', refreshCartLabels);
function render(){grid.innerHTML=''; cartLabels = []; const shown=products.filter(p=>category==='All'||p.collection===category); status.textContent=`${shown.length} ${shown.length===1?'product':'products'} available to plan your harvest.`; shown.forEach(product=>{const node=template.content.cloneNode(true); const card=node.querySelector('.card'); const variants=product.variants.filter(v=>v.available); let selected=variants[0]; if (!selected) return; const image=node.querySelector('img'); image.src=selected?.imageUrl||product.imageUrl||'../assets/hero-home.webp'; image.alt=product.name; node.querySelector('.collection').textContent=product.collection; node.querySelector('h2').textContent=product.name; node.querySelector('.description').textContent=product.description||'Freshly planned for your family.'; const options=node.querySelector('.options'); Object.entries(groupOptions(variants)).forEach(([label,list])=>{const group=document.createElement('div'); group.className='option-group'; group.innerHTML=`<small>${label}</small>`; const row=document.createElement('div'); row.className='option-row'; [...new Map(list.map(v=>[v.option1Value,v])).values()].forEach(v=>{const b=document.createElement('button'); b.type='button'; b.textContent=v.option1Value; b.className=v.variantId===selected.variantId?'selected':''; b.onclick=()=>{selected=v; row.querySelectorAll('button').forEach(x=>x.classList.toggle('selected',x===b)); update();}; row.append(b);}); group.append(row); if(list.some(v=>v.option2Name)){const pack=document.createElement('div'); pack.className='option-row'; list.filter(v=>v.option1Value===selected.option1Value).forEach(v=>{const b=document.createElement('button');b.type='button';b.textContent=v.option2Value;b.className=v.variantId===selected.variantId?'selected':'';b.onclick=()=>{selected=v;pack.querySelectorAll('button').forEach(x=>x.classList.toggle('selected',x===b));update();};pack.append(b);});group.append(pack);} options.append(group);}); const price=node.querySelector('.price'); const button=node.querySelector('.buy button'); function updateCartLabel(quantities) {
  const quantity = quantities.get(selected.variantId) || 0;
  button.textContent = quantity ? `Added to Cart · Qty ${quantity}` : 'Add to harvest';
  const max = Math.min(99, Number(selected.maxQty) || 99);
  button.disabled = !selected.available || quantity >= max;
  button.setAttribute('aria-label', quantity
    ? `${button.textContent}. ${quantity >= max ? 'Maximum quantity reached' : 'Add one more'}`
    : button.textContent);
  button.title = quantity ? (quantity >= max ? 'Maximum quantity reached' : 'Tap to add one more') : '';
}
cartLabels.push(updateCartLabel);
function update(){
  price.textContent=rupee(selected.price);
  image.src=selected.imageUrl||product.imageUrl||'../assets/hero-home.webp';
  updateCartLabel(new Map(MFBBasket.read().map(line => [line.variant, line.quantity])));
}
update(); button.onclick=()=>{
  const basket=MFBBasket.read();
  const line=basket.find(item=>item.variant===selected.variantId);
  const max=Math.min(99,Number(selected.maxQty)||99);
  if(line && line.quantity>=max){status.textContent="Maximum quantity already in cart.";return;}
  if(line)line.quantity++;
  else basket.push({variant:selected.variantId,quantity:Math.max(1,Number(selected.minQty)||1)});
  MFBBasket.write(basket);
  refreshCartLabels();
  status.textContent=product.name+" added to your cart.";
}; grid.append(node);});}
function apply(data){if(!data?.ok||!Array.isArray(data.products))return;products=data.products;filters.innerHTML='';['All',...new Set(products.map(p=>p.collection).filter(Boolean))].forEach(name=>{const b=document.createElement('button');b.textContent=name;b.className=name===category?'active':'';b.onclick=()=>{category=name;filters.querySelectorAll('button').forEach(x=>x.classList.toggle('active',x===b));render();};filters.append(b);});render();}
async function load(){try{const cached=JSON.parse(localStorage.getItem(CACHE_KEY)||'null');if(cached)apply(cached);else apply(await fetch(STATIC_URL,{cache:'force-cache'}).then(r=>r.json()));}catch{}try{const data=await fetch(API_URL).then(r=>r.json());if(!data.ok)throw Error(data.error);apply(data);localStorage.setItem(CACHE_KEY,JSON.stringify(data));}catch{if(!products.length)status.textContent='We could not load this week’s harvest. Please refresh and try again.';}}
load();
