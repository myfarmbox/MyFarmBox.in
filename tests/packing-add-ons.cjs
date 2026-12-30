const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.join(__dirname,'..');
class Element {
  constructor(tag){this.tag=tag;this.children=[];this.style={};this.textContent='';}
  append(...nodes){this.children.push(...nodes);}
  replaceChildren(...nodes){this.children=nodes;}
}
const document=()=>({head:new Element('head'),body:new Element('body'),createElement:tag=>new Element(tag)});
function load(source){const c={window:{},Intl,URLSearchParams};vm.runInNewContext(source,c);return c.window.MFBReceipt;}
const receipt=load(fs.readFileSync(path.join(root,'packing/receipt.js'),'utf8'));
const lines=['Carrot','Onion','Beetroot','Beans'].map((name,i)=>({lineId:String(i),name,ordered:1,unit:'kg',value:10000,net:1,price:10000}));
const order={id:'TEST',name:'Example',address:'Test address',deliveryDate:'2027-01-03',total:40000,lines,packed:lines.map(l=>({lineId:l.lineId,actual:1,skipped:false,value:10000,addOn:['1','3'].includes(l.lineId)}))};
function render(value,bill=false,renderer=receipt){const d=document();renderer.render(d,value,{bill});return d;}
const table=d=>d.body.children.find(x=>x.tag==='table');
const rows=d=>table(d).children.find(x=>x.tag==='tbody').children;
const names=d=>rows(d).map(x=>x.children[0].textContent);
assert.deepEqual(names(render(order)),['Add-on items','Onion','Beans','Basket items','Carrot','Beetroot']);
assert.deepEqual(order.lines.map(x=>x.name),['Carrot','Onion','Beetroot','Beans'],'render must not reorder the saved order');
const noAddOns={...order,packed:order.packed.map(l=>({...l,addOn:false}))};
assert.deepEqual(names(render(noAddOns)),['Carrot','Onion','Beetroot','Beans']);
const allAddOns={...order,packed:order.packed.map(l=>({...l,addOn:true}))};
assert.deepEqual(names(render(allAddOns)),['Add-on items','Carrot','Onion','Beetroot','Beans']);
assert.equal(rows(render(allAddOns))[0].children[0].colSpan,3);
const draft={...order,packed:undefined,draft:order.packed};
assert.deepEqual(names(render(draft)),names(render(order)),'saved progress must retain grouping before packing');
const reloaded=JSON.parse(JSON.stringify(order));
assert.deepEqual(names(render(reloaded)),names(render(order)),'grouping survives server JSON roundtrip');
const corrected={...order,lines:lines.map(l=>({...l,addOn:['1','3'].includes(l.lineId)})),packed:order.packed.map(({addOn,...rest})=>rest)};
assert.deepEqual(names(render(corrected)),names(render(order)),'bill corrections can rebuild packed quantities without losing source flags');
const preview={...draft,packed:[],draft:draft.draft};
assert.deepEqual(names(render(preview)),names(render(order)),'unmeasured preview rows still retain Add-on selections');
const unmarked={...order,packed:undefined,lines:lines.map(l=>({...l,addOn:true})),draft:lines.map(l=>({lineId:l.lineId,addOn:false}))};
assert.deepEqual(names(render(unmarked)),lines.map(l=>l.name),'unticking a saved Add-on takes precedence over source metadata');
const bill={...order,bill:{lines:order.packed,total:40000,coinsAfter:10000,version:2,at:'2026-12-30T01:00:00.000Z'}};
assert.deepEqual(names(render(bill,true)),lines.map(l=>l.name),'bills retain their original item order');
if(process.env.ORIGINAL_RECEIPT){
  const old=load(fs.readFileSync(process.env.ORIGINAL_RECEIPT,'utf8'));
  for(const value of [bill,{...bill,bill:{...bill.bill,lines:bill.bill.lines.map((l,i)=>i===1?{...l,actual:0,skipped:true,value:0}:l),total:30000}}]){
    assert.deepEqual(render(value,true).body,render(value,true,old).body,'full bill markup, totals, quantities and footer remain identical');
  }
}
console.log('Passed add-ons first, stable basket order, divider, no/all add-ons, draft/reload/correction persistence, unticking, and unchanged bill rendering.');
