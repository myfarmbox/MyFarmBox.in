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

self.addEventListener('message', event => {
  if (event.data === 'mfb-cutoff-push-ready') {
    event.ports[0]?.postMessage('mfb-cutoff-push-v1');
  }
});

self.addEventListener('push', event => {
  let message;
  try { message = event.data?.json(); } catch {}
  const test = message?.type === 'test';
  const delivery = message?.delivery === 'Wednesday' || message?.delivery === 'Sunday'
    ? message.delivery : null;
  const body = test ? 'Harvest reminders are working on this phone.'
    : delivery ? `Orders close today at 7 PM IST for ${delivery} delivery.`
    : 'Open MyFarmBox to see the current harvest.';
  event.waitUntil(self.registration.showNotification(
    test ? 'MyFarmBox test reminder' : 'MyFarmBox harvest reminder',
    {
      body,
      icon: '/dashboard/icon-192.png',
      tag: test ? 'mfb-reminder-test' : 'mfb-harvest-cutoff',
    },
  ));
});

self.addEventListener('notificationclick', event => {
  if (!['mfb-reminder-test', 'mfb-harvest-cutoff'].includes(event.notification.tag)) return;
  event.notification.close();
  event.waitUntil((async () => {
    const url = new URL('/products/', self.location.origin).href;
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const harvest = windows.find(client => client.url === url);
    if (harvest) return harvest.focus();
    return self.clients.openWindow(url);
  })());
});
