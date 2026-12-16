'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.webmanifest')));
assert.equal(manifest.display,'standalone');assert.equal(manifest.scope,'/');assert.equal(manifest.start_url,'/products/');assert.deepEqual(manifest.icons.map(i=>i.sizes),['192x192','512x512']);
for(const file of ['index.html','products/index.html','cart/index.html','account/index.html','community/index.html']){const h=fs.readFileSync(path.join(root,file),'utf8');assert.equal((h.match(/rel="manifest"/g)||[]).length,1);assert.equal((h.match(/member-app.js/g)||[]).length,1);}
const events={},calls=[],notifications=[],opened=[];let fail=false;
const self={location:{origin:'https://myfarmbox.in'},registration:{showNotification:async(...args)=>notifications.push(args)},clients:{claim:async()=>{},matchAll:async()=>[],openWindow:async url=>opened.push(url)},addEventListener:(k,fn)=>events[k]=fn};
vm.runInNewContext(fs.readFileSync(path.join(root,'member-app-sw.js'),'utf8'),{self,URL,Response,fetch:async(req,opts)=>{calls.push({req,opts});if(fail)throw Error('offline');return new Response('fresh');}});
async function request(url,{method='GET',mode='cors'}={}){let response;events.fetch({request:{url,method,mode},respondWith:p=>response=p});return response?await response:undefined;}
(async()=>{
for(const url of ['https://api.example.com/balance','https://myfarmbox.in/api/orders','https://myfarmbox.in/dashboard/'])assert.equal(await request(url,{mode:'navigate'}),undefined);
assert.equal(await request('https://myfarmbox.in/api/order',{method:'POST'}),undefined);
assert.equal(await (await request('https://myfarmbox.in/products/',{mode:'navigate'})).text(),'fresh');assert.equal(calls.at(-1).opts.cache,'no-store');
await request('https://myfarmbox.in/assets/member.js');assert.equal(calls.at(-1).opts.cache,'no-store');
fail=true;const offline=await request('https://myfarmbox.in/cart/',{mode:'navigate'});assert.equal(offline.status,503);assert.match(await offline.text(),/You’re offline/);assert.equal(offline.headers.get('Cache-Control'),'no-store');
assert.equal(await request('https://myfarmbox.in/api/balance'),undefined);
const source=fs.readFileSync(path.join(root,'assets/member-app.js'),'utf8');new vm.Script(source);assert(!/location\.reload\(|localStorage|sessionStorage|skipWaiting\(/.test(source));assert.match(source,/updateViaCache:'none'/);
let pending;
const waitUntil=promise=>{pending=promise;};
events.push({data:{json:()=>({type:'cutoff',delivery:'Sunday'})},waitUntil});
await pending;
assert.match(notifications[0][1].body,/7 PM IST for Sunday delivery/);
assert.equal(notifications[0][1].tag,'mfb-harvest-cutoff');
events.notificationclick({notification:{tag:'mfb-harvest-cutoff',close(){}},waitUntil});
await pending;
assert.deepEqual(opened,['https://myfarmbox.in/products/']);
let ready;
events.message({data:'mfb-cutoff-push-ready',ports:[{postMessage:value=>{ready=value;}}]});
assert.equal(ready,'mfb-cutoff-push-v1');
console.log('PASS push display, tap destination and readiness handshake');
console.log('PASS manifest, member routes, live network-only page/assets, API and POST bypass, dashboard isolation, offline fallback, no forced reload or storage/auth mutation');
})().catch(e=>{console.error(e);process.exitCode=1});
