import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import worker,{campaignInput,cutoffEnd,validSubscription,safeLink,drain} from './worker.mjs';
const monday=Date.parse('2026-12-28T11:30:00Z'),tuesday=Date.parse('2026-12-29T11:30:00Z');
const base={requestId:crypto.randomUUID(),title:'Harvest reminder',body:'Orders close at 7 PM.',url:'/products/',channel:'website',hours:3};
class DB {
 constructor(){this.db=new DatabaseSync(':memory:');}
 prepare(sql){let args=[],db=this.db;const obj={bind(...a){args=a;return obj;},async run(){return db.prepare(sql).run(...args);},async first(){return db.prepare(sql).get(...args)||null;},async all(){return {results:db.prepare(sql).all(...args)};}};return obj;}
 async batch(q){this.db.exec('BEGIN');try{const r=[];for(const s of q)r.push(await s.run());this.db.exec('COMMIT');return r;}catch(e){this.db.exec('ROLLBACK');throw e;}}
}
function request(path,data={},token='test'){return new Request('https://service.test'+path,{method:'POST',headers:{Origin:'https://myfarmbox.in',Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(data)});}
let env={DB:new DB(),AUTH:{fetch:(...args)=>globalThis.fetch(...args)}},pending=[];const ctx={waitUntil(p){pending.push(p);}};
let owner=true,pushStatus=201,pushCalls=0;
const realFetch=globalThis.fetch;
globalThis.fetch=async(url,options)=>{
 if(String(url).includes('sheets-proxy')){const body=JSON.parse(options.body);return Response.json({ok:true,result:body.action==='teamAccess'?{allowed:true,owner,menus:[]}:{id:'MFB-MEMBER'}});}
 pushCalls++;return new Response(null,{status:pushStatus});
};
async function call(path,b){const r=await worker.fetch(request(path,b),env,ctx);return {status:r.status,body:await r.json()};}
async function subscription(){const key=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']);return {endpoint:'https://fcm.googleapis.com/fcm/send/'+crypto.randomUUID(),expirationTime:null,keys:{p256dh:Buffer.from(await crypto.subtle.exportKey('raw',key.publicKey)).toString('base64url'),auth:crypto.randomBytes?crypto.randomBytes(16).toString('base64url'):Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('base64url')}};}
test('cutoff uses IST and rejects wrong day, after cutoff, invalid links and oversized messages',()=>{
 assert.equal(cutoffEnd(monday),Date.parse('2026-12-28T13:30:00Z'));assert.equal(cutoffEnd(tuesday),0);
 assert.equal(campaignInput({...base,cutoff:true},monday).expires,Date.parse('2026-12-28T13:30:00Z'));
 assert.throws(()=>campaignInput({...base,cutoff:true},tuesday));assert.throws(()=>campaignInput({...base,cutoff:true},Date.parse('2026-12-28T13:30:00Z')));
 for(const url of ['https://evil.test','//evil.test','/products/?redirect=evil','/team/'])assert.equal(safeLink(url),false);
 assert.throws(()=>campaignInput({...base,body:'a'.repeat(241)}));assert.throws(()=>campaignInput({...base,hours:99}));
});
test('only owner can initialize; private keys never leave public config',async()=>{
 owner=false;assert.equal((await call('/admin/setup',{})).status,400);owner=true;assert.equal((await call('/admin/setup',{})).status,200);
 const response=await worker.fetch(new Request('https://service.test/public'),env,ctx),body=await response.json();assert.equal(body.ready,true);assert.ok(body.publicKey);assert.equal(body.privateKey,undefined);
});
test('website publication is idempotent and stopped announcements disappear',async()=>{
 assert.equal((await call('/admin/publish',base)).status,200);assert.equal((await call('/admin/publish',base)).body.reused,true);
 assert.equal((await call('/admin/publish',{...base,title:'Changed'})).status,400);
 let status=(await call('/admin/status',{})).body;assert.equal(status.history.length,1);
 await call('/admin/stop',{id:base.requestId});const r=await worker.fetch(new Request('https://service.test/public'),env,ctx);assert.equal((await r.json()).announcements.length,0);
});
test('subscriptions reject arbitrary URLs and require capability to disable',async()=>{
 const s=await subscription(),key=crypto.randomUUID();assert.equal(validSubscription(s),true);
 for(const endpoint of ['https://127.0.0.1/x','http://fcm.googleapis.com/x','https://fcm.googleapis.com.evil.test/x','https://fcm.googleapis.com:444/x'])assert.equal(validSubscription({...s,endpoint}),false);
 const {body,status}=await call('/subscribe',{subscription:s,deviceKey:key});assert.equal(status,200);env.memberDevice={deviceId:body.deviceId,deviceKey:key};
 assert.equal((await call('/device/disable',{deviceId:body.deviceId,deviceKey:crypto.randomUUID()})).body.active,false);
 assert.equal((await call('/device/status',env.memberDevice)).body.active,true);
});
test('push queue records acceptance, does not duplicate and excludes staff devices',async()=>{
 const s=await subscription();await call('/admin/subscribe',{subscription:s,deviceKey:crypto.randomUUID()});
 const c={...base,requestId:crypto.randomUUID(),channel:'push'};const before=pushCalls;assert.equal((await call('/admin/publish',c)).status,200);await Promise.all(pending);pending=[];
 assert.equal(pushCalls-before,1);assert.equal((await call('/admin/status',{})).body.history[0].accepted,1);
 await call('/admin/publish',c);await Promise.all(pending);await drain(env);assert.equal(pushCalls-before,1);
});
test('expired subscriptions are deactivated and no unauthenticated broadcast is allowed',async()=>{
 pushStatus=410;await call('/admin/publish',{...base,requestId:crypto.randomUUID(),channel:'push'});await Promise.all(pending);pending=[];
 assert.equal((await call('/device/status',env.memberDevice)).body.active,false);
 const unauth=new Request('https://service.test/admin/publish',{method:'POST',body:JSON.stringify(base)});assert.equal((await worker.fetch(unauth,env,ctx)).status,400);
 const origin=new Request('https://service.test/public',{headers:{Origin:'https://evil.test'}});assert.equal((await worker.fetch(origin,env,ctx)).status,403);
 globalThis.fetch=realFetch;
});
