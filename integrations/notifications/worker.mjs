import { buildPushPayload } from '@block65/webcrypto-web-push';
const ORIGIN='https://myfarmbox.in', PROXY='https://myfarmbox-sheets-proxy.myfarmbox.workers.dev';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const enc=new TextEncoder();
const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
export function safeLink(value){return ['/', '/products/', '/account/', '/community/'].includes(value);}
export function cutoffEnd(now){const d=new Date(now+330*60000);return [1,4].includes(d.getUTCDay())?Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate(),13,30):0;}
export function validSubscription(s){
 try{const u=new URL(s.endpoint);return u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&s.endpoint.length<2048&&
  (['fcm.googleapis.com','updates.push.services.mozilla.com','web.push.apple.com'].includes(u.hostname)||u.hostname.endsWith('.push.apple.com')||u.hostname.endsWith('.notify.windows.com'))&&
  /^[A-Za-z0-9_-]{87}$/.test(s.keys?.p256dh||'')&&s.keys.p256dh.startsWith('B')&&/^[A-Za-z0-9_-]{22}$/.test(s.keys?.auth||'');
 }catch{return false;}
}
export function campaignInput(b,now=Date.now()){
 if(!uuid.test(b.requestId||'')||typeof b.title!=='string'||!b.title.trim()||b.title.length>80||typeof b.body!=='string'||!b.body.trim()||b.body.length>240||!safeLink(b.url)||!['website','push','both','test'].includes(b.channel))throw Error('Check the title, message and destination.');
 const expires=b.cutoff===true?cutoffEnd(now):now+Number(b.hours)*3600000;
 if(!Number.isFinite(expires)||expires<=now||expires>now+72*3600000)throw Error('Choose 1–72 hours. Cutoff reminders can be sent only on Monday or Thursday before 7 PM IST.');
 return {id:b.requestId,title:b.title.trim(),body:b.body.trim(),url:b.url,channel:b.channel,expires,cutoff:b.cutoff===true};
}
const ddl=[
 'CREATE TABLE IF NOT EXISTS settings (id INTEGER PRIMARY KEY, value TEXT NOT NULL)',
 'CREATE TABLE IF NOT EXISTS subscriptions (id TEXT PRIMARY KEY, capability TEXT NOT NULL, subscription TEXT NOT NULL, role TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, created INTEGER NOT NULL)',
 'CREATE TABLE IF NOT EXISTS campaigns (id TEXT PRIMARY KEY, title TEXT NOT NULL, body TEXT NOT NULL, url TEXT NOT NULL, channel TEXT NOT NULL, expires INTEGER NOT NULL, created INTEGER NOT NULL, fingerprint TEXT NOT NULL)',
 'CREATE TABLE IF NOT EXISTS deliveries (campaign TEXT NOT NULL, device TEXT NOT NULL, state TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, next INTEGER NOT NULL DEFAULT 0, updated INTEGER NOT NULL, PRIMARY KEY(campaign,device))',
 'CREATE INDEX IF NOT EXISTS delivery_queue ON deliveries(state,next)',
];
async function config(env){const row=await env.DB.prepare('SELECT value FROM settings WHERE id=1').first();return row?JSON.parse(row.value):null;}
async function setup(env){
 await env.DB.batch(ddl.map(s=>env.DB.prepare(s)));
 if(!await config(env)){
  const k=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
  const jwk=await crypto.subtle.exportKey('jwk',k.privateKey);
  const publicKey=b64(await crypto.subtle.exportKey('raw',k.publicKey));
  await env.DB.prepare('INSERT OR IGNORE INTO settings(id,value) VALUES(1,?)').bind(JSON.stringify({publicKey,privateKey:jwk.d,subject:'mailto:myfarmbox.2024@gmail.com'})).run();
 }
 return {ok:true};
}
async function verified(request,b,admin=false,env){
 const auth=request.headers.get('Authorization');if(!auth?.startsWith('Bearer '))throw Error('Sign in to MyFarmBox to continue.');
 const response=await env.AUTH.fetch(PROXY,{method:'POST',headers:{Origin:ORIGIN,Authorization:auth,'Content-Type':'application/json'},body:JSON.stringify({action:admin?'teamAccess':'memberAccess',data:admin?{workspace:'team'}:{summaryOnly:true},...(b.signInMethod?{signInMethod:b.signInMethod}:{})}),signal:AbortSignal.timeout(20000)});
 const result=await response.json();
 if(!response.ok||!result.ok)throw Error('Could not verify your MyFarmBox sign-in. Sign in again.');
 if(admin&&(!result.result?.allowed||result.result?.owner!==true))throw Error('Only the Team Desk owner can send notifications.');
 if(!admin&&(!result.result?.id||result.result?.signupRequired||result.result?.staff))throw Error('A registered member account is required.');
 return result.result;
}
async function deviceId(b){if(!validSubscription(b.subscription)||!uuid.test(b.deviceKey||''))throw Error('Invalid device subscription.');return hash(b.subscription.endpoint);}
async function owned(env,b){if(!/^[a-f0-9]{64}$/.test(b.deviceId||'')||!uuid.test(b.deviceKey||''))throw Error('Device settings are unavailable.');return env.DB.prepare('SELECT * FROM subscriptions WHERE id=? AND capability=?').bind(b.deviceId,await hash(b.deviceKey)).first();}
async function history(env){return (await env.DB.prepare(`SELECT c.id,c.title,c.body,c.url,c.channel,c.created,c.expires,
 COUNT(d.device) total, SUM(d.state='accepted') accepted,SUM(d.state='failed') failed,SUM(d.state='unknown') uncertain,
 SUM(d.state IN ('queued','processing')) pending FROM campaigns c LEFT JOIN deliveries d ON d.campaign=c.id GROUP BY c.id ORDER BY c.created DESC LIMIT 40`).all()).results;}
