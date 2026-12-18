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
        'Open myfarmbox.in/products/ in Safari to launch the app on Harvest.',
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
  const nav = make('nav', undefined, 'mfb-app-nav');
  nav.setAttribute('aria-label', 'Member app');
  const routes = [
    {label: 'Home', href: '/', icon: 'M3 10 12 3l9 7v11h-6v-6H9v6H3Z'},
    {label: 'Cart', href: '/cart/', icon: 'M3 3h2l3 12h10l3-9H6M9 20h.01M18 20h.01'},
    {label: 'Harvest', href: '/products/', icon: 'M12 21v-8M12 16C6 16 3 12 3 7c5 0 9 3 9 9ZM12 13c0-6 4-9 9-9 0 6-4 9-9 9Z'},
    {label: 'Orders', href: '/account/#orders', icon: 'M6 3h12v18H6ZM9 8h6M9 12h6M9 16h4'},
    {label: 'Account', href: '/account/', icon: 'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2a8 8 0 0 1 16 0v2'}
  ];
  const svgNamespace = 'http://www.w3.org/2000/svg';
  const links = new Map();
  for (const {label, href, icon} of routes) {
    const link = make('a', undefined, 'mfb-app-tab');
    link.href = href;
    if (label === 'Harvest') link.classList.add('mfb-app-harvest');
    const iconWrapper = make('span', undefined, 'mfb-app-tab-icon');
    iconWrapper.setAttribute('aria-hidden', 'true');
    const svg = document.createElementNS(svgNamespace, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.7');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    const path = document.createElementNS(svgNamespace, 'path');
    path.setAttribute('d', icon);
    svg.append(path);
    iconWrapper.append(svg);
    if (label === 'Cart') {
      const badge = make('span', '0', 'mfb-app-cart-count');
      badge.setAttribute('data-cart-count', '');
      iconWrapper.append(badge);
    }
    link.append(iconWrapper, make('span', label));
    links.set(href, link);
    nav.append(link);
  }

  function markActiveTab() {
    const path = location.pathname.replace(/index\.html$/, '').replace(/\/?$/, '/');
    const activeRoute = path === '/account/' && location.hash === '#orders'
      ? '/account/#orders'
      : path;
    for (const [href, link] of links) {
      if (href === activeRoute) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
  }
  markActiveTab();
  addEventListener('hashchange', markActiveTab);
  document.body.append(nav);

  function updateAppMode() {
    const isInstalled = installed();
    const useBottomCart = isInstalled && Boolean(window.MFBBasket);
    document.documentElement.classList.toggle('mfb-installed-app', isInstalled);
    document.documentElement.classList.toggle('mfb-app-cart-ready', useBottomCart);
    button.hidden = isInstalled;
    if (useBottomCart) window.MFBBasket.refresh();
  }
  updateAppMode();
  standaloneMode.addEventListener?.('change', updateAppMode);
  if('serviceWorker' in navigator&&isSecureContext){
    // No reload or skipWaiting: an open checkout or payment form must never be interrupted.
    navigator.serviceWorker.register('/member-app-sw.js',{scope:'/',updateViaCache:'none'}).then(reg=>{
      const check=()=>{if(document.visibilityState==='visible')reg.update().catch(()=>{});};
      document.addEventListener('visibilitychange',check);check();
    }).catch(()=>{/* Installation is optional; the existing website remains usable. */});
  }
})();
