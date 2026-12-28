const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
class Node{constructor(){this.children=[];this.dataset={};this.classList={toggle(){},add(){}};this.value='1';this.disabled=false;}append(...n){this.children.push(...n);}replaceChildren(...n){this.children=n;}setAttribute(k,v){this[k]=v;}removeAttribute(k){delete this[k];}querySelector(s){return this.nodes[s];}showModal(){this.open=true;}close(){this.open=false;}}
const ids=['floatingCart','grid','status','filters','harvestTabs','productCount','categoryTitle','visibleCount','search','toast','harvestRetry'];const nodes=Object.fromEntries(ids.map(id=>[id,new Node()]));
nodes['card-template']={content:{cloneNode(){const n=new Node();n.nodes=Object.fromEntries(['img','.image','.preparation-slot','.pack-stepper','.pack-minus','.pack-plus','.pack-count','.options','.quantity','.add','.minus','.plus','.in-cart','.price','h3','.collection','.tanglish'].map(s=>[s,new Node()]));return n;}}};
const data={ok:true,products:[{handleId:'tomato',name:'Tomato',collection:'Vegetables',Harvest_Type:'Essential',variants:[{variantId:'tomato-small',available:true,price:25,option1Value:'250 g',minQty:1,maxQty:3},{variantId:'tomato-big',available:true,price:50,option1Value:'500 g'}]},{name:'Mango',collection:'Fruits',harvestType:'Seasonal',variants:[{variantId:'mango',available:true,price:100,option1Value:'1 kg'}]}]};let attempts=0,basket=[],pulses=0;nodes.floatingCart.animate=()=>{pulses++;};
const warmRequests=[];let observer;
class WarmImage{set src(url){warmRequests.push(url);}}
class Observer{constructor(callback){this.callback=callback;this.targets=[];observer=this;}observe(target){this.targets.push(target);}unobserve(target){this.targets=this.targets.filter(t=>t!==target);}disconnect(){this.targets=[];}}
const ctx=vm.createContext({URL,location:{href:'https://myfarmbox.github.io/MyFarmBox.in/products/'},document:{getElementById:id=>nodes[id],createElement:()=>new Node(),body:new Node()},window:{Image:WarmImage,IntersectionObserver:Observer,MFB_CONFIG:{apiUrl:'https://proxy.test'},addEventListener(){}},Intl,localStorage:{getItem:()=>JSON.stringify(data),setItem(){}},fetch:async()=>{if(++attempts===1)throw Error('network');return ({ok:true,json:async()=>({ok:true,result:[{id:'tomato',name:'Tomato',category:'Vegetables',harvestType:'Essential',image:'product-photos/tomato.webp',prepImages:{shredded:'https://photos.test/shredded.webp',diced:'https://photos.test/diced.webp'},preparation:{version:1,chopped:true,chopRate:2000,cutStyles:['shredded','diced']},variants:[{id:'tomato-small',label:'250 g',net:250,unit:'g',price:2500,min:1,max:3},{id:'tomato-big',label:'500 g',net:500,unit:'g',price:5000,min:1,max:99}]},{id:'mango',name:'Mango',category:'Fruits',image:'product-photos/mango.webp',variants:[{id:'mango',label:'1 kg',net:1,unit:'kg',price:10000,min:1,max:99}]}]})});},MFBBasket:{read:()=>basket,write:v=>basket=v,refresh(){}},setTimeout:()=>1,clearTimeout(){}});
vm.runInContext(fs.readFileSync(__dirname+'/../../assets/preparation.js','utf8'),ctx);
vm.runInContext(fs.readFileSync(__dirname+'/../../assets/product-compact-preparation.js','utf8'),ctx);
vm.runInContext(fs.readFileSync(__dirname+'/../products.js','utf8'),ctx);
(async()=>{ await new Promise(setImmediate);
 assert.equal(nodes.harvestRetry.hidden,false);
 assert.equal(nodes.status['data-mfb-pending'],undefined);
 assert.match(nodes.status.textContent,/Could not|could not/i);
 nodes.search.value='tomato';nodes.search.oninput();
 assert.match(nodes.status.textContent,/Could not|could not/i);
 nodes.harvestRetry.onclick();
 assert.equal(nodes.harvestRetry.hidden,true);
 assert.equal(nodes.status['data-mfb-pending'],'');
 await new Promise(setImmediate);
 assert.equal(nodes.status['data-mfb-pending'],undefined);
 assert.equal(nodes.grid['aria-busy'],'false');
 assert.equal(nodes.grid.children.length,1);
 console.log('PASS failed catalogue load, search while unavailable, retry and skeleton cleanup');
})().catch(e=>{console.error(e);process.exitCode=1;});