async function publish(env,b){
 const now=Date.now(),c=campaignInput(b,now),fingerprint=await hash(JSON.stringify([c.title,c.body,c.url,c.channel,b.hours,b.cutoff===true,b.deviceId||'']));
 const old=await env.DB.prepare('SELECT * FROM campaigns WHERE id=?').bind(c.id).first();
 if(old){if(old.fingerprint!==fingerprint)throw Error('This send request has already been used. Refresh before sending a new message.');return {id:c.id,reused:true};}
 let testDevice;
 if(c.channel==='test'){testDevice=await owned(env,b);if(!testDevice?.active||testDevice.role!=='staff')throw Error('Enable notifications on this device before sending a test.');}
 const count=await env.DB.prepare("SELECT COUNT(*) n FROM subscriptions WHERE active=1 AND role='member'").first();
 if(['push','both'].includes(c.channel)&&!count.n)throw Error('No member devices have enabled phone notifications yet. Choose Website only, or send a test to your device.');
 const queries=[env.DB.prepare('INSERT INTO campaigns VALUES(?,?,?,?,?,?,?,?)').bind(c.id,c.title,c.body,c.url,c.channel,c.expires,now,fingerprint)];
 if(c.channel==='test')queries.push(env.DB.prepare("INSERT INTO deliveries(campaign,device,state,updated) VALUES(?,?,'queued',?)").bind(c.id,testDevice.id,now));
 else if(['push','both'].includes(c.channel))queries.push(env.DB.prepare("INSERT INTO deliveries(campaign,device,state,updated) SELECT ?,id,'queued',? FROM subscriptions WHERE active=1 AND role='member'").bind(c.id,now));
 try{await env.DB.batch(queries);}catch(error){const raced=await env.DB.prepare('SELECT fingerprint FROM campaigns WHERE id=?').bind(c.id).first();if(raced?.fingerprint!==fingerprint)throw error;}
 return {id:c.id};
}
export async function drain(env){
 const keys=await config(env);if(!keys)return;
 const now=Date.now();
 await env.DB.batch([
  env.DB.prepare("UPDATE deliveries SET state='unknown',updated=? WHERE state='processing' AND updated<?").bind(now,now-120000),
  env.DB.prepare("UPDATE deliveries SET state='expired',updated=? WHERE state='queued' AND campaign IN (SELECT id FROM campaigns WHERE expires<=?)").bind(now,now),
 ]);
 const jobs=(await env.DB.prepare(`SELECT d.campaign,d.device FROM deliveries d JOIN campaigns c ON c.id=d.campaign WHERE d.state='queued' AND d.next<=? AND c.expires>? ORDER BY c.created LIMIT 30`).bind(now,now).all()).results;
 for(let i=0;i<jobs.length;i+=5)await Promise.all(jobs.slice(i,i+5).map(async j=>{
  const claim=await env.DB.prepare("UPDATE deliveries SET state='processing',attempts=attempts+1,updated=? WHERE campaign=? AND device=? AND state='queued' AND next<=? RETURNING attempts").bind(now,j.campaign,j.device,now).first();if(!claim)return;
  const row=await env.DB.prepare('SELECT c.*,s.subscription,s.active FROM campaigns c JOIN subscriptions s ON s.id=? WHERE c.id=?').bind(j.device,j.campaign).first();
  let state='failed',next=0;
  if(row?.active&&row.expires>Date.now()){
   try{
    const subscription=JSON.parse(row.subscription);if(!validSubscription(subscription))throw Error('Invalid endpoint');
    const ttl=Math.max(1,Math.min(86400,Math.floor((row.expires-Date.now())/1000)));
    const payload=await buildPushPayload({data:{id:row.id,title:row.title,body:row.body,url:row.url,expires:row.expires},options:{ttl,urgency:'normal',topic:row.id.replace(/-/g,'')}},subscription,keys);
    const response=await fetch(subscription.endpoint,{...payload,redirect:'error',signal:AbortSignal.timeout(12000)});
    if(response.ok)state='accepted';
    else if([404,410].includes(response.status))await env.DB.prepare('UPDATE subscriptions SET active=0 WHERE id=?').bind(j.device).run();
    else if((response.status===429||response.status>=500)&&claim.attempts<3){state='queued';next=Date.now()+Math.min(3600000,Math.max(60000*claim.attempts,Number(response.headers.get('Retry-After')||0)*1000));}
   }catch{state='unknown';}
  }else state='expired';
  await env.DB.prepare('UPDATE deliveries SET state=?,next=?,updated=? WHERE campaign=? AND device=?').bind(state,next,Date.now(),j.campaign,j.device).run();
 }));
}
export default {
 async fetch(request,env,ctx){
  const origin=request.headers.get('Origin'),path=new URL(request.url).pathname;
  const headers={'Cache-Control':'no-store',Vary:'Origin','Content-Type':'application/json','Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Allow-Methods':'GET, POST, OPTIONS'};
  const json=(b,status=200)=>new Response(JSON.stringify(b),{status,headers});
  if(origin&&origin!==ORIGIN)return json({error:'Origin denied'},403);
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
  try{
   if(request.method==='GET'&&path==='/public'){
    const k=await config(env);return json({ready:!!k,publicKey:k?.publicKey||'',announcements:(await env.DB.prepare("SELECT id,title,body,url,expires FROM campaigns WHERE channel IN ('website','both') AND expires>? ORDER BY created DESC LIMIT 3").bind(Date.now()).all()).results});
   }
   if(request.method!=='POST')return json({error:'Not found'},404);
   const raw=await request.text();if(raw.length>8192)return json({error:'Request too large'},413);const b=JSON.parse(raw);
   if(path.startsWith('/admin/')){
    await verified(request,b,true,env);
    if(path==='/admin/setup')return json(await setup(env));
    if(path==='/admin/status')return json({ready:!!await config(env),members:(await env.DB.prepare("SELECT COUNT(*) n FROM subscriptions WHERE active=1 AND role='member'").first()).n,history:await history(env)});
    if(path==='/admin/publish'){const result=await publish(env,b);ctx.waitUntil(drain(env));return json(result);}
    if(path==='/admin/stop'){
     if(!uuid.test(b.id||''))throw Error('Invalid notification.');
     await env.DB.batch([env.DB.prepare('UPDATE campaigns SET expires=? WHERE id=?').bind(Date.now(),b.id),env.DB.prepare("UPDATE deliveries SET state='cancelled' WHERE campaign=? AND state='queued'").bind(b.id)]);return json({ok:true});
    }
   }
   if(path==='/subscribe'||path==='/admin/subscribe'){
    if(path==='/subscribe')await verified(request,b,false,env);
    const id=await deviceId(b),capability=await hash(b.deviceKey);
    const existing=await env.DB.prepare('SELECT capability FROM subscriptions WHERE id=?').bind(id).first();
    if(existing&&existing.capability!==capability)throw Error('This subscription belongs to another device setting. Reset notifications in your browser.');
    await env.DB.prepare('INSERT INTO subscriptions VALUES(?,?,?,?,1,?) ON CONFLICT(id) DO UPDATE SET subscription=excluded.subscription,active=1').bind(id,capability,JSON.stringify(b.subscription),path==='/subscribe'?'member':'staff',Date.now()).run();return json({deviceId:id,active:true});
   }
   if(path==='/device/status'||path==='/device/disable'){
    const row=await owned(env,b);
    if(path==='/device/disable'&&row)await env.DB.prepare('UPDATE subscriptions SET active=0 WHERE id=?').bind(row.id).run();
    return json({active:path==='/device/status'&&!!row?.active});
   }
   return json({error:'Not found'},404);
  }catch(error){return json({error:error.message?.startsWith('D1_')?'Notification service needs setup.':error.message||'Notification service unavailable'},400);}
 },
 async scheduled(controller,env,ctx){ctx.waitUntil(drain(env));}
};
