const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.join(__dirname,'..');
const entry=require('../packing/added-quantity.js'),preparation=require('../assets/preparation.js');
const context=vm.createContext({stockQuantity_(value){const n=Number(value);if(!Number.isFinite(n)||n<0.001||n>1000000||Math.abs(n*1000-Math.round(n*1000))>0.00001)throw Error('Invalid measured quantity');return Math.round(n*1000)/1000;}});
vm.runInContext(fs.readFileSync(path.join(root,'Members-3.0/PackingAddedQuantity.gs'),'utf8'),context);
for(const [unit,net] of [['kg',1],['g',1000],['L',1],['mL',1000]]){
  const variant={id:'batter',unit,net,price:10000,min:1,max:99};
  const addition=entry.request(variant,'.4');
  assert.equal(addition.quantity,1,'retain catalogue pack count');
  assert.equal(addition.actual,0.4,'retain fractional measured quantity');
  const settings=entry.settings(variant),actual=context.packingAddedActual_(addition,settings.unit);
  assert.equal(actual,0.4);
  assert.equal(preparation.actual({price:variant.price,net:settings.net,preparationRate:0},actual).value,4000);
}
assert.equal(entry.settings({unit:'mL',net:500}).value,0.5);
assert.equal(preparation.actual({price:11000,net:0.5,preparationRate:0},0.4).value,8800,'400 mL of a 500 mL pack prorates correctly');
assert.equal(context.packingAddedActual_({quantity:1},'kg'),null,'legacy pack-only requests still require weighing');
for(const unit of ['pcs','bunch']){
  assert.throws(()=>entry.request({id:'item',unit,net:1},'.4'),/whole/);
  assert.throws(()=>context.packingAddedActual_({actual:0.4},unit),/whole/);
  assert.equal(entry.request({id:'item',unit,net:1},2).actual,2);
}
for(const actual of ['',null,0,-1,'invalid',Infinity,0.0001,1000001]){
  assert.throws(()=>entry.request({id:'batter',unit:'kg',net:1},actual));
  assert.throws(()=>context.packingAddedActual_({actual},'kg'));
}
console.log('Passed measured 0.4 kg/L, g/mL conversion, proportional price, whole counts, legacy requests and invalid quantities.');

// Exercise the real add-item click handler, including its request shape and error path.
const packingSource=fs.readFileSync(path.join(root,'packing/packing.js'),'utf8');
const handler=packingSource.slice(packingSource.indexOf("  $('addDraftItem').onclick="),packingSource.indexOf("  $('savePacked').onclick="));
const fields={addDraftItem:{},addVariant:{value:'batter'},addQuantity:{value:'.4'},addSearchHint:{}};
const writes=[],messages=[];
vm.runInNewContext(handler,{editable:()=>true,working:false,$:id=>fields[id],catalog:[{variants:[{id:'batter',unit:'L',net:1,min:1,max:99}]}],MFBPackingAddedQuantity:entry,save:(...args)=>writes.push(args),selected:{id:'example-order'},draft:[{lineId:'existing',actual:0.25,skipped:false}],status:message=>messages.push(message)});
fields.addDraftItem.onclick();
assert.equal(writes.length,1);assert.equal(writes[0][0],'saveOrderProgress');
assert.equal(writes[0][1].additions[0].quantity,1);
assert.equal(writes[0][1].additions[0].actual,0.4);
assert.equal(writes[0][1].lines[0].actual,0.25,'preserve other entered weights');
fields.addQuantity.value='';fields.addDraftItem.onclick();
assert.equal(writes.length,1,'reject invalid weight before saving');
assert.match(messages[0],/positive actual quantity/);
console.log('Passed real add-item handler, saved actual 0.4, preserved other weights and invalid-input feedback.');
