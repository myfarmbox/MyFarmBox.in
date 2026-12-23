const assert=require('node:assert/strict');
const share=require('./warehouse-share.js'),slips=require('./warehouse-slips.js');
const item=(product,name,unit,label,quantities)=>({product,name,unit,label,allocations:quantities.map(([orderId,quantity,packs])=>({orderId,quantity,packs}))});
const source={warehouseVersion:2,from:'2026-12-21',to:'2026-12-23',generatedAt:'2026-12-23T06:00:00Z',preparedBy:'Test team',orderCount:2,
 orders:[{id:'A',name:'Member A',deliveryDate:'2026-12-23'},{id:'B',name:'Excluded member',deliveryDate:'2026-12-23'}],groups:[
  {name:'Cleaning',items:[item('palak','Palak','bunch','With stem',[['A',2,2],['B',5,5]]),item('palak','Palak','bunch','Without stem',[['A',3,3]])]},
  {name:'Greens packing (no cleaning)',items:[item('palak','Palak','bunch','Regular',[['A',4,4]])]},
  {name:'Chopping',items:[item('carrot','Carrot','kg','Diced (Cubes)',[['A',1.25,5]])]},
  {name:'Skin peeling',items:[item('carrot','Carrot','kg','Peeled',[['A',0.75,3]])]},
  {name:'Vegetables & Fruits packing',items:[item('carrot','Carrot','kg','Whole',[['A',1,1]]),item('apple','Apple','pcs','Whole',[['A',3,3]])]},
  {name:'Packing',items:[item('rice','Rice','kg','1 kg',[['A',2,2]])]}
 ]};
const catalog=[{id:'rice',category:'Grocery'}];
const selected=share.select(source,new Set(['A']));
const [greens,produce,pantry]=slips.build(selected,catalog);
assert.equal(selected.orderCount,1);
assert.equal(greens.total,'9 bunch');assert.equal(greens.products.length,1);assert.equal(greens.packs,9);
assert.equal(greens.products[0].tasks.length,3);
assert.deepEqual(greens.taskTotals,[{name:'Cleaning',total:'5 bunch'},{name:'Greens packing (no cleaning)',total:'4 bunch'}]);
assert.equal(produce.total,'3 kg + 3 pcs');assert.equal(produce.products.length,2);
assert.equal(produce.packs,12);assert.equal(pantry.total,'2 kg');
const carrot=produce.products.find(p=>p.name==='Carrot');
assert.equal(carrot.tasks.length,3);assert.equal(carrot.tasks[0].quantity,1.25);
const prep=slips.preparation([greens,produce,pantry]);
assert.deepEqual(prep.map(s=>s.total),['5 bunch','0.75 kg','1.25 kg']);
assert.equal(prep[0].products.length,1);assert.equal(prep[0].products[0].tasks.length,2);
assert.equal(prep[2].products.length,1);assert.equal(prep[2].products[0].tasks[0].quantity,1.25);
const html=slips.html(selected,catalog);
assert.equal((html.match(/class="warehouse-slip"/g)||[]).length,5);
assert.equal((html.match(/class="slip-checkbox"/g)||[]).length,7);
assert.equal((html.match(/class="slip-brand"/g)||[]).length,5);
assert.equal((html.match(/class="slip-footer"/g)||[]).length,5);
assert(!html.includes('Excluded member'));assert(html.includes('Cleaned with stem'));assert(html.includes('Cleaned without stem'));
assert(html.includes('Diced (Cubes)'));assert(html.includes('100% Natural Produce'));
assert.deepEqual(slips.build(share.select(source,new Set()),catalog).map(s=>s.total),['0','0','0']);
const uncategorised=slips.build(selected,[]);
assert.equal(uncategorised.find(s=>s.id==='review').total,'2 kg');
const reviewHtml=slips.html(selected,[]);
assert.equal((reviewHtml.match(/class="warehouse-slip"/g)||[]).length,5);
assert(reviewHtml.includes('Category to review'));assert(reviewHtml.includes('Rice'));
assert.equal((reviewHtml.match(/class="slip-checkbox"/g)||[]).length,7);
const malicious=structuredClone(selected);malicious.orders[0].name='<img src=x onerror=alert(1)>';
assert(!slips.html(malicious,catalog).includes('<img src=x'));
const decimal=structuredClone(selected);decimal.groups=[{name:'Grocery',items:[{product:'rice',name:'Rice',unit:'kg',quantity:0.1,breakdown:[],orderIds:['A']},{product:'rice',name:'Rice',unit:'kg',quantity:0.2,breakdown:[],orderIds:['A']}]}];
assert.equal(slips.build(decimal)[2].total,'0.3 kg');
// One product with different measurement units still gets only one task checkbox.
const mixed=structuredClone(selected);mixed.groups[0].items.push({...mixed.groups[0].items[0],unit:'kg',quantity:0.5});
assert.equal(slips.build(mixed,catalog)[0].products.length,1);
console.log('Warehouse slips: quantities, selection, preparation, checkboxes and escaping passed.');
module.exports={source,catalog};
