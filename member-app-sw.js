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
