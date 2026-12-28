const assert=require('node:assert/strict');
const {createPhotoWarmer}=require('../products.js');
const requests=[];
class FakeImage {set src(value){this.url=value;requests.push(this);}}
const warmer=createPhotoWarmer(FakeImage,2);
warmer.add('a');warmer.add('b');warmer.add('c');warmer.add('a');
assert.deepEqual(requests.map(i=>i.url),['a','b']);
assert.equal(requests[0].fetchPriority,'low');
requests[0].onload();
assert.deepEqual(requests.map(i=>i.url),['a','b','c']);
warmer.add('d');warmer.clearPending();
requests[1].onerror();requests[2].onload();
assert.equal(requests.length,3);
warmer.add('b');warmer.add('d');warmer.add('a');
assert.deepEqual(requests.map(i=>i.url),['a','b','c','b','d']);
console.log('PASS bounded, deduplicated preparation-photo warming and retry');
