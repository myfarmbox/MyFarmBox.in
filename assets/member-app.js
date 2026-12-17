'use strict';
(() => {
  if(window.__mfbMemberApp)return;window.__mfbMemberApp=true;
  const standaloneMode=matchMedia('(display-mode: standalone)');
  const installed=()=>standaloneMode.matches||navigator.standalone===true;
  const usageEndpoint='https://myfarmbox-website-usage.myfarmbox.workers.dev/collect';
  const endpoint=document.querySelector('meta[name="mfb-usage-endpoint"]')?.content===usageEndpoint?usageEndpoint:null;
  const usageScript=document.currentScript.src;
  const usageBuffer=[];
  const allowedUsageEvents=new Set(['install_click','install_confirmed','checkout_started','checkout_completed']);
  if(endpoint&&!navigator.globalPrivacyControl&&navigator.doNotTrack!=='1'){
    const buffer=event=>{if(usageBuffer.length<12&&allowedUsageEvents.has(event.detail))usageBuffer.push(event.detail);};
    window.addEventListener('mfb-usage-action',buffer);
    const loadUsage=()=>{import(new URL('website-usage.js?v=1',usageScript)).then(({startUsage})=>{
      window.removeEventListener('mfb-usage-action',buffer);
      startUsage(endpoint,usageBuffer);
    }).catch(()=>window.removeEventListener('mfb-usage-action',buffer));};
    const afterLoad=()=>{if(window.requestIdleCallback)window.requestIdleCallback(loadUsage,{timeout:3000});else setTimeout(loadUsage,1000);};
    if(document.readyState==='complete')afterLoad();else window.addEventListener('load',afterLoad,{once:true});
  }
  let promptEvent=null;
  const make=(tag,text,cls)=>{const node=document.createElement(tag);if(text)node.textContent=text;if(cls)node.className=cls;return node;};
  const offline=make('div','You’re offline. Connect before checking balances, ordering or making payments.','mfb-app-connection');
  offline.setAttribute('role','status');offline.hidden=navigator.onLine;document.body.append(offline);
  addEventListener('online',()=>{offline.hidden=true;});addEventListener('offline',()=>{offline.hidden=false;});

  // Public reminder window only. Internal order acceptance until 8:30 PM stays private.
  const cutoffTag=make('aside',undefined,'mfb-cutoff-tag');cutoffTag.setAttribute('aria-label','Harvest cutoff reminder');
  const cutoffText=make('span'),cutoffLink=make('a','Choose harvest →');cutoffLink.href='/products/';cutoffTag.append(cutoffText,cutoffLink);
  (document.querySelector('main')||document.body).prepend(cutoffTag);
  function reminder(now=new Date()){
    const india=new Date(now.getTime()+330*60000),day=india.getUTCDay(),hour=india.getUTCHours();
    cutoffTag.hidden=!(navigator.onLine&&(day===1||day===4)&&hour>=17&&hour<19);
    cutoffText.textContent='Orders close today at 7 PM · '+(day===1?'Wednesday':'Sunday')+' delivery';
  }
  reminder();setInterval(reminder,30000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)reminder();});addEventListener('online',()=>reminder());addEventListener('offline',()=>reminder());
  const button=make('button','Install MyFarmBox','mfb-app-install');button.type='button';
  const footer=document.querySelector('footer');(footer||document.body).append(button);button.hidden=installed();
  let help;
  function showInstallHelp(){
    if(!help){
      help=make('dialog',undefined,'mfb-app-help');
      help.setAttribute('aria-labelledby','mfb-install-title');
      const ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
      const title=make('h2','Add MyFarmBox to your Home Screen');
      title.id='mfb-install-title';
      const steps=make('ol');
      const instructions=ios?[
        'Open myfarmbox.in in Safari.',
        'Tap Share. If it’s hidden, tap the page menu, then Share.',
        'Tap Add to Home Screen.',
        'Turn on Open as Web App if shown, then tap Add.'
      ]:[
        'Open your browser menu.',
        'Choose Install app or Add to Home screen, then confirm.'
      ];
      steps.append(...instructions.map(text=>make('li',text)));
      const note=make('p',ios?'If Add to Home Screen is missing, scroll down and tap Edit Actions.':'If the option is missing, try opening myfarmbox.in in Chrome.');
      const close=make('button','Close');
      close.type='button';
      close.onclick=()=>help.close();
      help.append(title,steps,note,close);
      document.body.append(help);
    }
    if(!help.open)help.showModal();
  }
  button.addEventListener('click',async()=>{
    if(installed())return;
    if(endpoint)window.dispatchEvent(new CustomEvent('mfb-usage-action',{detail:'install_click'}));
    if(promptEvent){
      const pending=promptEvent;
      promptEvent=null;
      try{await pending.prompt();return;}catch{/* Fall back to browser-specific steps. */}
    }
    showInstallHelp();
  });
  addEventListener('beforeinstallprompt',event=>{event.preventDefault();promptEvent=event;if(!installed())button.hidden=false;});
  addEventListener('appinstalled',()=>{button.hidden=true;promptEvent=null;if(endpoint)window.dispatchEvent(new CustomEvent('mfb-usage-action',{detail:'install_confirmed'}));});
  const nav=make('nav',undefined,'mfb-app-nav');nav.setAttribute('aria-label','Member app');
  const routes=[['Shop','/products/','M3 10 12 3l9 7v11H3Z'],['Cart','/cart/','M3 3h2l3 12h10l3-9H6M9 20h.01M18 20h.01'],['Orders','/account/#orders','M6 3h12v18H6ZM9 8h6M9 12h6M9 16h4'],['Coins','/account/#wallet','M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0ZM14 8h-3a2 2 0 0 0 0 4h2a2 2 0 0 1 0 4h-3M12 6v12'],['Account','/account/','M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2a8 8 0 0 1 16 0v2']];
  for(const [label,href,path] of routes){
    const a=make('a');a.href=href;
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.6');svg.setAttribute('aria-hidden','true');
    const p=document.createElementNS(svg.namespaceURI,'path');p.setAttribute('d',path);svg.append(p);a.append(svg,make('span',label));
    if(href==='/cart/'){
      const badge=make('span','0','mfb-app-cart-count');
      badge.setAttribute('data-cart-count','');
      a.append(badge);
    }
    nav.append(a);
  }
  const mark=()=>{for(const a of nav.querySelectorAll('a')){const u=new URL(a.href);const active=location.pathname===u.pathname&&(u.hash?location.hash===u.hash:!location.hash);if(active)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');}};
  addEventListener('hashchange',mark);mark();document.body.append(nav);
  if(navigator.standalone===true)document.documentElement.classList.add('mfb-ios-app');
  const updateCartNavigation=()=>{
    const useBottomCart=installed()&&Boolean(window.MFBBasket);
    if(useBottomCart)window.MFBBasket.refresh();
    document.documentElement.classList.toggle('mfb-app-cart-ready',useBottomCart);
  };
  updateCartNavigation();
  standaloneMode.addEventListener?.('change',updateCartNavigation);
  if('serviceWorker' in navigator&&isSecureContext){
    // No reload or skipWaiting: an open checkout or payment form must never be interrupted.
    navigator.serviceWorker.register('/member-app-sw.js',{scope:'/',updateViaCache:'none'}).then(reg=>{
      const check=()=>{if(document.visibilityState==='visible')reg.update().catch(()=>{});};
      document.addEventListener('visibilitychange',check);check();
    }).catch(()=>{/* Installation is optional; the existing website remains usable. */});
  }
})();
