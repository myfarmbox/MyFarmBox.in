const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
class Node{constructor(){this.children=[];this.dataset={};this.classList={toggle(){},add(){}};this.value='1';this.disabled=false;}append(...n){this.children.push(...n);}replaceChildren(...n){this.children=n;}setAttribute(k,v){this[k]=v;}removeAttribute(k){delete this[k];}querySelector(s){return this.nodes[s];}showModal(){this.open=true;}close(){this.open=false;}}
const ids=['floatingCart','grid','status','filters','harvestTabs','productCount','categoryTitle','visibleCount','search','toast'];const nodes=Object.fromEntries(ids.map(id=>[id,new Node()]));
nodes['card-template']={content:{cloneNode(){const n=new Node();n.nodes=Object.fromEntries(['img','.image','.preparation-slot','.pack-stepper','.pack-minus','.pack-plus','.pack-count','.options','.quantity','.add','.minus','.plus','.in-cart','.price','h3','.collection','.tanglish'].map(s=>[s,new Node()]));return n;}}};
const data={ok:true,products:[{handleId:'tomato',name:'Tomato',collection:'Vegetables',Harvest_Type:'Essential',variants:[{variantId:'tomato-small',available:true,price:25,option1Value:'250 g',minQty:1,maxQty:3},{variantId:'tomato-big',available:true,price:50,option1Value:'500 g'}]},{name:'Mango',collection:'Fruits',harvestType:'Seasonal',variants:[{variantId:'mango',available:true,price:100,option1Value:'1 kg'}]}]};let basket=[],pulses=0;nodes.floatingCart.animate=()=>{pulses++;};
const warmRequests=[];let observer;
class WarmImage{set src(url){warmRequests.push(url);}}
class Observer{constructor(callback){this.callback=callback;this.targets=[];observer=this;}observe(target){this.targets.push(target);}unobserve(target){this.targets=this.targets.filter(t=>t!==target);}disconnect(){this.targets=[];}}
const ctx=vm.createContext({URL,location:{href:'https://myfarmbox.github.io/MyFarmBox.in/products/'},document:{getElementById:id=>nodes[id],createElement:()=>new Node(),body:new Node()},window:{Image:WarmImage,IntersectionObserver:Observer,MFB_CONFIG:{apiUrl:'https://proxy.test'},addEventListener(){}},Intl,localStorage:{getItem:()=>JSON.stringify(data),setItem(){}},fetch:async()=>({ok:true,json:async()=>({ok:true,result:[{id:'tomato',name:'Tomato',category:'Vegetables',harvestType:'Essential',imageTag:'Native Variety',image:'product-photos/tomato.webp',prepImages:{shredded:'https://photos.test/shredded.webp',diced:'https://photos.test/diced.webp'},preparation:{version:1,chopped:true,chopRate:2000,cutStyles:['shredded','diced']},variants:[{id:'tomato-small',label:'250 g',net:250,unit:'g',price:2500,min:1,max:3},{id:'tomato-big',label:'500 g',net:500,unit:'g',price:5000,min:1,max:99}]},{id:'mango',name:'Mango',category:'Fruits',image:'product-photos/mango.webp',variants:[{id:'mango',label:'1 kg',net:1,unit:'kg',price:10000,min:1,max:99}]}]})}),MFBBasket:{read:()=>basket,write:v=>basket=v,refresh(){}},setTimeout:()=>1,clearTimeout(){}});
vm.runInContext(fs.readFileSync(__dirname+'/../../assets/preparation.js','utf8'),ctx);
vm.runInContext(fs.readFileSync(__dirname+'/../../assets/product-compact-preparation.js','utf8'),ctx);
vm.runInContext(fs.readFileSync(__dirname+'/../products.js','utf8'),ctx);
(async()=>{
 await new Promise(setImmediate);const card=nodes.grid.children[0];
 assert.equal(card.nodes['.image'].children.find(n=>n.className==='product-tag').textContent,'Native Variety');assert.equal(nodes.grid.children[1].nodes['.image'].children.length,0);
 assert.equal(card.nodes['.add'].textContent,'Add 250 g');card.nodes['.add'].onclick();
 assert.equal(basket[0].variant,'tomato-small');assert.equal(card.nodes['.pack-count'].textContent,'250 g');assert.equal(card.nodes['.in-cart'].textContent,'Added: 250 g');
 card.nodes['.pack-plus'].onclick();assert.equal(basket.length,1);assert.equal(basket[0].variant,'tomato-big');assert.equal(card.nodes['.pack-count'].textContent,'500 g');assert.equal(card.nodes['.price'].textContent,'50 Coins');
 card.nodes['.pack-plus'].onclick();assert.equal(basket[0].quantity,2);assert.equal(card.nodes['.pack-count'].textContent,'1 kg');assert.equal(card.nodes['.price'].textContent,'100 Coins');
 card.nodes['.pack-minus'].onclick();assert.equal(card.nodes['.pack-count'].textContent,'500 g');card.nodes['.pack-minus'].onclick();assert.equal(card.nodes['.pack-count'].textContent,'250 g');card.nodes['.pack-minus'].onclick();assert.equal(basket.length,0);assert.equal(card.nodes['.pack-stepper'].hidden,true);assert.equal(card.nodes['.in-cart'].hidden,true);
 const picker=card.nodes['.preparation-slot'].children[0];
 const image=card.nodes.img,imageBox=card.nodes['.image'];
 const wholeSrc='https://myfarmbox.github.io/MyFarmBox.in/product-photos/tomato.webp';
 const [whole,shredded,cubes]=picker.children;
 assert.deepEqual([whole,shredded,cubes].map(b=>b.textContent),['Whole','Shredded','Cubes']);
 assert.equal(whole['aria-pressed'],'true');
 assert.equal(nodes.grid.children[1].nodes['.preparation-slot'].hidden,true);
 assert.equal(image.src,wholeSrc);
 assert.equal(warmRequests.length,0);
 assert.deepEqual(observer.targets,[imageBox]);
 observer.callback([{isIntersecting:true,target:imageBox}]);
 assert.equal(warmRequests.length,0,'wait for the main photo');
 image.naturalWidth=1000;image.onload();
 assert.deepEqual(warmRequests,['https://photos.test/shredded.webp','https://photos.test/diced.webp']);
 shredded.onclick();
 assert.equal(shredded['aria-pressed'],'true');
 assert.equal(image.loading,'eager');
 assert.equal(image.src,'https://photos.test/shredded.webp');
 assert.equal(card.nodes['.price'].textContent,'30 Coins');
 assert.equal(basket.length,0);
 card.nodes['.add'].onclick();

 function swipe(x,y){
  imageBox.onpointerdown({isPrimary:true,pointerType:'touch',pointerId:1,clientX:150,clientY:30});
  imageBox.onpointerup({pointerId:1,clientX:x,clientY:y});
 }
 swipe(80,160);
 assert.equal(shredded['aria-pressed'],'true');
 swipe(80,34);
 assert.equal(cubes['aria-pressed'],'true');
 assert.equal(image.src,'https://photos.test/diced.webp');
 assert.equal(basket.length,1);
 card.nodes['.add'].onclick();
 assert.equal(basket.length,2);
 assert.equal(basket[0].preparation.cutStyle,'shredded');
 assert.equal(basket[1].preparation.cutStyle,'diced');

 card.nodes['.options'].children[1].onclick();
 const changedPicker=card.nodes['.preparation-slot'].children[0];
 assert.equal(changedPicker.children[2]['aria-pressed'],'true');
 assert.equal(card.nodes['.price'].textContent,'60 Coins');
 image.onerror();
 assert.equal(image.src,wholeSrc);
 swipe(220,29);
 assert.equal(changedPicker.children[1]['aria-pressed'],'true');
 assert.equal(image.src,'https://photos.test/shredded.webp');
 console.log('PASS card size steps, separate cuts, photo switching, swipe, and fallback');
})().catch(e=>{console.error(e);process.exitCode=1;});
