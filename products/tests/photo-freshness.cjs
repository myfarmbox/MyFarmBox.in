const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
class Node{constructor(){this.children=[];this.dataset={};this.classList={toggle(){},add(){}};this.value='1';this.disabled=false;}append(...n){this.children.push(...n);}replaceChildren(...n){this.children=n;}setAttribute(k,v){this[k]=v;}removeAttribute(k){delete this[k];}querySelector(s){return this.nodes[s];}showModal(){this.open=true;}close(){this.open=false;}}
const ids=['floatingCart','grid','status','filters','harvestTabs','productCount','categoryTitle','visibleCount','search','toast'];const nodes=Object.fromEntries(ids.map(id=>[id,new Node()]));
nodes['card-template']={content:{cloneNode(){const n=new Node();n.nodes=Object.fromEntries(['img','.image','.preparation-slot','.pack-stepper','.pack-minus','.pack-plus','.pack-count','.options','.quantity','.add','.minus','.plus','.in-cart','.price','h3','.collection','.tanglish'].map(s=>[s,new Node()]));return n;}}};
const data={ok:true,products:[{handleId:'tomato',name:'Tomato',collection:'Vegetables',Harvest_Type:'Essential',variants:[{variantId:'tomato-small',available:true,price:25,option1Value:'250 g',minQty:1,maxQty:3},{variantId:'tomato-big',available:true,price:50,option1Value:'500 g'}]},{name:'Mango',collection:'Fruits',harvestType:'Seasonal',variants:[{variantId:'mango',available:true,price:100,option1Value:'1 kg'}]}]};let basket=[],pulses=0;nodes.floatingCart.animate=()=>{pulses++;};
const warmRequests=[];let observer,poll,now=10000,revision=0,requests=0;
class WarmImage{set src(url){warmRequests.push(url);}}
class Observer{constructor(callback){this.callback=callback;this.targets=[];observer=this;}observe(target){this.targets.push(target);}unobserve(target){this.targets=this.targets.filter(t=>t!==target);}disconnect(){this.targets=[];}}
const ctx=vm.createContext({URL,location:{href:'https://myfarmbox.github.io/MyFarmBox.in/products/'},document:{getElementById:id=>nodes[id],createElement:()=>new Node(),body:new Node()},window:{Image:WarmImage,IntersectionObserver:Observer,MFB_CONFIG:{apiUrl:'https://proxy.test'},addEventListener(){},setInterval(fn){poll=fn;}},Date:{now:()=>now},Intl,localStorage:{getItem:()=>JSON.stringify(data),setItem(){}},fetch:async()=>{requests++;return ({ok:true,json:async()=>({ok:true,result:[{id:'tomato',name:'Tomato',category:'Vegetables',harvestType:'Essential',image:revision===2?'product-photos/tomato-new.webp':'product-photos/tomato.webp',imageVersion:revision?'2026-12-28T12:30:00Z':'',prepImages:{shredded:revision===1?'product-photos/shredded-new.webp':'product-photos/shredded.webp',diced:'https://photos.test/diced.webp'},preparation:{version:1,chopped:true,chopRate:2000,cutStyles:['shredded','diced']},variants:[{id:'tomato-small',label:'250 g',net:250,unit:'g',price:2500,min:1,max:3},{id:'tomato-big',label:'500 g',net:500,unit:'g',price:5000,min:1,max:99}]},{id:'mango',name:'Mango',category:'Fruits',image:'product-photos/mango.webp',variants:[{id:'mango',label:'1 kg',net:1,unit:'kg',price:10000,min:1,max:99}]}]})});},MFBBasket:{read:()=>basket,write:v=>basket=v,refresh(){}},setTimeout:()=>1,clearTimeout(){}});
vm.runInContext(fs.readFileSync(__dirname+'/../../assets/preparation.js','utf8'),ctx);
vm.runInContext(fs.readFileSync(__dirname+'/../../assets/product-compact-preparation.js','utf8'),ctx);
vm.runInContext(fs.readFileSync(__dirname+'/../products.js','utf8'),ctx);

(async()=>{
 await new Promise(setImmediate);
 const card=nodes.grid.children[0],mango=nodes.grid.children[1],image=card.nodes.img;
 const picker=card.nodes['.preparation-slot'].children[0],shredded=picker.children[1];
 const original='https://myfarmbox.github.io/MyFarmBox.in/product-photos/tomato.webp';
 assert.equal(image.src,original);
 assert.equal(requests,1);
 now+=5000;poll();await new Promise(setImmediate);
 assert.equal(requests,2);assert.equal(nodes.grid.children[0],card);assert.equal(image.src,original);
 shredded.onclick();
 assert.match(image.src,/shredded\.webp$/);
 revision=1;now+=5000;poll();await new Promise(setImmediate);
 assert.equal(nodes.grid.children[0],card);assert.equal(nodes.grid.children[1],mango);
 assert.equal(shredded['aria-pressed'],'true');assert.match(image.src,/shredded-new\.webp\?mfbv=/);
 assert.equal(nodes.grid['aria-busy'],'false');
 picker.children[0].onclick();
 assert.match(image.src,/tomato\.webp\?mfbv=/);
 revision=2;now+=5000;poll();await new Promise(setImmediate);
 assert.match(image.src,/tomato-new\.webp\?mfbv=/);
 assert.equal(nodes.grid.children[0],card);
 ctx.document.hidden=true;now+=5000;poll();await new Promise(setImmediate);
 assert.equal(requests,4);
 const {resolveImage}=require('../products.js');
 assert.equal(resolveImage('https://photos.test/signed.webp?sig=123','https://myfarmbox.in/products/','v2'),'https://photos.test/signed.webp?sig=123');
 console.log('PASS background refresh, unchanged DOM, new prep photo, same-path image revision, replaced whole photo, hidden-tab pause, signed URL preservation');
})().catch(e=>{console.error(e);process.exitCode=1;});
