const assert=require('node:assert/strict');global.MFBPreparation=require('../../assets/preparation.js');const P=global.MFBPreparation;
const {stepBasket,quantityText,sizeLadder}=require('../products.js');
const sizes=[100,250,500,1000].map(n=>({variantId:'s'+n,netQty:n===1000?1:n,uom:n===1000?'kg':'g',option1Value:n===1000?'1 kg':n+' g',minQuantity:1,maxQuantity:3,price:n/10}));
const prep={peeled:true,chopped:true};let selected=sizes[0],basket=[{variant:'unrelated',quantity:2},{variant:'s100',quantity:1,preparation:prep}];
for(const expected of ['250 g','500 g','1 kg','2 kg','3 kg']){const r=stepBasket(basket,sizes,selected,prep,1);selected=r.variant;basket=r.basket;assert.equal(quantityText(selected,r.quantity),expected);assert.equal(basket.filter(x=>x.variant!=='unrelated').length,1);assert.deepEqual(basket[0],{variant:'unrelated',quantity:2});assert.deepEqual(basket.at(-1).preparation,prep);}
assert.throws(()=>stepBasket(basket,sizes,selected,prep,1),/allows/);
for(const expected of ['2 kg','1 kg','500 g','250 g','100 g','0 g']){const r=stepBasket(basket,sizes,selected,prep,-1);selected=r.variant;basket=r.basket;assert.equal(quantityText(selected,r.quantity),expected);}
assert.deepEqual(basket,[{variant:'unrelated',quantity:2}]);
// Other preparation groups are not replaced.
basket=[{variant:'s100',quantity:1,preparation:prep},{variant:'s250',quantity:1,preparation:{peeled:false,chopped:false}}];let r=stepBasket(basket,sizes,sizes[0],prep,1);assert.equal(r.basket.length,2);assert.equal(r.basket[0].quantity,1);assert.equal(r.basket.at(-1).variant,'s250');
// Existing lines of the same preparation are combined without doubling.
r=stepBasket([{variant:'s100',quantity:1,preparation:prep},{variant:'s250',quantity:1,preparation:prep}],sizes,sizes[0],prep,1);assert.equal(r.basket.length,1);assert.equal(r.variant.variantId,'s500');assert.equal(r.quantity,1);
// Services and ambiguous equal-weight variants do not get converted.
const regular={...sizes[0],variantId:'regular',option1Value:'Regular'},cleaned={...regular,variantId:'cleaned',option1Value:'Cleaned'};assert.equal(sizeLadder([regular,cleaned],regular).length,1);r=stepBasket([{variant:'regular',quantity:1}], [regular,cleaned],regular,{peeled:false,chopped:false},1);assert.equal(r.variant.variantId,'regular');assert.equal(r.quantity,2);
assert.equal(sizeLadder([...sizes,{...sizes[0],variantId:'duplicate'}],sizes[0]).length,1);
assert.equal(quantityText({netQty:500,uom:'ml',option1Value:'500 ml'},3),'1.5 L');
// Preparation fees use actual new total, and chopping never stacks peeling fees.
assert.equal(P.quote({price:10000,net:1,unit:'kg'},2,prep,{version:1,peeled:true,chopped:true,peelRate:4000,chopRate:6000}).total,32000);
console.log('PASS ascending/descending size ladder, removal, largest-pack multiples, bounds, existing groups, service variants and preparation totals');
