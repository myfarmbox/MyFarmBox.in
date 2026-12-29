'use strict';
// Network only: never cache member pages, scripts, credentials, API responses or transactions.
// Keep the existing /dashboard/ worker independent.
const memberPaths = /^\/(?:$|(?:products|cart|account|community)\/(?:index\.html)?$)/;
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  const request=event.request,url=new URL(request.url);
  if(request.method!=='GET'||url.origin!==self.location.origin)return;
  const navigation=request.mode==='navigate'&&memberPaths.test(url.pathname);
  const asset=/\.(?:js|css)$/.test(url.pathname);
  if(!navigation&&!asset)return;
  event.respondWith(fetch(request,{cache:'no-store'}).catch(error=>{
    if(!navigation)throw error;
    return new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Connect to MyFarmBox</title><body style="font:18px/1.5 system-ui;padding:32px;max-width:480px;margin:auto;background:#f5f4ed;color:#203c2b"><h1>You’re offline</h1><p>Connect to the internet to view current products, orders and MFB Coins. No order or payment has been submitted by this offline page.</p><button onclick="location.reload()" style="font:inherit;padding:12px 24px">Try again</button></body></html>',{status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});
  }));
});

self.addEventListener('push',event=>{
 event.waitUntil((async()=>{
  let m;try{m=event.data.json();}catch{return;}
  if(!m||typeof m.title!=='string'||typeof m.body!=='string'||!Number.isFinite(m.expires)||m.expires<=Date.now())return;
  const url=['/','/products/','/account/','/community/'].includes(m.url)?m.url:'/products/';
  await self.registration.showNotification(m.title.slice(0,80),{body:m.body.slice(0,240),icon:'/dashboard/icon-192.png',badge:'/assets/favicon.png',tag:'mfb-'+m.id,data:{url,expires:m.expires}});
 })());
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();event.waitUntil((async()=>{
  const path=['/','/products/','/account/','/community/'].includes(event.notification.data?.url)?event.notification.data.url:'/products/';
  // Navigate only within MyFarmBox. Never replace an open checkout page.
  const url=new URL(path,self.location.origin).href;
  const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  for(const client of windows)if(client.url===url&&'focus' in client){await client.focus();return;}
  await self.clients.openWindow(url);
 })());
});
