'use strict';
(() => {
 const PRESENTATION_URL='https://script.google.com/macros/s/AKfycbx-a1zFVlIO916j_8X17Nkd_Km_FrtZE3J92N0rg4pU-skghBXSrfyyRpK3U4efrCNT/exec?action=getProducts';
 let preparationCatalog={};
 const CACHE_KEY='mfb_in_products_photos_v2', REFRESH_MS=5000;
 // Only the checkout catalog decides sellable products, packs, prices and preparation.
 // The older feed supplies photos only; its availability flags are ignored.
 function catalogToStorefront(catalog,presentation={products:[]}){
  const photos=new Map((presentation.products||[]).map(p=>[String(p.handleId),p]));
  // Normalize photo lookup only. Checkout product and variant IDs stay unchanged.
  const trimmedPhotos=new Map();
  for(const photo of presentation.products||[]){const key=String(photo.handleId).trim();trimmedPhotos.set(key,trimmedPhotos.has(key)?null:photo);}
  return {ok:true,products:catalog.map(p=>{const photo=photos.get(String(p.id))||trimmedPhotos.get(String(p.id).trim());return {
   handleId:String(p.id),name:p.name,tanglish:p.tamil||'',collection:p.category||'',groceryGroup:p.groceryGroup||'',harvestType:p.harvestType||'',imageTag:String(p.imageTag||'').trim().slice(0,48),description:p.description||'',prepImages:p.prepImages||{},additionalImages:Array.isArray(p.additionalImages)?[...p.additionalImages]:[],imageVersion:p.imageVersion||'',imageUrl:p.image||photo?.imageUrl||'',
   variants:p.variants.map(v=>{const old=photo?.variants?.find(x=>x.variantId===v.id);return {variantId:v.id,option1Value:v.label,netQty:v.net,uom:v.unit,price:v.price/100,minQuantity:v.min,maxQuantity:v.max,available:true,imageVersion:v.image?v.imageVersion||'':p.imageVersion||'',imageUrl:v.image||p.image||old?.imageUrl||photo?.imageUrl||''};})
  };})};
 }
 function resolveImage(value,pageUrl,version){
  const path=String(value||'').trim();if(!path)return '';
  try{const url=new URL(path,path.startsWith('../')||path.startsWith('./')?pageUrl:new URL('../',pageUrl));if(!['https:','http:'].includes(url.protocol))return '';
   // Only version our own catalogue assets; never alter signed third-party URLs.
   if(version&&(/^(?:www\.)?myfarmbox\.in$|^myfarmbox\.github\.io$/i.test(url.hostname)||(/^raw\.githubusercontent\.com$/i.test(url.hostname)&&/^\/myfarmbox\/MyFarmBox\.in\//i.test(url.pathname)))&&/\/product-photos\//i.test(url.pathname))url.searchParams.set('mfbv',String(version));
   return url.href;}catch{return '';}
 }
 // Separate photo changes from price, availability, and preparation configuration.
 function catalogueShape(products,configs){
  return JSON.stringify([products.map(({imageUrl,imageVersion,prepImages,additionalImages,variants,...p})=>({...p,variants:variants.map(({imageUrl,imageVersion,...v})=>v)})),configs]);
 }
 function photoSignature(p){return JSON.stringify([p.imageUrl,p.imageVersion,p.prepImages,p.additionalImages,p.variants.map(v=>[v.imageUrl,v.imageVersion])]);}
 function galleryPhotos(primary,additional,pageUrl,version){
  const photos=primary?[primary]:[];
  for(const value of Array.isArray(additional)?additional:[]){
   if(typeof value!=='string'||value.length>2048||!(/^(?:https:\/\/[^\s/?#@]+(?:[/?#][^\s]*)?|(?:\.\.\/|\.\/|\/)?product-photos\/[^\s]+)$/i.test(value.trim())))continue;
   const url=resolveImage(value,pageUrl,version);if(url&&!photos.includes(url))photos.push(url);
   if(photos.length===5)break;
  }
  return photos;
 }
 // Warm only known, near-visible preparation photos, with bounded parallelism.
 function createPhotoWarmer(ImageCtor,limit=2){
  const queue=[],known=new Set(),active=new Set();
  function pump(){
   while(queue.length&&active.size<limit){
    const url=queue.shift(),img=new ImageCtor();
    active.add(img);
    const done=ok=>{if(!active.delete(img))return;if(!ok)known.delete(url);pump();};
    img.onload=()=>done(true);img.onerror=()=>done(false);
    img.decoding='async';img.fetchPriority='low';img.src=url;
   }
  }
  return {add(url){if(!url||known.has(url))return;known.add(url);queue.push(url);pump();},
   clearPending(){for(const url of queue)known.delete(url);queue.length=0;}};
 }
 function categoryNames(products){
  const available=[...new Set(products.map(p=>p.collection).filter(Boolean))],preferred=['Greens','Fruits','Vegetables','Grocery','Snacks'];
  return [...preferred.filter(name=>available.includes(name)),...available.filter(name=>!preferred.includes(name)).sort((a,b)=>a.localeCompare(b)),'All'];
 }
 function harvestType(p){const raw=String(p.harvestType||p.Harvest_Type||p.harvestGroup||p.Harvest_Group||'').trim();return /^(essentials?|everyday essentials)$/i.test(raw)?'Essential':/^(seasonal|seasonal picks)$/i.test(raw)?'Seasonal':raw;}
 const GROCERY_GROUPS=['Cooking Essentials','Sweeteners','Dals, Pulses & Sprouts','Rice & Millets','Nuts & Dry Fruits','Flours, Rava & Flakes'];
 function productGroup(p){return /^grocery$/i.test(p.collection||'')?String(p.groceryGroup||'').trim():harvestType(p);}
 const groupKey=value=>String(value||'').trim().replace(/\s+/g,' ').toLowerCase();
 function subcategories(category,products=[]){
  if(!/^(grocery|vegetables)$/i.test(category))return [];
  const groups=new Map();
  for(const p of products){if(groupKey(p.collection)!==groupKey(category))continue;const label=productGroup(p).replace(/\s+/g,' '),key=groupKey(label);if(key&&key!=='all'&&!groups.has(key))groups.set(key,label);}
  const preferred=/^grocery$/i.test(category)?GROCERY_GROUPS:['Essential','Seasonal'],ordered=[];
  for(const label of preferred)if(groups.delete(groupKey(label)))ordered.push(label);
  return ['All',...ordered,...groups.values()];
 }
 function filterCatalog(products,{category='All',type='All',search=''}={}){return products.filter(p=>(category==='All'||p.collection===category)&&(type==='All'||groupKey(productGroup(p))===groupKey(type))&&[p.name,p.tanglish,p.collection,p.groceryGroup,p.harvestType,p.imageTag].join(' ').toLowerCase().includes(search.toLowerCase()));}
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
 // Only numerical size variants share a ladder; service variants stay separate.
 function measure(v){
  const unit=String(v.uom||'').trim().toLowerCase(),scale={g:1,kg:1000,ml:1,l:1000}[unit],net=Number(v.netQty);
  if(!scale||!Number.isFinite(net)||net<=0||!/^\d+(?:\.\d+)?\s*(?:g|kg|ml|l)$/i.test(String(v.option1Value||'').trim()))return null;
  return {family:['g','kg'].includes(unit)?'weight':'volume',size:Math.round(net*scale*1000)/1000};
 }
 function sizeLadder(variants,selected){
  const current=measure(selected);if(!current)return [selected];
  const eligible=variants.filter(v=>measure(v)?.family===current.family),sizes=eligible.map(v=>measure(v).size);
  if(new Set(sizes).size!==sizes.length)return [selected];
  return eligible.sort((a,b)=>measure(a).size-measure(b).size);
 }
 function quantityText(v,count=1){
  const m=measure(v);if(!m)return count+' '+(count===1?'pack':'packs');
  let n=m.size*count,unit=m.family==='weight'?'g':'ml';if(n>=1000){n/=1000;unit=m.family==='weight'?'kg':'L';}
  return new Intl.NumberFormat('en-IN',{maximumFractionDigits:3}).format(n)+' '+unit;
 }
 function stepBasket(basket,variants,selected,preparation,direction){
  if(![1,-1].includes(direction))throw Error('Invalid quantity step');
  const prepKey=MFBPreparation.key(preparation),ladder=sizeLadder(variants,selected),ids=new Set(ladder.map(v=>v.variantId));
  const same=l=>ids.has(l.variant)&&MFBPreparation.key(l.preparation)===prepKey;
  const group=basket.filter(same);if(!group.length)throw Error('Add the selected quantity first.');
  const numeric=ladder.length>1,base=v=>numeric?measure(v).size:1;
  const total=group.reduce((n,l)=>n+base(ladder.find(v=>v.variantId===l.variant))*l.quantity,0);
  const largest=ladder.at(-1);let target,quantity;
  if(numeric){
   if(direction>0){target=ladder.find(v=>measure(v).size>total+0.000001)||largest;quantity=measure(target).size>total?1:Math.floor(total/measure(largest).size)+1;}
   else if(total>measure(largest).size+0.000001){target=largest;quantity=Math.ceil(total/measure(largest).size)-1;}
   else{target=[...ladder].reverse().find(v=>measure(v).size<total-0.000001);quantity=target?1:0;}
  }else{target=selected;quantity=total+direction;}
  const remaining=basket.filter(l=>!same(l));
  if(!quantity)return {basket:remaining,variant:selected,quantity:0};
  const {min,max}=bounds(target),other=remaining.filter(l=>l.variant===target.variantId).reduce((n,l)=>n+l.quantity,0);
  if(other+quantity>max||other+quantity<min)throw Error('This size allows '+min+'–'+max+' packs. Adjust it in your cart.');
  return {basket:[...remaining,{variant:target.variantId,quantity,preparation:MFBPreparation.choice(preparation)}],variant:target,quantity};
 }
 if(typeof module!=='undefined')module.exports={GROCERY_GROUPS,productGroup,subcategories,filterCatalog,catalogToStorefront,harvestType,bounds,addition,variantLabel,cartQuantityLabel,resolveImage,galleryPhotos,categoryNames,measure,sizeLadder,quantityText,stepBasket,createPhotoWarmer,catalogueShape,photoSignature};
 if(typeof document==='undefined')return;
 const prepPicker=window.createCompactProductPreparationPicker(document,MFBPreparation);
 const $=id=>document.getElementById(id),grid=$('grid'),template=$('card-template');let products=[],selectedCategory=null,type='All',search='',updates=[],timer,catalogueReady=false,loading=false;
 const photoRefreshers=new Map();let lastShape='',lastRefresh=0,backgroundFailures=0;
 const connection=window.navigator?.connection;
 const canWarm=typeof window.Image==='function'&&typeof window.IntersectionObserver==='function'&&!connection?.saveData&&!['slow-2g','2g'].includes(connection?.effectiveType);
 const warmer=canWarm?createPhotoWarmer(window.Image):null,visiblePhotoWarmers=new WeakMap();
 const photoObserver=warmer?new window.IntersectionObserver(entries=>{
  for(const entry of entries)if(entry.isIntersecting){photoObserver.unobserve(entry.target);visiblePhotoWarmers.get(entry.target)?.();}
 },{rootMargin:'120px 0px'}):null;
 const number=n=>new Intl.NumberFormat('en-IN',{maximumFractionDigits:2}).format(n);
 function available(p){return Array.isArray(p.variants)&&p.variants.some(v=>v.available&&typeof v.variantId==='string'&&Number.isFinite(Number(v.price))&&bounds(v).max>=bounds(v).min);}
 function currentCategory(){
  if(selectedCategory)return selectedCategory;
  return !search&&products.some(p=>p.collection==='Greens')?'Greens':'All';
 }
 function filtered(){return filterCatalog(products,{category:currentCategory(),type,search});}
 function quantities(){const q=new Map();for(const l of MFBBasket.read())q.set(l.variant,(q.get(l.variant)||0)+l.quantity);return q;}
 function refresh(){const q=quantities();$('floatingCart').hidden=MFBBasket.read().reduce((sum,line)=>sum+line.quantity,0)===0;updates.forEach(f=>f(q));MFBBasket.refresh();}
 function pulseCart(){
  try{if(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;const cart=$('floatingCart');cart.getAnimations?.().forEach(animation=>animation.cancel());cart.animate?.([{transform:'scale(1)'},{transform:'scale(1.1)',offset:.25},{transform:'scale(1)',offset:.5},{transform:'scale(1.06)',offset:.7},{transform:'scale(1)'}],{duration:520,easing:'ease-out'});}catch{}
 }
 function toast(text){$('toast').textContent=text;$('toast').hidden=false;clearTimeout(timer);timer=setTimeout(()=>$('toast').hidden=true,3000);}
 function button(text,active,handler){const b=document.createElement('button');b.type='button';b.textContent=text;b.className=active?'active':'';b.setAttribute('aria-pressed',String(active));b.onclick=handler;return b;}
 function controls(){
  const category=currentCategory();
  $('filters').replaceChildren();for(const name of categoryNames(products))$('filters').append(button(name,category===name,()=>{if(name!==category)type='All';selectedCategory=name;controls();render();}));
  const groups=subcategories(category,products);$('harvestTabs').hidden=groups.length<2;$('harvestTabs').setAttribute('aria-label',/^grocery$/i.test(category)?'Grocery groups':'Vegetable groups');$('harvestTabs').replaceChildren();for(const name of groups)$('harvestTabs').append(button(name,type===name,()=>{type=name;controls();render();}));
 }
 let detailsDialog;
 function showDetails(p){
  if(!detailsDialog){detailsDialog=document.createElement('dialog');detailsDialog.className='product-preparation-dialog';detailsDialog.setAttribute('aria-labelledby','productDetailsTitle');document.body.append(detailsDialog);}
  const title=document.createElement('h2');title.id='productDetailsTitle';title.textContent=p.name;
  const copy=document.createElement('p');copy.className='product-details-copy';copy.textContent=p.description;
  const done=document.createElement('button');done.type='button';done.className='preparation-done';done.textContent='Done';done.onclick=()=>detailsDialog.close();detailsDialog.replaceChildren(title,copy,done);detailsDialog.showModal();
 }
 function render(){
  if(!catalogueReady)return;
  photoObserver?.disconnect();warmer?.clearPending();grid.replaceChildren();updates=[];photoRefreshers.clear();const shown=filtered(),category=currentCategory();$('categoryTitle').textContent=category==='All'?'All produce':category;$('visibleCount').textContent=shown.length+' items';$('productCount').textContent=products.length+' products available';$('status').textContent=shown.length?'':'No products match. Try another category or search.';
  for(const p of shown){const node=template.content.cloneNode(true),variants=p.variants.filter(v=>v.available&&typeof v.variantId==='string'&&Number.isFinite(Number(v.price))&&bounds(v).max>=bounds(v).min);let selected=variants[0],preparation={peeled:false,chopped:false};
   const prepBox=node.querySelector('.preparation-slot'),stepper=node.querySelector('.pack-stepper'),minus=node.querySelector('.pack-minus'),plus=node.querySelector('.pack-plus'),packCount=node.querySelector('.pack-count');
   const image=node.querySelector('img'),imageBox=node.querySelector('.image'),options=node.querySelector('.options'),add=node.querySelector('.add'),inCart=node.querySelector('.in-cart'),price=node.querySelector('.price');
   // Start the first row immediately; leave the rest to the browser's lazy loader.
   image.loading=updates.length<3?'eager':'lazy';
   image.fetchPriority=updates.length<3?'high':'auto';
   if(p.imageTag){const tag=document.createElement('span');tag.className='product-tag';tag.textContent=p.imageTag;imageBox.append(tag);}
   node.querySelector('h3').textContent=p.name;node.querySelector('.collection').textContent=p.collection||'Fresh harvest';node.querySelector('.tanglish').textContent=p.tanglish||'';image.alt=p.name;
   const config=preparationCatalog[p.handleId];
   const pageUrl=document.baseURI||location.href;
   const pack=()=>({price:Math.round(Number(selected.price)*100),net:Number(selected.netQty),unit:selected.uom});
   const prepId=()=>preparation.cutStyle||(preparation.chopped?'chopped':preparation.peeled?'peeled':'whole');
   const wholePhoto=()=>resolveImage(selected.imageUrl||p.imageUrl,pageUrl,selected.imageUrl?selected.imageVersion:p.imageVersion);
   const cutPhoto=id=>{
    const url=p.prepImages?.[id];
    return typeof url==='string'&&(/^(?:https:\/\/|(?:\.\.\/|\.\/|\/)?product-photos\/)/i.test(url.trim()))?resolveImage(url,pageUrl,p.imageVersion):'';
   };
   let picker,photoChoices=[],touch=null,displayed=null,fallback='',nearVisible=false,gallery=[],galleryIndex=0,galleryNav,galleryKey='';
   function warmPhotos(){if(!nearVisible||!image.naturalWidth)return;for(const id of photoChoices){if(id==='whole')continue;const url=cutPhoto(id);if(url&&url!==displayed&&url!==fallback)warmer?.add(url);}}
   function galleryControls(){
    imageBox.classList.toggle('gallery-swipe',gallery.length>1);
    if(!galleryNav&&gallery.length>1){galleryNav=document.createElement('div');galleryNav.className='product-gallery';galleryNav.setAttribute('role','group');galleryNav.setAttribute('aria-label','Photos of '+p.name);imageBox.append(galleryNav);}
    if(!galleryNav)return;
    galleryNav.hidden=gallery.length<2;
    const key=JSON.stringify(gallery);
    if(key!==galleryKey){galleryKey=key;galleryNav.replaceChildren();for(let i=0;i<gallery.length;i++){const dot=button('•',false,()=>{galleryIndex=i;image.loading='eager';setImage();});dot.className='gallery-dot';dot.setAttribute('aria-label','Photo '+(i+1)+' of '+gallery.length+' · '+p.name);dot.title='Photo '+(i+1)+' of '+gallery.length;galleryNav.append(dot);}}
    [...galleryNav.children].forEach((dot,i)=>{dot.classList.toggle('active',i===galleryIndex);dot.setAttribute('aria-pressed',String(i===galleryIndex));});
   }
   function setImage(){
    fallback=wholePhoto();
    const photo=cutPhoto(prepId());
    gallery=galleryPhotos(photo||fallback,p.additionalImages,pageUrl,p.imageVersion);
    if(galleryIndex>=gallery.length)galleryIndex=0;
    galleryControls();
    const src=gallery[galleryIndex]||'';
    if(src===displayed)return;
    displayed=src;
    image.alt=galleryIndex?p.name+' · Photo '+(galleryIndex+1)+' of '+gallery.length:photo&&photo!==fallback?p.name+' · '+MFBPreparation.displayName(preparation):p.name;
    imageBox.classList.toggle('no-image',!src);
    if(src){imageBox.setAttribute('data-mfb-photo-pending','');image.src=src;}
    else{imageBox.removeAttribute('data-mfb-photo-pending');image.removeAttribute('src');}
   }
   image.onload=()=>{imageBox.removeAttribute('data-mfb-photo-pending');imageBox.classList.toggle('no-image',false);warmPhotos();};
   image.onerror=()=>{
    if(galleryIndex>0){galleryIndex=0;setImage();return;}
    if(fallback&&fallback!==displayed){
     displayed=fallback;
     image.alt=p.name;
     image.src=fallback;
    }else{imageBox.removeAttribute('data-mfb-photo-pending');imageBox.classList.add('no-image');}
   };
   imageBox.onpointerdown=event=>{
    if((gallery.length>1||photoChoices.length>1)&&event.isPrimary&&['touch','pen'].includes(event.pointerType)){
     touch={id:event.pointerId,x:event.clientX,y:event.clientY};
    }
   };
   imageBox.onpointercancel=()=>{touch=null;};
   imageBox.onpointerup=event=>{
    if(!touch||touch.id!==event.pointerId)return;
    const dx=event.clientX-touch.x,dy=event.clientY-touch.y;
    touch=null;
    if(Math.abs(dx)<38||Math.abs(dx)<Math.abs(dy)*1.5)return;
    if(gallery.length>1){galleryIndex=Math.max(0,Math.min(gallery.length-1,galleryIndex+(dx<0?1:-1)));image.loading='eager';setImage();return;}
    const index=photoChoices.indexOf(prepId()),direction=dx<0?1:-1;
    const next=index===-1?(direction>0?photoChoices[0]:photoChoices.at(-1)):photoChoices[index+direction];
    if(next)picker.choose(next);
   };
   function update(q){const count=q.get(selected.variantId)||0,{min,max}=bounds(selected),remaining=max-count;const matching=MFBBasket.read().filter(l=>l.variant===selected.variantId&&MFBPreparation.key(l.preparation)===MFBPreparation.key(preparation)).reduce((n,l)=>n+l.quantity,0);stepper.hidden=!matching;add.hidden=Boolean(matching);packCount.textContent=quantityText(selected,matching);try{stepBasket(MFBBasket.read(),variants,selected,preparation,1);plus.disabled=false;}catch{plus.disabled=true;}minus.setAttribute('aria-label','Decrease quantity of '+p.name+' · '+variantLabel(selected)+' · '+MFBPreparation.name(preparation));plus.setAttribute('aria-label','Increase quantity of '+p.name+' · '+variantLabel(selected)+' · '+MFBPreparation.name(preparation));const other=variants.reduce((sum,v)=>sum+(v.variantId===selected.variantId?0:(q.get(v.variantId)||0)),0);inCart.textContent=matching?'Added: '+quantityText(selected,matching):count?cartQuantityLabel(selected,count):other?`Other sizes: ${other} ${other===1?'pack':'packs'} in cart`:'Not in cart';inCart.classList.toggle('is-empty',!count&&!other);inCart.hidden=!count&&!other;const quote=MFBPreparation.quote(pack(),matching||1,preparation,config);price.textContent=number(quote.total/100)+' Coins';const rupees=document.createElement('small');rupees.className='rupee-value';rupees.textContent='= ₹'+number(quote.total/100);price.append(rupees);if(quote.preparation){const breakdown=document.createElement('small');breakdown.className='preparation-breakdown';breakdown.textContent='Includes ₹'+number(quote.preparation/100)+' preparation';breakdown.setAttribute('aria-label','Produce '+number(quote.produce/100)+' plus preparation '+number(quote.preparation/100)+' equals '+number(quote.total/100)+' MFB Coins');price.append(breakdown);}add.disabled=remaining<1;add.textContent=remaining<1?'Maximum added':'Add '+(measure(selected)?quantityText(selected,bounds(selected).min):'to cart');}
   function updatePhotoChoices(){
    const whole=wholePhoto();
    photoChoices=(picker?.choices||[]).filter(option=>{
     const src=option.id==='whole'?whole:cutPhoto(option.id);
     return !option.legacy&&src&&(option.id==='whole'||src!==whole);
    }).map(option=>option.id);
    imageBox.classList.toggle('preparation-swipe',photoChoices.length>1);
   }
   function select(v){
    selected=v;
    galleryIndex=0;
    if(MFBPreparation.weight(pack())===null)preparation=MFBPreparation.choice(null);
    picker=prepPicker.control(pack(),config,preparation,value=>{
     preparation=value;
     galleryIndex=0;
     image.loading='eager';
     setImage();
     update(quantities());
    },p.name);
    updatePhotoChoices();
    prepBox.hidden=!picker&&!p.description;
    if(picker)prepBox.replaceChildren(picker.element);
    else if(p.description){
     const info=button('Plan details',false,()=>showDetails(p));
     info.className='preparation-trigger';
     info.setAttribute('aria-haspopup','dialog');
     prepBox.replaceChildren(info);
    }else prepBox.replaceChildren();
    for(const b of options.children){
     const active=b.dataset.variant===v.variantId;
     b.classList.toggle('selected',active);
     b.setAttribute('aria-pressed',String(active));
    }
    setImage();
    update(quantities());
   }
   for(const v of variants){const b=button(variantLabel(v),false,()=>select(v));b.dataset.variant=v.variantId;options.append(b);}const savedLine=MFBBasket.read().find(l=>variants.some(v=>v.variantId===l.variant));if(savedLine){selected=variants.find(v=>v.variantId===savedLine.variant);try{MFBPreparation.rate(preparationCatalog[p.handleId],savedLine.preparation);preparation=MFBPreparation.choice(savedLine.preparation);}catch{}}select(selected);updates.push(update);
   add.onclick=()=>{try{const basket=MFBBasket.read(),all=quantities().get(selected.variantId)||0,line=basket.find(l=>l.variant===selected.variantId&&MFBPreparation.key(l.preparation)===MFBPreparation.key(preparation)),increment=all?1:bounds(selected).min,next=addition(all,increment,selected);if(line)line.quantity+=increment;else basket.push({variant:selected.variantId,quantity:increment,preparation:MFBPreparation.choice(preparation)});MFBBasket.write(basket);refresh();pulseCart();toast(p.name+' added · '+next+' packs in cart');}catch(e){toast(e.message);}};
   function step(direction){try{const result=stepBasket(MFBBasket.read(),variants,selected,preparation,direction);MFBBasket.write(result.basket);select(result.variant);refresh();if(direction>0)pulseCart();toast(result.quantity?p.name+' · '+quantityText(result.variant,result.quantity)+' in cart':p.name+' removed');}catch(e){toast(e.message);}}
   plus.onclick=()=>step(1);minus.onclick=()=>step(-1);
   grid.append(node);
   photoRefreshers.set(p.handleId,()=>{
    updatePhotoChoices();setImage();warmPhotos();
    if(photoObserver&&photoChoices.length>1&&!nearVisible){visiblePhotoWarmers.set(imageBox,()=>{nearVisible=true;warmPhotos();});photoObserver.observe(imageBox);}
   });
   if(photoObserver&&photoChoices.length>1){visiblePhotoWarmers.set(imageBox,()=>{nearVisible=true;warmPhotos();});photoObserver.observe(imageBox);}
  }refresh();
 }
 function apply(data,configs){
  if(!data?.ok||!Array.isArray(data.products))return false;
  const next=data.products.filter(available),shape=catalogueShape(next,configs);
  if(catalogueReady&&shape===lastShape){
   for(let i=0;i<next.length;i++){
    const old=products[i],fresh=next[i];if(photoSignature(old)===photoSignature(fresh))continue;
    old.imageUrl=fresh.imageUrl;old.imageVersion=fresh.imageVersion;old.prepImages=fresh.prepImages;old.additionalImages=fresh.additionalImages;
    old.variants.forEach((v,j)=>{v.imageUrl=fresh.variants[j].imageUrl;v.imageVersion=fresh.variants[j].imageVersion;});
    photoRefreshers.get(old.handleId)?.();
   }
   return true;
  }
  lastShape=shape;preparationCatalog=configs;catalogueReady=true;$('status').removeAttribute('data-mfb-pending');grid.setAttribute('aria-busy','false');
  products=next;if(selectedCategory&&selectedCategory!=='All'&&!products.some(p=>p.collection===selectedCategory))selectedCategory='All';if(type!=='All'&&!products.some(p=>p.collection===currentCategory()&&groupKey(productGroup(p))===groupKey(type)))type='All';controls();render();return true;
 }
 $('search').oninput=()=>{const previousCategory=currentCategory();search=$('search').value.trim().toLowerCase();const resetGrocery=/^grocery$/i.test(currentCategory())&&type!=='All';if(resetGrocery)type='All';if(resetGrocery||currentCategory()!==previousCategory)controls();render();};window.addEventListener('pageshow',refresh);window.addEventListener('storage',refresh);
 const memberLoaderSource=document.currentScript?.src||'';
 function productProcessStart(){
  try{
   const state=window.MFBMemberProcessState||(window.MFBMemberProcessState={requests:new Map(),render:null});
   if(!window.MFBMemberProcessLoading){const script=document.createElement('script');script.src=new URL('../assets/member-process.js?v=memberloader1',memberLoaderSource).href;script.async=true;script.onerror=()=>{window.MFBMemberProcessLoading=false;};window.MFBMemberProcessLoading=true;document.head.append(script);}
   const key=Symbol('catalog');state.requests.set(key,{action:'catalog',saving:false});try{state.render?.();}catch{}return ()=>{state.requests.delete(key);try{state.render?.();}catch{}};
  }catch{return ()=>{};}
 }
 let presentation={products:[]};
 try{const saved=JSON.parse(localStorage.getItem(CACHE_KEY)||'null');if(saved?.products)presentation=saved;}catch{}
 async function load(background=false){
  if(loading||background&&(document.hidden||!catalogueReady))return;loading=true;
  const retry=$('harvestRetry');if(retry)retry.hidden=true;
  if(!background){$('status').setAttribute('data-mfb-pending','');$('status').textContent='Loading the harvest…';if(!catalogueReady)$('productCount').textContent='Loading products…';grid.setAttribute('aria-busy','true');}
  let finish=()=>{};if(!background)try{finish=window.MFBLoaders?.start?.('catalog')||productProcessStart();}catch{}
  try{
   const url=window.MFB_CONFIG?.apiUrl;if(!url)throw Error('Product connection is not configured');
   const response=await fetch(url,{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'catalog',data:{}})}),data=await response.json();
   if(!response.ok||!data.ok||!Array.isArray(data.result))throw Error(data.error||'Could not refresh availability');
   const catalog=data.result,configs=Object.fromEntries(catalog.map(p=>[String(p.id),p.preparation]));
   apply(catalogToStorefront(catalog,presentation),configs);
   // The legacy feed only supplies missing whole photos. Never let it override the canonical sheet.
   if(catalog.some(p=>!p.image&&p.variants.some(v=>!v.image))&&Number(presentation.photosFreshUntil||0)<=Date.now()){
    presentation.photosFreshUntil=Date.now()+10000;
    try{
     const reply=await fetch(PRESENTATION_URL,{cache:'no-store'}),fresh=await reply.json();
     if(fresh?.ok&&Array.isArray(fresh.products)){presentation={...fresh,photosFreshUntil:Date.now()+10000};apply(catalogToStorefront(catalog,presentation),configs);try{localStorage.setItem(CACHE_KEY,JSON.stringify(presentation));}catch{}}
    }catch{}
   }
   backgroundFailures=0;
  }catch{
   if(background){backgroundFailures=Math.min(6,backgroundFailures+1);}
   else{$('status').textContent='We could not check current availability. Please refresh to try again.';$('productCount').textContent='Availability unavailable';if(retry)retry.hidden=false;}
  }finally{loading=false;lastRefresh=Date.now();try{finish();}catch{}if(!background){$('status').removeAttribute('data-mfb-pending');grid.setAttribute('aria-busy','false');}}
 }
 function refreshIfDue(force=false){
  if(document.hidden||!catalogueReady||loading)return;
  if(force||Date.now()-lastRefresh>=REFRESH_MS*Math.max(1,backgroundFailures))load(true);
 }
 const retry=$('harvestRetry');if(retry)retry.onclick=()=>load();
 window.setInterval?.(()=>refreshIfDue(),1000);
 document.addEventListener?.('visibilitychange',()=>{if(!document.hidden)refreshIfDue(true);});
 window.addEventListener('pageshow',event=>{if(event.persisted)refreshIfDue(true);});
 window.addEventListener('online',()=>refreshIfDue(true));
 load();
})();
